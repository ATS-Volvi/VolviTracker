import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  fetchFinanceData,
  subscribeFinanceData,
  apiRecordClientPayment,
  apiUpdatePaymentReceived,
  apiVoidPaymentReceived,
  apiGetAuditLogs
} from '../../services/financeApi';
import {
  calcReceiptsMetrics,
  getExchangeRate
} from './financeCalcs';
import { exportPaymentsReceivedToSpreadsheet } from './financeExports';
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
import RecordReceiptModal from './modals/RecordReceiptModal';
import { SampleReceiptModal } from './modals/SampleReceiptModal';
import { VoidEntityModal } from './modals/VoidEntityModal';

const formatDate = (dateStr) => {
  if (!dateStr) return '—';
  if (/^\d{1,2}\s+[A-Za-z]{3}\s+\d{4}$/.test(dateStr)) return dateStr;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const day = d.getDate();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${day} ${months[d.getMonth()]} ${d.getFullYear()}`;
};

export default function ReceiptsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [data, setData] = useState({
    paymentsReceived: [],
    invoices: [],
    cashAccounts: [],
    cashTransactions: [],
    masterDirectory: [],
    exchangeRates: { USD: 1.0, INR: 83.2, AED: 3.67, SAR: 3.75 }
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Status Tab selection (Zoho Books style)
  const [selectedStatusTab, setSelectedStatusTab] = useState('ALL');

  // Filters
  const [search, setSearch] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState('ALL');
  const [clientFilter, setClientFilter] = useState('ALL');
  const [modeFilter, setModeFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Table Sorting & Pagination
  const [sortField, setSortField] = useState('date');
  const [sortDirection, setSortDirection] = useState('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedRowIds, setSelectedRowIds] = useState([]);

  // Modals state
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [receiptToEdit, setReceiptToEdit] = useState(null);
  const [sampleReceiptOpen, setSampleReceiptOpen] = useState(false);
  const [selectedReceiptForSample, setSelectedReceiptForSample] = useState(null);
  const [voidModalOpen, setVoidModalOpen] = useState(false);
  const [receiptToVoid, setReceiptToVoid] = useState(null);

  // Detail Drawer state & Audit Trail
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loadingAudit, setLoadingAudit] = useState(false);

  // Load finance suite data
  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetchFinanceData();
      if (res) setData(res);
    } catch (err) {
      console.error('Failed to load receipts data:', err);
      setError(err.message || 'Failed to load receipts data.');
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

  const rawReceipts = useMemo(() => data.paymentsReceived || [], [data.paymentsReceived]);
  const invoices = useMemo(() => data.invoices || [], [data.invoices]);
  const cashAccounts = useMemo(() => data.cashAccounts || [], [data.cashAccounts]);
  const cashTransactions = useMemo(() => data.cashTransactions || [], [data.cashTransactions]);
  const masterDirectory = useMemo(() => data.masterDirectory || [], [data.masterDirectory]);
  const exchangeRates = useMemo(() => data.exchangeRates || {}, [data.exchangeRates]);

  // Enriched receipts with calculated native and USD values and normalized status
  const enrichedReceipts = useMemo(() => {
    return rawReceipts.map((r) => {
      const isVoid = r.status === 'Void' || Boolean(r.isVoid);
      const amtNative = Number(r.amountNative !== undefined && r.amountNative !== null ? r.amountNative : (r.amountUsd || 0));
      const curr = r.currency || 'USD';
      const exRate = Number(r.exchangeRate || getExchangeRate(curr, exchangeRates) || 1.0);
      const amtUsd = Number(r.amountUsd !== undefined && r.amountUsd !== null && r.amountUsd > 0 ? r.amountUsd : (amtNative / exRate));

      const allocs = Array.isArray(r.allocations) ? r.allocations : [];
      let totalAllocNative = r.allocatedAmountNative !== undefined && r.allocatedAmountNative !== null
        ? Number(r.allocatedAmountNative)
        : (allocs.reduce((sum, a) => sum + Number(a.allocatedAmountNative || a.amountNative || 0), 0));

      if (totalAllocNative === 0 && allocs.length === 0 && r.invoiceNumber) {
        totalAllocNative = amtNative;
      }

      const totalAllocUsd = r.allocatedAmountUsd !== undefined && r.allocatedAmountUsd !== null
        ? Number(r.allocatedAmountUsd)
        : (allocs.reduce((sum, a) => sum + Number(a.allocatedAmountUsd || a.amountUsd || 0), 0));

      const unallocNative = r.unallocatedAmountNative !== undefined && r.unallocatedAmountNative !== null
        ? Number(r.unallocatedAmountNative)
        : Math.max(0, amtNative - totalAllocNative);

      const unallocUsd = r.unallocatedAmountUsd !== undefined && r.unallocatedAmountUsd !== null
        ? Number(r.unallocatedAmountUsd)
        : Math.max(0, amtUsd - (totalAllocUsd || (totalAllocNative / exRate)));

      let status = 'Allocated';
      if (isVoid) {
        status = 'Void';
      } else if (unallocNative > 0.01 && totalAllocNative > 0.01) {
        status = 'Partially Allocated';
      } else if (unallocNative > 0.01 && totalAllocNative <= 0.01) {
        status = 'Unallocated';
      } else {
        status = 'Allocated';
      }

      // Display invoice numbers string
      const invoiceNumbersStr = allocs.length > 0
        ? allocs.map(a => a.invoiceNumber).filter(Boolean).join(', ')
        : (r.invoiceNumber || 'Unallocated');

      return {
        ...r,
        receiptNumber: r.receiptNumber || r.id,
        amountNative: amtNative,
        amountUsd: amtUsd,
        allocatedAmountNative: totalAllocNative,
        allocatedAmountUsd: totalAllocUsd,
        unallocatedAmountNative: unallocNative,
        unallocatedAmountUsd: unallocUsd,
        invoiceNumbersStr,
        allocations: allocs,
        status,
        isVoid
      };
    });
  }, [rawReceipts, exchangeRates]);

  // Filter options
  const clientOptions = useMemo(() => {
    const set = new Set();
    enrichedReceipts.forEach((r) => r.clientName && set.add(r.clientName));
    masterDirectory.filter(d => d.category === 'Client').forEach(c => c.name && set.add(c.name));
    return Array.from(set).sort();
  }, [enrichedReceipts, masterDirectory]);

  const modeOptions = useMemo(() => {
    const set = new Set();
    enrichedReceipts.forEach((r) => r.mode && set.add(r.mode));
    return Array.from(set).sort();
  }, [enrichedReceipts]);

  // Status Tab Counts (Zoho Books pattern)
  const statusCounts = useMemo(() => {
    const counts = {
      ALL: 0,
      Allocated: 0,
      'Partially Allocated': 0,
      Unallocated: 0,
      Void: 0
    };

    enrichedReceipts.forEach((rcpt) => {
      counts.ALL++;
      const st = rcpt.status;
      if (counts[st] !== undefined) {
        counts[st]++;
      }
    });

    return counts;
  }, [enrichedReceipts]);

  // TOP 5 KPI CARDS
  // 1. Total Received This Month
  // 2. Total Received Today
  // 3. Unallocated Receipts
  // 4. Partial Receipts
  // 5. Number of Transactions
  const kpiMetrics = useMemo(() => {
    const metrics = calcReceiptsMetrics(enrichedReceipts, new Date(), exchangeRates);

    return [
      {
        id: 'total-received-month',
        label: 'RECEIVED THIS MONTH',
        value: metrics.totalReceivedThisMonth,
        icon: 'calendar_month',
        iconColor: 'text-emerald-500',
        subtext: 'Current month collections',
        subtextColor: 'text-emerald-600'
      },
      {
        id: 'total-received-today',
        label: 'RECEIVED TODAY',
        value: metrics.totalReceivedToday,
        icon: 'today',
        iconColor: 'text-blue-500',
        subtext: 'Settled today via Fedwire / Wire',
        subtextColor: 'text-blue-600'
      },
      {
        id: 'unallocated-receipts',
        label: 'UNALLOCATED RECEIPTS',
        value: metrics.unallocatedAmount,
        icon: 'account_balance_wallet',
        iconColor: 'text-amber-500',
        badge: metrics.unallocatedCount > 0 ? `${metrics.unallocatedCount} unallocated` : undefined,
        subtext: metrics.unallocatedCount > 0 ? 'Pending invoice allocation' : 'All receipts reconciled',
        subtextColor: metrics.unallocatedCount > 0 ? 'text-amber-600' : 'text-emerald-600'
      },
      {
        id: 'partial-receipts',
        label: 'PARTIAL RECEIPTS',
        value: metrics.partialReceiptsCount,
        formatCurrency: false,
        icon: 'hourglass_top',
        iconColor: 'text-indigo-500',
        badge: metrics.partialUnallocatedAmount > 0 ? `$${Math.round(metrics.partialUnallocatedAmount).toLocaleString()} held` : undefined,
        subtext: metrics.partialReceiptsCount > 0 ? 'Split across open invoices' : 'No partial split',
        subtextColor: 'text-indigo-600'
      },
      {
        id: 'transactions-count',
        label: 'NUMBER OF TRANSACTIONS',
        value: metrics.totalTransactionsCount,
        formatCurrency: false,
        icon: 'receipt_long',
        iconColor: 'text-gray-600',
        subtext: `${statusCounts.Allocated} fully matched`,
        subtextColor: 'text-gray-500'
      }
    ];
  }, [enrichedReceipts, exchangeRates, statusCounts]);

  // Filter pipeline
  const filteredReceipts = useMemo(() => {
    return enrichedReceipts.filter((rcpt) => {
      // Status tab filter
      if (selectedStatusTab !== 'ALL') {
        if (rcpt.status !== selectedStatusTab) return false;
      }

      // Currency filter
      if (currencyFilter !== 'ALL' && (rcpt.currency || 'USD') !== currencyFilter) {
        return false;
      }

      // Client filter
      if (clientFilter !== 'ALL' && rcpt.clientName !== clientFilter) {
        return false;
      }

      // Payment Method filter
      if (modeFilter !== 'ALL' && rcpt.mode !== modeFilter) {
        return false;
      }

      // Date range filter
      if (fromDate && rcpt.date && rcpt.date < fromDate) {
        return false;
      }
      if (toDate && rcpt.date && rcpt.date > toDate) {
        return false;
      }

      // Search
      if (search.trim()) {
        const query = search.trim().toLowerCase();
        const matchNum = (rcpt.receiptNumber || rcpt.id || '').toLowerCase().includes(query);
        const matchClient = (rcpt.clientName || '').toLowerCase().includes(query);
        const matchRef = (rcpt.reference || '').toLowerCase().includes(query);
        const matchInv = (rcpt.invoiceNumbersStr || '').toLowerCase().includes(query);
        if (!matchNum && !matchClient && !matchRef && !matchInv) return false;
      }

      return true;
    });
  }, [enrichedReceipts, selectedStatusTab, currencyFilter, clientFilter, modeFilter, fromDate, toDate, search]);

  // Sorted receipts
  const sortedReceipts = useMemo(() => {
    const list = [...filteredReceipts];
    list.sort((a, b) => {
      let aVal = a[sortField];
      let bVal = b[sortField];

      if (sortField === 'amountNative' || sortField === 'allocatedAmountNative' || sortField === 'unallocatedAmountNative') {
        aVal = Number(aVal || 0);
        bVal = Number(bVal || 0);
      } else if (sortField === 'date') {
        aVal = aVal ? new Date(aVal).getTime() : 0;
        bVal = bVal ? new Date(bVal).getTime() : 0;
      } else {
        aVal = String(aVal || '').toLowerCase();
        bVal = String(bVal || '').toLowerCase();
      }

      if (aVal < bVal) return sortDirection === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });
    return list;
  }, [filteredReceipts, sortField, sortDirection]);

  // Paginated receipts
  const totalPages = Math.max(1, Math.ceil(sortedReceipts.length / pageSize));
  const paginatedReceipts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedReceipts.slice(start, start + pageSize);
  }, [sortedReceipts, currentPage, pageSize]);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
    setCurrentPage(1);
  };

  const clearFilters = () => {
    setSearch('');
    setCurrencyFilter('ALL');
    setClientFilter('ALL');
    setModeFilter('ALL');
    setFromDate('');
    setToDate('');
    setSelectedStatusTab('ALL');
    setCurrentPage(1);
  };

  const hasActiveFilters = Boolean(
    search ||
    currencyFilter !== 'ALL' ||
    clientFilter !== 'ALL' ||
    modeFilter !== 'ALL' ||
    fromDate ||
    toDate ||
    selectedStatusTab !== 'ALL'
  );

  // Selection handlers
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedRowIds(paginatedReceipts.map(r => r.id));
    } else {
      setSelectedRowIds([]);
    }
  };

  const handleSelectRow = (id) => {
    setSelectedRowIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  // Open Drawer & load audit log
  const handleOpenDrawer = async (rcpt) => {
    setSelectedReceipt(rcpt);
    setDrawerOpen(true);
    setLoadingAudit(true);
    try {
      const logs = await apiGetAuditLogs({ entityId: rcpt.id });
      setAuditLogs(logs || []);
    } catch {
      setAuditLogs([]);
    } finally {
      setLoadingAudit(false);
    }
  };

  // Drawer client details lookup
  const drawerClientProfile = useMemo(() => {
    if (!selectedReceipt?.clientName) return null;
    return masterDirectory.find(
      (d) => d.category === 'Client' && d.name.toLowerCase() === selectedReceipt.clientName.toLowerCase()
    );
  }, [selectedReceipt, masterDirectory]);

  // Drawer linked cashbook transaction lookup
  const drawerLinkedCashTxn = useMemo(() => {
    if (!selectedReceipt?.id) return null;
    return cashTransactions.find(
      t => t.linkedPaymentId === selectedReceipt.id || (t.reference && t.reference === selectedReceipt.reference && t.type === 'Inflow')
    );
  }, [selectedReceipt, cashTransactions]);

  // Drawer linked cash account lookup
  const drawerLinkedAccount = useMemo(() => {
    const accId = selectedReceipt?.accountId || drawerLinkedCashTxn?.accountId;
    if (!accId) return null;
    return cashAccounts.find(a => a.id === accId);
  }, [selectedReceipt, drawerLinkedCashTxn, cashAccounts]);

  // Action Handlers
  const handleRecordNewReceipt = () => {
    setReceiptToEdit(null);
    setRecordModalOpen(true);
  };

  const handleEditReceipt = (rcpt) => {
    setReceiptToEdit(rcpt);
    setRecordModalOpen(true);
  };

  const handleAllocateReceipt = (rcpt) => {
    setReceiptToEdit(rcpt);
    setRecordModalOpen(true);
  };

  const handleSaveReceipt = async (payload) => {
    try {
      if (receiptToEdit?.id) {
        await apiUpdatePaymentReceived(receiptToEdit.id, payload);
        addToast('Receipt updated successfully.', 'success');
      } else {
        await apiRecordClientPayment(payload);
        addToast('Payment receipt recorded and allocated successfully.', 'success');
      }
      setRecordModalOpen(false);
      setReceiptToEdit(null);
      await loadData();
    } catch (err) {
      addToast(err.message || 'Failed to save receipt.', 'error');
      throw err;
    }
  };

  const handlePromptVoid = (rcpt) => {
    setReceiptToVoid(rcpt);
    setVoidModalOpen(true);
  };

  const handleConfirmVoid = async (reason) => {
    if (!receiptToVoid) return;
    try {
      await apiVoidPaymentReceived(receiptToVoid.id, reason);
      addToast(`Receipt ${receiptToVoid.receiptNumber || receiptToVoid.id} voided successfully.`, 'success');
      setVoidModalOpen(false);
      setReceiptToVoid(null);
      if (selectedReceipt?.id === receiptToVoid.id) {
        setDrawerOpen(false);
      }
      await loadData();
    } catch (err) {
      addToast(err.message || 'Failed to void receipt.', 'error');
    }
  };

  const handlePreviewPdf = (rcpt) => {
    setSelectedReceiptForSample(rcpt);
    setSampleReceiptOpen(true);
  };

  // Exports
  const handleExport = (format) => {
    try {
      exportPaymentsReceivedToSpreadsheet(sortedReceipts, format);
      addToast(`Exported ${sortedReceipts.length} receipts to ${format.toUpperCase()}.`, 'success');
    } catch (err) {
      addToast(`Failed to export: ${err.message}`, 'error');
    }
  };

  if (error) {
    return <FinanceErrorBanner message={error} onRetry={loadData} />;
  }

  return (
    <div className="min-h-screen bg-[#FBFBFC] text-gray-800 font-sans pb-16">
      {/* Page Header */}
      <div className="bg-white border-b border-gray-200/80 px-6 py-5">
        <FinancePageHeader
          title="Receipts"
          description="Track, allocate and reconcile payments received from clients."
          breadcrumbs={[
            { label: 'Finance', href: '/finance' },
            { label: 'Accounts Receivable', href: '/finance/client-invoices' },
            { label: 'Receipts', active: true }
          ]}
          primaryAction={{
            label: '+ Record Receipt',
            onClick: handleRecordNewReceipt
          }}
          exportActions={[
            { label: 'Export Excel (.xlsx)', onClick: () => handleExport('xlsx') },
            { label: 'Export CSV (.csv)', onClick: () => handleExport('csv') }
          ]}
        />
      </div>

      <div className="max-w-[1600px] mx-auto px-6 pt-6 space-y-6">
        {/* Top 5 KPI Cards */}
        {loading ? (
          <KpiCardsSkeleton count={5} columns="grid-cols-1 sm:grid-cols-2 lg:grid-cols-5" />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {kpiMetrics.map((kpi) => (
              <div
                key={kpi.id}
                className="bg-white rounded-2xl p-4 border border-gray-200/70 shadow-[0_1px_3px_rgba(0,0,0,0.02)] flex flex-col justify-between"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                    {kpi.label}
                  </span>
                  <span className={`material-symbols-outlined text-xl ${kpi.iconColor}`}>
                    {kpi.icon}
                  </span>
                </div>
                <div className="mt-3">
                  <div className="flex items-baseline gap-2">
                    <span className="text-xl font-black text-gray-900 tracking-tight">
                      {kpi.formatCurrency === false
                        ? kpi.value
                        : formatFinanceCurrency(kpi.value, 'USD')}
                    </span>
                    {kpi.badge && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200/70">
                        {kpi.badge}
                      </span>
                    )}
                  </div>
                  {kpi.subtext && (
                    <p className={`text-[11px] mt-1 font-medium ${kpi.subtextColor || 'text-gray-500'}`}>
                      {kpi.subtext}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Zoho Books-style Status Filter Tabs */}
        <div className="flex items-center gap-1 border-b border-gray-200/80 overflow-x-auto pb-px">
          {[
            { id: 'ALL', label: 'All Receipts', count: statusCounts.ALL },
            { id: 'Allocated', label: 'Allocated', count: statusCounts.Allocated },
            { id: 'Partially Allocated', label: 'Partially Allocated', count: statusCounts['Partially Allocated'] },
            { id: 'Unallocated', label: 'Unallocated', count: statusCounts.Unallocated },
            { id: 'Void', label: 'Void', count: statusCounts.Void }
          ].map((tab) => {
            const isActive = selectedStatusTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setSelectedStatusTab(tab.id);
                  setCurrentPage(1);
                }}
                className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-t-xl transition-all whitespace-nowrap border-b-2 ${
                  isActive
                    ? 'border-emerald-600 text-emerald-700 bg-white font-bold shadow-sm'
                    : 'border-transparent text-gray-500 hover:text-gray-800 hover:bg-gray-100/50'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                    isActive
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Filter Bar */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200/70 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            {/* Search Input */}
            <div className="md:col-span-4 relative">
              <span className="material-symbols-outlined absolute left-3 top-2.5 text-gray-400 text-sm">
                search
              </span>
              <input
                type="text"
                placeholder="Search receipt #, reference, client, invoice..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full pl-9 pr-4 py-2 text-xs border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
              />
            </div>

            {/* Client Filter */}
            <div className="md:col-span-3">
              <select
                value={clientFilter}
                onChange={(e) => {
                  setClientFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all font-medium text-gray-700"
              >
                <option value="ALL">All Clients</option>
                {clientOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {/* Payment Method Filter */}
            <div className="md:col-span-3">
              <select
                value={modeFilter}
                onChange={(e) => {
                  setModeFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all font-medium text-gray-700"
              >
                <option value="ALL">All Payment Methods</option>
                {modeOptions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            {/* Currency Filter */}
            <div className="md:col-span-2">
              <select
                value={currencyFilter}
                onChange={(e) => {
                  setCurrencyFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all font-bold text-gray-700"
              >
                <option value="ALL">Currency: ALL</option>
                <option value="USD">USD ($)</option>
                <option value="INR">INR (₹)</option>
                <option value="AED">AED</option>
                <option value="SAR">SAR</option>
              </select>
            </div>
          </div>

          {/* Date Range & Clear Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-gray-100">
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
                Date Range:
              </span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="px-2.5 py-1 text-xs border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
              <span className="text-gray-400">to</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="px-2.5 py-1 text-xs border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs text-rose-600 hover:text-rose-700 font-semibold flex items-center gap-1 transition-colors"
              >
                <span className="material-symbols-outlined text-sm">restart_alt</span>
                Reset Filters
              </button>
            )}
          </div>
        </div>

        {/* Receipts Data Table */}
        <div className="bg-white rounded-2xl border border-gray-200/70 shadow-[0_1px_3px_rgba(0,0,0,0.02)] overflow-hidden">
          {loading ? (
            <TableSkeleton columns={11} rows={6} />
          ) : paginatedReceipts.length === 0 ? (
            <FinanceEmptyState
              title="No payment receipts found"
              description={
                hasActiveFilters
                  ? 'No receipts matched your search and filter criteria. Try resetting filters.'
                  : 'No client receipts recorded yet. Click below to record your first client collection.'
              }
              actionLabel={hasActiveFilters ? 'Clear Filters' : '+ Record Receipt'}
              onAction={hasActiveFilters ? clearFilters : handleRecordNewReceipt}
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50/70 text-[10px] font-bold text-gray-400 uppercase tracking-wider border-b border-gray-200/80">
                    <tr>
                      <th className="py-3 px-4 w-10">
                        <input
                          type="checkbox"
                          onChange={handleSelectAll}
                          checked={
                            paginatedReceipts.length > 0 &&
                            paginatedReceipts.every((r) => selectedRowIds.includes(r.id))
                          }
                          className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                        />
                      </th>
                      <th
                        onClick={() => handleSort('receiptNumber')}
                        className="py-3 px-4 cursor-pointer hover:text-gray-700 transition-colors"
                      >
                        <div className="flex items-center gap-1">
                          <span>Receipt Number</span>
                          {sortField === 'receiptNumber' && (
                            <span className="material-symbols-outlined text-xs">
                              {sortDirection === 'asc' ? 'arrow_upward' : 'arrow_downward'}
                            </span>
                          )}
                        </div>
                      </th>
                      <th
                        onClick={() => handleSort('date')}
                        className="py-3 px-4 cursor-pointer hover:text-gray-700 transition-colors"
                      >
                        <div className="flex items-center gap-1">
                          <span>Payment Date</span>
                          {sortField === 'date' && (
                            <span className="material-symbols-outlined text-xs">
                              {sortDirection === 'asc' ? 'arrow_upward' : 'arrow_downward'}
                            </span>
                          )}
                        </div>
                      </th>
                      <th
                        onClick={() => handleSort('clientName')}
                        className="py-3 px-4 cursor-pointer hover:text-gray-700 transition-colors"
                      >
                        <div className="flex items-center gap-1">
                          <span>Client</span>
                          {sortField === 'clientName' && (
                            <span className="material-symbols-outlined text-xs">
                              {sortDirection === 'asc' ? 'arrow_upward' : 'arrow_downward'}
                            </span>
                          )}
                        </div>
                      </th>
                      <th className="py-3 px-4">Invoice Number(s)</th>
                      <th className="py-3 px-4">Payment Reference</th>
                      <th className="py-3 px-4">Payment Method</th>
                      <th className="py-3 px-4">Currency</th>
                      <th
                        onClick={() => handleSort('amountNative')}
                        className="py-3 px-4 text-right cursor-pointer hover:text-gray-700 transition-colors"
                      >
                        <div className="flex items-center justify-end gap-1">
                          <span>Amount Received</span>
                          {sortField === 'amountNative' && (
                            <span className="material-symbols-outlined text-xs">
                              {sortDirection === 'asc' ? 'arrow_upward' : 'arrow_downward'}
                            </span>
                          )}
                        </div>
                      </th>
                      <th
                        onClick={() => handleSort('allocatedAmountNative')}
                        className="py-3 px-4 text-right cursor-pointer hover:text-gray-700 transition-colors"
                      >
                        <div className="flex items-center justify-end gap-1">
                          <span>Allocated</span>
                          {sortField === 'allocatedAmountNative' && (
                            <span className="material-symbols-outlined text-xs">
                              {sortDirection === 'asc' ? 'arrow_upward' : 'arrow_downward'}
                            </span>
                          )}
                        </div>
                      </th>
                      <th
                        onClick={() => handleSort('unallocatedAmountNative')}
                        className="py-3 px-4 text-right cursor-pointer hover:text-gray-700 transition-colors"
                      >
                        <div className="flex items-center justify-end gap-1">
                          <span>Unallocated</span>
                          {sortField === 'unallocatedAmountNative' && (
                            <span className="material-symbols-outlined text-xs">
                              {sortDirection === 'asc' ? 'arrow_upward' : 'arrow_downward'}
                            </span>
                          )}
                        </div>
                      </th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 font-medium text-gray-700">
                    {paginatedReceipts.map((rcpt) => {
                      const isSelected = selectedRowIds.includes(rcpt.id);

                      return (
                        <tr
                          key={rcpt.id}
                          className={`hover:bg-gray-50/70 transition-colors group ${
                            isSelected ? 'bg-emerald-50/30' : ''
                          }`}
                        >
                          <td className="py-3 px-4">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleSelectRow(rcpt.id)}
                              className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                            />
                          </td>

                          {/* Receipt Number */}
                          <td className="py-3 px-4">
                            <button
                              onClick={() => handleOpenDrawer(rcpt)}
                              className="font-mono font-bold text-gray-900 hover:text-emerald-700 flex items-center gap-1.5 transition-colors"
                            >
                              <span className="material-symbols-outlined text-xs text-emerald-600">
                                receipt
                              </span>
                              <span>{rcpt.receiptNumber || rcpt.id}</span>
                            </button>
                          </td>

                          {/* Payment Date */}
                          <td className="py-3 px-4 text-gray-600 text-[11px] whitespace-nowrap">
                            {formatDate(rcpt.date)}
                          </td>

                          {/* Client */}
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center font-bold text-[10px] shrink-0 border border-slate-200">
                                {(rcpt.clientName || 'C').charAt(0)}
                              </span>
                              <span className="font-semibold text-gray-900 truncate max-w-[160px]">
                                {rcpt.clientName || 'Unknown Client'}
                              </span>
                            </div>
                          </td>

                          {/* Invoice Number(s) */}
                          <td className="py-3 px-4">
                            {rcpt.allocations?.length > 0 ? (
                              <div className="flex flex-wrap gap-1 max-w-[200px]">
                                {rcpt.allocations.slice(0, 2).map((alloc) => (
                                  <Link
                                    key={alloc.invoiceNumber}
                                    to={`/finance/client-invoices?search=${encodeURIComponent(alloc.invoiceNumber)}`}
                                    className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-gray-100 hover:bg-emerald-50 text-gray-700 hover:text-emerald-700 border border-gray-200 transition-colors"
                                  >
                                    {alloc.invoiceNumber}
                                  </Link>
                                ))}
                                {rcpt.allocations.length > 2 && (
                                  <span className="text-[10px] text-gray-500 font-semibold">
                                    +{rcpt.allocations.length - 2} more
                                  </span>
                                )}
                              </div>
                            ) : rcpt.invoiceNumber ? (
                              <Link
                                to={`/finance/client-invoices?search=${encodeURIComponent(rcpt.invoiceNumber)}`}
                                className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-gray-100 hover:bg-emerald-50 text-gray-700 hover:text-emerald-700 border border-gray-200 transition-colors"
                              >
                                {rcpt.invoiceNumber}
                              </Link>
                            ) : (
                              <span className="text-[11px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200/60 font-semibold">
                                Unallocated
                              </span>
                            )}
                          </td>

                          {/* Payment Reference */}
                          <td className="py-3 px-4 font-mono text-gray-600 text-[11px]">
                            {rcpt.reference || '—'}
                          </td>

                          {/* Payment Method */}
                          <td className="py-3 px-4 text-gray-600 text-[11px] whitespace-nowrap">
                            {rcpt.mode || 'Bank Wire'}
                          </td>

                          {/* Currency */}
                          <td className="py-3 px-4 font-bold text-gray-500 text-[11px]">
                            {rcpt.currency || 'USD'}
                          </td>

                          {/* Amount Received */}
                          <td className="py-3 px-4 text-right font-black text-gray-900">
                            {formatFinanceCurrency(rcpt.amountNative, rcpt.currency || 'USD')}
                          </td>

                          {/* Allocated Amount */}
                          <td className="py-3 px-4 text-right font-semibold text-emerald-700">
                            {formatFinanceCurrency(rcpt.allocatedAmountNative, rcpt.currency || 'USD')}
                          </td>

                          {/* Unallocated Amount */}
                          <td className="py-3 px-4 text-right font-bold">
                            {rcpt.unallocatedAmountNative > 0.01 ? (
                              <span className="text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                                {formatFinanceCurrency(rcpt.unallocatedAmountNative, rcpt.currency || 'USD')}
                              </span>
                            ) : (
                              <span className="text-gray-400 font-normal">$0.00</span>
                            )}
                          </td>

                          {/* Status */}
                          <td className="py-3 px-4">
                            <FinanceStatusBadge status={rcpt.status} size="sm" />
                          </td>

                          {/* Actions */}
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1 opacity-90 group-hover:opacity-100">
                              <button
                                onClick={() => handleOpenDrawer(rcpt)}
                                title="View Details"
                                className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
                              >
                                <span className="material-symbols-outlined text-sm">visibility</span>
                              </button>

                              {/* Allocate button if unallocated funds exist */}
                              {rcpt.unallocatedAmountNative > 0.01 && !rcpt.isVoid && (
                                <button
                                  onClick={() => handleAllocateReceipt(rcpt)}
                                  title="Allocate to Invoice"
                                  className="w-7 h-7 rounded-lg flex items-center justify-center text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 transition-colors"
                                >
                                  <span className="material-symbols-outlined text-sm">call_split</span>
                                </button>
                              )}

                              <button
                                onClick={() => handlePreviewPdf(rcpt)}
                                title="Print / PDF Voucher"
                                className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
                              >
                                <span className="material-symbols-outlined text-sm">print</span>
                              </button>

                              {!rcpt.isVoid && (
                                <>
                                  <button
                                    onClick={() => handleEditReceipt(rcpt)}
                                    title="Edit Receipt"
                                    className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
                                  >
                                    <span className="material-symbols-outlined text-sm">edit</span>
                                  </button>
                                  <button
                                    onClick={() => handlePromptVoid(rcpt)}
                                    title="Void Receipt"
                                    className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                                  >
                                    <span className="material-symbols-outlined text-sm">block</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Table Footer: Pagination */}
              <div className="px-6 py-4 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-500 bg-gray-50/40">
                <div className="flex items-center gap-3">
                  <span>
                    Showing {(currentPage - 1) * pageSize + 1} to{' '}
                    {Math.min(currentPage * pageSize, sortedReceipts.length)} of {sortedReceipts.length} receipts
                  </span>
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setCurrentPage(1);
                    }}
                    className="px-2 py-1 text-xs border border-gray-200 rounded-lg bg-white focus:outline-none"
                  >
                    <option value={10}>10 per page</option>
                    <option value={25}>25 per page</option>
                    <option value={50}>50 per page</option>
                  </select>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="w-8 h-8 rounded-lg border border-gray-200 flex items-center justify-center text-gray-600 hover:bg-gray-100 disabled:opacity-30 disabled:hover:bg-transparent"
                  >
                    <span className="material-symbols-outlined text-sm">chevron_left</span>
                  </button>
                  <span className="px-3 py-1 font-semibold text-gray-700">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="w-8 h-8 rounded-lg border border-gray-200 flex items-center justify-center text-gray-600 hover:bg-gray-100 disabled:opacity-30 disabled:hover:bg-transparent"
                  >
                    <span className="material-symbols-outlined text-sm">chevron_right</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Slide-over Receipt Detail Drawer */}
      <FinanceDetailDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={selectedReceipt?.receiptNumber || selectedReceipt?.id || 'Receipt Details'}
        subtitle={`Client payment voucher • ${selectedReceipt?.clientName || ''}`}
        status={selectedReceipt?.status}
        actions={
          selectedReceipt && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handlePreviewPdf(selectedReceipt)}
                className="px-3 py-1.5 text-xs font-semibold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 rounded-xl transition-colors flex items-center gap-1 shadow-sm"
              >
                <span className="material-symbols-outlined text-xs">print</span>
                PDF Voucher
              </button>
              {selectedReceipt.unallocatedAmountNative > 0.01 && !selectedReceipt.isVoid && (
                <button
                  type="button"
                  onClick={() => {
                    handleAllocateReceipt(selectedReceipt);
                  }}
                  className="px-3 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors flex items-center gap-1 shadow-sm"
                >
                  <span className="material-symbols-outlined text-xs">call_split</span>
                  Allocate
                </button>
              )}
            </div>
          )
        }
      >
        {selectedReceipt && (
          <div className="space-y-6">
            {/* KPI Summary Tiles */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                  Amount Received
                </span>
                <span className="text-base font-black text-gray-900 mt-0.5 block">
                  {formatFinanceCurrency(selectedReceipt.amountNative, selectedReceipt.currency || 'USD')}
                </span>
              </div>
              <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-100">
                <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block">
                  Allocated
                </span>
                <span className="text-base font-black text-emerald-700 mt-0.5 block">
                  {formatFinanceCurrency(selectedReceipt.allocatedAmountNative, selectedReceipt.currency || 'USD')}
                </span>
              </div>
              <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-100">
                <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider block">
                  Unallocated
                </span>
                <span className="text-base font-black text-amber-700 mt-0.5 block">
                  {formatFinanceCurrency(selectedReceipt.unallocatedAmountNative, selectedReceipt.currency || 'USD')}
                </span>
              </div>
            </div>

            {/* Receipt Information */}
            <div className="border border-gray-100 rounded-xl p-4 bg-white shadow-sm space-y-3">
              <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                <span className="material-symbols-outlined text-sm text-emerald-600">receipt</span>
                Payment Overview
              </h4>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-gray-400 block text-[10px] uppercase font-bold">Payment Date</span>
                  <span className="font-semibold text-gray-800">{formatDate(selectedReceipt.date)}</span>
                </div>
                <div>
                  <span className="text-gray-400 block text-[10px] uppercase font-bold">Payment Method</span>
                  <span className="font-semibold text-gray-800">{selectedReceipt.mode || 'Bank Wire'}</span>
                </div>
                <div>
                  <span className="text-gray-400 block text-[10px] uppercase font-bold">Reference / UTR</span>
                  <span className="font-mono font-semibold text-gray-800">{selectedReceipt.reference || '—'}</span>
                </div>
                <div>
                  <span className="text-gray-400 block text-[10px] uppercase font-bold">Exchange Rate</span>
                  <span className="font-mono text-gray-700">1 USD = {selectedReceipt.exchangeRate || 1.0} {selectedReceipt.currency}</span>
                </div>
              </div>
              {selectedReceipt.notes && (
                <div className="pt-2 border-t border-gray-100 text-xs">
                  <span className="text-gray-400 block text-[10px] uppercase font-bold">Notes</span>
                  <p className="text-gray-600 mt-0.5">{selectedReceipt.notes}</p>
                </div>
              )}
            </div>

            {/* Client Profile */}
            <div className="border border-gray-100 rounded-xl p-4 bg-white shadow-sm space-y-3">
              <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                <span className="material-symbols-outlined text-sm text-blue-600">domain</span>
                Customer Profile
              </h4>
              <div className="text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-gray-500">Client Name:</span>
                  <span className="font-bold text-gray-900">{selectedReceipt.clientName}</span>
                </div>
                {drawerClientProfile && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Tax ID / VAT:</span>
                      <span className="font-mono text-gray-800">{drawerClientProfile.taxId || '—'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Jurisdiction:</span>
                      <span className="text-gray-800">{drawerClientProfile.country || 'International'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Primary Contact:</span>
                      <span className="text-gray-800">{drawerClientProfile.contactPerson || 'Procurement Team'}</span>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Allocated Invoices Breakdown */}
            <div className="border border-gray-100 rounded-xl p-4 bg-white shadow-sm space-y-3">
              <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                <span className="material-symbols-outlined text-sm text-emerald-600">call_split</span>
                Allocated Invoices
              </h4>
              {selectedReceipt.allocations?.length > 0 ? (
                <div className="border border-gray-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-50 text-[10px] font-bold text-gray-500 uppercase tracking-wider border-b border-gray-200">
                      <tr>
                        <th className="py-2 px-3">Invoice #</th>
                        <th className="py-2 px-3 text-right">Allocated Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {selectedReceipt.allocations.map((alloc) => (
                        <tr key={alloc.id || alloc.invoiceNumber} className="hover:bg-gray-50/50">
                          <td className="py-2 px-3 font-mono font-bold text-emerald-700">
                            <Link to={`/finance/client-invoices?search=${encodeURIComponent(alloc.invoiceNumber)}`}>
                              {alloc.invoiceNumber}
                            </Link>
                          </td>
                          <td className="py-2 px-3 text-right font-bold text-gray-900">
                            {formatFinanceCurrency(alloc.allocatedAmountNative !== undefined ? alloc.allocatedAmountNative : alloc.amountNative, selectedReceipt.currency || 'USD')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : selectedReceipt.invoiceNumber ? (
                <div className="flex justify-between items-center text-xs p-2 bg-gray-50 rounded-lg border border-gray-200">
                  <span className="font-mono font-bold text-emerald-700">{selectedReceipt.invoiceNumber}</span>
                  <span className="font-bold text-gray-900">
                    {formatFinanceCurrency(selectedReceipt.allocatedAmountNative, selectedReceipt.currency || 'USD')}
                  </span>
                </div>
              ) : (
                <p className="text-xs text-gray-400 italic">No invoices allocated yet. Funds held as client credit on account.</p>
              )}
            </div>

            {/* Linked Cashbook Transaction */}
            <div className="border border-gray-100 rounded-xl p-4 bg-white shadow-sm space-y-3">
              <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-sm text-teal-600">account_balance</span>
                  Treasury Reconciliation
                </span>
                <Link to="/finance" className="text-[10px] text-emerald-600 hover:underline font-bold">
                  Open Cashbook →
                </Link>
              </h4>
              <div className="text-xs space-y-1.5 bg-gray-50/70 p-3 rounded-lg border border-gray-100">
                <div className="flex justify-between">
                  <span className="text-gray-500">Deposit Account:</span>
                  <span className="font-semibold text-gray-900">
                    {drawerLinkedAccount?.accountName || 'Primary Operating Account'}
                  </span>
                </div>
                {drawerLinkedCashTxn && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Voucher Ref:</span>
                      <span className="font-mono text-gray-800">{drawerLinkedCashTxn.voucherNo}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Reconciliation:</span>
                      <span className="text-emerald-700 font-bold">{drawerLinkedCashTxn.status || 'Reconciled'}</span>
                    </div>
                  </>
                )}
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
                <div className="text-xs text-gray-500 space-y-1">
                  <p>• Receipt created: {formatDate(selectedReceipt.date)}</p>
                  <p>• Status: {selectedReceipt.status}</p>
                  {selectedReceipt.voidReason && (
                    <p className="text-rose-600">• Void reason: {selectedReceipt.voidReason}</p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </FinanceDetailDrawer>

      {/* Modals */}
      <RecordReceiptModal
        isOpen={recordModalOpen}
        onClose={() => {
          setRecordModalOpen(false);
          setReceiptToEdit(null);
        }}
        onSave={handleSaveReceipt}
        receiptToEdit={receiptToEdit}
        invoices={invoices}
        paymentsReceived={enrichedReceipts}
        clients={masterDirectory.filter(d => d.category === 'Client')}
        cashAccounts={cashAccounts}
        exchangeRates={exchangeRates}
      />

      <SampleReceiptModal
        isOpen={sampleReceiptOpen}
        onClose={() => {
          setSampleReceiptOpen(false);
          setSelectedReceiptForSample(null);
        }}
        receipt={selectedReceiptForSample}
      />

      <VoidEntityModal
        isOpen={voidModalOpen}
        onClose={() => {
          setVoidModalOpen(false);
          setReceiptToVoid(null);
        }}
        onConfirm={handleConfirmVoid}
        entityType="Receipt"
        entity={receiptToVoid}
      />
    </div>
  );
}
