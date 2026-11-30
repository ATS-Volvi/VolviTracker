import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  fetchFinanceData,
  subscribeFinanceData,
  apiCreateSupplierInvoice,
  apiUpdateSupplierInvoice,
  apiVoidSupplierInvoice,
  apiRejectSupplierInvoice,
  apiRecordSupplierPayment
} from '../../services/financeApi';
import { exportSupplierInvoicesToSpreadsheet } from './financeExports';
import {
  FinancePageHeader,
  FinanceKpiCards,
  FinanceFilterBar,
  FinanceDataTable,
  FinanceStatusBadge
} from '../../components/finance/common';
import { FinanceLoadingSpinner, FinanceErrorBanner } from '../../components/finance/FinancePageStatus';

// Modals
import RecordSupplierInvoiceModal from './modals/RecordSupplierInvoiceModal';
import EditSupplierInvoiceModal from './modals/EditSupplierInvoiceModal';
import ThreeWayMatchModal from './modals/ThreeWayMatchModal';
import RecordSupplierPaymentModal from './modals/RecordSupplierPaymentModal';
import SupplierInvoiceDetailModal from './modals/SupplierInvoiceDetailModal';
import RejectInvoiceModal from './modals/RejectInvoiceModal';
import { VoidEntityModal } from './modals/VoidEntityModal';

/**
 * SupplierInvoicesPage
 * 
 * Route: /finance/supplier-invoices
 * Reference: Odoo Vendor Bills and Zoho Books Bills
 * 
 * Purpose: Manage actual invoices received from suppliers, track liabilities,
 * and connect supplier bills to purchase orders and goods/services received.
 */
