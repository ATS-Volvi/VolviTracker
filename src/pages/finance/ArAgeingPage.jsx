import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  fetchFinanceData,
  subscribeFinanceData,
  apiGetAuditLogs
} from '../../services/financeApi';
import {
  calculateArAgeing,
  calcInvoiceState,
  getInvoicePayments,
  isInvoiceVoid
} from './financeCalcs';
import { exportArAgeingToSpreadsheet } from './financeExports';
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
import CollectionFollowUpModal from './modals/CollectionFollowUpModal';

const formatDate = (dateStr) => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const day = d.getDate();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${day} ${months[d.getMonth()]} ${d.getFullYear()}`;
};

export default function ArAgeingPage() {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [data, setData] = useState({
    invoices: [],
    paymentsReceived: [],
    clientPos: [],
    projects: [],
    masterDirectory: [],
    exchangeRates: { USD: 1.0, INR: 83.2, AED: 3.67, SAR: 3.75 }
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [asOfDate, setAsOfDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [clientFilter, setClientFilter] = useState('ALL');
  const [currencyFilter, setCurrencyFilter] = useState('ALL');
  const [projectFilter, setProjectFilter] = useState('ALL');
  const [bucketFilter, setBucketFilter] = useState('ALL');
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  // Expandable client rows (Set of expanded client names)
  const [expandedClients, setExpandedClients] = useState(new Set());

  // Invoice Detail Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loadingAudit, setLoadingAudit] = useState(false);

  // Collection Follow-up Modal
  const [followUpModalOpen, setFollowUpModalOpen] = useState(false);

  // Load finance suite data
  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetchFinanceData();
      if (res) setData(res);
    } catch (err) {
      console.error('[ArAgeing] Error loading finance data:', err);
      setError(err.message || 'Failed to load AR ageing records.');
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

  const rawInvoices = useMemo(() => data.invoices || [], [data.invoices]);
  const paymentsReceived = useMemo(() => data.paymentsReceived || [], [data.paymentsReceived]);
  const clientPos = useMemo(() => data.clientPos || [], [data.clientPos]);
  const projects = useMemo(() => data.projects || [], [data.projects]);
  const masterDirectory = useMemo(() => data.masterDirectory || [], [data.masterDirectory]);
  const exchangeRates = useMemo(() => data.exchangeRates || {}, [data.exchangeRates]);

  // Pre-calculate true payment state and balance for all active invoices
  const invoicesWithState = useMemo(() => {
    return rawInvoices
      .filter(inv => !isInvoiceVoid(inv))
      .map(inv => {
        const linked = getInvoicePayments(inv.invoiceNumber, paymentsReceived);
        const state = calcInvoiceState(inv, linked, { exchangeRates });
        return {
          ...inv,
          calculatedBalanceUsd: state.balanceUsd,
          calculatedReceivedUsd: state.receivedUsd,
          calculatedTotalUsd: state.totalUsd,
          calculatedStatus: state.status
        };
      });
  }, [rawInvoices, paymentsReceived, exchangeRates]);

  // Dynamic AR Ageing Calculation (Recalculates whenever asOfDate or filters change!)
  const ageingReport = useMemo(() => {
    return calculateArAgeing(invoicesWithState, {
      asOfDate,
      clientFilter: clientFilter !== 'ALL' ? clientFilter : '',
      currencyFilter: currencyFilter !== 'ALL' ? currencyFilter : '',
      projectFilter: projectFilter !== 'ALL' ? projectFilter : '',
      bucketFilter: bucketFilter !== 'ALL' ? bucketFilter : '',
      exchangeRates,
      paymentsReceived
    });
  }, [invoicesWithState, asOfDate, clientFilter, currencyFilter, projectFilter, bucketFilter, exchangeRates, paymentsReceived]);

  // Unique filter lists
  const clientOptions = useMemo(() => {
    const names = new Set();
    invoicesWithState.forEach(i => i.clientName && names.add(i.clientName));
    masterDirectory.filter(d => d.category === 'Client').forEach(c => c.name && names.add(c.name));
    return Array.from(names).sort();
  }, [invoicesWithState, masterDirectory]);

  const projectOptions = useMemo(() => {
    const prjs = new Set();
    invoicesWithState.forEach(i => {
      const p = i.linkedProject || i.projectName;
      if (p) prjs.add(p);
    });
    projects.forEach(p => (p.name || p.projectName) && prjs.add(p.name || p.projectName));
    return Array.from(prjs).sort();
  }, [invoicesWithState, projects]);

  // Filtered byClient rows with search and invoice status filter
  const filteredClientRows = useMemo(() => {
    const q = search.trim().toLowerCase();

    return ageingReport.byClient.filter(clientRow => {
      // Invoice Status filter
      if (invoiceStatusFilter !== 'ALL') {
        const hasMatchingStatus = clientRow.invoices.some(i => i.calculatedStatus === invoiceStatusFilter);
        if (!hasMatchingStatus) return false;
      }

      // Search filter
      if (q) {
        const matchClient = clientRow.clientName.toLowerCase().includes(q);
        const matchInv = clientRow.invoices.some(i =>
          (i.invoiceNumber || '').toLowerCase().includes(q) ||
          (i.linkedPo || '').toLowerCase().includes(q) ||
          (i.linkedProject || '').toLowerCase().includes(q)
        );
        if (!matchClient && !matchInv) return false;
      }

      return true;
    });
  }, [ageingReport.byClient, invoiceStatusFilter, search]);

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
        subtext: `${ageingReport.items.length} unpaid invoices`,
        subtextColor: 'text-gray-500'
      },
      {
        id: 'current',
        label: 'CURRENT / NOT DUE',
        value: summary.current,
        icon: 'check_circle',
        iconColor: 'text-emerald-500',
        active: bucketFilter === 'current',
        subtext: 'Within agreed terms',
        subtextColor: 'text-emerald-600'
      },
      {
        id: '1-30',
        label: '1–30 DAYS OVERDUE',
        value: summary.d1to30,
        icon: 'schedule',
        iconColor: 'text-blue-500',
        active: bucketFilter === '1-30',
        subtext: 'First notice window',
        subtextColor: 'text-blue-600'
      },
      {
        id: '31-60',
        label: '31–60 DAYS OVERDUE',
        value: summary.d31to60,
        icon: 'hourglass_top',
        iconColor: 'text-indigo-500',
        active: bucketFilter === '31-60',
        subtext: 'Secondary reminder due',
        subtextColor: 'text-indigo-600'
      },
      {
        id: '61-90',
        label: '61–90 DAYS OVERDUE',
        value: summary.d61to90,
        icon: 'warning',
        iconColor: 'text-amber-500',
        active: bucketFilter === '61-90',
        subtext: 'Elevated collection risk',
        subtextColor: 'text-amber-600'
      },
      {
        id: '90+',
        label: '90+ DAYS OVERDUE',
        value: summary.d90Plus,
        icon: 'error',
        iconColor: 'text-rose-500',
        active: bucketFilter === '90+',
        subtext: 'High default exposure',
        subtextColor: 'text-rose-600'
      }
    ];
  }, [summary, bucketFilter, ageingReport.items.length]);

  // Ageing proportion bar percentages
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

  // Expand / Collapse client row handlers
  const toggleClientExpand = (clientName) => {
    setExpandedClients(prev => {
      const next = new Set(prev);
      if (next.has(clientName)) {
        next.delete(clientName);
      } else {
        next.add(clientName);
      }
      return next;
    });
  };

  const expandAll = () => {
    setExpandedClients(new Set(filteredClientRows.map(c => c.clientName)));
  };

  const collapseAll = () => {
    setExpandedClients(new Set());
  };

  // Open Invoice Detail Drawer
  const handleOpenInvoiceDrawer = async (inv) => {
    setSelectedInvoice(inv);
    setDrawerOpen(true);
    setLoadingAudit(true);
    try {
      const logs = await apiGetAuditLogs({ entityId: inv.id || inv.invoiceNumber });
      setAuditLogs(logs || []);
    } catch {
      setAuditLogs([]);
    } finally {
      setLoadingAudit(false);
    }
  };

  // Reset filters
  const resetFilters = () => {
    setAsOfDate(new Date().toISOString().slice(0, 10));
    setClientFilter('ALL');
    setCurrencyFilter('ALL');
    setProjectFilter('ALL');
    setBucketFilter('ALL');
    setInvoiceStatusFilter('ALL');
    setSearch('');
  };

  const hasActiveFilters = Boolean(
    clientFilter !== 'ALL' ||
    currencyFilter !== 'ALL' ||
    projectFilter !== 'ALL' ||
    bucketFilter !== 'ALL' ||
    invoiceStatusFilter !== 'ALL' ||
    search ||
    asOfDate !== new Date().toISOString().slice(0, 10)
  );

  // Exports
  const handleExport = (format) => {
    try {
      exportArAgeingToSpreadsheet(ageingReport, asOfDate, format, 'itemized');
      addToast(`Exported AR Ageing report to ${format.toUpperCase()}.`, 'success');
    } catch (err) {
      addToast(`Failed to export: ${err.message}`, 'error');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (error) {
    return <FinanceErrorBanner message={error} onRetry={loadData} />;
  }

  return (
    <div className="min-h-screen bg-[#FBFBFC] text-gray-800 font-sans pb-16">
      {/* Page Header */}
      <div className="bg-white border-b border-gray-200/80 px-6 py-5 print:border-none print:px-0">
        <FinancePageHeader
          title="Accounts Receivable Ageing"
          description={`Monitor overdue customer balances and collection risk as of ${asOfDate}.`}
          breadcrumbs={[
            { label: 'Finance', href: '/finance' },
            { label: 'Accounts Receivable', href: '/finance/client-invoices' },
            { label: 'AR Ageing', active: true }
          ]}
          primaryAction={{
            label: 'Collection Follow-Up',
            onClick: () => setFollowUpModalOpen(true)
          }}
          exportActions={[
            { label: 'Print Ageing Report', onClick: handlePrint },
            { label: 'Export Excel (.xlsx)', onClick: () => handleExport('xlsx') },
            { label: 'Export CSV (.csv)', onClick: () => handleExport('csv') }
          ]}
        />
      </div>

      <div className="max-w-[1600px] mx-auto px-6 pt-6 space-y-6 print:px-0 print:space-y-4">
        {/* Top 6 KPI Cards with Interactive Bucket Selection */}
        {loading ? (
          <KpiCardsSkeleton count={6} columns="grid-cols-1 sm:grid-cols-2 lg:grid-cols-6" />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 print:grid-cols-3">
            {kpiMetrics.map((kpi) => (
              <button
                type="button"
                key={kpi.id}
                onClick={() => {
                  setBucketFilter(prev => prev === kpi.id ? 'ALL' : kpi.id);
                }}
                className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  kpi.active
                    ? 'bg-white border-emerald-500 shadow-[0_2px_8px_rgba(16,185,129,0.15)] ring-2 ring-emerald-500/20'
                    : 'bg-white border-gray-200/70 hover:border-gray-300 shadow-[0_1px_3px_rgba(0,0,0,0.02)]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                    {kpi.label}
                  </span>
                  <span className={`material-symbols-outlined text-lg ${kpi.iconColor}`}>
                    {kpi.icon}
                  </span>
                </div>
                <div className="mt-3">
                  <span className="text-lg font-black text-gray-900 tracking-tight block">
                    {formatFinanceCurrency(kpi.value, 'USD')}
                  </span>
                  <p className={`text-[10px] mt-1 font-semibold truncate ${kpi.subtextColor}`}>
                    {kpi.subtext}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* ERPNext-inspired Visual Ageing Distribution Bar */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200/70 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-2.5 print:hidden">
          <div className="flex items-center justify-between text-xs font-bold text-gray-700">
            <span className="uppercase tracking-wider text-[11px] text-gray-500 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-sm text-emerald-600">bar_chart</span>
              Ageing Risk Distribution
            </span>
            <span>
              Total: {formatFinanceCurrency(summary.totalOutstanding, 'USD')}
            </span>
          </div>

          {/* Stacked Proportional Bar */}
          <div className="h-4 w-full bg-gray-100 rounded-lg overflow-hidden flex shadow-inner">
            {proportions.current > 0 && (
              <div
                style={{ width: `${proportions.current}%` }}
                className="bg-emerald-500 transition-all duration-500"
                title={`Current / Not Due: ${proportions.current.toFixed(1)}%`}
              />
            )}
            {proportions.d1to30 > 0 && (
              <div
                style={{ width: `${proportions.d1to30}%` }}
                className="bg-sky-500 transition-all duration-500"
                title={`1-30 Days: ${proportions.d1to30.toFixed(1)}%`}
              />
            )}
            {proportions.d31to60 > 0 && (
              <div
                style={{ width: `${proportions.d31to60}%` }}
                className="bg-indigo-500 transition-all duration-500"
                title={`31-60 Days: ${proportions.d31to60.toFixed(1)}%`}
              />
            )}
            {proportions.d61to90 > 0 && (
              <div
                style={{ width: `${proportions.d61to90}%` }}
                className="bg-amber-500 transition-all duration-500"
                title={`61-90 Days: ${proportions.d61to90.toFixed(1)}%`}
              />
            )}
            {proportions.d90Plus > 0 && (
              <div
                style={{ width: `${proportions.d90Plus}%` }}
                className="bg-rose-500 transition-all duration-500"
                title={`90+ Days: ${proportions.d90Plus.toFixed(1)}%`}
              />
            )}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] font-semibold text-gray-600 pt-1">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
              <span>Current: {formatFinanceCurrency(summary.current, 'USD')} ({proportions.current.toFixed(0)}%)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-500 shrink-0" />
              <span>1–30d: {formatFinanceCurrency(summary.d1to30, 'USD')} ({proportions.d1to30.toFixed(0)}%)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 shrink-0" />
              <span>31–60d: {formatFinanceCurrency(summary.d31to60, 'USD')} ({proportions.d31to60.toFixed(0)}%)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
              <span>61–90d: {formatFinanceCurrency(summary.d61to90, 'USD')} ({proportions.d61to90.toFixed(0)}%)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
              <span>90+d: {formatFinanceCurrency(summary.d90Plus, 'USD')} ({proportions.d90Plus.toFixed(0)}%)</span>
            </div>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200/70 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-3 print:hidden">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            {/* As-Of Date (CRITICAL: Recalculates whole report on change) */}
            <div className="md:col-span-3">
              <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                As-Of Date
              </label>
              <input
                type="date"
                value={asOfDate}
                onChange={(e) => setAsOfDate(e.target.value)}
                className="w-full px-3 py-2 text-xs font-bold border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all text-gray-900"
              />
            </div>

            {/* Client Filter */}
            <div className="md:col-span-3">
              <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                Customer / Client
              </label>
              <select
                value={clientFilter}
                onChange={(e) => setClientFilter(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all font-medium text-gray-700"
              >
                <option value="ALL">All Clients</option>
                {clientOptions.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            {/* Currency Filter */}
            <div className="md:col-span-2">
              <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                Currency
              </label>
              <select
                value={currencyFilter}
                onChange={(e) => setCurrencyFilter(e.target.value)}
                className="w-full px-3 py-2 text-xs font-bold border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all text-gray-700"
              >
                <option value="ALL">ALL</option>
                <option value="USD">USD ($)</option>
                <option value="INR">INR (₹)</option>
                <option value="AED">AED</option>
                <option value="SAR">SAR</option>
              </select>
            </div>

            {/* Project Filter */}
            <div className="md:col-span-2">
              <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                Project
              </label>
              <select
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all font-medium text-gray-700"
              >
                <option value="ALL">All Projects</option>
                {projectOptions.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            {/* Invoice Status Filter */}
            <div className="md:col-span-2">
              <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                Invoice Status
              </label>
              <select
                value={invoiceStatusFilter}
                onChange={(e) => setInvoiceStatusFilter(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all font-medium text-gray-700"
              >
                <option value="ALL">All Outstanding</option>
                <option value="Unpaid">Unpaid Only</option>
                <option value="Partially Paid">Partially Paid</option>
              </select>
            </div>
          </div>

          {/* Search & Actions bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100">
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <span className="material-symbols-outlined absolute left-3 top-2 text-gray-400 text-sm">
                search
              </span>
              <input
                type="text"
                placeholder="Search by customer, invoice # or project..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-1.5 text-xs border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>

            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={expandAll}
                className="px-2.5 py-1 text-gray-600 bg-gray-50 hover:bg-gray-100 rounded-lg border border-gray-200 font-semibold transition-colors flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-xs">unfold_more</span>
                Expand All
              </button>
              <button
                type="button"
                onClick={collapseAll}
                className="px-2.5 py-1 text-gray-600 bg-gray-50 hover:bg-gray-100 rounded-lg border border-gray-200 font-semibold transition-colors flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-xs">unfold_less</span>
                Collapse All
              </button>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-rose-600 hover:text-rose-700 font-semibold ml-2 flex items-center gap-1 transition-colors"
                >
                  <span className="material-symbols-outlined text-sm">restart_alt</span>
                  Reset Filters
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Master Ageing Table (with Expandable Rows) */}
        <div className="bg-white rounded-2xl border border-gray-200/70 shadow-[0_1px_3px_rgba(0,0,0,0.02)] overflow-hidden">
          {loading ? (
            <TableSkeleton columns={8} rows={6} />
          ) : filteredClientRows.length === 0 ? (
            <FinanceEmptyState
              title="No outstanding receivables"
              description={
                hasActiveFilters
                  ? 'No outstanding client balances match your selected filters and as-of date.'
                  : 'All customer accounts are fully settled as of this date.'
              }
              actionLabel={hasActiveFilters ? 'Reset Filters' : undefined}
              onAction={hasActiveFilters ? resetFilters : undefined}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50/80 text-[10px] font-bold text-gray-400 uppercase tracking-wider border-b border-gray-200/80">
                  <tr>
                    <th className="py-3 px-4 w-10"></th>
                    <th className="py-3 px-4 min-w-[200px]">Client Name</th>
                    <th className="py-3 px-3 text-center">Invoices</th>
                    <th className="py-3 px-4 text-right">Current</th>
                    <th className="py-3 px-4 text-right">1–30 Days</th>
                    <th className="py-3 px-4 text-right">31–60 Days</th>
                    <th className="py-3 px-4 text-right">61–90 Days</th>
                    <th className="py-3 px-4 text-right">90+ Days</th>
                    <th className="py-3 px-4 text-right">Total Outstanding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 font-medium text-gray-700">
                  {filteredClientRows.map((clientRow) => {
                    const isExpanded = expandedClients.has(clientRow.clientName);

                    return (
                      <React.Fragment key={clientRow.clientName}>
                        {/* Parent Client Summary Row */}
                        <tr
                          className={`hover:bg-gray-50/80 transition-colors cursor-pointer select-none ${
                            isExpanded ? 'bg-gray-50/40' : ''
                          }`}
                          onClick={() => toggleClientExpand(clientRow.clientName)}
                        >
                          <td className="py-3.5 px-4 text-gray-400 text-center">
                            <span className="material-symbols-outlined text-sm transition-transform duration-200">
                              {isExpanded ? 'expand_more' : 'chevron_right'}
                            </span>
                          </td>

                          {/* Client Name with avatar */}
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <span className="w-7 h-7 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center font-bold text-xs shrink-0 border border-slate-200">
                                {clientRow.clientName.charAt(0)}
                              </span>
                              <span className="font-bold text-gray-900 text-sm">
                                {clientRow.clientName}
                              </span>
                            </div>
                          </td>

                          {/* Outstanding Invoices Count Badge */}
                          <td className="py-3.5 px-3 text-center">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-700 border border-gray-200">
                              {clientRow.invoiceCount} inv
                            </span>
                          </td>

                          {/* Current */}
                          <td className="py-3.5 px-4 text-right font-semibold text-gray-800">
                            {clientRow.current > 0 ? (
                              <span className="text-emerald-700 font-mono">
                                {formatFinanceCurrency(clientRow.current, 'USD')}
                              </span>
                            ) : (
                              <span className="text-gray-300 font-mono">—</span>
                            )}
                          </td>

                          {/* 1-30 Days */}
                          <td className="py-3.5 px-4 text-right font-semibold text-gray-800">
                            {clientRow.d1to30 > 0 ? (
                              <span className="text-sky-700 font-mono">
                                {formatFinanceCurrency(clientRow.d1to30, 'USD')}
                              </span>
                            ) : (
                              <span className="text-gray-300 font-mono">—</span>
                            )}
                          </td>

                          {/* 31-60 Days */}
                          <td className="py-3.5 px-4 text-right font-semibold text-gray-800">
                            {clientRow.d31to60 > 0 ? (
                              <span className="text-indigo-700 font-mono">
                                {formatFinanceCurrency(clientRow.d31to60, 'USD')}
                              </span>
                            ) : (
                              <span className="text-gray-300 font-mono">—</span>
                            )}
                          </td>

                          {/* 61-90 Days */}
                          <td className="py-3.5 px-4 text-right font-semibold text-gray-800">
                            {clientRow.d61to90 > 0 ? (
                              <span className="text-amber-700 font-mono">
                                {formatFinanceCurrency(clientRow.d61to90, 'USD')}
                              </span>
                            ) : (
                              <span className="text-gray-300 font-mono">—</span>
                            )}
                          </td>

                          {/* 90+ Days */}
                          <td className="py-3.5 px-4 text-right font-bold">
                            {clientRow.d90Plus > 0 ? (
                              <span className="text-rose-600 font-mono">
                                {formatFinanceCurrency(clientRow.d90Plus, 'USD')}
                              </span>
                            ) : (
                              <span className="text-gray-300 font-mono">—</span>
                            )}
                          </td>

                          {/* Total Outstanding */}
                          <td className="py-3.5 px-4 text-right font-black text-gray-900 font-mono text-sm">
                            {formatFinanceCurrency(clientRow.totalDue, 'USD')}
                          </td>
                        </tr>

                        {/* Child Expandable Invoices Table */}
                        {isExpanded && (
                          <tr className="bg-slate-50/70 border-y border-gray-200">
                            <td colSpan={9} className="p-4 pl-12">
                              <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                                <div className="px-4 py-2.5 bg-gray-50/70 border-b border-gray-200 flex items-center justify-between text-xs">
                                  <span className="font-bold text-gray-700 uppercase tracking-wider text-[10px]">
                                    Outstanding Invoices for {clientRow.clientName}
                                  </span>
                                  <span className="text-gray-500 text-[11px]">
                                    {clientRow.invoices.length} invoice(s) pending collection
                                  </span>
                                </div>

                                <table className="w-full text-left text-xs">
                                  <thead className="bg-gray-50 text-[10px] font-bold text-gray-400 uppercase tracking-wider border-b border-gray-200">
                                    <tr>
                                      <th className="py-2.5 px-3">Invoice Number</th>
                                      <th className="py-2.5 px-3">Project / PO</th>
                                      <th className="py-2.5 px-3">Issue Date</th>
                                      <th className="py-2.5 px-3">Due Date</th>
                                      <th className="py-2.5 px-3 text-right">Invoice Amount</th>
                                      <th className="py-2.5 px-3 text-right">Received</th>
                                      <th className="py-2.5 px-3 text-right">Balance Due</th>
                                      <th className="py-2.5 px-3 text-center">Days Overdue</th>
                                      <th className="py-2.5 px-3">Bucket</th>
                                      <th className="py-2.5 px-3 text-right">Action</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-gray-100 font-medium text-gray-700">
                                    {clientRow.invoices.map((inv) => {
                                      const isDuePast = inv.daysOverdue > 0 && inv.amountDue > 0;

                                      return (
                                        <tr key={inv.invoiceNumber} className="hover:bg-gray-50/50 transition-colors">
                                          <td className="py-2 px-3 font-mono font-bold text-emerald-700">
                                            <button
                                              type="button"
                                              onClick={() => handleOpenInvoiceDrawer(inv)}
                                              className="hover:underline flex items-center gap-1 text-left"
                                            >
                                              <span className="material-symbols-outlined text-xs">receipt</span>
                                              <span>{inv.invoiceNumber}</span>
                                            </button>
                                          </td>

                                          <td className="py-2 px-3 text-gray-600 text-[11px] truncate max-w-[140px]">
                                            {inv.linkedProject || inv.projectName || inv.linkedPo || '—'}
                                          </td>

                                          <td className="py-2 px-3 text-gray-500 text-[11px]">
                                            {formatDate(inv.issueDate || inv.date)}
                                          </td>

                                          <td className={`py-2 px-3 text-[11px] font-semibold ${isDuePast ? 'text-rose-600' : 'text-gray-700'}`}>
                                            {formatDate(inv.dueDate)}
                                          </td>

                                          <td className="py-2 px-3 text-right text-gray-600 font-mono">
                                            {formatFinanceCurrency(inv.amountNative || inv.amountUsd, inv.currency || 'USD')}
                                          </td>

                                          <td className="py-2 px-3 text-right text-emerald-700 font-mono font-semibold">
                                            {formatFinanceCurrency(inv.receivedUsd, 'USD')}
                                          </td>

                                          <td className="py-2 px-3 text-right font-black text-gray-900 font-mono">
                                            {formatFinanceCurrency(inv.amountDue, 'USD')}
                                          </td>

                                          <td className="py-2 px-3 text-center">
                                            {inv.daysOverdue > 0 ? (
                                              <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                                                {inv.daysOverdue} days
                                              </span>
                                            ) : (
                                              <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                                Current
                                              </span>
                                            )}
                                          </td>

                                          <td className="py-2 px-3">
                                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-gray-100 text-gray-700 border border-gray-200">
                                              {inv.bucket}
                                            </span>
                                          </td>

                                          <td className="py-2 px-3 text-right">
                                            <button
                                              type="button"
                                              onClick={() => handleOpenInvoiceDrawer(inv)}
                                              className="text-[11px] font-bold text-emerald-600 hover:text-emerald-700 hover:underline"
                                            >
                                              View
                                            </button>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>

                {/* Reconciling Table Summary Footer */}
                <tfoot className="bg-gray-50 border-t-2 border-gray-300 font-black text-xs text-gray-900">
                  <tr>
                    <td className="py-3.5 px-4 text-center">Σ</td>
                    <td className="py-3.5 px-4 uppercase tracking-wider text-[11px] font-bold">
                      Reconciled Total ({filteredClientRows.length} Accounts)
                    </td>
                    <td className="py-3.5 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-full bg-gray-200 text-gray-800 text-[10px] font-bold">
                        {summary.overdueCount + (summary.current > 0 ? 1 : 0)} Total
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-emerald-700">
                      {formatFinanceCurrency(summary.current, 'USD')}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-sky-700">
                      {formatFinanceCurrency(summary.d1to30, 'USD')}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-indigo-700">
                      {formatFinanceCurrency(summary.d31to60, 'USD')}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-amber-700">
                      {formatFinanceCurrency(summary.d61to90, 'USD')}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-rose-600">
                      {formatFinanceCurrency(summary.d90Plus, 'USD')}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-sm font-black text-gray-900">
                      {formatFinanceCurrency(summary.totalOutstanding, 'USD')}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Invoice Detail Drawer */}
      <FinanceDetailDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={selectedInvoice?.invoiceNumber || 'Invoice Details'}
        subtitle={`AR Invoice • ${selectedInvoice?.clientName || ''}`}
        status={selectedInvoice?.calculatedStatus || selectedInvoice?.status}
      >
        {selectedInvoice && (
          <div className="space-y-6">
            {/* Financial Summary */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Total Billed</span>
                <span className="text-base font-black text-gray-900 mt-0.5 block font-mono">
                  {formatFinanceCurrency(selectedInvoice.calculatedTotalUsd || selectedInvoice.amountUsd, 'USD')}
                </span>
              </div>
              <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-100">
                <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block">Received</span>
                <span className="text-base font-black text-emerald-700 mt-0.5 block font-mono">
                  {formatFinanceCurrency(selectedInvoice.calculatedReceivedUsd || selectedInvoice.receivedUsd, 'USD')}
                </span>
              </div>
              <div className="p-3 bg-rose-50/60 rounded-xl border border-rose-100">
                <span className="text-[10px] font-bold text-rose-800 uppercase tracking-wider block">Balance Due</span>
                <span className="text-base font-black text-rose-700 mt-0.5 block font-mono">
                  {formatFinanceCurrency(selectedInvoice.amountDue ?? selectedInvoice.calculatedBalanceUsd, 'USD')}
                </span>
              </div>
            </div>

            {/* Ageing & Terms */}
            <div className="border border-gray-100 rounded-xl p-4 bg-white shadow-sm space-y-3">
              <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                <span className="material-symbols-outlined text-sm text-amber-600">schedule</span>
                Ageing & Credit Status
              </h4>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-gray-400 block text-[10px] uppercase font-bold">Issue Date</span>
                  <span className="font-semibold text-gray-800">{formatDate(selectedInvoice.issueDate || selectedInvoice.date)}</span>
                </div>
                <div>
                  <span className="text-gray-400 block text-[10px] uppercase font-bold">Due Date</span>
                  <span className={`font-semibold ${selectedInvoice.daysOverdue > 0 ? 'text-rose-600' : 'text-gray-800'}`}>
                    {formatDate(selectedInvoice.dueDate)}
                  </span>
                </div>
                <div>
                  <span className="text-gray-400 block text-[10px] uppercase font-bold">Days Overdue</span>
                  <span className="font-bold text-rose-600">{selectedInvoice.daysOverdue || 0} days</span>
                </div>
                <div>
                  <span className="text-gray-400 block text-[10px] uppercase font-bold">Ageing Bracket</span>
                  <span className="font-bold text-gray-800">{selectedInvoice.bucket || 'Current'}</span>
                </div>
              </div>
            </div>

            {/* Client Profile */}
            <div className="border border-gray-100 rounded-xl p-4 bg-white shadow-sm space-y-3">
              <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                <span className="material-symbols-outlined text-sm text-blue-600">domain</span>
                Customer Counterparty
              </h4>
              <div className="text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-gray-500">Client:</span>
                  <span className="font-bold text-gray-900">{selectedInvoice.clientName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Linked Contract / PO:</span>
                  <span className="font-mono text-gray-800">{selectedInvoice.linkedPo || '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Project:</span>
                  <span className="text-gray-800">{selectedInvoice.linkedProject || selectedInvoice.projectName || '—'}</span>
                </div>
              </div>
            </div>

            {/* Audit History */}
            <div className="border border-gray-100 rounded-xl p-4 bg-white shadow-sm space-y-3">
              <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                <span className="material-symbols-outlined text-sm text-gray-500">history</span>
                Audit Trail
              </h4>
              {loadingAudit ? (
                <div className="space-y-2">
                  <Skeleton className="h-10 w-full rounded-lg" />
                  <Skeleton className="h-10 w-full rounded-lg" />
                </div>
              ) : auditLogs.length > 0 ? (
                <div className="space-y-2 text-xs">
                  {auditLogs.map((log) => (
                    <div key={log.id} className="p-2.5 rounded-lg bg-gray-50 border border-gray-100">
                      <div className="flex justify-between font-semibold text-gray-800">
                        <span>{log.action}</span>
                        <span className="text-[10px] text-gray-400 font-normal">{formatDate(log.createdAt)}</span>
                      </div>
                      <p className="text-[11px] text-gray-500 mt-0.5">by {log.userName || 'System'}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-gray-400 italic">No audit records found for this invoice.</p>
              )}
            </div>
          </div>
        )}
      </FinanceDetailDrawer>

      {/* Collection Follow-Up Modal */}
      <CollectionFollowUpModal
        isOpen={followUpModalOpen}
        onClose={() => setFollowUpModalOpen(false)}
        ageingItems={ageingReport.items}
        masterDirectory={masterDirectory}
      />
    </div>
  );
}
