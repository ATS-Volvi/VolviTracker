import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  fetchFinanceData,
  subscribeFinanceData,
  apiCreateInvoice,
  apiUpdateInvoice,
  apiVoidInvoice,
  apiRecordClientPayment,
  apiGetAuditLogs
} from '../../services/financeApi';
import {
  calcInvoiceState,
  isInvoiceVoid,
  getExchangeRate
} from './financeCalcs';
import { exportInvoicesToSpreadsheet } from './financeExports';
import {
  FinancePageHeader,
  FinanceStatusBadge,
  FinanceDetailDrawer,
  FinanceEmptyState,
  formatFinanceCurrency,
  KpiCardsSkeleton,
  Skeleton
} from '../../components/finance/common';
import { FinanceLoadingSpinner, FinanceErrorBanner } from '../../components/finance/FinancePageStatus';

// Modals
import GenerateInvoiceModal from './modals/GenerateInvoiceModal';
import SampleInvoiceModal from './modals/SampleInvoiceModal';
import { EditInvoiceModal } from './modals/EditInvoiceModal';
import { VoidEntityModal } from './modals/VoidEntityModal';
import RecordPaymentReceivedModal from './modals/RecordPaymentReceivedModal';

const formatDate = (dateStr) => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const day = d.getDate();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${day} ${months[d.getMonth()]} ${d.getFullYear()}`;
};

export default function ClientInvoicesPage() {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [data, setData] = useState({
    invoices: [],
    clientPos: [],
    paymentsReceived: [],
    cashAccounts: [],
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
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Table Sorting & Pagination
  const [sortField, setSortField] = useState('issueDate');
  const [sortDirection, setSortDirection] = useState('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modals state
  const [createInvoiceOpen, setCreateInvoiceOpen] = useState(false);
  const [sampleInvoiceOpen, setSampleInvoiceOpen] = useState(false);
  const [selectedInvoiceForSample, setSelectedInvoiceForSample] = useState(null);
  const [editInvoiceOpen, setEditInvoiceOpen] = useState(false);
  const [selectedInvoiceForEdit, setSelectedInvoiceForEdit] = useState(null);
  const [voidModalOpen, setVoidModalOpen] = useState(false);
  const [invoiceToVoid, setInvoiceToVoid] = useState(null);
  const [recordPaymentOpen, setRecordPaymentOpen] = useState(false);
  const [paymentPresetInvoice, setPaymentPresetInvoice] = useState(null);

  // Detail Drawer state & Audit Trail
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loadingAudit, setLoadingAudit] = useState(false);

  // Load finance suite data
  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetchFinanceData();
      setData(res);
    } catch (err) {
      console.error('[ClientInvoices] Error fetching data:', err);
      setError(err.message || 'Failed to load client invoices.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const unsub = subscribeFinanceData((updatedData) => {
      setData(updatedData);
    });
    return unsub;
  }, [loadData]);

  const rawInvoices = data.invoices || [];
  const clientPos = data.clientPos || [];
  const paymentsReceived = data.paymentsReceived || [];
  const masterDirectory = data.masterDirectory || [];
  const exchangeRates = data.exchangeRates || {};

  // Compute calculated financial state for EVERY invoice based on actual payment allocations
  // "Do not mark an invoice as paid simply because a stored status says Paid if its financial records disagree."
  const enrichedInvoices = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return rawInvoices.map((inv) => {
      // Find non-void payments matching this invoice number
      const linkedPayments = paymentsReceived.filter(
        (p) =>
          !p.isVoid &&
          p.status !== 'Void' &&
          (p.invoiceNumber === inv.invoiceNumber || p.linkedInvoice === inv.invoiceNumber)
      );

      const state = calcInvoiceState(inv, linkedPayments, { exchangeRates });
      const isVoid = isInvoiceVoid(inv);
      const dueDateObj = inv.dueDate ? new Date(inv.dueDate) : null;
      if (dueDateObj) dueDateObj.setHours(0, 0, 0, 0);
      const isOverdue = !isVoid && state.balanceUsd > 0.01 && dueDateObj && dueDateObj < today;

      // Determine true payment status strictly from payment allocations
      let calculatedStatus = 'Unpaid';
      if (isVoid) {
        calculatedStatus = 'Void';
      } else if (state.balanceUsd <= 0.01 && state.totalUsd > 0) {
        calculatedStatus = 'Paid';
      } else if (isOverdue) {
        calculatedStatus = 'Overdue';
      } else if (state.receivedUsd > 0.01) {
        calculatedStatus = 'Partially Paid';
      } else if (inv.status === 'Draft') {
        calculatedStatus = 'Draft';
      } else if (inv.status === 'Sent') {
        calculatedStatus = 'Sent';
      } else {
        calculatedStatus = 'Unpaid';
      }

      // Calculate days overdue
      let daysOverdue = 0;
      if (isOverdue && dueDateObj) {
        const diffTime = today.getTime() - dueDateObj.getTime();
        daysOverdue = Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));
      }

      return {
        ...inv,
        calculatedTotalUsd: state.totalUsd,
        calculatedReceivedUsd: state.receivedUsd,
        calculatedBalanceUsd: state.balanceUsd,
        calculatedStatus,
        isOverdue,
        daysOverdue,
        linkedPaymentsCount: linkedPayments.length
      };
    });
  }, [rawInvoices, paymentsReceived, exchangeRates]);

  // Unique clients list for dropdown
  const clientOptions = useMemo(() => {
    const set = new Set();
    enrichedInvoices.forEach((i) => i.clientName && set.add(i.clientName));
    clientPos.forEach((c) => c.clientName && set.add(c.clientName));
    return Array.from(set).sort();
  }, [enrichedInvoices, clientPos]);

  // Status Tab Counts (for Zoho Books style status tabs)
  const statusCounts = useMemo(() => {
    const counts = {
      ALL: 0,
      Draft: 0,
      Sent: 0,
      Unpaid: 0,
      'Partially Paid': 0,
      Paid: 0,
      Overdue: 0,
      Void: 0
    };

    enrichedInvoices.forEach((inv) => {
      counts.ALL++;
      const st = inv.calculatedStatus;
      if (counts[st] !== undefined) {
        counts[st]++;
      }
    });

    return counts;
  }, [enrichedInvoices]);

  // TOP 6 KPI CARDS (Calculated from actual invoice and payment records)
  // 1. Total Invoiced
  // 2. Outstanding Amount
  // 3. Overdue Amount
  // 4. Paid Amount
  // 5. Partially Paid Invoices
  // 6. Overdue Invoice Count
  const kpiMetrics = useMemo(() => {
    const active = enrichedInvoices.filter((i) => !isInvoiceVoid(i));

    const totalInvoiced = active.reduce((sum, i) => sum + (Number(i.calculatedTotalUsd) || 0), 0);
    const outstandingAmount = active.reduce((sum, i) => sum + (Number(i.calculatedBalanceUsd) || 0), 0);
    const paidAmount = active.reduce((sum, i) => sum + (Number(i.calculatedReceivedUsd) || 0), 0);

    const overdueInvoices = active.filter((i) => i.isOverdue);
    const overdueAmount = overdueInvoices.reduce((sum, i) => sum + (Number(i.calculatedBalanceUsd) || 0), 0);
    const overdueCount = overdueInvoices.length;

    const partiallyPaidInvoices = active.filter((i) => i.calculatedStatus === 'Partially Paid');
    const partiallyPaidCount = partiallyPaidInvoices.length;
    const partiallyPaidBalance = partiallyPaidInvoices.reduce((sum, i) => sum + (Number(i.calculatedBalanceUsd) || 0), 0);

    return [
      {
        id: 'total-invoiced',
        label: 'TOTAL INVOICED',
        value: totalInvoiced,
        icon: 'receipt',
        iconColor: 'text-blue-500',
        subtext: `${active.length} active invoices issued`,
        subtextColor: 'text-gray-500'
      },
      {
        id: 'outstanding-amount',
        label: 'OUTSTANDING AMOUNT',
        value: outstandingAmount,
        icon: 'account_balance_wallet',
        iconColor: 'text-amber-500',
        subtext: 'Pending collection',
        subtextColor: 'text-amber-600'
      },
      {
        id: 'overdue-amount',
        label: 'OVERDUE AMOUNT',
        value: overdueAmount,
        icon: 'warning',
        iconColor: 'text-rose-500',
        subtext: overdueCount > 0 ? 'Exceeds credit terms' : 'No overdue balance',
        subtextColor: overdueAmount > 0 ? 'text-rose-600' : 'text-emerald-600'
      },
      {
        id: 'paid-amount',
        label: 'PAID AMOUNT',
        value: paidAmount,
        icon: 'payments',
        iconColor: 'text-emerald-500',
        subtext: 'Reconciled collections',
        subtextColor: 'text-emerald-600'
      },
      {
        id: 'partially-paid',
        label: 'PARTIALLY PAID INVOICES',
        value: partiallyPaidCount,
        formatCurrency: false,
        icon: 'hourglass_top',
        iconColor: 'text-amber-500',
        badge: partiallyPaidBalance > 0 ? `$${Math.round(partiallyPaidBalance).toLocaleString()} due` : undefined,
        subtext: partiallyPaidCount > 0 ? `${partiallyPaidCount} invoices with partial wire` : 'None pending partial',
        subtextColor: 'text-amber-600'
      },
      {
        id: 'overdue-count',
        label: 'OVERDUE INVOICE COUNT',
        value: overdueCount,
        formatCurrency: false,
        icon: 'schedule',
        iconColor: overdueCount > 0 ? 'text-rose-500' : 'text-gray-400',
        subtext: overdueCount > 0 ? 'Follow-up notices due' : 'All within terms',
        subtextColor: overdueCount > 0 ? 'text-rose-600' : 'text-emerald-600'
      }
    ];
  }, [enrichedInvoices]);

  // Filtered invoices matching status tab, search, currency, client, and date range
  const filteredInvoices = useMemo(() => {
    return enrichedInvoices.filter((inv) => {
      // Status Tab filter
      if (selectedStatusTab !== 'ALL') {
        if (selectedStatusTab === 'Overdue') {
          if (!inv.isOverdue) return false;
        } else if (inv.calculatedStatus !== selectedStatusTab) {
          return false;
        }
      }

      // Text search: invoice number, client, PO, or milestone
      if (search) {
        const q = search.toLowerCase().trim();
        const num = String(inv.invoiceNumber || '').toLowerCase();
        const client = String(inv.clientName || '').toLowerCase();
        const po = String(inv.linkedPo || '').toLowerCase();
        const milestone = String(inv.milestone || inv.notes || '').toLowerCase();
        if (!num.includes(q) && !client.includes(q) && !po.includes(q) && !milestone.includes(q)) {
          return false;
        }
      }

      // Currency filter
      if (currencyFilter !== 'ALL' && inv.currency !== currencyFilter) {
        return false;
      }

      // Client filter
      if (clientFilter !== 'ALL' && inv.clientName !== clientFilter) {
        return false;
      }

      // Date range: fromDate
      if (fromDate) {
        const invDate = inv.issueDate || inv.date;
        if (invDate && invDate < fromDate) return false;
      }

      // Date range: toDate
      if (toDate) {
        const invDate = inv.issueDate || inv.date;
        if (invDate && invDate > toDate) return false;
      }

      return true;
    });
  }, [enrichedInvoices, selectedStatusTab, search, currencyFilter, clientFilter, fromDate, toDate]);

  // Sorting
  const sortedInvoices = useMemo(() => {
    return [...filteredInvoices].sort((a, b) => {
      let aVal = a[sortField];
      let bVal = b[sortField];

      // Handle calculated amounts
      if (sortField === 'amountUsd') {
        aVal = a.calculatedTotalUsd;
        bVal = b.calculatedTotalUsd;
      } else if (sortField === 'balanceUsd') {
        aVal = a.calculatedBalanceUsd;
        bVal = b.calculatedBalanceUsd;
      } else if (sortField === 'receivedUsd') {
        aVal = a.calculatedReceivedUsd;
        bVal = b.calculatedReceivedUsd;
      }

      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return sortDirection === 'asc' ? aVal - bVal : bVal - aVal;
      }

      aVal = String(aVal || '').toLowerCase();
      bVal = String(bVal || '').toLowerCase();
      if (aVal < bVal) return sortDirection === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });
  }, [filteredInvoices, sortField, sortDirection]);

  // Pagination
  const totalRecords = sortedInvoices.length;
  const totalPages = Math.ceil(totalRecords / pageSize) || 1;
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const paginatedInvoices = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedInvoices.slice(start, start + pageSize);
  }, [sortedInvoices, safePage, pageSize]);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  // Drawer Opening with Audit Trail fetching
  const handleOpenDrawer = async (inv) => {
    setSelectedInvoice(inv);
    setDrawerOpen(true);
    setLoadingAudit(true);
    try {
      const res = await apiGetAuditLogs({
        entityType: 'Invoice',
        search: inv.invoiceNumber
      });
      setAuditLogs(Array.isArray(res) ? res : res.data || []);
    } catch {
      setAuditLogs([]);
    } finally {
      setLoadingAudit(false);
    }
  };

  // Modals Handlers
  const handleCreateInvoice = async (newInv) => {
    try {
      await apiCreateInvoice(newInv);
      addToast(`Client Invoice ${newInv.invoiceNumber} created successfully!`, 'success');
      setCreateInvoiceOpen(false);
      loadData();
    } catch (err) {
      addToast(err.message || 'Failed to create invoice.', 'error');
    }
  };

  const handleSaveEdit = async (updatedInv) => {
    try {
      await apiUpdateInvoice(updatedInv.id, updatedInv);
      addToast(`Invoice ${updatedInv.invoiceNumber} updated!`, 'success');
      setEditInvoiceOpen(false);
      loadData();
    } catch (err) {
      addToast(err.message || 'Failed to update invoice.', 'error');
    }
  };

  const handleConfirmVoid = async (reason) => {
    if (!invoiceToVoid) return;
    try {
      await apiVoidInvoice(invoiceToVoid.id, reason);
      addToast(`Invoice ${invoiceToVoid.invoiceNumber} has been marked as Void.`, 'success');
      setVoidModalOpen(false);
      setInvoiceToVoid(null);
      if (selectedInvoice && selectedInvoice.id === invoiceToVoid.id) {
        setDrawerOpen(false);
      }
      loadData();
    } catch (err) {
      addToast(err.message || 'Failed to void invoice.', 'error');
    }
  };

  const handleSavePayment = async (newPayment, invoiceNumber) => {
    try {
      const payload = {
        payment: newPayment,
        invoiceNumber,
        cashAccountId: newPayment.accountId
      };
      await apiRecordClientPayment(payload);
      addToast(`Payment of $${Number(newPayment.amountUsd).toLocaleString()} recorded for invoice ${invoiceNumber}!`, 'success');
      setRecordPaymentOpen(false);
      setPaymentPresetInvoice(null);
      loadData();
    } catch (err) {
      addToast(err.message || 'Failed to record payment.', 'error');
    }
  };

  // Client Details lookup for drawer
  const selectedClientInfo = useMemo(() => {
    if (!selectedInvoice) return null;
    return masterDirectory.find(
      (m) => (m.name || '').toLowerCase() === (selectedInvoice.clientName || '').toLowerCase()
    );
  }, [selectedInvoice, masterDirectory]);

  // Linked PO lookup for drawer
  const selectedPoInfo = useMemo(() => {
    if (!selectedInvoice || !selectedInvoice.linkedPo) return null;
    return clientPos.find(
      (p) => p.poNumber === selectedInvoice.linkedPo
    );
  }, [selectedInvoice, clientPos]);

  // Payment receipts lookup for drawer
  const selectedReceipts = useMemo(() => {
    if (!selectedInvoice) return [];
    return paymentsReceived.filter(
      (p) =>
        !p.isVoid &&
        p.status !== 'Void' &&
        (p.invoiceNumber === selectedInvoice.invoiceNumber || p.linkedInvoice === selectedInvoice.invoiceNumber)
    );
  }, [selectedInvoice, paymentsReceived]);

  return (
    <div className="min-h-screen bg-[#FBFBFC] text-gray-900 pb-16">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6 text-left">
      {/* 1. Page Header */}
      <FinancePageHeader
        title="Client Invoices"
        subtitle="Manage customer invoices, outstanding balances and collections."
        module="AR"
        moduleName="Accounts Receivable"
        primaryAction={{
          label: 'Create Invoice',
          icon: 'add',
          onClick: () => setCreateInvoiceOpen(true)
        }}
        secondaryAction={{
          label: 'Preview PDF Template',
          icon: 'visibility',
          onClick: () => {
            setSelectedInvoiceForSample(null);
            setSampleInvoiceOpen(true);
          }
        }}
        onExportXlsx={() => exportInvoicesToSpreadsheet(filteredInvoices, 'xlsx')}
        onExportCsv={() => exportInvoicesToSpreadsheet(filteredInvoices, 'csv')}
      />

      {error && <FinanceErrorBanner message={error} onRetry={loadData} />}

      {/* 2. Top 6 KPI Cards */}
      {loading ? (
        <KpiCardsSkeleton count={6} columns="grid-cols-2 sm:grid-cols-3 lg:grid-cols-6" />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {kpiMetrics.map((card) => (
            <div
              key={card.id}
              className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs hover:border-gray-200 transition relative overflow-hidden"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                  {card.label}
                </span>
                {card.icon && (
                  <span className={`material-symbols-outlined text-[16px] ${card.iconColor || 'text-gray-400'}`}>
                    {card.icon}
                  </span>
                )}
              </div>

              <div className="flex items-baseline gap-1.5">
                <div className="text-xl sm:text-2xl font-extrabold text-gray-900 font-display tracking-tight">
                  {card.formatCurrency !== false && typeof card.value === 'number'
                    ? formatFinanceCurrency(card.value, 'USD')
                    : card.value}
                </div>
                {card.badge && (
                  <span className="text-[9px] font-bold px-1 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
                    {card.badge}
                  </span>
                )}
              </div>

              {card.subtext && (
                <p className={`text-[10px] font-medium mt-1 truncate ${card.subtextColor || 'text-gray-400'}`}>
                  {card.subtext}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 3. Zoho Books Style Status Filter Tabs */}
      <div className="bg-white rounded-2xl border border-gray-100 p-1.5 shadow-xs flex items-center gap-1 overflow-x-auto">
        {[
          { key: 'ALL', label: 'All Invoices' },
          { key: 'Draft', label: 'Draft' },
          { key: 'Sent', label: 'Sent' },
          { key: 'Unpaid', label: 'Unpaid' },
          { key: 'Partially Paid', label: 'Partially Paid' },
          { key: 'Paid', label: 'Paid' },
          { key: 'Overdue', label: 'Overdue' },
          { key: 'Void', label: 'Void' }
        ].map((tab) => {
          const isActive = selectedStatusTab === tab.key;
          const count = statusCounts[tab.key] || 0;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setSelectedStatusTab(tab.key);
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-gray-900 text-white shadow-xs'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                  isActive
                    ? 'bg-gray-800 text-gray-200'
                    : 'bg-gray-100 text-gray-500'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* 4. Filter Bar (Search, Client, Currency, Date Range) */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 flex-wrap">
          {/* Search Input */}
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <span className="material-symbols-outlined text-[18px] text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 select-none pointer-events-none">
              search
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search by invoice number, client, PO..."
              className="w-full pl-9 pr-8 py-2 text-xs bg-gray-50/70 border border-gray-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-gray-800 placeholder-gray-400 font-medium transition"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">cancel</span>
              </button>
            )}
          </div>

          {/* Secondary Controls */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Client Dropdown */}
            <select
              value={clientFilter}
              onChange={(e) => {
                setClientFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="text-xs bg-white border border-gray-200 rounded-xl px-3 py-1.5 font-medium text-gray-700 hover:border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer"
            >
              <option value="ALL">All Clients ({clientOptions.length})</option>
              {clientOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            {/* Currency Switcher */}
            <div className="flex items-center gap-1 bg-gray-50/80 border border-gray-200/80 p-0.5 rounded-xl">
              {['ALL', 'USD', 'INR', 'AED', 'SAR'].map((curr) => {
                const isCurrActive = currencyFilter === curr;
                return (
                  <button
                    key={curr}
                    type="button"
                    onClick={() => {
                      setCurrencyFilter(curr);
                      setCurrentPage(1);
                    }}
                    className={`px-2 py-1 text-[11px] font-bold rounded-lg transition cursor-pointer ${
                      isCurrActive
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'text-gray-600 hover:text-gray-900 hover:bg-gray-200/50'
                    }`}
                  >
                    {curr}
                  </button>
                );
              })}
            </div>

            {/* Date Range: From & To */}
            <div className="flex items-center gap-1 bg-white border border-gray-200 rounded-xl px-2 py-1 text-xs text-gray-700">
              <span className="material-symbols-outlined text-[15px] text-gray-400">calendar_today</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="text-xs text-gray-700 font-medium focus:outline-none bg-transparent cursor-pointer"
                title="From Date"
              />
              <span className="text-gray-300">→</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="text-xs text-gray-700 font-medium focus:outline-none bg-transparent cursor-pointer"
                title="To Date"
              />
            </div>

            {/* Reset Filters */}
            {(search || currencyFilter !== 'ALL' || clientFilter !== 'ALL' || fromDate || toDate || selectedStatusTab !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCurrencyFilter('ALL');
                  setClientFilter('ALL');
                  setFromDate('');
                  setToDate('');
                  setSelectedStatusTab('ALL');
                  setCurrentPage(1);
                }}
                className="text-xs font-semibold text-rose-600 hover:text-rose-800 hover:bg-rose-50 px-2.5 py-1.5 rounded-lg transition flex items-center gap-1 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[14px]">restart_alt</span>
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 5. Invoice Register Table (Exact required columns) */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b border-gray-100 text-gray-500 font-semibold uppercase text-[10px] tracking-wider bg-gray-50/50 select-none">
              <tr>
                <th
                  onClick={() => handleSort('invoiceNumber')}
                  className="py-3.5 px-4 cursor-pointer hover:text-gray-900 transition font-semibold"
                >
                  <div className="inline-flex items-center gap-1">
                    <span>Invoice Number</span>
                    <span className="material-symbols-outlined text-[14px]">
                      {sortField === 'invoiceNumber' ? (sortDirection === 'asc' ? 'arrow_upward' : 'arrow_downward') : 'unfold_more'}
                    </span>
                  </div>
                </th>
                <th
                  onClick={() => handleSort('clientName')}
                  className="py-3.5 px-4 cursor-pointer hover:text-gray-900 transition font-semibold"
                >
                  <div className="inline-flex items-center gap-1">
                    <span>Client Name</span>
                    <span className="material-symbols-outlined text-[14px]">
                      {sortField === 'clientName' ? (sortDirection === 'asc' ? 'arrow_upward' : 'arrow_downward') : 'unfold_more'}
                    </span>
                  </div>
                </th>
                <th className="py-3.5 px-4 font-semibold">Linked Client PO</th>
                <th
                  onClick={() => handleSort('issueDate')}
                  className="py-3.5 px-4 cursor-pointer hover:text-gray-900 transition font-semibold"
                >
                  <div className="inline-flex items-center gap-1">
                    <span>Issue Date</span>
                    <span className="material-symbols-outlined text-[14px]">
                      {sortField === 'issueDate' ? (sortDirection === 'asc' ? 'arrow_upward' : 'arrow_downward') : 'unfold_more'}
                    </span>
                  </div>
                </th>
                <th
                  onClick={() => handleSort('dueDate')}
                  className="py-3.5 px-4 cursor-pointer hover:text-gray-900 transition font-semibold"
                >
                  <div className="inline-flex items-center gap-1">
                    <span>Due Date</span>
                    <span className="material-symbols-outlined text-[14px]">
                      {sortField === 'dueDate' ? (sortDirection === 'asc' ? 'arrow_upward' : 'arrow_downward') : 'unfold_more'}
                    </span>
                  </div>
                </th>
                <th className="py-3.5 px-3 text-center font-semibold">Currency</th>
                <th
                  onClick={() => handleSort('amountUsd')}
                  className="py-3.5 px-4 text-right cursor-pointer hover:text-gray-900 transition font-semibold"
                >
                  <div className="inline-flex items-center justify-end gap-1">
                    <span>Invoice Amount</span>
                    <span className="material-symbols-outlined text-[14px]">
                      {sortField === 'amountUsd' ? (sortDirection === 'asc' ? 'arrow_upward' : 'arrow_downward') : 'unfold_more'}
                    </span>
                  </div>
                </th>
                <th
                  onClick={() => handleSort('receivedUsd')}
                  className="py-3.5 px-4 text-right cursor-pointer hover:text-gray-900 transition font-semibold"
                >
                  <div className="inline-flex items-center justify-end gap-1">
                    <span>Amount Received</span>
                    <span className="material-symbols-outlined text-[14px]">
                      {sortField === 'receivedUsd' ? (sortDirection === 'asc' ? 'arrow_upward' : 'arrow_downward') : 'unfold_more'}
                    </span>
                  </div>
                </th>
                <th
                  onClick={() => handleSort('balanceUsd')}
                  className="py-3.5 px-4 text-right cursor-pointer hover:text-gray-900 transition font-semibold"
                >
                  <div className="inline-flex items-center justify-end gap-1">
                    <span>Outstanding Balance</span>
                    <span className="material-symbols-outlined text-[14px]">
                      {sortField === 'balanceUsd' ? (sortDirection === 'asc' ? 'arrow_upward' : 'arrow_downward') : 'unfold_more'}
                    </span>
                  </div>
                </th>
                <th className="py-3.5 px-4 text-center font-semibold">Payment Status</th>
                <th className="py-3.5 px-4 text-right font-semibold">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100/80">
              {loading ? (
                [1, 2, 3, 4, 5, 6].map((i) => {
                  const widths = ['w-3/4', 'w-1/2', 'w-4/5', 'w-2/3', 'w-3/5', 'w-5/6', 'w-1/3'];
                  return (
                    <tr key={i} className="hover:bg-slate-50/20">
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((c) => (
                        <td key={c} className="py-4 px-4">
                          <Skeleton className={`h-3 ${widths[(i + c) % widths.length]}`} />
                        </td>
                      ))}
                    </tr>
                  );
                })
              ) : paginatedInvoices.length === 0 ? (
                <tr>
                  <td colSpan={11} className="p-0">
                    <FinanceEmptyState
                      icon="receipt_long"
                      title="No client invoices found"
                      description="No invoices match your selected status tab and filter criteria."
                      action={{
                        label: 'Create Invoice',
                        onClick: () => setCreateInvoiceOpen(true)
                      }}
                    />
                  </td>
                </tr>
              ) : (
                paginatedInvoices.map((inv) => {
                  const isVoid = inv.calculatedStatus === 'Void';
                  const isOverdue = inv.isOverdue;

                  return (
                    <tr
                      key={inv.id}
                      onClick={() => handleOpenDrawer(inv)}
                      className={`hover:bg-slate-50/70 transition group cursor-pointer ${
                        isVoid ? 'bg-gray-50/40 opacity-70' : ''
                      }`}
                    >
                      {/* 1. Invoice Number */}
                      <td className="py-3.5 px-4 font-mono font-bold">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={
                              isVoid
                                ? 'text-gray-400 line-through'
                                : 'text-blue-700 group-hover:underline'
                            }
                          >
                            {inv.invoiceNumber}
                          </span>
                        </div>
                      </td>

                      {/* 2. Client Name */}
                      <td className="py-3.5 px-4">
                        <span className="font-bold text-gray-900 block truncate max-w-[180px]">
                          {inv.clientName}
                        </span>
                        {inv.country && (
                          <span className="text-[10px] text-gray-400 block truncate">{inv.country}</span>
                        )}
                      </td>

                      {/* 3. Linked Client PO */}
                      <td className="py-3.5 px-4 font-mono text-xs">
                        {inv.linkedPo ? (
                          <span className="inline-block px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[11px] border border-slate-200">
                            {inv.linkedPo}
                          </span>
                        ) : (
                          <span className="text-gray-400 text-[11px]">Unlinked</span>
                        )}
                      </td>

                      {/* 4. Issue Date */}
                      <td className="py-3.5 px-4 font-mono text-gray-700 text-xs">
                        {formatDate(inv.issueDate || inv.date)}
                      </td>

                      {/* 5. Due Date */}
                      <td className="py-3.5 px-4 font-mono text-xs">
                        <span className={isOverdue ? 'text-rose-700 font-bold' : 'text-gray-700'}>
                          {formatDate(inv.dueDate)}
                        </span>
                        {isOverdue && (
                          <span className="text-[9px] text-rose-600 block font-sans font-bold">
                            {inv.daysOverdue}d overdue
                          </span>
                        )}
                      </td>

                      {/* 6. Currency */}
                      <td className="py-3.5 px-3 text-center font-bold font-mono text-[11px] text-gray-600">
                        {inv.currency || 'USD'}
                      </td>

                      {/* 7. Invoice Amount */}
                      <td className="py-3.5 px-4 text-right font-mono">
                        <span className="font-bold text-gray-900 block">
                          ${Number(inv.calculatedTotalUsd || 0).toLocaleString()}
                        </span>
                        {inv.currency && inv.currency !== 'USD' && inv.amountNative && (
                          <span className="text-[10px] text-gray-400 block">
                            {inv.currency} {Number(inv.amountNative).toLocaleString()}
                          </span>
                        )}
                      </td>

                      {/* 8. Amount Received */}
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-emerald-700">
                        ${Number(inv.calculatedReceivedUsd || 0).toLocaleString()}
                      </td>

                      {/* 9. Outstanding Balance */}
                      <td className="py-3.5 px-4 text-right font-mono font-extrabold">
                        <span className={isOverdue ? 'text-rose-700' : inv.calculatedBalanceUsd > 0 ? 'text-amber-700' : 'text-gray-500'}>
                          ${Number(inv.calculatedBalanceUsd || 0).toLocaleString()}
                        </span>
                      </td>

                      {/* 10. Payment Status */}
                      <td className="py-3.5 px-4 text-center">
                        <FinanceStatusBadge status={inv.calculatedStatus} />
                      </td>

                      {/* 11. Actions */}
                      <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          {/* View Details Drawer */}
                          <button
                            type="button"
                            onClick={() => handleOpenDrawer(inv)}
                            className="p-1 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                            title="View Invoice Details"
                          >
                            <span className="material-symbols-outlined text-[17px]">info</span>
                          </button>

                          {/* Preview / Print PDF */}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedInvoiceForSample(inv);
                              setSampleInvoiceOpen(true);
                            }}
                            className="p-1 text-gray-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition cursor-pointer"
                            title="Preview Invoice PDF"
                          >
                            <span className="material-symbols-outlined text-[17px]">visibility</span>
                          </button>

                          {/* Record Payment (if balance > 0 and not void) */}
                          {!isVoid && inv.calculatedBalanceUsd > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentPresetInvoice(inv);
                                setRecordPaymentOpen(true);
                              }}
                              className="px-2 py-0.5 text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md transition flex items-center gap-1 cursor-pointer"
                              title="Record Payment"
                            >
                              <span className="material-symbols-outlined text-[13px]">payments</span>
                              <span>Pay</span>
                            </button>
                          )}

                          {/* Edit Invoice */}
                          {!isVoid && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedInvoiceForEdit(inv);
                                setEditInvoiceOpen(true);
                              }}
                              className="p-1 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition cursor-pointer"
                              title="Edit Invoice"
                            >
                              <span className="material-symbols-outlined text-[17px]">edit</span>
                            </button>
                          )}

                          {/* Void Invoice */}
                          {!isVoid && (
                            <button
                              type="button"
                              onClick={() => {
                                setInvoiceToVoid(inv);
                                setVoidModalOpen(true);
                              }}
                              className="p-1 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                              title="Void Invoice"
                            >
                              <span className="material-symbols-outlined text-[17px]">block</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {totalRecords > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between px-6 py-3 border-t border-gray-100 text-xs text-gray-500 gap-3">
            <div className="flex items-center gap-3">
              <span>
                Showing <span className="font-bold text-gray-800">{(safePage - 1) * pageSize + 1}</span> to{' '}
                <span className="font-bold text-gray-800">{Math.min(safePage * pageSize, totalRecords)}</span> of{' '}
                <span className="font-bold text-gray-800">{totalRecords}</span> entries
              </span>

              <div className="flex items-center gap-1.5 ml-2">
                <span className="text-[11px] text-gray-400">Rows:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="text-xs bg-white border border-gray-200 rounded-lg px-2 py-0.5 text-gray-700 focus:outline-none cursor-pointer"
                >
                  {[10, 25, 50, 100].map((sz) => (
                    <option key={sz} value={sz}>
                      {sz}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-1 self-end sm:self-auto">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="p-1 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                title="Previous Page"
              >
                <span className="material-symbols-outlined text-[16px]">chevron_left</span>
              </button>

              <span className="px-2 text-xs font-semibold text-gray-700">
                Page {safePage} of {totalPages}
              </span>

              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="p-1 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                title="Next Page"
              >
                <span className="material-symbols-outlined text-[16px]">chevron_right</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 6. Comprehensive Invoice Detail Drawer */}
      {selectedInvoice && (
        <FinanceDetailDrawer
          isOpen={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          title={`Invoice ${selectedInvoice.invoiceNumber}`}
          subtitle={`Customer: ${selectedInvoice.clientName} • Issued: ${formatDate(selectedInvoice.issueDate || selectedInvoice.date)}`}
          status={selectedInvoice.calculatedStatus}
          badge={selectedInvoice.linkedPo ? `PO: ${selectedInvoice.linkedPo}` : 'Unlinked'}
          actions={[
            {
              label: 'Preview PDF',
              icon: 'visibility',
              onClick: () => {
                setDrawerOpen(false);
                setSelectedInvoiceForSample(selectedInvoice);
                setSampleInvoiceOpen(true);
              }
            },
            ...(selectedInvoice.calculatedStatus !== 'Paid' && selectedInvoice.calculatedStatus !== 'Void' && selectedInvoice.calculatedBalanceUsd > 0
              ? [
                  {
                    label: 'Record Payment',
                    icon: 'payments',
                    variant: 'primary',
                    onClick: () => {
                      setDrawerOpen(false);
                      setPaymentPresetInvoice(selectedInvoice);
                      setRecordPaymentOpen(true);
                    }
                  }
                ]
              : []),
            ...(selectedInvoice.calculatedStatus !== 'Void'
              ? [
                  {
                    label: 'Edit',
                    icon: 'edit',
                    onClick: () => {
                      setDrawerOpen(false);
                      setSelectedInvoiceForEdit(selectedInvoice);
                      setEditInvoiceOpen(true);
                    }
                  },
                  {
                    label: 'Void',
                    icon: 'block',
                    variant: 'danger',
                    onClick: () => {
                      setDrawerOpen(false);
                      setInvoiceToVoid(selectedInvoice);
                      setVoidModalOpen(true);
                    }
                  }
                ]
              : [])
          ]}
        >
          {/* 3 Metric Summary Boxes */}
          <div className="grid grid-cols-3 gap-3 bg-gray-50/80 p-4 rounded-2xl border border-gray-100">
            <div>
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Total Amount</span>
              <span className="text-lg font-extrabold text-gray-900 font-mono">
                ${Number(selectedInvoice.calculatedTotalUsd || 0).toLocaleString()}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Received</span>
              <span className="text-lg font-extrabold text-emerald-700 font-mono">
                ${Number(selectedInvoice.calculatedReceivedUsd || 0).toLocaleString()}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Outstanding</span>
              <span className={`text-lg font-extrabold font-mono ${selectedInvoice.isOverdue ? 'text-rose-700' : 'text-amber-700'}`}>
                ${Number(selectedInvoice.calculatedBalanceUsd || 0).toLocaleString()}
              </span>
            </div>
          </div>

          {/* Overdue Banner if applicable */}
          {selectedInvoice.isOverdue && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-rose-600">warning</span>
              <div>
                <span className="font-bold">Overdue by {selectedInvoice.daysOverdue} days!</span> Due on {formatDate(selectedInvoice.dueDate)}.
              </div>
            </div>
          )}

          {/* Invoice Information */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">Invoice Information</h4>
            <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100 text-xs">
              <div className="flex justify-between py-2 px-3">
                <span className="text-gray-500 font-medium">Invoice Number</span>
                <span className="font-mono text-gray-900 font-bold">{selectedInvoice.invoiceNumber}</span>
              </div>
              <div className="flex justify-between py-2 px-3">
                <span className="text-gray-500 font-medium">Issue Date</span>
                <span className="font-mono text-gray-900">{formatDate(selectedInvoice.issueDate || selectedInvoice.date)}</span>
              </div>
              <div className="flex justify-between py-2 px-3">
                <span className="text-gray-500 font-medium">Due Date</span>
                <span className="font-mono text-gray-900 font-bold">{formatDate(selectedInvoice.dueDate)}</span>
              </div>
              <div className="flex justify-between py-2 px-3">
                <span className="text-gray-500 font-medium">Currency & Rate</span>
                <span className="font-mono text-gray-900">
                  {selectedInvoice.currency || 'USD'} (1 USD = {selectedInvoice.exchangeRate || 1.0})
                </span>
              </div>
              <div className="flex justify-between py-2 px-3">
                <span className="text-gray-500 font-medium">Milestone / Scope</span>
                <span className="text-gray-800 text-right">{selectedInvoice.milestone || selectedInvoice.notes || '—'}</span>
              </div>
            </div>
          </div>

          {/* Client Details */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">Client Details</h4>
            <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100 text-xs">
              <div className="flex justify-between py-2 px-3">
                <span className="text-gray-500 font-medium">Company Name</span>
                <span className="font-bold text-gray-900">{selectedInvoice.clientName}</span>
              </div>
              <div className="flex justify-between py-2 px-3">
                <span className="text-gray-500 font-medium">Country / Jurisdiction</span>
                <span className="text-gray-900">{selectedClientInfo?.country || selectedInvoice.country || '—'}</span>
              </div>
              <div className="flex justify-between py-2 px-3">
                <span className="text-gray-500 font-medium">Tax ID / Sovereign ID</span>
                <span className="font-mono text-gray-900 font-semibold">{selectedClientInfo?.taxId || 'US-EIN-99210-FX'}</span>
              </div>
              <div className="flex justify-between py-2 px-3">
                <span className="text-gray-500 font-medium">Contact Person</span>
                <span className="text-gray-900">{selectedClientInfo?.contactPerson || selectedClientInfo?.contact || 'Marcus Vance'}</span>
              </div>
              <div className="flex justify-between py-2 px-3">
                <span className="text-gray-500 font-medium">Billing Email</span>
                <span className="text-blue-600 font-mono">{selectedClientInfo?.companyMail || selectedClientInfo?.contactEmail || 'billing@customer.com'}</span>
              </div>
            </div>
          </div>

          {/* Linked PO */}
          {selectedPoInfo ? (
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">Linked Client Purchase Order</h4>
              <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100 text-xs">
                <div className="flex justify-between py-2 px-3">
                  <span className="text-gray-500 font-medium">PO Number</span>
                  <span className="font-mono text-blue-700 font-bold">{selectedPoInfo.poNumber}</span>
                </div>
                <div className="flex justify-between py-2 px-3">
                  <span className="text-gray-500 font-medium">Total Contract Value</span>
                  <span className="font-mono text-gray-900 font-semibold">${Number(selectedPoInfo.totalValueUsd || 0).toLocaleString()}</span>
                </div>
                <div className="flex justify-between py-2 px-3">
                  <span className="text-gray-500 font-medium">Total Invoiced to Date</span>
                  <span className="font-mono text-blue-600 font-semibold">${Number(selectedPoInfo.invoicedUsd || 0).toLocaleString()}</span>
                </div>
                <div className="flex justify-between py-2 px-3">
                  <span className="text-gray-500 font-medium">Remaining Headroom</span>
                  <span className="font-mono text-emerald-700 font-semibold">${Number(selectedPoInfo.remainingUsd || 0).toLocaleString()}</span>
                </div>
                <div className="flex justify-between py-2 px-3">
                  <span className="text-gray-500 font-medium">Contract Status</span>
                  <FinanceStatusBadge status={selectedPoInfo.status || 'Active'} />
                </div>
              </div>
            </div>
          ) : selectedInvoice.linkedPo ? (
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">Linked Client Purchase Order</h4>
              <div className="bg-white rounded-xl border border-gray-200 p-3 text-xs flex items-center justify-between">
                <span className="text-gray-500">PO Number:</span>
                <span className="font-mono font-bold text-blue-700">{selectedInvoice.linkedPo}</span>
              </div>
            </div>
          ) : null}

          {/* Invoice Line Items & Tax Breakdown */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">Line Items & Tax Breakdown</h4>
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden text-xs">
              <div className="p-3 bg-gray-50/50 border-b border-gray-100 flex justify-between font-semibold text-gray-700">
                <span>Deliverable / Scope Item</span>
                <span>Amount</span>
              </div>
              <div className="p-3 flex justify-between items-start border-b border-gray-100">
                <div>
                  <span className="font-bold text-gray-900 block">{selectedInvoice.milestone || 'Milestone Deliverable'}</span>
                  <span className="text-[10px] text-gray-400">Fixed contract milestone billing</span>
                </div>
                <span className="font-mono font-bold text-gray-900">
                  ${Number(selectedInvoice.calculatedTotalUsd || 0).toLocaleString()}
                </span>
              </div>
              <div className="p-3 space-y-1.5 bg-gray-50/30 text-xs">
                <div className="flex justify-between text-gray-500">
                  <span>Subtotal (Net):</span>
                  <span className="font-mono">${Number(selectedInvoice.calculatedTotalUsd || 0).toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-gray-500">
                  <span>Tax Rate ({selectedInvoice.taxPercent || 0}%):</span>
                  <span className="font-mono">${Math.round(((selectedInvoice.calculatedTotalUsd || 0) * (selectedInvoice.taxPercent || 0)) / 100).toLocaleString()}</span>
                </div>
                <div className="flex justify-between font-bold text-gray-900 pt-1 border-t border-gray-200 text-sm">
                  <span>Total Due:</span>
                  <span className="font-mono">${Number(selectedInvoice.calculatedTotalUsd || 0).toLocaleString()}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Payment History (Related Receipts) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">Payment History ({selectedReceipts.length})</h4>
              <Link to="/finance/receipts" className="text-[11px] font-semibold text-blue-600 hover:underline">
                View in Receipts →
              </Link>
            </div>

            {selectedReceipts.length === 0 ? (
              <div className="p-4 bg-gray-50 rounded-xl border border-gray-100 text-center text-xs text-gray-500">
                No receipts recorded yet for this invoice.
              </div>
            ) : (
              <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100 text-xs">
                {selectedReceipts.map((rcpt) => (
                  <div key={rcpt.id} className="p-3 flex items-center justify-between">
                    <div>
                      <span className="font-mono font-bold text-gray-900 block">{rcpt.reference || rcpt.id}</span>
                      <span className="text-[10px] text-gray-400 font-mono">
                        {formatDate(rcpt.date)} • {rcpt.mode || 'Wire Remittance'}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="font-mono font-bold text-emerald-700 block">
                        +${Number(rcpt.amountUsd || 0).toLocaleString()}
                      </span>
                      <span className="text-[10px] text-emerald-600 font-semibold">{rcpt.status || 'Settled'}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Audit History */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">Audit Trail</h4>
            {loadingAudit ? (
              <div className="space-y-2">
                <Skeleton className="h-10 w-full rounded-xl" />
                <Skeleton className="h-10 w-full rounded-xl" />
              </div>
            ) : auditLogs.length === 0 ? (
              <div className="p-4 bg-gray-50 rounded-xl border border-gray-100 text-center text-xs text-gray-500">
                No audit events recorded for this invoice.
              </div>
            ) : (
              <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100 text-xs max-h-48 overflow-y-auto">
                {auditLogs.map((log) => (
                  <div key={log.id} className="p-2.5 space-y-0.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-gray-800 text-[11px]">{log.action}</span>
                      <span className="text-[10px] text-gray-400 font-mono">
                        {new Date(log.timestamp).toLocaleDateString()} {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div className="text-[10px] text-gray-500 truncate">
                      By: <span className="font-medium text-gray-700">{log.userName || log.userEmail}</span>
                    </div>
                    {log.reason && (
                      <div className="text-[10px] text-rose-600 font-medium italic">Reason: {log.reason}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </FinanceDetailDrawer>
      )}

      {/* Generation Modal */}
      <GenerateInvoiceModal
        isOpen={createInvoiceOpen}
        onClose={() => setCreateInvoiceOpen(false)}
        onSave={handleCreateInvoice}
        clientPos={clientPos}
        clients={masterDirectory.filter((d) => d.category === 'Client')}
        exchangeRates={exchangeRates}
        existingInvoices={rawInvoices}
      />

      {/* Edit Invoice Modal */}
      <EditInvoiceModal
        isOpen={editInvoiceOpen}
        onClose={() => setEditInvoiceOpen(false)}
        invoice={selectedInvoiceForEdit}
        clientPos={clientPos}
        onSave={handleSaveEdit}
      />

      {/* Preview Sample / PDF Modal */}
      <SampleInvoiceModal
        isOpen={sampleInvoiceOpen}
        onClose={() => setSampleInvoiceOpen(false)}
        invoice={selectedInvoiceForSample}
      />

      {/* Void Invoice Modal (Mandatory reason) */}
      <VoidEntityModal
        isOpen={voidModalOpen}
        onClose={() => setVoidModalOpen(false)}
        entity={invoiceToVoid}
        entityType="Invoice"
        onConfirm={handleConfirmVoid}
      />

      {/* Record Payment Received Modal */}
      <RecordPaymentReceivedModal
        isOpen={recordPaymentOpen}
        onClose={() => {
          setRecordPaymentOpen(false);
          setPaymentPresetInvoice(null);
        }}
        invoices={enrichedInvoices.filter((i) => !isInvoiceVoid(i) && i.calculatedBalanceUsd > 0)}
        paymentsReceived={paymentsReceived}
        cashAccounts={data.cashAccounts || []}
        exchangeRates={exchangeRates}
        onSave={handleSavePayment}
      />
      </div>
    </div>
  );
}
