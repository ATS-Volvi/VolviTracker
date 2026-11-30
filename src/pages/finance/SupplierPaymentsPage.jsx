import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  fetchFinanceData,
  subscribeFinanceData,
  apiRecordSupplierPayment,
  apiApproveSupplierPayment,
  apiRejectSupplierPayment,
  apiVoidPaymentMade,
  apiDeletePaymentMade
} from '../../services/financeApi';
import { exportPaymentsMadeToSpreadsheet } from './financeExports';
import {
  FinancePageHeader,
  FinanceKpiCards,
  FinanceFilterBar,
  FinanceDataTable,
  FinanceStatusBadge,
  FinanceDetailDrawer
} from '../../components/finance/common';
import { FinanceLoadingSpinner, FinanceErrorBanner } from '../../components/finance/FinancePageStatus';

// Modals
import RecordSupplierPaymentModal from './modals/RecordSupplierPaymentModal';
import SamplePaymentVoucherModal from './modals/SamplePaymentVoucherModal';
import RejectInvoiceModal from './modals/RejectInvoiceModal';
import { VoidEntityModal } from './modals/VoidEntityModal';

/**
 * SupplierPaymentsPage
 * 
 * Route: /finance/payments
 * Reference: RazorpayX Vendor Payments and Zoho Books Payments Made.
 * 
 * Purpose: Track outgoing payments to suppliers, manage payment approvals,
 * schedule disbursements, and reconcile payments against supplier bills.
 */
