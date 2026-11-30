import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { fetchFinanceData, subscribeFinanceData } from '../../services/financeApi';
import {
  FinancePageHeader,
  FinanceKpiCards,
  FinanceFilterBar,
  FinanceDataTable,
  FinanceStatusBadge,
  FinanceDetailDrawer,
  formatFinanceCurrency
} from '../../components/finance/common';
import { FinanceLoadingSpinner, FinanceErrorBanner } from '../../components/finance/FinancePageStatus';
import { calculateSupplierStatement, getLocalDateString } from './financeCalcs';
import { exportSupplierStatementToSpreadsheet } from './financeExports';

// Modals
import SupplierStatementViewModal from './modals/SupplierStatementViewModal';
import RecordSupplierPaymentModal from './modals/RecordSupplierPaymentModal';
import SupplierInvoiceDetailModal from './modals/SupplierInvoiceDetailModal';
import SamplePaymentVoucherModal from './modals/SamplePaymentVoucherModal';

/**
 * SupplierStatementsPage
 * 
 * Route: /finance/supplier-statements
 * Reference: Zoho Books Vendor Statement of Account
 * 
 * Purpose:
 * Show a complete financial history of transactions with each supplier.
 * Reconciles with actual approved supplier invoices, payments made, and adjustments.
 */
