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

  const { summary, ledger = [], displayLedger } = statementReport;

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

  // KPI Metrics formatted for FinanceKpiCards (6-card layout matching Client Statements)
  const kpiData = useMemo(() => {
    const openingBal = summary.openingBalance || 0;
    const totalBills = summary.totalBills || 0;
    const totalPayments = summary.totalPayments || 0;
    const creditNotes = summary.creditNotes || 0;
    const closingBal = summary.closingBalance || 0;
    const txnCount = ledger.filter((r) => !r.isOpeningBalanceRow).length;
    const billCount = ledger.filter((r) => r.type === 'Supplier Invoice').length;
    const paymentCount = ledger.filter((r) => r.type === 'Payment').length;

    return [
      {
        id: 'opening-balance',
        label: 'OPENING BALANCE',
        value: openingBal,
        currency,
        icon: 'account_balance',
        iconColor: 'text-gray-500',
        subtext: `Balance before ${startDate || 'start'}`,
        subtextColor: 'text-gray-500'
      },
      {
        id: 'total-bills',
        label: 'TOTAL BILLS (+)',
        value: totalBills,
        currency,
        icon: 'receipt',
        iconColor: 'text-blue-500',
        subtext: `${billCount} supplier bills`,
        subtextColor: 'text-blue-600'
      },
      {
        id: 'total-paid',
        label: 'TOTAL PAID (-)',
        value: totalPayments,
        currency,
        icon: 'payments',
        iconColor: 'text-emerald-500',
        subtext: `${paymentCount} settled payments`,
        subtextColor: 'text-emerald-600'
      },
      {
        id: 'credits-adjustments',
        label: 'CREDITS & ADJUSTMENTS',
        value: creditNotes,
        currency,
        icon: 'price_check',
        iconColor: 'text-purple-500',
        subtext: creditNotes > 0 ? 'Applied to ledger' : 'No adjustments',
        subtextColor: 'text-purple-600'
      },
      {
        id: 'closing-balance',
        label: 'CLOSING BALANCE DUE',
        value: closingBal,
        currency,
        icon: 'trending_up',
        iconColor: closingBal > 0 ? 'text-amber-500' : 'text-emerald-500',
        subtext: closingBal > 0 ? 'Outstanding balance' : 'Zero balance / Settled',
        subtextColor: closingBal > 0 ? 'text-amber-600' : 'text-emerald-600'
      },
      {
        id: 'period-transactions',
        label: 'PERIOD TRANSACTIONS',
        value: txnCount,
        formatCurrency: false,
        icon: 'list_alt',
        iconColor: 'text-indigo-500',
        subtext: `From ${startDate} to ${endDate}`,
        subtextColor: 'text-gray-500'
      }
    ];
  }, [summary, ledger, currency, startDate, endDate]);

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
      <div className="w-full px-3 sm:px-4 pt-6 space-y-6">
        {/* Page Header */}
        <FinancePageHeader
          title="Supplier Statements"
          description="Review supplier bills, payments, adjustments and outstanding balances."
          module="AP"
          moduleName="Accounts Payable"
          primaryAction={{
            label: 'Preview Statement',
            icon: 'visibility',
            onClick: () => setStatementPreviewOpen(true)
          }}
          secondaryAction={{
            label: 'Record Payment',
            icon: 'payments',
            onClick: () => setRecordPaymentOpen(true)
          }}
          exportActions={[
            {
              label: 'Print',
              title: 'Print Statement',
              icon: 'print',
              onClick: handlePrint
            },
            {
              label: 'Email',
              title: 'Email Statement',
              icon: 'mail',
              onClick: handleEmailStatement
            }
          ]}
          onExportXlsx={() => handleExport('xlsx')}
          onExportCsv={() => handleExport('csv')}
        />

        {error && <FinanceErrorBanner message={error} onRetry={loadData} />}

        {/* Statement Generation & Scope Selector */}
        <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-blue-600 text-lg">manage_accounts</span>
              <span className="text-sm font-bold text-gray-900">Statement Period & Supplier Account Scope</span>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-gray-400">Ledger Currency:</span>
              <div className="inline-flex rounded-xl border border-gray-200 p-0.5 bg-gray-50">
                {['USD', 'AED', 'SAR', 'INR'].map((curr) => (
                  <button
                    key={curr}
                    type="button"
                    onClick={() => setCurrency(curr)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors ${
                      currency === curr
                        ? 'bg-white text-gray-900 shadow-xs'
                        : 'text-gray-500 hover:text-gray-900'
                    }`}
                  >
                    {curr}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Supplier Selector */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Select Supplier <span className="text-rose-500">*</span>
              </label>
              <select
                value={selectedSupplier}
                onChange={(e) => setSelectedSupplier(e.target.value)}
                className="w-full text-xs font-medium border border-gray-200 rounded-xl px-3 py-2 bg-white text-gray-900 focus:outline-hidden focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              >
                <option value="ALL">All Suppliers (Consolidated Ledger)</option>
                {suppliersList.map((sup) => (
                  <option key={sup} value={sup}>
                    {sup}
                  </option>
                ))}
              </select>
            </div>

            {/* Start Date */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                From Date (Opening Bal)
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full text-xs font-mono border border-gray-200 rounded-xl px-3 py-2 bg-white text-gray-900 focus:outline-hidden focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              />
            </div>

            {/* End Date */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                To Date (Closing Bal)
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full text-xs font-mono border border-gray-200 rounded-xl px-3 py-2 bg-white text-gray-900 focus:outline-hidden focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              />
            </div>

            {/* Statement Type */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Statement Type
              </label>
              <select
                value={statementType}
                onChange={(e) => setStatementType(e.target.value)}
                className="w-full text-xs font-medium border border-gray-200 rounded-xl px-3 py-2 bg-white text-gray-900 focus:outline-hidden focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              >
                <option value="ALL">All Transactions</option>
                <option value="OUTSTANDING">Outstanding & Unpaid Only</option>
                <option value="SETTLED">Settled Records Only</option>
              </select>
            </div>
          </div>

          {/* Supplier Master Details Summary banner when a single supplier is selected */}
          {currentSupplierDetails && (
            <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-100 text-xs flex flex-wrap items-center justify-between gap-3 text-gray-700">
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-xs">
                  {(currentSupplierDetails.name || selectedSupplier).slice(0, 2).toUpperCase()}
                </span>
                <div>
                  <span className="font-bold text-gray-900 mr-2">{currentSupplierDetails.name}</span>
                  <span className="text-gray-500">{currentSupplierDetails.country || 'International'}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-gray-500">
                {currentSupplierDetails.contactPerson && (
                  <span>
                    Contact: <strong className="text-gray-800">{currentSupplierDetails.contactPerson}</strong>
                  </span>
                )}
                {currentSupplierDetails.contactEmail && (
                  <span>
                    Email: <strong className="text-gray-800">{currentSupplierDetails.contactEmail}</strong>
                  </span>
                )}
                {currentSupplierDetails.taxId && (
                  <span>
                    Tax ID: <strong className="font-mono text-gray-800">{currentSupplierDetails.taxId}</strong>
                  </span>
                )}
                {(currentSupplierDetails.paymentTerms || currentSupplierDetails.creditTerms) && (
                  <span>
                    Terms: <strong className="text-gray-800">{currentSupplierDetails.paymentTerms || currentSupplierDetails.creditTerms}</strong>
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Top 6 KPI Summary Cards */}
        <FinanceKpiCards cards={kpiData} loading={loading} />

        {/* Filter Bar with Search and Reset */}
        <FinanceFilterBar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search statement by reference #, bill #, or description..."
          onReset={() => {
            setSearch('');
            setStatementType('ALL');
            const now = new Date();
            setStartDate(`${now.getFullYear()}-01-01`);
            setEndDate(getLocalDateString());
          }}
        />

        {/* Chronological Statement Ledger Table */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-gray-500 px-1">
            <span className="font-semibold text-gray-700">
              {selectedSupplier === 'ALL'
                ? 'Consolidated Supplier Master Ledger'
                : `Supplier Ledger: ${selectedSupplier}`}
            </span>
            <span className="font-mono text-gray-400">
              {filteredLedger.length} ledger entries ({startDate} → {endDate})
            </span>
          </div>

          <FinanceDataTable
            columns={columns}
            data={filteredLedger}
            loading={loading}
            emptyTitle="No statement entries found"
            emptyDescription="There are no transactions recorded for the selected supplier and date range."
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