export default function SupplierInvoicesPage() {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [data, setData] = useState({
    supplierInvoices: [],
    supplierPos: [],
    paymentsMade: [],
    cashAccounts: [],
    exchangeRates: { USD: 1.0, INR: 83.2, AED: 3.67, SAR: 3.75 }
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [search, setSearch] = useState('');
  const [currency, setCurrency] = useState('ALL');
  const [supplierFilter, setSupplierFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [dateRange, setDateRange] = useState({ start: '', end: '' });

  // Modals state
  const [recordBillOpen, setRecordBillOpen] = useState(false);
  const [editBillOpen, setEditBillOpen] = useState(false);
  const [selectedBillForEdit, setSelectedBillForEdit] = useState(null);
  const [threeWayMatchOpen, setThreeWayMatchOpen] = useState(false);
  const [matchPresetInvoice, setMatchPresetInvoice] = useState(null);
  const [voidModalOpen, setVoidModalOpen] = useState(false);
  const [billToVoid, setBillToVoid] = useState(null);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [billToReject, setBillToReject] = useState(null);
  const [recordPaymentOpen, setRecordPaymentOpen] = useState(false);
  const [paymentPresetBill, setPaymentPresetBill] = useState(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedBillForDetail, setSelectedBillForDetail] = useState(null);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetchFinanceData();
      setData(res);
    } catch (err) {
      console.error('[SupplierInvoices] Error loading data:', err);
      setError(err.message || 'Failed to load supplier invoices.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const unsub = subscribeFinanceData((updated) => setData(updated));
    return unsub;
  }, []);

  const supplierInvoices = data.supplierInvoices || [];
  const supplierPos = data.supplierPos || [];
  const paymentsMade = data.paymentsMade || [];

  // Vendor list for filter dropdown
  const vendorOptions = useMemo(() => {
    const set = new Set();
    supplierInvoices.forEach((i) => i.supplierName && set.add(i.supplierName));
    supplierPos.forEach((p) => p.supplierName && set.add(p.supplierName));
    return Array.from(set).sort();
  }, [supplierInvoices, supplierPos]);

  // Filtered invoices
  const filteredInvoices = useMemo(() => {
    const now = new Date();
    return supplierInvoices.filter((inv) => {
      if (search) {
        const q = search.toLowerCase();
        const num = String(inv.invoiceNumber || '').toLowerCase();
        const ref = String(inv.supplierReference || '').toLowerCase();
        const sup = String(inv.supplierName || '').toLowerCase();
        const po = String(inv.supplierPoNumber || '').toLowerCase();
        const item = String(inv.milestoneOrItem || '').toLowerCase();
        if (!num.includes(q) && !ref.includes(q) && !sup.includes(q) && !po.includes(q) && !item.includes(q)) {
          return false;
        }
      }

      if (currency !== 'ALL' && inv.currency !== currency) {
        return false;
      }

      if (supplierFilter !== 'ALL' && inv.supplierName !== supplierFilter) {
        return false;
      }

      // Date range filter
      const invDate = inv.issueDate || inv.date || '';
      if (dateRange.start && invDate && invDate < dateRange.start) return false;
      if (dateRange.end && invDate && invDate > dateRange.end) return false;

      // Status filters
      if (statusFilter !== 'ALL') {
        const isVoid = inv.status === 'Void' || inv.isVoid;
        const isRejected = inv.status === 'Rejected' || inv.matchStatus === 'Rejected';
        const isPaid = inv.status === 'Paid' || Number(inv.balanceUsd) <= 0.01;
        const isPartiallyPaid = inv.status === 'Partially Paid' || (Number(inv.paidUsd) > 0 && Number(inv.balanceUsd) > 0.01);
        const isUnpaid = (inv.status === 'Unpaid' || !inv.status) && Number(inv.paidUsd) <= 0.01 && !isVoid && !isRejected;
        const isOverdue = inv.dueDate && new Date(inv.dueDate) < now && Number(inv.balanceUsd) > 0.01 && !isVoid && !isRejected;
        const isPendingVerification = inv.matchStatus === 'Pending' || inv.matchStatus === 'Variance Hold';
        const isApproved = inv.matchStatus === 'Verified & Approved';

        if (statusFilter === 'Void') return isVoid;
        if (statusFilter === 'Draft') return inv.status === 'Draft';
        if (statusFilter === 'Pending Verification') return isPendingVerification && !isVoid;
        if (statusFilter === 'Approved') return isApproved && !isVoid;
        if (statusFilter === 'Partially Paid') return isPartiallyPaid && !isVoid;
        if (statusFilter === 'Unpaid') return isUnpaid;
        if (statusFilter === 'Paid') return isPaid && !isVoid;
        if (statusFilter === 'Overdue') return isOverdue;
        if (statusFilter === 'Rejected') return isRejected;
        if (inv.status !== statusFilter) return false;
      }

      return true;
    });
  }, [supplierInvoices, search, currency, supplierFilter, statusFilter, dateRange]);

  // Top 6 KPI Calculations
  const kpis = useMemo(() => {
    const active = supplierInvoices.filter((i) => i.status !== 'Void' && !i.isVoid && i.status !== 'Rejected');
    const now = new Date();
    const currentMonthPrefix = now.toISOString().slice(0, 7); // YYYY-MM

    // 1. Total Supplier Bills
    const totalBillsCount = active.length;
    const totalBilledAmount = active.reduce((sum, i) => sum + (Number(i.amountUsd) || 0), 0);

    // 2. Total Billed This Month
    const billedThisMonth = active
      .filter((i) => (i.issueDate || '').startsWith(currentMonthPrefix))
      .reduce((sum, i) => sum + (Number(i.amountUsd) || 0), 0);

    // 3. Outstanding Payables
    const outstandingPayables = active.reduce((sum, i) => sum + (Number(i.balanceUsd) || 0), 0);

    // 4. Overdue Payables
    const overduePayables = active
      .filter((i) => i.dueDate && new Date(i.dueDate) < now && Number(i.balanceUsd) > 0.01)
      .reduce((sum, i) => sum + (Number(i.balanceUsd) || 0), 0);

    // 5. Pending Approval / Verification
    const pendingApprovalCount = active.filter(
      (i) => i.matchStatus === 'Pending' || i.matchStatus === 'Variance Hold' || i.status === 'Pending'
    ).length;

    // 6. Paid Bills
    const paidBillsCount = active.filter((i) => i.status === 'Paid' || Number(i.balanceUsd) <= 0.01).length;

    return [
      {
        id: 'total-bills',
        label: 'TOTAL SUPPLIER BILLS',
        value: totalBilledAmount,
        icon: 'receipt_long',
        iconColor: 'text-indigo-500',
        subtext: `${totalBillsCount} active bills posted`,
        subtextColor: 'text-indigo-600'
      },
      {
        id: 'billed-month',
        label: 'BILLED THIS MONTH',
        value: billedThisMonth,
        icon: 'calendar_month',
        iconColor: 'text-blue-500',
        subtext: `Month ${currentMonthPrefix}`,
        subtextColor: 'text-blue-600'
      },
      {
        id: 'outstanding-payables',
        label: 'OUTSTANDING PAYABLES',
        value: outstandingPayables,
        icon: 'pending',
        iconColor: 'text-amber-500',
        subtext: 'Current vendor liabilities',
        subtextColor: 'text-amber-600'
      },
      {
        id: 'overdue-payables',
        label: 'OVERDUE PAYABLES',
        value: overduePayables,
        icon: 'warning',
        iconColor: 'text-rose-500',
        subtext: 'Past agreed credit terms',
        subtextColor: overduePayables > 0 ? 'text-rose-600 font-bold' : 'text-emerald-600'
      },
      {
        id: 'pending-approval',
        label: 'PENDING APPROVAL',
        value: pendingApprovalCount,
        formatCurrency: false,
        icon: 'fact_check',
        iconColor: 'text-purple-500',
        subtext: 'Require 3-way match signoff',
        subtextColor: 'text-purple-600'
      },
      {
        id: 'paid-bills',
        label: 'PAID BILLS',
        value: paidBillsCount,
        formatCurrency: false,
        icon: 'check_circle',
        iconColor: 'text-emerald-500',
        subtext: 'Fully settled liabilities',
        subtextColor: 'text-emerald-600'
      }
    ];
  }, [supplierInvoices]);

  // Handlers
  const handleSaveBill = async (payload) => {
    try {
      await apiCreateSupplierInvoice(payload);
      addToast(`Vendor Bill ${payload.invoiceNumber} recorded successfully!`, 'success');
      loadData();
    } catch (err) {
      addToast(err.message || 'Failed to record bill.', 'error');
    }
  };

  const handleSaveEdit = async (updated) => {
    try {
      await apiUpdateSupplierInvoice(updated.id, updated);
      addToast(`Vendor Bill ${updated.invoiceNumber} updated!`, 'success');
      setEditBillOpen(false);
      loadData();
    } catch (err) {
      addToast(err.message || 'Failed to update bill.', 'error');
    }
  };

  const handleConfirmVoid = async (reason) => {
    if (!billToVoid) return;
    try {
      await apiVoidSupplierInvoice(billToVoid.id, reason);
      addToast(`Vendor Bill ${billToVoid.invoiceNumber} marked as Void!`, 'success');
      setVoidModalOpen(false);
      setBillToVoid(null);
      loadData();
    } catch (err) {
      addToast(err.message || 'Failed to void bill.', 'error');
    }
  };

  const handleConfirmReject = async (id, reason) => {
    try {
      await apiRejectSupplierInvoice(id, reason);
      addToast(`Vendor Bill rejected!`, 'success');
      setRejectModalOpen(false);
      setBillToReject(null);
      loadData();
    } catch (err) {
      addToast(err.message || 'Failed to reject bill.', 'error');
    }
  };

  const handleVerifyApproval = async ({ invoiceId, status, matchStatus, auditNotes }) => {
    try {
      const inv = supplierInvoices.find((i) => i.id === invoiceId);
      if (!inv) return;
      await apiUpdateSupplierInvoice(invoiceId, {
        ...inv,
        status: status || inv.status,
        matchStatus: matchStatus || 'Verified & Approved',
        notes: auditNotes ? `${inv.notes ? inv.notes + ' | ' : ''}${auditNotes}` : inv.notes
      });
      addToast(`3-Way Match verified and approved for ${inv.invoiceNumber}!`, 'success');
      setThreeWayMatchOpen(false);
      loadData();
    } catch (err) {
      addToast(err.message || 'Failed to approve bill.', 'error');
    }
  };

  const handlePayBill = (bill) => {
    setPaymentPresetBill(bill);
    setRecordPaymentOpen(true);
  };

  const handleSaveDisbursement = async (newPayment) => {
    try {
      const payload = {
        payment: {
          ...newPayment,
          supplierInvoiceNumber: paymentPresetBill?.invoiceNumber || '',
          supplierInvoiceId: paymentPresetBill?.id || ''
        },
        supplierPoId: paymentPresetBill?.supplierPoId || '',
        supplierInvoiceId: paymentPresetBill?.id || '',
        supplierInvoiceNumber: paymentPresetBill?.invoiceNumber || '',
        cashAccountId: newPayment.accountId
      };
      await apiRecordSupplierPayment(payload);
      addToast(`Payment ${newPayment.id} disbursed to ${newPayment.supplierName}!`, 'success');
      setRecordPaymentOpen(false);
      setPaymentPresetBill(null);
      loadData();
    } catch (err) {
      addToast(err.message || 'Failed to record disbursement.', 'error');
    }
  };

  const handleViewDetails = (bill) => {
    setSelectedBillForDetail(bill);
    setDetailModalOpen(true);
  };

  const handleLaunch3WayMatch = (bill) => {
    setMatchPresetInvoice(bill);
    setThreeWayMatchOpen(true);
  };

  // Status Filter options
  const statusOptions = [
    'Draft',
    'Pending Verification',
    'Approved',
    'Unpaid',
    'Partially Paid',
    'Paid',
    'Overdue',
    'Rejected',
    'Void'
  ];

  // Columns for data table
  const columns = [
    {
      key: 'invoiceNumber',
      label: 'Bill Number',
      sortable: true,
      render: (row) => {
        const isVoid = row.status === 'Void' || row.isVoid;
        return (
          <div>
            <button
              onClick={() => handleViewDetails(row)}
              type="button"
              className={`font-mono font-bold block text-left hover:underline ${
                isVoid ? 'line-through text-slate-400' : 'text-indigo-700'
              }`}
            >
              {row.invoiceNumber}
            </button>
            {row.attachmentUrl && (
              <span className="text-[10px] text-indigo-600 flex items-center gap-0.5 mt-0.5">
                <span className="material-symbols-outlined text-[12px]">attachment</span>
                <span>PDF Attached</span>
              </span>
            )}
          </div>
        );
      }
    },
    {
      key: 'supplierName',
      label: 'Supplier Name',
      sortable: true,
      render: (row) => <span className="font-bold text-gray-900 block">{row.supplierName}</span>
    },
    {
      key: 'supplierReference',
      label: 'Supplier Invoice Ref',
      render: (row) => (
        <span className="font-mono text-xs text-gray-700">
          {row.supplierReference || '—'}
        </span>
      )
    },
    {
      key: 'supplierPoNumber',
      label: 'Linked Supplier PO',
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-gray-800">
          {row.supplierPoNumber || 'Unlinked'}
        </span>
      )
    },
    {
      key: 'issueDate',
      label: 'Invoice Date',
      sortable: true,
      render: (row) => (
        <span className="font-mono text-xs text-gray-600 whitespace-nowrap">
          {row.issueDate || '—'}
        </span>
      )
    },
    {
      key: 'dueDate',
      label: 'Due Date',
      sortable: true,
      render: (row) => {
        const isOverdue =
          row.dueDate &&
          new Date(row.dueDate) < new Date() &&
          Number(row.balanceUsd) > 0.01 &&
          row.status !== 'Void' &&
          row.status !== 'Rejected';
        return (
          <span
            className={`font-mono text-xs whitespace-nowrap ${
              isOverdue ? 'text-rose-600 font-bold' : 'text-gray-600'
            }`}
          >
            {row.dueDate || '—'}
          </span>
        );
      }
    },
    {
      key: 'currency',
      label: 'Currency',
      align: 'center',
      render: (row) => (
        <span className="font-mono font-bold text-xs text-gray-700 bg-gray-100 px-1.5 py-0.5 rounded">
          {row.currency || 'USD'}
        </span>
      )
    },
    {
      key: 'amountUsd',
      label: 'Invoice Amount',
      align: 'right',
      sortable: true,
      render: (row) => (
        <div className="font-mono text-xs">
          <span className="font-bold text-gray-900 block">
            ${Number(row.amountUsd || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          {row.currency && row.currency !== 'USD' && (
            <span className="text-[10px] text-gray-400 block">
              {row.currency} {Number(row.amountNative || 0).toLocaleString()}
            </span>
          )}
        </div>
      )
    },
    {
      key: 'paidUsd',
      label: 'Amount Paid',
      align: 'right',
      sortable: true,
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-emerald-700">
          ${Number(row.paidUsd || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </span>
      )
    },
    {
      key: 'balanceUsd',
      label: 'Outstanding Balance',
      align: 'right',
      sortable: true,
      render: (row) => (
        <span
          className={`font-mono text-xs font-bold ${
            Number(row.balanceUsd) > 0 ? 'text-amber-700' : 'text-gray-500'
          }`}
        >
          ${Number(row.balanceUsd || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </span>
      )
    },
    {
      key: 'matchStatus',
      label: 'Verification Status',
      align: 'center',
      render: (row) => <FinanceStatusBadge status={row.matchStatus || 'Pending'} />
    },
    {
      key: 'status',
      label: 'Payment Status',
      align: 'center',
      render: (row) => <FinanceStatusBadge status={row.status || 'Unpaid'} />
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      sortable: false,
      render: (row) => {
        const isVoid = row.status === 'Void' || row.isVoid;
        const isRejected = row.status === 'Rejected' || row.matchStatus === 'Rejected';
        const isPaid = row.status === 'Paid' || Number(row.balanceUsd) <= 0.01;

        return (
          <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
            {/* View Details */}
            <button
              type="button"
              onClick={() => handleViewDetails(row)}
              className="p-1 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition"
              title="View Bill Details"
            >
              <span className="material-symbols-outlined text-[17px]">visibility</span>
            </button>

            {/* 3-Way Match Verification */}
            <button
              type="button"
              onClick={() => handleLaunch3WayMatch(row)}
              className="p-1 text-gray-400 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition"
              title="3-Way Match Audit & Verification"
            >
              <span className="material-symbols-outlined text-[17px]">verified_user</span>
            </button>

            {/* Disburse Payment */}
            {!isVoid && !isRejected && !isPaid && (
              <button
                type="button"
                onClick={() => handlePayBill(row)}
                className="px-2 py-0.5 text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md transition flex items-center gap-1 shadow-2xs"
                title="Disburse Payment"
              >
                <span className="material-symbols-outlined text-[14px]">payments</span>
                <span>Pay</span>
              </button>
            )}

            {/* Edit Bill */}
            {!isVoid && !isRejected && (
              <button
                type="button"
                onClick={() => {
                  setSelectedBillForEdit(row);
                  setEditBillOpen(true);
                }}
                className="p-1 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition"
                title="Edit Bill"
              >
                <span className="material-symbols-outlined text-[17px]">edit</span>
              </button>
            )}

            {/* Reject Bill */}
            {!isVoid && !isRejected && (
              <button
                type="button"
                onClick={() => {
                  setBillToReject(row);
                  setRejectModalOpen(true);
                }}
                className="p-1 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                title="Reject Bill"
              >
                <span className="material-symbols-outlined text-[17px]">block</span>
              </button>
            )}

            {/* Void Bill */}
            {!isVoid && (
              <button
                type="button"
                onClick={() => {
                  setBillToVoid(row);
                  setVoidModalOpen(true);
                }}
                className="p-1 text-gray-400 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition"
                title="Void Bill"
              >
                <span className="material-symbols-outlined text-[17px]">delete_sweep</span>
              </button>
            )}
          </div>
        );
      }
    }
  ];

  return (
    <div className="min-h-screen bg-[#FBFBFC] text-gray-900 pb-16">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
      {/* Page Header */}
      <FinancePageHeader
        title="Supplier Invoices"
        description="Manage vendor bills, invoice verification and outstanding liabilities."
        module="AP"
        moduleName="Accounts Payable"
        primaryAction={{
          label: 'Record Supplier Invoice',
          icon: 'add_shopping_cart',
          onClick: () => setRecordBillOpen(true)
        }}
        secondaryAction={{
          label: '3-Way Match Check',
          icon: 'verified_user',
          onClick: () => {
            if (supplierInvoices.length > 0) {
              handleLaunch3WayMatch(supplierInvoices[0]);
            } else {
              setThreeWayMatchOpen(true);
            }
          }
        }}
        exportActions={[
          {
            label: 'Export Vendor Bills (Excel)',
            icon: 'table_view',
            onClick: () => exportSupplierInvoicesToSpreadsheet(filteredInvoices, 'xlsx')
          },
          {
            label: 'Export Vendor Bills (CSV)',
            icon: 'description',
            onClick: () => exportSupplierInvoicesToSpreadsheet(filteredInvoices, 'csv')
          }
        ]}
      />

      {error && <FinanceErrorBanner message={error} onRetry={loadData} />}

      {/* Top 6 KPI Cards */}
      <FinanceKpiCards cards={kpis} loading={loading} />

      {/* Filter Bar with Status, Supplier, Currency, Date Range, Search & Reset */}
      <FinanceFilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by bill #, vendor ref, supplier name, or PO..."
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        statusOptions={statusOptions}
        statusLabel="Status"
        entityFilter={supplierFilter}
        onEntityFilterChange={setSupplierFilter}
        entityOptions={vendorOptions}
        entityLabel="Supplier"
        currencyFilter={currency}
        onCurrencyFilterChange={setCurrency}
        currencyOptions={['USD', 'AED', 'SAR', 'INR']}
        dateRange={dateRange}
        onDateRangeChange={setDateRange}
        onReset={() => {
          setSearch('');
          setCurrency('ALL');
          setSupplierFilter('ALL');
          setStatusFilter('ALL');
          setDateRange({ start: '', end: '' });
        }}
      />

      {/* Supplier Bills Register Table */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-gray-500 px-1">
          <span className="font-semibold text-gray-700">
            Vendor Bills Register ({filteredInvoices.length} bills)
          </span>
          <span className="font-mono text-gray-400">
            Real-time AP liabilities & 3-way match tracking
          </span>
        </div>

        <FinanceDataTable
          columns={columns}
          data={filteredInvoices}
          loading={loading}
          emptyTitle="No supplier invoices found"
          emptyDescription="There are no vendor bills matching your filters. Click 'Record Supplier Invoice' to intake a new bill."
        />
      </div>

      {/* Record Supplier Bill Modal */}
      <RecordSupplierInvoiceModal
        isOpen={recordBillOpen}
        onClose={() => setRecordBillOpen(false)}
        supplierPos={supplierPos}
        exchangeRates={data.exchangeRates}
        onSave={handleSaveBill}
      />

      {/* Edit Supplier Bill Modal */}
      <EditSupplierInvoiceModal
        isOpen={editBillOpen}
        onClose={() => {
          setEditBillOpen(false);
          setSelectedBillForEdit(null);
        }}
        invoice={selectedBillForEdit}
        onSave={handleSaveEdit}
      />

      {/* 3-Way Match Verification Modal */}
      <ThreeWayMatchModal
        isOpen={threeWayMatchOpen}
        onClose={() => {
          setThreeWayMatchOpen(false);
          setMatchPresetInvoice(null);
        }}
        supplierInvoice={matchPresetInvoice}
        supplierPo={
          matchPresetInvoice
            ? supplierPos.find((p) => p.poNumber === matchPresetInvoice.supplierPoNumber)
            : null
        }
        onVerify={handleVerifyApproval}
      />

      {/* Supplier Bill Detail Modal */}
      <SupplierInvoiceDetailModal
        isOpen={detailModalOpen}
        onClose={() => {
          setDetailModalOpen(false);
          setSelectedBillForDetail(null);
        }}
        invoice={selectedBillForDetail}
        supplierPo={
          selectedBillForDetail
            ? supplierPos.find((p) => p.poNumber === selectedBillForDetail.supplierPoNumber)
            : null
        }
        paymentsMade={paymentsMade}
        onPay={handlePayBill}
        onVerify={handleLaunch3WayMatch}
        onReject={(bill) => {
          setBillToReject(bill);
          setRejectModalOpen(true);
        }}
        onVoid={(bill) => {
          setBillToVoid(bill);
          setVoidModalOpen(true);
        }}
      />

      {/* Reject Supplier Bill Modal */}
      <RejectInvoiceModal
        isOpen={rejectModalOpen}
        onClose={() => {
          setRejectModalOpen(false);
          setBillToReject(null);
        }}
        invoice={billToReject}
        onReject={handleConfirmReject}
      />

      {/* Void Supplier Bill Modal */}
      <VoidEntityModal
        isOpen={voidModalOpen}
        onClose={() => {
          setVoidModalOpen(false);
          setBillToVoid(null);
        }}
        entityType="Supplier Invoice"
        entityIdentifier={billToVoid ? `${billToVoid.invoiceNumber} (${billToVoid.supplierName})` : ''}
        onConfirm={handleConfirmVoid}
      />

      {/* Disburse Payment Modal */}
      <RecordSupplierPaymentModal
        isOpen={recordPaymentOpen}
        onClose={() => {
          setRecordPaymentOpen(false);
          setPaymentPresetBill(null);
        }}
        supplierPos={supplierPos}
        cashAccounts={data.cashAccounts || []}
        exchangeRates={data.exchangeRates}
        presetPoNumber={paymentPresetBill?.supplierPoNumber || ''}
        onPaymentRecorded={handleSaveDisbursement}
      />
      </div>
    </div>
  );
}