export default function SupplierStatementsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();

  const [data, setData] = useState({
    supplierInvoices: [],
    supplierPos: [],
    paymentsMade: [],
    cashTransactions: [],
    masterDirectory: [],
    treasuryAccounts: [],
    exchangeRates: { USD: 1.0, INR: 83.2, AED: 3.67, SAR: 3.75 }
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Statement Generation Controls
  const [selectedSupplier, setSelectedSupplier] = useState('');
  const [startDate, setStartDate] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-01-01`;
  });
  const [endDate, setEndDate] = useState(() => getLocalDateString());
  const [currency, setCurrency] = useState('USD');
  const [statementType, setStatementType] = useState('ALL'); // 'ALL' | 'OUTSTANDING' | 'SETTLED'
  const [search, setSearch] = useState('');

  // Modals & Drawer State
  const [statementPreviewOpen, setStatementPreviewOpen] = useState(false);
  const [selectedTransactionForDrawer, setSelectedTransactionForDrawer] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [recordPaymentOpen, setRecordPaymentOpen] = useState(false);
  const [billDetailModalOpen, setBillDetailModalOpen] = useState(false);
  const [selectedBillForModal, setSelectedBillForModal] = useState(null);
  const [paymentVoucherOpen, setPaymentVoucherOpen] = useState(false);
  const [selectedPaymentForModal, setSelectedPaymentForModal] = useState(null);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetchFinanceData();
      setData(res);
      // Auto-select first vendor if none selected
      if (!selectedSupplier && res.supplierInvoices && res.supplierInvoices.length > 0) {
        setSelectedSupplier(res.supplierInvoices[0].supplierName || '');
      }
    } catch (err) {
      console.error('[SupplierStatements] Error loading data:', err);
      setError(err.message || 'Failed to load supplier statements.');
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
  const cashTransactions = data.cashTransactions || [];
  const masterDirectory = data.masterDirectory || [];
  const exchangeRates = data.exchangeRates || {};

  // Build unique supplier list from bills, payments, and master directory
  const suppliersList = useMemo(() => {
    const set = new Set();
    supplierInvoices.forEach((b) => b.supplierName && set.add(b.supplierName.trim()));
    supplierPos.forEach((p) => p.supplierName && set.add(p.supplierName.trim()));
    paymentsMade.forEach((p) => p.supplierName && set.add(p.supplierName.trim()));
    masterDirectory
      .filter((m) => m.category === 'Supplier')
      .forEach((m) => m.name && set.add(m.name.trim()));
    return Array.from(set).sort();
  }, [supplierInvoices, supplierPos, paymentsMade, masterDirectory]);

  // Set default selected supplier once suppliersList is populated
  useEffect(() => {
    if (!selectedSupplier && suppliersList.length > 0) {
      setSelectedSupplier(suppliersList[0]);
    }
  }, [suppliersList, selectedSupplier]);

  // Get vendor metadata from Master Directory
  const currentSupplierDetails = useMemo(() => {
    if (!selectedSupplier || selectedSupplier === 'ALL') return null;
    return masterDirectory.find(
      (m) => (m.category === 'Supplier' || !m.category) && m.name?.trim().toLowerCase() === selectedSupplier.trim().toLowerCase()
    ) || { name: selectedSupplier };
  }, [masterDirectory, selectedSupplier]);

  // Dynamic Supplier Statement Calculation
  const statementReport = useMemo(() => {
    return calculateSupplierStatement({
      supplierInvoices,
      paymentsMade,
      adjustments: cashTransactions,
      supplierName: selectedSupplier,
      startDate,
      endDate,
      currency,
      statementType,
      exchangeRates
    });
  }, [
    supplierInvoices,
    paymentsMade,
    cashTransactions,
    selectedSupplier,
    startDate,
    endDate,
    currency,
    statementType,
    exchangeRates
  ]);

  const { summary, displayLedger, totalCount } = statementReport;

  // Filter displayLedger with live search query
  const filteredLedger = useMemo(() => {
    if (!search.trim()) return displayLedger;
    const q = search.trim().toLowerCase();
    return displayLedger.filter(
      (item) =>
        (item.ref || '').toLowerCase().includes(q) ||
        (item.billNumber || '').toLowerCase().includes(q) ||
        (item.supplierReference || '').toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q) ||
        (item.typeLabel || item.type || '').toLowerCase().includes(q) ||
        (item.date || '').toLowerCase().includes(q)
    );
  }, [displayLedger, search]);

  // KPI Metrics formatted for FinanceKpiCards
  const kpiData = useMemo(() => {
    return [
      {
        id: 'opening',
        title: 'Opening Balance',
        value: summary.openingBalance,
        currency,
        change: `Brought forward as of ${startDate}`,
        changeType: 'neutral',
        icon: 'history'
      },
      {
        id: 'bills',
        title: 'Total Bills Recorded',
        value: summary.totalBills,
        currency,
        change: 'Vendor liabilities in period (+)',
        changeType: 'increase',
        icon: 'receipt_long'
      },
      {
        id: 'payments',
        title: 'Total Disbursements',
        value: summary.totalPayments,
        currency,
        change: 'Settlements / payments made (-)',
        changeType: 'decrease',
        icon: 'payments'
      },
      {
        id: 'credits',
        title: 'Credit Notes / Adjustments',
        value: summary.creditNotes,
        currency,
        change: 'Vendor credit reductions (-)',
        changeType: 'decrease',
        icon: 'credit_card'
      },
      {
        id: 'closing',
        title: 'Closing Payable Balance',
        value: summary.closingBalance,
        currency,
        change: `Net liability due as of ${endDate}`,
        changeType: summary.closingBalance > 0 ? 'increase' : 'neutral',
        icon: 'account_balance_wallet'
      }
    ];
  }, [summary, currency, startDate, endDate]);

  // Export handlers
  const handleExport = (format) => {
    try {
      exportSupplierStatementToSpreadsheet(statementReport, format);
      addToast(`Supplier statement exported to ${format.toUpperCase()}`, 'success');
    } catch (err) {
      addToast(err.message || 'Export failed', 'error');
    }
  };

  const handlePrint = () => {
    setStatementPreviewOpen(true);
  };

  const handleEmailStatement = () => {
    setStatementPreviewOpen(true);
  };

  // Click row to view transaction details
  const handleViewTransaction = (row) => {
    if (row.isOpeningBalanceRow) return;

    if (row.type === 'Supplier Invoice' && row.rawRecord) {
      setSelectedBillForModal(row.rawRecord);
      setBillDetailModalOpen(true);
    } else if (row.type === 'Payment' && row.rawRecord) {
      setSelectedPaymentForModal(row.rawRecord);
      setPaymentVoucherOpen(true);
    } else {
      setSelectedTransactionForDrawer(row);
      setDrawerOpen(true);
    }
  };

  // Table Columns
  const columns = [
    {
      key: 'date',
      label: 'Date',
      sortable: true,
      render: (row) => (
        <span className="font-mono text-xs text-gray-700 whitespace-nowrap">
          {row.date || '—'}
        </span>
      )
    },
    {
      key: 'ref',
      label: 'Transaction Ref',
      sortable: true,
      render: (row) => (
        <div className="flex items-center gap-1.5">
          <span className="font-mono font-bold text-xs text-indigo-700">
            {row.ref || '—'}
          </span>
          {row.isOpeningBalanceRow && (
            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-gray-100 text-gray-600">
              Opening
            </span>
          )}
        </div>
      )
    },
    {
      key: 'type',
      label: 'Type',
      sortable: true,
      render: (row) => (
        <FinanceStatusBadge
          status={
            row.type === 'Supplier Invoice'
              ? 'Draft'
              : row.type === 'Payment'
              ? 'Paid'
              : row.type === 'Credit Note'
              ? 'Partially Paid'
              : 'Pending'
          }
          label={row.typeLabel || row.type}
          size="sm"
        />
      )
    },
    {
      key: 'billNumber',
      label: 'Supplier Bill #',
      render: (row) => (
        <div>
          <span className="font-mono text-xs text-gray-800">
            {row.billNumber || '—'}
          </span>
          {row.supplierReference && (
            <span className="block text-[11px] text-gray-400 font-sans">
              Ref: {row.supplierReference}
            </span>
          )}
        </div>
      )
    },
    {
      key: 'description',
      label: 'Description',
      render: (row) => (
        <span className="text-xs text-gray-700 line-clamp-1" title={row.description}>
          {row.description || '—'}
        </span>
      )
    },
    {
      key: 'debit',
      label: `Debit (+ ${currency})`,
      align: 'right',
      render: (row) => (
        <span className="font-mono text-xs text-gray-900 font-medium">
          {row.debit > 0 ? formatFinanceCurrency(row.debit, currency) : '—'}
        </span>
      )
    },
    {
      key: 'credit',
      label: `Credit (- ${currency})`,
      align: 'right',
      render: (row) => (
        <span className="font-mono text-xs text-emerald-700 font-medium">
          {row.credit > 0 ? formatFinanceCurrency(row.credit, currency) : '—'}
        </span>
      )
    },
    {
      key: 'runningBalance',
      label: `Running Balance (${currency})`,
      align: 'right',
      render: (row) => (
        <span className="font-mono text-xs font-bold text-gray-900">
          {formatFinanceCurrency(row.runningBalance, currency)}
        </span>
      )
    },
    {
      key: 'actions',
      label: 'Action',
      align: 'right',
      render: (row) => {
        if (row.isOpeningBalanceRow) return null;
        return (
          <button
            onClick={() => handleViewTransaction(row)}
            type="button"
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 hover:underline inline-flex items-center gap-1"
          >
            <span>View</span>
            <span className="material-symbols-outlined text-xs">arrow_forward</span>
          </button>
        );
      }
    }
  ];

  if (error) {
    return <FinanceErrorBanner message={error} onRetry={loadData} />;
  }

  return (
    <div className="min-h-screen bg-[#FBFBFC] text-gray-900 pb-16">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Header */}
        <FinancePageHeader
          breadcrumbs={[
            { label: 'Finance', href: '/finance' },
            { label: 'Accounts Payable', href: '/finance/supplier-invoices' },
            { label: 'Supplier Statements' }
          ]}
          title="Supplier Statements"
          description="Review supplier bills, payments, adjustments and outstanding balances."
          primaryAction={{
            label: 'Preview Statement',
            icon: 'visibility',
            onClick: () => setStatementPreviewOpen(true)
          }}
          actions={[
            {
              label: 'Record Payment',
              icon: 'add_circle',
              onClick: () => setRecordPaymentOpen(true)
            },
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
              label: 'Print Statement',
              icon: 'print',
              onClick: handlePrint
            },
            {
              label: 'Email Statement',
              icon: 'mail',
              onClick: handleEmailStatement
            }
          ]}
        />

        {/* Statement Generation Filter Controls */}
        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-xs">
          <div className="flex items-center justify-between gap-4 mb-4 pb-3 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-indigo-600 text-lg">tune</span>
              <span className="text-xs font-bold uppercase tracking-wider text-gray-700">
                Statement Parameters
              </span>
            </div>
            <span className="text-xs text-gray-500">
              Select vendor and date range to recalculate the ledger and running balance
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            {/* Supplier Select */}
            <div>
              <label className="block text-[11px] font-bold text-gray-600 uppercase tracking-wider mb-1">
                Supplier / Vendor *
              </label>
              <select
                value={selectedSupplier}
                onChange={(e) => setSelectedSupplier(e.target.value)}
                className="w-full text-xs bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 font-semibold text-gray-900 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:bg-white"
              >
                <option value="ALL">All Suppliers (Consolidated)</option>
                {suppliersList.map((sup) => (
                  <option key={sup} value={sup}>
                    {sup}
                  </option>
                ))}
              </select>
            </div>

            {/* Start Date */}
            <div>
              <label className="block text-[11px] font-bold text-gray-600 uppercase tracking-wider mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full text-xs bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 font-mono font-medium text-gray-900 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:bg-white"
              />
            </div>

            {/* End Date */}
            <div>
              <label className="block text-[11px] font-bold text-gray-600 uppercase tracking-wider mb-1">
                End Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full text-xs bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 font-mono font-medium text-gray-900 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:bg-white"
              />
            </div>

            {/* Currency */}
            <div>
              <label className="block text-[11px] font-bold text-gray-600 uppercase tracking-wider mb-1">
                Currency
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full text-xs bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 font-semibold text-gray-900 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:bg-white"
              >
                <option value="USD">USD ($)</option>
                <option value="INR">INR (₹)</option>
                <option value="AED">AED (AED)</option>
                <option value="SAR">SAR (SAR)</option>
              </select>
            </div>

            {/* Statement Type */}
            <div>
              <label className="block text-[11px] font-bold text-gray-600 uppercase tracking-wider mb-1">
                Statement View
              </label>
              <select
                value={statementType}
                onChange={(e) => setStatementType(e.target.value)}
                className="w-full text-xs bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 font-semibold text-gray-900 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:bg-white"
              >
                <option value="ALL">All Transactions</option>
                <option value="OUTSTANDING">Outstanding / Unpaid Only</option>
                <option value="SETTLED">Settled / Paid Only</option>
              </select>
            </div>
          </div>
        </div>

        {/* Vendor Profile Header Summary (Zoho Books Style) */}
        {selectedSupplier && selectedSupplier !== 'ALL' && (
          <div className="bg-gradient-to-r from-indigo-900 to-slate-900 text-white rounded-2xl p-6 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-300">
                Vendor Statement of Account
              </span>
              <h2 className="text-xl sm:text-2xl font-bold mt-1 text-white">
                {selectedSupplier}
              </h2>
              <div className="flex flex-wrap items-center gap-4 text-xs text-indigo-200 mt-2 font-medium">
                {currentSupplierDetails?.contactPerson && (
                  <span>Attn: {currentSupplierDetails.contactPerson}</span>
                )}
                {currentSupplierDetails?.contactEmail && (
                  <span>{currentSupplierDetails.contactEmail}</span>
                )}
                {currentSupplierDetails?.country && (
                  <span>Country: {currentSupplierDetails.country}</span>
                )}
                <span>Payment Terms: {currentSupplierDetails?.paymentTerms || 'Net 30'}</span>
              </div>
            </div>

            <div className="flex items-center gap-6 border-t md:border-t-0 md:border-l border-indigo-800/80 pt-4 md:pt-0 md:pl-8">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300 block">
                  Statement Period
                </span>
                <span className="text-sm font-bold font-mono text-white block mt-0.5">
                  {startDate} to {endDate}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300 block">
                  Closing Balance
                </span>
                <span className="text-lg sm:text-xl font-black font-mono text-amber-300 block mt-0.5">
                  {formatFinanceCurrency(summary.closingBalance, currency)}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Top KPI Summary Cards */}
        <FinanceKpiCards cards={kpiData} loading={loading} />

        {/* Filter Bar with search */}
        <FinanceFilterBar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search by ref, bill #, description..."
          resultsCount={filteredLedger.length}
          rightContent={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStatementPreviewOpen(true)}
                className="px-3 py-1.5 text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-colors flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-sm">print</span>
                Formal Document
              </button>
            </div>
          }
        />

        {/* Statement Transaction Table */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
          <FinanceDataTable
            columns={columns}
            data={filteredLedger}
            loading={loading}
            emptyTitle="No statement transactions found"
            emptyDescription="Try selecting another vendor or broadening the start and end date range."
            onRowClick={(row) => handleViewTransaction(row)}
          />
        </div>
      </div>

      {/* Formal Printable Statement View Modal */}
      {statementPreviewOpen && (
        <SupplierStatementViewModal
          isOpen={statementPreviewOpen}
          onClose={() => setStatementPreviewOpen(false)}
          statementReport={statementReport}
          supplierDetails={currentSupplierDetails}
        />
      )}

      {/* Record Supplier Payment Modal */}
      {recordPaymentOpen && (
        <RecordSupplierPaymentModal
          isOpen={recordPaymentOpen}
          onClose={() => setRecordPaymentOpen(false)}
          supplierInvoices={supplierInvoices}
          supplierPos={supplierPos}
          treasuryAccounts={data.treasuryAccounts || []}
          onSuccess={() => {
            loadData();
            addToast('Supplier payment disbursement recorded successfully', 'success');
          }}
        />
      )}

      {/* Supplier Bill Detail Modal */}
      {billDetailModalOpen && selectedBillForModal && (
        <SupplierInvoiceDetailModal
          isOpen={billDetailModalOpen}
          onClose={() => {
            setBillDetailModalOpen(false);
            setSelectedBillForModal(null);
          }}
          invoice={selectedBillForModal}
          onPay={() => {
            setBillDetailModalOpen(false);
            setRecordPaymentOpen(true);
          }}
        />
      )}

      {/* Payment Voucher Modal */}
      {paymentVoucherOpen && selectedPaymentForModal && (
        <SamplePaymentVoucherModal
          isOpen={paymentVoucherOpen}
          onClose={() => {
            setPaymentVoucherOpen(false);
            setSelectedPaymentForModal(null);
          }}
          payment={selectedPaymentForModal}
        />
      )}

      {/* Slide-over Detail Drawer for generic adjustments/transactions */}
      <FinanceDetailDrawer
        isOpen={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          setSelectedTransactionForDrawer(null);
        }}
        title={`Transaction Details: ${selectedTransactionForDrawer?.ref || ''}`}
        subtitle={`${selectedTransactionForDrawer?.typeLabel || selectedTransactionForDrawer?.type || ''} • ${selectedTransactionForDrawer?.date || ''}`}
      >
        {selectedTransactionForDrawer && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 bg-gray-50 p-4 rounded-xl border border-gray-100 text-xs">
              <div>
                <span className="text-gray-500 block">Date</span>
                <span className="font-semibold text-gray-900 font-mono">
                  {selectedTransactionForDrawer.date}
                </span>
              </div>
              <div>
                <span className="text-gray-500 block">Type</span>
                <span className="font-semibold text-indigo-700">
                  {selectedTransactionForDrawer.typeLabel || selectedTransactionForDrawer.type}
                </span>
              </div>
              <div>
                <span className="text-gray-500 block">Bill #</span>
                <span className="font-semibold text-gray-900 font-mono">
                  {selectedTransactionForDrawer.billNumber || '—'}
                </span>
              </div>
              <div>
                <span className="text-gray-500 block">Supplier Ref</span>
                <span className="font-semibold text-gray-900 font-mono">
                  {selectedTransactionForDrawer.supplierReference || '—'}
                </span>
              </div>
              <div>
                <span className="text-gray-500 block">Debit (+)</span>
                <span className="font-semibold text-gray-900 font-mono">
                  {selectedTransactionForDrawer.debit > 0 ? formatFinanceCurrency(selectedTransactionForDrawer.debit, currency) : '—'}
                </span>
              </div>
              <div>
                <span className="text-gray-500 block">Credit (-)</span>
                <span className="font-semibold text-emerald-700 font-mono">
                  {selectedTransactionForDrawer.credit > 0 ? formatFinanceCurrency(selectedTransactionForDrawer.credit, currency) : '—'}
                </span>
              </div>
            </div>

            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-gray-500 block mb-1">
                Description / Notes
              </span>
              <p className="text-xs text-gray-700 bg-gray-50 p-3 rounded-lg border border-gray-100">
                {selectedTransactionForDrawer.description || 'No additional notes provided.'}
              </p>
            </div>
          </div>
        )}
      </FinanceDetailDrawer>
    </div>
  );
}
