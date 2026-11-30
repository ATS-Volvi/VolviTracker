import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  fetchFinanceData,
  subscribeFinanceData
} from '../../services/financeApi';
import {
  calculateApAgeing,
  calcSupplierInvoiceState,
  isSupplierInvoiceVoid
} from './financeCalcs';
import { exportApAgeingToSpreadsheet } from './financeExports';
import {
  FinancePageHeader,
  FinanceStatusBadge,
  FinanceDetailDrawer,
  FinanceEmptyState,
  formatFinanceCurrency,
  KpiCardsSkeleton,
  TableSkeleton,
  Skeleton
} from '../../components/finance/common';
import { FinanceLoadingSpinner, FinanceErrorBanner } from '../../components/finance/FinancePageStatus';

// Modals
import SupplierInvoiceDetailModal from './modals/SupplierInvoiceDetailModal';
import RecordSupplierPaymentModal from './modals/RecordSupplierPaymentModal';
import ImmediatePaymentObligationsModal from './modals/ImmediatePaymentModal';

const formatDate = (dateStr) => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const day = d.getDate();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${day} ${months[d.getMonth()]} ${d.getFullYear()}`;
};

export default function ApAgeingPage() {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [data, setData] = useState({
    supplierInvoices: [],
    supplierPos: [],
    paymentsMade: [],
    projects: [],
    masterDirectory: [],
    exchangeRates: { USD: 1.0, INR: 83.2, AED: 3.67, SAR: 3.75 }
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [asOfDate, setAsOfDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [supplierFilter, setSupplierFilter] = useState('ALL');
  const [currencyFilter, setCurrencyFilter] = useState('ALL');
  const [projectFilter, setProjectFilter] = useState('ALL');
  const [bucketFilter, setBucketFilter] = useState('ALL');
  const [billStatusFilter, setBillStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  // Expandable supplier rows (Set of expanded supplier names)
  const [expandedSuppliers, setExpandedSuppliers] = useState(new Set());

  // Selected bill detail modal / drawer
  const [selectedBill, setSelectedBill] = useState(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);

  // Immediate payment obligations modal
  const [immediateModalOpen, setImmediateModalOpen] = useState(false);

  // Record payment modal
  const [recordPaymentModalOpen, setRecordPaymentModalOpen] = useState(false);
  const [paymentPreselectedBill, setPaymentPreselectedBill] = useState(null);

  // Load finance suite data
  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetchFinanceData();
      if (res) setData(res);
    } catch (err) {
      console.error('[ApAgeing] Error loading finance data:', err);
      setError(err.message || 'Failed to load AP ageing records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const unsub = subscribeFinanceData((updated) => {
      if (updated) setData(updated);
    });
    return unsub;
  }, [loadData]);

  const rawSupplierInvoices = useMemo(() => data.supplierInvoices || [], [data.supplierInvoices]);
  const supplierPos = useMemo(() => data.supplierPos || [], [data.supplierPos]);
  const paymentsMade = useMemo(() => data.paymentsMade || [], [data.paymentsMade]);
  const projects = useMemo(() => data.projects || [], [data.projects]);
  const masterDirectory = useMemo(() => data.masterDirectory || [], [data.masterDirectory]);
  const exchangeRates = useMemo(() => data.exchangeRates || {}, [data.exchangeRates]);

  // Pre-calculate true payment state and balance for all active bills (supplier invoices)
  const billsWithState = useMemo(() => {
    return rawSupplierInvoices
      .filter(inv => !isSupplierInvoiceVoid(inv) && inv.status !== 'Draft' && inv.status !== 'Rejected')
      .map(inv => {
        const state = calcSupplierInvoiceState(inv, paymentsMade);
        return {
          ...inv,
          calculatedBalanceUsd: state.balanceUsd,
          calculatedPaidUsd: state.paidUsd,
          calculatedTotalUsd: state.amountUsd,
          calculatedStatus: state.status
        };
      });
  }, [rawSupplierInvoices, paymentsMade]);

  // Dynamic AP Ageing Calculation (Recalculates whenever asOfDate, supplierFilter, currencyFilter, or projectFilter change)
  const ageingReport = useMemo(() => {
    return calculateApAgeing(billsWithState, {
      supplierInvoices: billsWithState,
      asOfDate,
      supplierFilter: supplierFilter !== 'ALL' ? supplierFilter : '',
      currency: currencyFilter !== 'ALL' ? currencyFilter : '',
      project: projectFilter !== 'ALL' ? projectFilter : '',
      paymentsMade,
      exchangeRates
    });
  }, [billsWithState, asOfDate, supplierFilter, currencyFilter, projectFilter, paymentsMade, exchangeRates]);

  // Supplier Options list for dropdown
  const supplierOptions = useMemo(() => {
    const names = new Set();
    billsWithState.forEach(b => b.supplierName && names.add(b.supplierName));
    masterDirectory.filter(d => d.category === 'Supplier').forEach(s => s.name && names.add(s.name));
    return Array.from(names).sort();
  }, [billsWithState, masterDirectory]);

  // Project Options list
  const projectOptions = useMemo(() => {
    const prjs = new Set();
    billsWithState.forEach(b => {
      const p = b.linkedProject || b.projectName;
      if (p) prjs.add(p);
    });
    projects.forEach(p => (p.name || p.projectName) && prjs.add(p.name || p.projectName));
    return Array.from(prjs).sort();
  }, [billsWithState, projects]);

  // Filtered bySupplier rows with search, bucket filter, and bill status filter
  const filteredSupplierRows = useMemo(() => {
    const q = search.trim().toLowerCase();

    return ageingReport.bySupplier.filter(supplierRow => {
      // Bucket filter (if user clicked a bucket card or chose bucket)
      if (bucketFilter !== 'ALL') {
        const matchesBucket = supplierRow.bills.some(b => b.bucket === bucketFilter && b.amountDue > 0);
        if (!matchesBucket) return false;
      }

      // Bill status filter
      if (billStatusFilter !== 'ALL') {
        const hasMatchingStatus = supplierRow.bills.some(b => (b.status || b.calculatedStatus) === billStatusFilter);
        if (!hasMatchingStatus) return false;
      }

      // Search filter
      if (q) {
        const matchSupplier = supplierRow.supplierName.toLowerCase().includes(q);
        const matchBill = supplierRow.bills.some(b =>
          (b.invoiceNumber || '').toLowerCase().includes(q) ||
          (b.supplierReference || '').toLowerCase().includes(q) ||
          (b.supplierPoNumber || '').toLowerCase().includes(q)
        );
        if (!matchSupplier && !matchBill) return false;
      }

      return true;
    });
  }, [ageingReport.bySupplier, bucketFilter, billStatusFilter, search]);

  // Dynamic KPI Metrics
  const summary = ageingReport.summary;

  const kpiMetrics = useMemo(() => {
    return [
      {
        id: 'ALL',
        label: 'TOTAL OUTSTANDING',
        value: summary.totalOutstanding,
        icon: 'account_balance_wallet',
        iconColor: 'text-gray-900',
        active: bucketFilter === 'ALL',
        subtext: `${ageingReport.items.filter(i => i.amountDue > 0).length} unpaid bills`,
        subtextColor: 'text-gray-500'
      },
      {
        id: 'current',
        label: 'CURRENT / NOT DUE',
        value: summary.current,
        icon: 'check_circle',
        iconColor: 'text-emerald-500',
        active: bucketFilter === 'current',
        subtext: 'Within payment terms',
        subtextColor: 'text-emerald-600'
      },
      {
        id: '1-30',
        label: '1–30 DAYS OVERDUE',
        value: summary.d1to30,
        icon: 'schedule',
        iconColor: 'text-blue-500',
        active: bucketFilter === '1-30',
        subtext: 'Standard grace window',
        subtextColor: 'text-blue-600'
      },
      {
        id: '31-60',
        label: '31–60 DAYS OVERDUE',
        value: summary.d31to60,
        icon: 'hourglass_top',
        iconColor: 'text-indigo-500',
        active: bucketFilter === '31-60',
        subtext: 'Review credit terms',
        subtextColor: 'text-indigo-600'
      },
      {
        id: '61-90',
        label: '61–90 DAYS OVERDUE',
        value: summary.d61to90,
        icon: 'warning',
        iconColor: 'text-amber-500',
        active: bucketFilter === '61-90',
        subtext: 'Supply hold risk',
        subtextColor: 'text-amber-600'
      },
      {
        id: '90+',
        label: '90+ DAYS OVERDUE',
        value: summary.d90Plus,
        icon: 'error',
        iconColor: 'text-rose-500',
        active: bucketFilter === '90+',
        subtext: 'Critical vendor hold',
        subtextColor: 'text-rose-600'
      }
    ];
  }, [summary, bucketFilter, ageingReport.items]);

  // ERPNext-style Ageing proportion distribution bar percentages
  const proportions = useMemo(() => {
    const tot = summary.totalOutstanding || 1;
    return {
      current: Math.max(0, (summary.current / tot) * 100),
      d1to30: Math.max(0, (summary.d1to30 / tot) * 100),
      d31to60: Math.max(0, (summary.d31to60 / tot) * 100),
      d61to90: Math.max(0, (summary.d61to90 / tot) * 100),
      d90Plus: Math.max(0, (summary.d90Plus / tot) * 100)
    };
  }, [summary]);

  // Toggle supplier expansion
  const toggleSupplierExpand = (supplierName) => {
    setExpandedSuppliers(prev => {
      const next = new Set(prev);
      if (next.has(supplierName)) {
        next.delete(supplierName);
      } else {
        next.add(supplierName);
      }
      return next;
    });
  };

  const expandAll = () => {
    const all = new Set(filteredSupplierRows.map(s => s.supplierName));
    setExpandedSuppliers(all);
  };

  const collapseAll = () => {
    setExpandedSuppliers(new Set());
  };

  // Export handlers
  const handleExport = (format) => {
    try {
      exportApAgeingToSpreadsheet(ageingReport, asOfDate, format);
      addToast(`AP Ageing report exported to ${format.toUpperCase()}`, 'success');
    } catch (err) {
      addToast(err.message || 'Export failed', 'error');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  // Open Record Payment for a specific bill
  const handlePayBill = (bill) => {
    setPaymentPreselectedBill(bill);
    setRecordPaymentModalOpen(true);
  };

  if (error) {
    return <FinanceErrorBanner message={error} onRetry={loadData} />;
  }

  return (
    <div className="min-h-screen bg-[#FBFBFC] text-gray-900 pb-16 print:bg-white print:pb-0">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Page Header */}
        <div className="print:hidden">
          <FinancePageHeader
            breadcrumbs={[
              { label: 'Finance', href: '/finance' },
              { label: 'Accounts Payable', href: '/finance/supplier-invoices' },
              { label: 'AP Ageing' }
            ]}
            title="Accounts Payable Ageing"
            description="Monitor supplier liabilities, overdue bills and upcoming payment obligations."
            primaryAction={{
              label: 'Immediate Obligations',
              icon: 'priority_high',
              onClick: () => setImmediateModalOpen(true)
            }}
            actions={[
              {
                label: 'Export Excel',
                icon: 'table_view',
                onClick: () => handleExport('xlsx')
              },
              {
                label: 'Export CSV',
                icon: 'file_download',
                onClick: () => handleExport('csv')
              },
              {
                label: 'Print Report',
                icon: 'print',
                onClick: handlePrint
              }
            ]}
          />
        </div>

        {/* Print-only Header */}
        <div className="hidden print:block border-b border-gray-300 pb-4 mb-4">
          <h1 className="text-2xl font-bold text-gray-900">Volvitech Financial Operations — AP Ageing Report</h1>
          <p className="text-sm text-gray-600 mt-1">
            As of: <span className="font-semibold text-gray-900">{formatDate(asOfDate)}</span> | Generated: {new Date().toLocaleString()}
          </p>
        </div>

        {/* Top 6 KPI Cards (Interactive: Clicking a card filters bucket) */}
        {loading ? (
          <KpiCardsSkeleton count={6} columns="grid-cols-2 md:grid-cols-3 lg:grid-cols-6" />
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5 print:grid-cols-3 print:gap-2">
            {kpiMetrics.map((kpi) => (
              <button
                key={kpi.id}
                type="button"
                onClick={() => setBucketFilter(kpi.id)}
                className={`p-4 rounded-xl border text-left transition-all duration-150 flex flex-col justify-between ${
                  kpi.active
                    ? 'bg-white border-indigo-500 ring-2 ring-indigo-500/20 shadow-sm'
                    : 'bg-white border-gray-200/80 hover:border-gray-300 hover:shadow-xs'
                }`}
              >
                <div className="flex items-center justify-between w-full mb-2">
                  <span className="text-[10px] font-bold tracking-wider uppercase text-gray-500">
                    {kpi.label}
                  </span>
                  <span className={`material-symbols-outlined text-lg ${kpi.iconColor}`}>
                    {kpi.icon}
                  </span>
                </div>
                <div>
                  <div className="text-lg sm:text-xl font-bold text-gray-900 font-mono tracking-tight">
                    {formatFinanceCurrency(kpi.value, 'USD')}
                  </div>
                  <div className={`text-[11px] font-medium mt-1 truncate ${kpi.subtextColor}`}>
                    {kpi.subtext}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Proportional Stacked Ageing Distribution Bar (ERPNext reference visual) */}
        <div className="bg-white rounded-xl border border-gray-200/80 p-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-gray-500 text-base">stacked_bar_chart</span>
              <span className="text-xs font-bold uppercase tracking-wider text-gray-700">
                AP Ageing Distribution (As of {formatDate(asOfDate)})
              </span>
            </div>
            <div className="text-xs text-gray-500 font-mono">
              Total Payables: <span className="font-bold text-gray-900">{formatFinanceCurrency(summary.totalOutstanding, 'USD')}</span>
            </div>
          </div>

          {/* Stacked Progress Bar */}
          <div className="w-full h-3.5 bg-gray-100 rounded-full overflow-hidden flex shadow-inner">
            <div
              style={{ width: `${proportions.current}%` }}
              className="bg-emerald-500 h-full transition-all duration-300"
              title={`Current / Not Due: ${formatFinanceCurrency(summary.current, 'USD')} (${proportions.current.toFixed(1)}%)`}
            />
            <div
              style={{ width: `${proportions.d1to30}%` }}
              className="bg-blue-500 h-full transition-all duration-300"
              title={`1–30 Days Overdue: ${formatFinanceCurrency(summary.d1to30, 'USD')} (${proportions.d1to30.toFixed(1)}%)`}
            />
            <div
              style={{ width: `${proportions.d31to60}%` }}
              className="bg-indigo-500 h-full transition-all duration-300"
              title={`31–60 Days Overdue: ${formatFinanceCurrency(summary.d31to60, 'USD')} (${proportions.d31to60.toFixed(1)}%)`}
            />
            <div
              style={{ width: `${proportions.d61to90}%` }}
              className="bg-amber-500 h-full transition-all duration-300"
              title={`61–90 Days Overdue: ${formatFinanceCurrency(summary.d61to90, 'USD')} (${proportions.d61to90.toFixed(1)}%)`}
            />
            <div
              style={{ width: `${proportions.d90Plus}%` }}
              className="bg-rose-500 h-full transition-all duration-300"
              title={`90+ Days Overdue: ${formatFinanceCurrency(summary.d90Plus, 'USD')} (${proportions.d90Plus.toFixed(1)}%)`}
            />
          </div>

          {/* Bar Legend */}
          <div className="flex flex-wrap items-center justify-between gap-3 mt-3 pt-2 border-t border-gray-100 text-xs">
            <div className="flex flex-wrap items-center gap-4 text-gray-600">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                <span>Current: <strong className="text-gray-900 font-mono">{formatFinanceCurrency(summary.current, 'USD')}</strong> ({proportions.current.toFixed(0)}%)</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block" />
                <span>1–30d: <strong className="text-gray-900 font-mono">{formatFinanceCurrency(summary.d1to30, 'USD')}</strong> ({proportions.d1to30.toFixed(0)}%)</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 inline-block" />
                <span>31–60d: <strong className="text-gray-900 font-mono">{formatFinanceCurrency(summary.d31to60, 'USD')}</strong> ({proportions.d31to60.toFixed(0)}%)</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
                <span>61–90d: <strong className="text-gray-900 font-mono">{formatFinanceCurrency(summary.d61to90, 'USD')}</strong> ({proportions.d61to90.toFixed(0)}%)</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" />
                <span>90+d: <strong className="text-gray-900 font-mono">{formatFinanceCurrency(summary.d90Plus, 'USD')}</strong> ({proportions.d90Plus.toFixed(0)}%)</span>
              </span>
            </div>
            <div className="text-[11px] font-semibold text-rose-600">
              Total Overdue: {formatFinanceCurrency(summary.overdueTotal, 'USD')} ({summary.overdueCount} bills)
            </div>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="bg-white rounded-xl border border-gray-200/80 p-4 shadow-xs space-y-3 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              {/* As of Date Picker */}
              <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1.5">
                <span className="material-symbols-outlined text-gray-500 text-sm">calendar_month</span>
                <span className="text-xs font-semibold text-gray-700">As-of:</span>
                <input
                  type="date"
                  value={asOfDate}
                  onChange={(e) => setAsOfDate(e.target.value)}
                  className="bg-transparent text-xs font-mono font-medium text-gray-900 focus:outline-none"
                />
              </div>

              {/* Supplier Filter */}
              <select
                value={supplierFilter}
                onChange={(e) => setSupplierFilter(e.target.value)}
                className="text-xs bg-white border border-gray-200 rounded-lg px-3 py-1.5 font-medium text-gray-700 hover:border-gray-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="ALL">All Suppliers ({supplierOptions.length})</option>
                {supplierOptions.map((sup) => (
                  <option key={sup} value={sup}>{sup}</option>
                ))}
              </select>

              {/* Currency Filter */}
              <select
                value={currencyFilter}
                onChange={(e) => setCurrencyFilter(e.target.value)}
                className="text-xs bg-white border border-gray-200 rounded-lg px-3 py-1.5 font-medium text-gray-700 hover:border-gray-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="ALL">All Currencies</option>
                <option value="USD">USD ($)</option>
                <option value="INR">INR (₹)</option>
                <option value="AED">AED (AED)</option>
                <option value="SAR">SAR (SAR)</option>
              </select>

              {/* Project Filter */}
              {projectOptions.length > 0 && (
                <select
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  className="text-xs bg-white border border-gray-200 rounded-lg px-3 py-1.5 font-medium text-gray-700 hover:border-gray-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="ALL">All Projects</option>
                  {projectOptions.map(p => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              )}

              {/* Overdue Bucket Filter */}
              <select
                value={bucketFilter}
                onChange={(e) => setBucketFilter(e.target.value)}
                className="text-xs bg-white border border-gray-200 rounded-lg px-3 py-1.5 font-medium text-gray-700 hover:border-gray-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="ALL">All Buckets</option>
                <option value="current">Current / Not Due</option>
                <option value="1-30">1–30 Days Overdue</option>
                <option value="31-60">31–60 Days Overdue</option>
                <option value="61-90">61–90 Days Overdue</option>
                <option value="90+">90+ Days Overdue</option>
              </select>

              {/* Bill Status Filter */}
              <select
                value={billStatusFilter}
                onChange={(e) => setBillStatusFilter(e.target.value)}
                className="text-xs bg-white border border-gray-200 rounded-lg px-3 py-1.5 font-medium text-gray-700 hover:border-gray-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="ALL">All Bill Statuses</option>
                <option value="Unpaid">Unpaid</option>
                <option value="Partially Paid">Partially Paid</option>
                <option value="Approved">Approved</option>
                <option value="Pending Verification">Pending Verification</option>
              </select>
            </div>

            {/* Expand / Collapse & Search */}
            <div className="flex items-center gap-2">
              <div className="relative">
                <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 text-sm">
                  search
                </span>
                <input
                  type="text"
                  placeholder="Search supplier, bill, PO..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-8 pr-3 py-1.5 text-xs bg-gray-50 border border-gray-200 rounded-lg w-52 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:bg-white"
                />
              </div>

              <button
                type="button"
                onClick={expandAll}
                className="px-2.5 py-1.5 text-xs font-semibold text-gray-600 hover:text-indigo-600 hover:bg-gray-50 border border-gray-200 rounded-lg transition-colors"
                title="Expand all supplier bills"
              >
                Expand All
              </button>
              <button
                type="button"
                onClick={collapseAll}
                className="px-2.5 py-1.5 text-xs font-semibold text-gray-600 hover:text-indigo-600 hover:bg-gray-50 border border-gray-200 rounded-lg transition-colors"
                title="Collapse all"
              >
                Collapse All
              </button>
            </div>
          </div>
        </div>

        {/* Ageing Table: Parent rows (Suppliers) with expandable child table (Bills) */}
        <div className="bg-white rounded-xl border border-gray-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50/90 text-gray-600 border-b border-gray-200 font-semibold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3 px-4 w-10"></th>
                  <th className="py-3 px-4">Supplier Name</th>
                  <th className="py-3 px-3 text-center">Outstanding Bills</th>
                  <th className="py-3 px-4 text-right">Current</th>
                  <th className="py-3 px-4 text-right">1–30 Days</th>
                  <th className="py-3 px-4 text-right">31–60 Days</th>
                  <th className="py-3 px-4 text-right">61–90 Days</th>
                  <th className="py-3 px-4 text-right">90+ Days</th>
                  <th className="py-3 px-4 text-right">Total Outstanding</th>
                  <th className="py-3 px-4 text-right print:hidden">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  [1, 2, 3, 4, 5, 6].map((i) => (
                    <tr key={i} className="hover:bg-slate-50/20">
                      <td className="py-4 px-4 text-center"><Skeleton circle className="h-4 w-4 mx-auto" /></td>
                      <td className="py-4 px-4"><Skeleton className="h-3.5 w-36" /></td>
                      <td className="py-4 px-3 text-center"><Skeleton className="h-3 w-8 mx-auto" /></td>
                      <td className="py-4 px-4 text-right"><Skeleton className="h-3 w-16 ml-auto" /></td>
                      <td className="py-4 px-4 text-right"><Skeleton className="h-3 w-16 ml-auto" /></td>
                      <td className="py-4 px-4 text-right"><Skeleton className="h-3 w-16 ml-auto" /></td>
                      <td className="py-4 px-4 text-right"><Skeleton className="h-3 w-16 ml-auto" /></td>
                      <td className="py-4 px-4 text-right"><Skeleton className="h-3 w-16 ml-auto" /></td>
                      <td className="py-4 px-4 text-right"><Skeleton className="h-3.5 w-20 ml-auto" /></td>
                      <td className="py-4 px-4 text-right print:hidden"><Skeleton className="h-6 w-16 ml-auto rounded-lg" /></td>
                    </tr>
                  ))
                ) : filteredSupplierRows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-gray-400">
                      <FinanceEmptyState
                        title="No AP ageing records found"
                        description="Try adjusting your As-of date, supplier filter, or search query."
                      />
                    </td>
                  </tr>
                ) : (
                  filteredSupplierRows.map((supplierRow) => {
                    const isExpanded = expandedSuppliers.has(supplierRow.supplierName);
                    const bills = supplierRow.bills || [];

                    return (
                      <React.Fragment key={supplierRow.supplierName}>
                        {/* Parent Master Row */}
                        <tr
                          className={`hover:bg-indigo-50/20 transition-colors cursor-pointer ${
                            isExpanded ? 'bg-indigo-50/15 font-medium' : ''
                          }`}
                          onClick={() => toggleSupplierExpand(supplierRow.supplierName)}
                        >
                          <td className="py-3 px-4 text-center">
                            <span className="material-symbols-outlined text-gray-400 text-base transition-transform duration-200 select-none">
                              {isExpanded ? 'expand_less' : 'expand_more'}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-gray-900 flex items-center gap-2">
                              <span>{supplierRow.supplierName}</span>
                              {supplierRow.d90Plus > 0 && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700">
                                  90+ Overdue
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold font-mono bg-gray-100 text-gray-700">
                              {supplierRow.billCount}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-gray-700">
                            {supplierRow.current > 0 ? formatFinanceCurrency(supplierRow.current, 'USD') : '—'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-blue-700">
                            {supplierRow.d1to30 > 0 ? formatFinanceCurrency(supplierRow.d1to30, 'USD') : '—'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-indigo-700">
                            {supplierRow.d31to60 > 0 ? formatFinanceCurrency(supplierRow.d31to60, 'USD') : '—'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-amber-700">
                            {supplierRow.d61to90 > 0 ? formatFinanceCurrency(supplierRow.d61to90, 'USD') : '—'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-rose-700 font-semibold">
                            {supplierRow.d90Plus > 0 ? formatFinanceCurrency(supplierRow.d90Plus, 'USD') : '—'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-gray-900 text-sm">
                            {formatFinanceCurrency(supplierRow.totalDue, 'USD')}
                          </td>
                          <td className="py-3 px-4 text-right print:hidden" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => toggleSupplierExpand(supplierRow.supplierName)}
                              className="text-xs text-indigo-600 hover:text-indigo-800 font-medium"
                            >
                              {isExpanded ? 'Hide Bills' : 'View Bills'}
                            </button>
                          </td>
                        </tr>

                        {/* Child Table Row: Detailed Supplier Bills */}
                        {isExpanded && (
                          <tr className="bg-gray-50/50">
                            <td colSpan={10} className="p-0">
                              <div className="py-3 px-8 bg-gray-50/70 border-y border-gray-200">
                                <div className="text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-2 flex items-center justify-between">
                                  <span>Outstanding Bills for {supplierRow.supplierName}</span>
                                  <span className="text-gray-500 font-normal">
                                    Click any bill to view verification & payment breakdown
                                  </span>
                                </div>
                                <div className="overflow-x-auto border border-gray-200 rounded-lg bg-white shadow-xs">
                                  <table className="w-full text-left text-[11px]">
                                    <thead className="bg-gray-100/80 text-gray-600 border-b border-gray-200 font-semibold uppercase tracking-wider text-[10px]">
                                      <tr>
                                        <th className="py-2.5 px-3">Bill Number</th>
                                        <th className="py-2.5 px-3">Vendor Ref</th>
                                        <th className="py-2.5 px-3">Linked PO</th>
                                        <th className="py-2.5 px-3">Invoice Date</th>
                                        <th className="py-2.5 px-3">Due Date</th>
                                        <th className="py-2.5 px-3 text-right">Original Amt</th>
                                        <th className="py-2.5 px-3 text-right">Amount Paid</th>
                                        <th className="py-2.5 px-3 text-right">Outstanding</th>
                                        <th className="py-2.5 px-3 text-center">Days Overdue</th>
                                        <th className="py-2.5 px-3 text-center">Bucket</th>
                                        <th className="py-2.5 px-3 text-right print:hidden">Actions</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                      {bills.map((bill, bIdx) => (
                                        <tr
                                          key={bill.id || bill.invoiceNumber || bIdx}
                                          className="hover:bg-indigo-50/30 transition-colors"
                                        >
                                          <td className="py-2.5 px-3 font-mono font-bold text-indigo-700">
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setSelectedBill(bill);
                                                setDetailModalOpen(true);
                                              }}
                                              className="hover:underline text-left"
                                            >
                                              {bill.invoiceNumber || bill.supplierInvoiceNumber}
                                            </button>
                                          </td>
                                          <td className="py-2.5 px-3 font-mono text-gray-700">
                                            {bill.supplierReference || '—'}
                                          </td>
                                          <td className="py-2.5 px-3 font-mono text-gray-600">
                                            {bill.supplierPoNumber || bill.poNumber || '—'}
                                          </td>
                                          <td className="py-2.5 px-3 font-mono text-gray-600">
                                            {formatDate(bill.issueDate || bill.date)}
                                          </td>
                                          <td className="py-2.5 px-3 font-mono text-gray-600">
                                            {formatDate(bill.dueDate)}
                                          </td>
                                          <td className="py-2.5 px-3 text-right font-mono text-gray-700">
                                            {formatFinanceCurrency(bill.originalAmount, bill.currency || 'USD')}
                                          </td>
                                          <td className="py-2.5 px-3 text-right font-mono text-emerald-700 font-medium">
                                            {formatFinanceCurrency(bill.amountPaid, 'USD')}
                                          </td>
                                          <td className="py-2.5 px-3 text-right font-mono font-bold text-gray-900">
                                            {formatFinanceCurrency(bill.outstandingAmount, 'USD')}
                                          </td>
                                          <td className="py-2.5 px-3 text-center">
                                            {bill.daysOverdue > 0 ? (
                                              <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold font-mono ${
                                                bill.daysOverdue > 60
                                                  ? 'bg-rose-100 text-rose-700'
                                                  : 'bg-amber-100 text-amber-800'
                                              }`}>
                                                {bill.daysOverdue}d overdue
                                              </span>
                                            ) : (
                                              <span className="text-emerald-600 text-[10px] font-semibold">
                                                On time
                                              </span>
                                            )}
                                          </td>
                                          <td className="py-2.5 px-3 text-center">
                                            <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                              bill.bucket === 'current'
                                                ? 'bg-emerald-50 text-emerald-700'
                                                : bill.bucket === '1-30'
                                                ? 'bg-blue-50 text-blue-700'
                                                : bill.bucket === '31-60'
                                                ? 'bg-indigo-50 text-indigo-700'
                                                : bill.bucket === '61-90'
                                                ? 'bg-amber-50 text-amber-700'
                                                : 'bg-rose-50 text-rose-700'
                                            }`}>
                                              {bill.bucket}
                                            </span>
                                          </td>
                                          <td className="py-2.5 px-3 text-right print:hidden">
                                            <div className="flex items-center justify-end gap-1.5">
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setSelectedBill(bill);
                                                  setDetailModalOpen(true);
                                                }}
                                                className="px-2 py-0.5 text-[10px] font-semibold text-gray-600 hover:text-indigo-600 hover:bg-gray-100 rounded transition-colors"
                                                title="View Bill Breakdown"
                                              >
                                                Details
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => handlePayBill(bill)}
                                                className="px-2 py-0.5 text-[10px] font-semibold text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded transition-colors"
                                                title="Disburse Payment"
                                              >
                                                Pay
                                              </button>
                                            </div>
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>

              {/* Summary Footer Reconciling Strictly with Total Outstanding */}
              {filteredSupplierRows.length > 0 && (
                <tfoot className="bg-gray-50/95 font-bold border-t-2 border-gray-300 text-gray-900">
                  <tr>
                    <td className="py-3.5 px-4 text-center"></td>
                    <td className="py-3.5 px-4 uppercase tracking-wider text-[11px]">
                      Total ({filteredSupplierRows.length} Suppliers)
                    </td>
                    <td className="py-3.5 px-3 text-center font-mono">
                      {filteredSupplierRows.reduce((sum, s) => sum + s.billCount, 0)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-gray-800">
                      {formatFinanceCurrency(summary.current, 'USD')}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-blue-800">
                      {formatFinanceCurrency(summary.d1to30, 'USD')}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-indigo-800">
                      {formatFinanceCurrency(summary.d31to60, 'USD')}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-amber-800">
                      {formatFinanceCurrency(summary.d61to90, 'USD')}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-rose-800">
                      {formatFinanceCurrency(summary.d90Plus, 'USD')}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-sm text-gray-900">
                      {formatFinanceCurrency(summary.totalOutstanding, 'USD')}
                    </td>
                    <td className="py-3.5 px-4 print:hidden"></td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      </div>

      {/* Bill Detail Modal */}
      {detailModalOpen && selectedBill && (
        <SupplierInvoiceDetailModal
          isOpen={detailModalOpen}
          onClose={() => {
            setDetailModalOpen(false);
            setSelectedBill(null);
          }}
          invoice={selectedBill}
          onPay={() => {
            setDetailModalOpen(false);
            handlePayBill(selectedBill);
          }}
        />
      )}

      {/* Immediate Payment Obligations Modal */}
      {immediateModalOpen && (
        <ImmediatePaymentObligationsModal
          isOpen={immediateModalOpen}
          onClose={() => setImmediateModalOpen(false)}
          items={ageingReport.items}
          onPayBill={handlePayBill}
        />
      )}

      {/* Record Supplier Payment Modal */}
      {recordPaymentModalOpen && (
        <RecordSupplierPaymentModal
          isOpen={recordPaymentModalOpen}
          onClose={() => {
            setRecordPaymentModalOpen(false);
            setPaymentPreselectedBill(null);
          }}
          supplierInvoices={data.supplierInvoices || []}
          supplierPos={data.supplierPos || []}
          treasuryAccounts={data.treasuryAccounts || []}
          preselectedBill={paymentPreselectedBill}
          onSuccess={() => {
            loadData();
            addToast('Supplier payment disbursement recorded successfully', 'success');
          }}
        />
      )}
    </div>
  );
}