export default function SupplierPaymentsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [data, setData] = useState({
    paymentsMade: [],
    supplierPos: [],
    supplierInvoices: [],
    cashAccounts: [],
    exchangeRates: { USD: 1.0, INR: 83.2, AED: 3.67, SAR: 3.75 }
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [search, setSearch] = useState('');
  const [currency, setCurrency] = useState('ALL');
  const [vendorFilter, setVendorFilter] = useState('ALL');
  const [modeFilter, setModeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [bankAccountFilter, setBankAccountFilter] = useState('ALL');
  const [dateRange, setDateRange] = useState({ start: '', end: '' });

  // Modals state
  const [recordPaymentOpen, setRecordPaymentOpen] = useState(false);
  const [voucherModalOpen, setVoucherModalOpen] = useState(false);
  const [selectedPaymentForVoucher, setSelectedPaymentForVoucher] = useState(null);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [paymentToReject, setPaymentToReject] = useState(null);
  const [voidModalOpen, setVoidModalOpen] = useState(false);
  const [paymentToVoid, setPaymentToVoid] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedPaymentForDrawer, setSelectedPaymentForDrawer] = useState(null);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetchFinanceData();
      setData(res);
    } catch (err) {
      console.error('[SupplierPayments] Error loading data:', err);
      setError(err.message || 'Failed to load payments made.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const unsub = subscribeFinanceData((updated) => setData(updated));
    return unsub;
  }, []);

  const paymentsMade = data.paymentsMade || [];
  const supplierPos = data.supplierPos || [];
  const supplierInvoices = data.supplierInvoices || [];
  const cashAccounts = data.cashAccounts || [];

  // Vendor options list
  const vendorOptions = useMemo(() => {
    const set = new Set();
    paymentsMade.forEach((p) => p.supplierName && set.add(p.supplierName.trim()));
    supplierPos.forEach((p) => p.supplierName && set.add(p.supplierName.trim()));
    supplierInvoices.forEach((i) => i.supplierName && set.add(i.supplierName.trim()));
    return Array.from(set).filter(Boolean).sort();
  }, [paymentsMade, supplierPos, supplierInvoices]);

  // Payment modes list
  const modeOptions = useMemo(() => {
    const set = new Set();
    paymentsMade.forEach((p) => p.mode && set.add(p.mode));
    return Array.from(set).filter(Boolean).sort();
  }, [paymentsMade]);

  // Bank account options list
  const bankAccountOptions = useMemo(() => {
    return cashAccounts.map((a) => a.accountName);
  }, [cashAccounts]);

  // Filtered payments list
  const filteredPayments = useMemo(() => {
    return paymentsMade.filter((pmt) => {
      if (search) {
        const q = search.toLowerCase();
        const ref = String(pmt.reference || '').toLowerCase();
        const id = String(pmt.id || '').toLowerCase();
        const sup = String(pmt.supplierName || '').toLowerCase();
        const po = String(pmt.supplierPoNumber || '').toLowerCase();
        const inv = String(pmt.supplierInvoiceNumber || '').toLowerCase();
        const notes = String(pmt.notes || '').toLowerCase();
        if (!ref.includes(q) && !id.includes(q) && !sup.includes(q) && !po.includes(q) && !inv.includes(q) && !notes.includes(q)) {
          return false;
        }
      }

      if (currency !== 'ALL' && pmt.currency !== currency) {
        return false;
      }

      if (vendorFilter !== 'ALL' && pmt.supplierName !== vendorFilter) {
        return false;
      }

      if (modeFilter !== 'ALL' && pmt.mode !== modeFilter) {
        return false;
      }

      if (bankAccountFilter !== 'ALL') {
        const acc = cashAccounts.find((a) => a.id === pmt.accountId);
        if (acc?.accountName !== bankAccountFilter && pmt.accountName !== bankAccountFilter) {
          return false;
        }
      }

      // Date range filter
      const pmtDate = pmt.date || '';
      if (dateRange.start && pmtDate && pmtDate < dateRange.start) return false;
      if (dateRange.end && pmtDate && pmtDate > dateRange.end) return false;

      // Status filters
      if (statusFilter !== 'ALL') {
        const isVoid = pmt.status === 'Void' || pmt.status === 'Reversed' || pmt.isVoid;
        const isPendingApproval = pmt.approvalStatus === 'Pending Approval' || pmt.status === 'Pending Approval';
        const isApproved = pmt.approvalStatus === 'Approved';
        const isScheduled = pmt.status === 'Scheduled' || pmt.approvalStatus === 'Scheduled';
        const isPaid = (pmt.status === 'Paid' || pmt.status === 'Settled') && !isVoid;
        const isFailed = pmt.status === 'Failed';
        const isRejected = pmt.status === 'Rejected' || pmt.approvalStatus === 'Rejected';

        if (statusFilter === 'Pending Approval') return isPendingApproval;
        if (statusFilter === 'Scheduled') return isScheduled;
        if (statusFilter === 'Paid') return isPaid;
        if (statusFilter === 'Failed') return isFailed;
        if (statusFilter === 'Reversed' || statusFilter === 'Void') return isVoid;
        if (statusFilter === 'Rejected') return isRejected;
        if (pmt.status !== statusFilter && pmt.approvalStatus !== statusFilter) return false;
      }

      return true;
    });
  }, [paymentsMade, search, currency, vendorFilter, modeFilter, bankAccountFilter, dateRange, statusFilter, cashAccounts]);

  // Top 5 KPI Cards Calculations
  const kpis = useMemo(() => {
    const now = new Date();
    const currentMonthPrefix = now.toISOString().slice(0, 7); // YYYY-MM

    // 1. Total Paid This Month
    const paidThisMonth = paymentsMade
      .filter((p) => (p.status === 'Paid' || p.status === 'Settled') && !p.isVoid && (p.date || '').startsWith(currentMonthPrefix))
      .reduce((sum, p) => sum + (Number(p.amountUsd) || 0), 0);

    // 2. Scheduled Payments
    const scheduledTotal = paymentsMade
      .filter((p) => p.status === 'Scheduled' && !p.isVoid)
      .reduce((sum, p) => sum + (Number(p.amountUsd) || 0), 0);
    const scheduledCount = paymentsMade.filter((p) => p.status === 'Scheduled' && !p.isVoid).length;

    // 3. Pending Approval
    const pendingApprovalTotal = paymentsMade
      .filter((p) => (p.approvalStatus === 'Pending Approval' || p.status === 'Pending Approval') && !p.isVoid)
      .reduce((sum, p) => sum + (Number(p.amountUsd) || 0), 0);
    const pendingApprovalCount = paymentsMade.filter(
      (p) => (p.approvalStatus === 'Pending Approval' || p.status === 'Pending Approval') && !p.isVoid
    ).length;

    // 4. Failed Payments
    const failedCount = paymentsMade.filter((p) => p.status === 'Failed').length;

    // 5. Total Payment Transactions
    const totalTransactionsCount = paymentsMade.filter((p) => p.status !== 'Void' && !p.isVoid).length;
    const totalDisbursedLifetime = paymentsMade
      .filter((p) => (p.status === 'Paid' || p.status === 'Settled') && !p.isVoid)
      .reduce((sum, p) => sum + (Number(p.amountUsd) || 0), 0);

    return [
      {
        id: 'paid-this-month',
        label: 'TOTAL PAID THIS MONTH',
        value: paidThisMonth,
        icon: 'payments',
        iconColor: 'text-emerald-500',
        subtext: `Cleared in ${currentMonthPrefix}`,
        subtextColor: 'text-emerald-600'
      },
      {
        id: 'scheduled-pmts',
        label: 'SCHEDULED PAYMENTS',
        value: scheduledTotal,
        icon: 'event_upcoming',
        iconColor: 'text-blue-500',
        subtext: `${scheduledCount} future disbursements`,
        subtextColor: 'text-blue-600'
      },
      {
        id: 'pending-approval',
        label: 'PENDING APPROVAL',
        value: pendingApprovalTotal,
        icon: 'fact_check',
        iconColor: 'text-amber-500',
        subtext: `${pendingApprovalCount} awaiting signoff`,
        subtextColor: pendingApprovalCount > 0 ? 'text-amber-600 font-bold' : 'text-gray-500'
      },
      {
        id: 'failed-pmts',
        label: 'FAILED PAYMENTS',
        value: failedCount,
        formatCurrency: false,
        icon: 'cancel',
        iconColor: 'text-rose-500',
        subtext: failedCount > 0 ? 'Require immediate retry' : 'Zero transaction failures',
        subtextColor: failedCount > 0 ? 'text-rose-600 font-bold' : 'text-emerald-600'
      },
      {
        id: 'total-txns',
        label: 'TOTAL TRANSACTIONS',
        value: totalTransactionsCount,
        formatCurrency: false,
        icon: 'receipt_long',
        iconColor: 'text-indigo-500',
        subtext: `$${totalDisbursedLifetime.toLocaleString()} lifetime cleared`,
        subtextColor: 'text-indigo-600'
      }
    ];
  }, [paymentsMade]);

  // Handlers
  const handleSavePayment = async (payload) => {
    try {
      await apiRecordSupplierPayment(payload);
      addToast(`Payment disbursement recorded successfully!`, 'success');
      loadData();
    } catch (err) {
      addToast(err.message || 'Failed to record payment.', 'error');
    }
  };

  const handleApprovePayment = async (pmt) => {
    try {
      await apiApproveSupplierPayment(pmt.id);
      addToast(`Payment ${pmt.reference || pmt.id} approved and disbursed!`, 'success');
      loadData();
    } catch (err) {
      addToast(err.message || 'Failed to approve payment.', 'error');
    }
  };

  const handleConfirmReject = async (id, reason) => {
    try {
      await apiRejectSupplierPayment(id, reason);
      addToast(`Payment disbursement rejected!`, 'success');
      setRejectModalOpen(false);
      setPaymentToReject(null);
      loadData();
    } catch (err) {
      addToast(err.message || 'Failed to reject payment.', 'error');
    }
  };

  const handleConfirmVoid = async (reason) => {
    if (!paymentToVoid) return;
    try {
      await apiVoidPaymentMade(paymentToVoid.id, reason);
      addToast(`Payment ${paymentToVoid.reference || paymentToVoid.id} reversed!`, 'success');
      setVoidModalOpen(false);
      setPaymentToVoid(null);
      loadData();
    } catch (err) {
      addToast(err.message || 'Failed to void payment.', 'error');
    }
  };

  const handleViewVoucher = (pmt) => {
    setSelectedPaymentForVoucher(pmt);
    setVoucherModalOpen(true);
  };

  const handleViewDrawer = (pmt) => {
    const acc = cashAccounts.find((a) => a.id === pmt.accountId) || { accountName: pmt.accountName || 'Primary Operating Account' };
    setSelectedPaymentForDrawer({
      id: pmt.id,
      title: `Payment ${pmt.reference || pmt.id}`,
      type: 'Supplier Payment',
      reference: pmt.reference,
      date: pmt.date,
      amount: pmt.amountUsd,
      currency: pmt.currency || 'USD',
      status: pmt.status,
      supplierName: pmt.supplierName,
      supplierPoNumber: pmt.supplierPoNumber,
      supplierInvoiceNumber: pmt.supplierInvoiceNumber,
      accountName: acc.accountName,
      mode: pmt.mode,
      notes: pmt.notes,
      approvalStatus: pmt.approvalStatus,
      allocations: pmt.allocations || []
    });
    setDrawerOpen(true);
  };

  // Status Filter options
  const statusOptions = [
    'Paid',
    'Pending Approval',
    'Scheduled',
    'Failed',
    'Rejected',
    'Reversed'
  ];

  // Table Columns
  const columns = [
    {
      key: 'reference',
      label: 'Payment Ref & ID',
      sortable: true,
      render: (row) => {
        const isVoid = row.status === 'Void' || row.status === 'Reversed' || row.isVoid;
        return (
          <div>
            <button
              onClick={() => handleViewVoucher(row)}
              type="button"
              className={`font-mono font-bold block text-left hover:underline ${
                isVoid ? 'line-through text-slate-400' : 'text-indigo-700'
              }`}
            >
              {row.reference || row.id}
            </button>
            <span className="text-[10px] text-gray-400 font-mono block">ID: {row.id}</span>
          </div>
        );
      }
    },
    {
      key: 'date',
      label: 'Disbursement Date',
      sortable: true,
      render: (row) => (
        <div>
          <span className="font-mono text-xs text-gray-700 block whitespace-nowrap">
            {row.date || '—'}
          </span>
          {row.scheduledDate && row.status === 'Scheduled' && (
            <span className="text-[10px] text-blue-600 font-semibold block">
              Scheduled: {row.scheduledDate}
            </span>
          )}
        </div>
      )
    },
    {
      key: 'supplierName',
      label: 'Supplier / Vendor',
      sortable: true,
      render: (row) => <span className="font-bold text-gray-900 block">{row.supplierName}</span>
    },
    {
      key: 'supplierInvoiceNumber',
      label: 'Settled Bill #',
      render: (row) => {
        const invs = row.supplierInvoiceNumber || (row.allocations?.map((a) => a.invoiceNumber).join(', ')) || 'Unallocated Advance';
        return (
          <span className="font-mono text-xs text-gray-800 block truncate max-w-xs" title={invs}>
            {invs}
          </span>
        );
      }
    },
    {
      key: 'supplierPoNumber',
      label: 'Linked PO',
      render: (row) => (
        <span className="font-mono text-xs text-gray-600 block">
          {row.supplierPoNumber || 'Unlinked'}
        </span>
      )
    },
    {
      key: 'mode',
      label: 'Payment Method',
      render: (row) => (
        <span className="text-gray-700 text-xs block truncate max-w-xs" title={row.mode}>
          {row.mode || 'Bank Wire'}
        </span>
      )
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
      label: 'Amount (USD)',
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
      key: 'accountId',
      label: 'Bank Account',
      render: (row) => {
        const acc = cashAccounts.find((a) => a.id === row.accountId);
        return (
          <span className="text-xs text-gray-600 truncate block max-w-xs" title={acc?.accountName || row.accountName}>
            {acc?.accountName || row.accountName || 'Primary Operating A/C'}
          </span>
        );
      }
    },
    {
      key: 'approvalStatus',
      label: 'Approval',
      align: 'center',
      render: (row) => <FinanceStatusBadge status={row.approvalStatus || 'Approved'} />
    },
    {
      key: 'status',
      label: 'Payment Status',
      align: 'center',
      render: (row) => <FinanceStatusBadge status={row.status || 'Paid'} />
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      sortable: false,
      render: (row) => {
        const isVoid = row.status === 'Void' || row.status === 'Reversed' || row.isVoid;
        const isPending = row.approvalStatus === 'Pending Approval' || row.status === 'Pending Approval';

        return (
          <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
            {/* View Voucher Specimen */}
            <button
              type="button"
              onClick={() => handleViewVoucher(row)}
              className="p-1 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition"
              title="Print Payment Voucher"
            >
              <span className="material-symbols-outlined text-[17px]">print</span>
            </button>

            {/* View Details Drawer */}
            <button
              type="button"
              onClick={() => handleViewDrawer(row)}
              className="p-1 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition"
              title="View Payment Breakdown"
            >
              <span className="material-symbols-outlined text-[17px]">visibility</span>
            </button>

            {/* Approve Action */}
            {isPending && !isVoid && (
              <button
                type="button"
                onClick={() => handleApprovePayment(row)}
                className="px-2 py-0.5 text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md transition flex items-center gap-1 shadow-2xs"
                title="Approve & Disburse"
              >
                <span className="material-symbols-outlined text-[13px]">check</span>
                <span>Approve</span>
              </button>
            )}

            {/* Reject Action */}
            {isPending && !isVoid && (
              <button
                type="button"
                onClick={() => {
                  setPaymentToReject({ id: row.id, invoiceNumber: row.reference || row.id, supplierName: row.supplierName });
                  setRejectModalOpen(true);
                }}
                className="p-1 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                title="Reject Payment"
              >
                <span className="material-symbols-outlined text-[17px]">block</span>
              </button>
            )}

            {/* Reverse / Void Action */}
            {!isVoid && (
              <button
                type="button"
                onClick={() => {
                  setPaymentToVoid(row);
                  setVoidModalOpen(true);
                }}
                className="p-1 text-gray-400 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition"
                title="Reverse / Void Payment"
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
        title="Payments"
        description="Manage supplier payments, payment approvals and transaction history."
        module="AP"
        moduleName="Accounts Payable"
        primaryAction={{
          label: 'Record Supplier Payment',
          icon: 'payments',
          onClick: () => setRecordPaymentOpen(true)
        }}
        secondaryAction={{
          label: 'Export Ledger (Excel)',
          icon: 'table_view',
          onClick: () => exportPaymentsMadeToSpreadsheet(filteredPayments, 'xlsx')
        }}
        exportActions={[
          {
            label: 'Export Ledger (CSV)',
            icon: 'description',
            onClick: () => exportPaymentsMadeToSpreadsheet(filteredPayments, 'csv')
          }
        ]}
      />

      {error && <FinanceErrorBanner message={error} onRetry={loadData} />}

      {/* Top 5 KPI Cards */}
      <FinanceKpiCards cards={kpis} loading={loading} />

      {/* Filter Bar */}
      <FinanceFilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by payment reference, supplier, PO, or bill #..."
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        statusOptions={statusOptions}
        statusLabel="Status"
        entityFilter={vendorFilter}
        onEntityFilterChange={setVendorFilter}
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
          setVendorFilter('ALL');
          setModeFilter('ALL');
          setStatusFilter('ALL');
          setBankAccountFilter('ALL');
          setDateRange({ start: '', end: '' });
        }}
      />

      {/* Payment Register Table */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-gray-500 px-1">
          <span className="font-semibold text-gray-700">
            Supplier Payment Register ({filteredPayments.length} disbursements)
          </span>
          <span className="font-mono text-gray-400">
            Real-time cashbook sync & multi-bill settlement
          </span>
        </div>

        <FinanceDataTable
          columns={columns}
          data={filteredPayments}
          loading={loading}
          emptyTitle="No supplier payments found"
          emptyDescription="There are no outgoing payments matching your search criteria. Click 'Record Supplier Payment' to issue a new disbursement."
        />
      </div>

      {/* Record & Schedule Payment Modal */}
      <RecordSupplierPaymentModal
        isOpen={recordPaymentOpen}
        onClose={() => setRecordPaymentOpen(false)}
        supplierPos={supplierPos}
        supplierInvoices={supplierInvoices}
        cashAccounts={cashAccounts}
        exchangeRates={data.exchangeRates}
        onSave={handleSavePayment}
      />

      {/* Payment Voucher Modal */}
      <SamplePaymentVoucherModal
        isOpen={voucherModalOpen}
        onClose={() => {
          setVoucherModalOpen(false);
          setSelectedPaymentForVoucher(null);
        }}
        payment={selectedPaymentForVoucher}
        cashAccounts={cashAccounts}
      />

      {/* Reject Payment Modal */}
      <RejectInvoiceModal
        isOpen={rejectModalOpen}
        onClose={() => {
          setRejectModalOpen(false);
          setPaymentToReject(null);
        }}
        invoice={paymentToReject}
        onReject={handleConfirmReject}
      />

      {/* Void / Reverse Payment Modal */}
      <VoidEntityModal
        isOpen={voidModalOpen}
        onClose={() => {
          setVoidModalOpen(false);
          setPaymentToVoid(null);
        }}
        entityType="Supplier Payment"
        entityIdentifier={paymentToVoid ? `${paymentToVoid.reference || paymentToVoid.id} (${paymentToVoid.supplierName})` : ''}
        onConfirm={handleConfirmVoid}
      />

      {/* Payment Details Drawer */}
      <FinanceDetailDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={selectedPaymentForDrawer?.title || 'Payment Details'}
        data={
          selectedPaymentForDrawer
            ? [
                { label: 'Reference Number', value: selectedPaymentForDrawer.reference },
                { label: 'Disbursement Date', value: selectedPaymentForDrawer.date },
                { label: 'Supplier / Vendor', value: selectedPaymentForDrawer.supplierName },
                {
                  label: 'Disbursed Amount',
                  value: `${selectedPaymentForDrawer.currency} $${Number(selectedPaymentForDrawer.amount || 0).toLocaleString()}`
                },
                { label: 'Settled Bill #', value: selectedPaymentForDrawer.supplierInvoiceNumber || 'Unallocated Advance' },
                { label: 'Linked PO', value: selectedPaymentForDrawer.supplierPoNumber || 'Unlinked' },
                { label: 'Bank Account', value: selectedPaymentForDrawer.accountName },
                { label: 'Payment Method', value: selectedPaymentForDrawer.mode },
                { label: 'Approval Status', value: selectedPaymentForDrawer.approvalStatus || 'Approved' },
                { label: 'Payment Status', value: selectedPaymentForDrawer.status },
                { label: 'Notes', value: selectedPaymentForDrawer.notes || '—' }
              ]
            : []
        }
      />
      </div>
    </div>
  );
}
