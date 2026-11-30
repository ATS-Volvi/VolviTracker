import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { fetchFinanceData, subscribeFinanceData } from '../../services/financeApi';
import {
  FinancePageHeader,
  FinanceKpiCards,
  FinanceFilterBar,
  FinanceDataTable,
  FinanceStatusBadge,
  FinanceDetailDrawer
} from '../../components/finance/common';
import { FinanceLoadingSpinner, FinanceErrorBanner } from '../../components/finance/FinancePageStatus';
import { calculateClientStatement, getLocalDateString } from './financeCalcs';
import { exportClientStatementToSpreadsheet } from './financeExports';
import StatementViewModal from './modals/StatementViewModal';
import SampleInvoiceModal from './modals/SampleInvoiceModal';
import SampleReceiptModal from './modals/SampleReceiptModal';
import RecordPaymentReceivedModal from './modals/RecordPaymentReceivedModal';

/**
 * ClientStatementsPage
 * 
 * Route: /finance/client-statements
 * Reference: Zoho Books Customer Statement of Account
 * 
 * Provides a complete financial transaction history for each client with:
 * - Client selector, date range, currency, and statement type controls
 * - Statement summary (Client details, opening balance, invoiced, receipts, closing balance)
 * - Chronological transaction ledger with running balance (Invoices, Receipts, Credit Notes, Adjustments)
 * - Generate, Preview, Print, Email, Excel, and CSV export functionality
 * - Click-to-view individual transactions in slide-over drawer or specimen modal
 */
export default function ClientStatementsPage() {
  const { user } = useAuth();
  const [data, setData] = useState({
    invoices: [],
    paymentsReceived: [],
    cashTransactions: [],
    masterDirectory: [],
    cashAccounts: [],
    exchangeRates: { USD: 1.0, INR: 83.2, AED: 3.67, SAR: 3.75 }
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Statement Selection Controls
  const [selectedClient, setSelectedClient] = useState('Gulf Utilities Co.');
  const [startDate, setStartDate] = useState(() => {
    // Default to start of current calendar year
    const now = new Date();
    return `${now.getFullYear()}-01-01`;
  });
  const [endDate, setEndDate] = useState(() => getLocalDateString());
  const [currency, setCurrency] = useState('USD');
  const [statementType, setStatementType] = useState('ALL'); // 'ALL' | 'OUTSTANDING' | 'SETTLED'
  const [search, setSearch] = useState('');

  // Modals & Drawers state
  const [statementPreviewOpen, setStatementPreviewOpen] = useState(false);
  const [selectedTransactionForDrawer, setSelectedTransactionForDrawer] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [invoiceSpecimenOpen, setInvoiceSpecimenOpen] = useState(false);
  const [selectedInvoiceForModal, setSelectedInvoiceForModal] = useState(null);
  const [receiptSpecimenOpen, setReceiptSpecimenOpen] = useState(false);
  const [selectedReceiptForModal, setSelectedReceiptForModal] = useState(null);
  const [recordReceiptOpen, setRecordReceiptOpen] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetchFinanceData();
      setData(res);
    } catch (err) {
      console.error('[ClientStatements] Error loading data:', err);
      setError(err.message || 'Failed to load client statements.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const unsub = subscribeFinanceData((updated) => setData(updated));
    return unsub;
  }, []);

  const invoices = data.invoices || [];
  const paymentsReceived = data.paymentsReceived || [];
  const cashTransactions = data.cashTransactions || [];
  const masterDirectory = data.masterDirectory || [];
  const exchangeRates = data.exchangeRates || {};

  // Build unique client list from invoices, payments, and master directory
  const clientsList = useMemo(() => {
    const set = new Set();
    invoices.forEach((i) => i.clientName && set.add(i.clientName.trim()));
    paymentsReceived.forEach((p) => p.clientName && set.add(p.clientName.trim()));
    masterDirectory
      .filter((m) => m.category === 'Client' || !m.category)
      .forEach((m) => m.name && set.add(m.name.trim()));
    const list = Array.from(set).filter(Boolean).sort();
    return list;
  }, [invoices, paymentsReceived, masterDirectory]);

  // Set default client if initial client doesn't exist
  useEffect(() => {
    if (clientsList.length > 0 && selectedClient !== 'ALL' && !clientsList.includes(selectedClient)) {
      setSelectedClient(clientsList[0]);
    }
  }, [clientsList, selectedClient]);

  // Look up client details from master directory
  const clientDetails = useMemo(() => {
    if (!selectedClient || selectedClient === 'ALL') return null;
    return masterDirectory.find(
      (m) => (m.name || '').trim().toLowerCase() === selectedClient.trim().toLowerCase()
    ) || null;
  }, [selectedClient, masterDirectory]);

  // Calculate Client Statement of Account
  const statementReport = useMemo(() => {
    return calculateClientStatement({
      clientName: selectedClient,
      startDate,
      endDate,
      currency,
      statementType,
      invoices,
      paymentsReceived,
      adjustments: cashTransactions,
      exchangeRates
    });
  }, [
    selectedClient,
    startDate,
    endDate,
    currency,
    statementType,
    invoices,
    paymentsReceived,
    cashTransactions,
    exchangeRates
  ]);

  const { summary = {}, ledger = [], displayLedger = [] } = statementReport;

  // Filter display transactions by search
  const filteredLedger = useMemo(() => {
    if (!search) return displayLedger;
    const q = search.toLowerCase();
    return displayLedger.filter(
      (e) =>
        (e.ref || '').toLowerCase().includes(q) ||
        (e.invoiceNumber || '').toLowerCase().includes(q) ||
        (e.description || '').toLowerCase().includes(q) ||
        (e.type || '').toLowerCase().includes(q)
    );
  }, [displayLedger, search]);

  // Top KPI summary cards
  const kpis = useMemo(() => {
    const openingBal = summary.openingBalance || 0;
    const totalInv = summary.totalInvoiced || 0;
    const totalRec = summary.totalReceived || 0;
    const closingBal = summary.closingBalance || 0;
    const adjTotal = summary.totalCreditsAdjustments || 0;
    const txnCount = ledger.filter((r) => !r.isOpeningBalanceRow).length;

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
        id: 'total-invoiced',
        label: 'TOTAL INVOICED (+)',
        value: totalInv,
        currency,
        icon: 'receipt',
        iconColor: 'text-blue-500',
        subtext: `${ledger.filter((r) => r.type === 'Invoice').length} sales invoices`,
        subtextColor: 'text-blue-600'
      },
      {
        id: 'total-received',
        label: 'TOTAL RECEIVED (-)',
        value: totalRec,
        currency,
        icon: 'payments',
        iconColor: 'text-emerald-500',
        subtext: `${ledger.filter((r) => r.type === 'Receipt').length} settled payments`,
        subtextColor: 'text-emerald-600'
      },
      {
        id: 'credits-adjustments',
        label: 'CREDITS & ADJUSTMENTS',
        value: adjTotal,
        currency,
        icon: 'price_check',
        iconColor: 'text-purple-500',
        subtext: adjTotal > 0 ? 'Applied to ledger' : 'No adjustments',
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
        id: 'txn-volume',
        label: 'PERIOD TRANSACTIONS',
        value: txnCount,
        formatCurrency: false,
        icon: 'format_list_bulleted',
        iconColor: 'text-slate-600',
        subtext: `From ${startDate || 'start'} to ${endDate}`,
        subtextColor: 'text-slate-500'
      }
    ];
  }, [summary, ledger, currency, startDate, endDate]);

  // Actions
  const handleExport = (format) => {
    try {
      exportClientStatementToSpreadsheet(statementReport, format);
    } catch (err) {
      alert(`Export error: ${err.message}`);
    }
  };

  const handleOpenTransaction = (row) => {
    if (row.isOpeningBalanceRow) return;

    if (row.type === 'Invoice') {
      const inv = invoices.find((i) => i.invoiceNumber === row.ref || i.invoiceNumber === row.invoiceNumber) || row.rawRecord;
      if (inv) {
        setSelectedInvoiceForModal(inv);
        setInvoiceSpecimenOpen(true);
        return;
      }
    } else if (row.type === 'Receipt') {
      const rcpt = paymentsReceived.find((p) => p.receiptNumber === row.ref || p.id === row.ref) || row.rawRecord;
      if (rcpt) {
        setSelectedReceiptForModal(rcpt);
        setReceiptSpecimenOpen(true);
        return;
      }
    }

    // Fallback to detail drawer
    setSelectedTransactionForDrawer({
      id: row.id,
      title: `${row.type}: ${row.ref}`,
      type: row.type,
      reference: row.ref,
      date: row.date,
      amount: row.debit > 0 ? row.debit : row.credit,
      currency,
      status: row.status,
      description: row.description,
      runningBalance: row.runningBalance,
      invoiceNumber: row.invoiceNumber,
      clientName: row.clientName,
      rawRecord: row.rawRecord
    });
    setDrawerOpen(true);
  };

  const handleEmailStatement = () => {
    setStatementPreviewOpen(true);
  };

  // Table columns
  const columns = [
    {
      key: 'date',
      label: 'Date',
      sortable: true,
      render: (row) => (
        <span className="font-mono text-gray-700 font-medium text-xs whitespace-nowrap">
          {row.date}
        </span>
      )
    },
    {
      key: 'ref',
      label: 'Transaction Reference',
      sortable: true,
      render: (row) => (
        <div className="flex items-center gap-2">
          <span
            className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
              row.type === 'Invoice'
                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                : row.type === 'Receipt'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : row.type === 'Opening Balance'
                ? 'bg-amber-100 text-amber-800 border border-amber-200'
                : 'bg-purple-50 text-purple-700 border border-purple-200'
            }`}
          >
            {row.typeLabel || row.type}
          </span>
          {!row.isOpeningBalanceRow ? (
            <button
              onClick={() => handleOpenTransaction(row)}
              type="button"
              className="font-mono font-bold text-gray-900 hover:text-blue-600 transition-colors text-xs text-left"
            >
              {row.ref}
            </button>
          ) : (
            <span className="font-mono font-bold text-gray-600 text-xs">OPENING</span>
          )}
        </div>
      )
    },
    {
      key: 'invoiceNumber',
      label: 'Invoice #',
      render: (row) => (
        <span className="font-mono text-xs text-gray-600">
          {row.invoiceNumber || '—'}
        </span>
      )
    },
    {
      key: 'description',
      label: 'Description',
      render: (row) => (
        <span className="text-gray-700 text-xs truncate max-w-sm block" title={row.description}>
          {row.description}
        </span>
      )
    },
    {
      key: 'debit',
      label: `Debit (${currency})`,
      align: 'right',
      sortable: true,
      render: (row) => (
        <span className="font-mono font-semibold text-gray-900 text-xs">
          {row.debit > 0
            ? row.debit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
            : '—'}
        </span>
      )
    },
    {
      key: 'credit',
      label: `Credit (${currency})`,
      align: 'right',
      sortable: true,
      render: (row) => (
        <span className="font-mono font-semibold text-emerald-700 text-xs">
          {row.credit > 0
            ? `-${row.credit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
            : '—'}
        </span>
      )
    },
    {
      key: 'runningBalance',
      label: `Running Balance (${currency})`,
      align: 'right',
      sortable: true,
      render: (row) => (
        <span
          className={`font-mono font-bold text-xs ${
            row.runningBalance > 0
              ? 'text-amber-700'
              : row.runningBalance < 0
              ? 'text-emerald-700'
              : 'text-gray-500'
          }`}
        >
          {row.runningBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </span>
      )
    },
    {
      key: 'actions',
      label: 'Action',
      align: 'center',
      render: (row) =>
        !row.isOpeningBalanceRow ? (
          <button
            onClick={() => handleOpenTransaction(row)}
            type="button"
            className="p-1 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
            title="View transaction details"
          >
            <span className="material-symbols-outlined text-base">visibility</span>
          </button>
        ) : null
    }
  ];

  return (
    <div className="min-h-screen bg-[#FBFBFC] text-gray-900 pb-16">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Page Header */}
        <FinancePageHeader
          title="Client Statements"
          description="View customer balances, invoices, receipts and account activity."
          module="AR"
          moduleName="Accounts Receivable"
          primaryAction={{
            label: 'Preview Statement',
            icon: 'visibility',
            onClick: () => setStatementPreviewOpen(true)
          }}
          secondaryAction={{
            label: 'Record Receipt',
            icon: 'payments',
            onClick: () => setRecordReceiptOpen(true)
          }}
          exportActions={[
            {
              label: 'Export Statement (Excel)',
              icon: 'table_view',
              onClick: () => handleExport('xlsx')
            },
            {
              label: 'Export Statement (CSV)',
              icon: 'description',
              onClick: () => handleExport('csv')
            },
            {
              label: 'Print Statement',
              icon: 'print',
              onClick: () => setStatementPreviewOpen(true)
            },
            {
              label: 'Email Statement',
              icon: 'mail',
              onClick: handleEmailStatement
            }
          ]}
        />

      {error && <FinanceErrorBanner message={error} onRetry={loadData} />}

      {/* Statement Generation & Scope Selector */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-blue-600 text-lg">manage_accounts</span>
            <span className="text-sm font-bold text-gray-900">Statement Period & Client Account Scope</span>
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
          {/* Client Selector */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Select Client <span className="text-rose-500">*</span>
            </label>
            <select
              value={selectedClient}
              onChange={(e) => setSelectedClient(e.target.value)}
              className="w-full text-xs font-medium border border-gray-200 rounded-xl px-3 py-2 bg-white text-gray-900 focus:outline-hidden focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            >
              <option value="ALL">All Clients (Consolidated Ledger)</option>
              {clientsList.map((c) => (
                <option key={c} value={c}>
                  {c}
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
              <option value="OUTSTANDING">Outstanding & Unsettled Only</option>
              <option value="SETTLED">Settled Records Only</option>
            </select>
          </div>
        </div>

        {/* Client Master Details Summary banner when a single client is selected */}
        {clientDetails && (
          <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-100 text-xs flex flex-wrap items-center justify-between gap-3 text-gray-700">
            <div className="flex items-center gap-3">
              <span className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-xs">
                {clientDetails.name.slice(0, 2).toUpperCase()}
              </span>
              <div>
                <span className="font-bold text-gray-900 mr-2">{clientDetails.name}</span>
                <span className="text-gray-500">{clientDetails.country || 'International'}</span>
              </div>
            </div>

            <div className="flex items-center gap-4 text-gray-500">
              {clientDetails.contactPerson && (
                <span>
                  Contact: <strong className="text-gray-800">{clientDetails.contactPerson}</strong>
                </span>
              )}
              {clientDetails.contactEmail && (
                <span>
                  Email: <strong className="text-gray-800">{clientDetails.contactEmail}</strong>
                </span>
              )}
              {clientDetails.taxId && (
                <span>
                  Tax ID: <strong className="font-mono text-gray-800">{clientDetails.taxId}</strong>
                </span>
              )}
              {clientDetails.creditTerms && (
                <span>
                  Terms: <strong className="text-gray-800">{clientDetails.creditTerms}</strong>
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Top 6 KPI Cards */}
      <FinanceKpiCards cards={kpis} loading={loading} />

      {/* Filter Bar with Search and Reset */}
      <FinanceFilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search statement by reference #, invoice #, or description..."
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
            {selectedClient === 'ALL'
              ? 'Consolidated Client Master Ledger'
              : `Customer Ledger: ${selectedClient}`}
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
          emptyDescription="There are no transactions recorded for the selected client and date range."
        />
      </div>

      {/* Statement Preview / Print Modal */}
      <StatementViewModal
        isOpen={statementPreviewOpen}
        onClose={() => setStatementPreviewOpen(false)}
        statementReport={statementReport}
        clientDetails={clientDetails}
      />

      {/* Invoice Specimen Modal */}
      <SampleInvoiceModal
        isOpen={invoiceSpecimenOpen}
        onClose={() => setInvoiceSpecimenOpen(false)}
        invoice={selectedInvoiceForModal}
      />

      {/* Receipt Specimen Modal */}
      <SampleReceiptModal
        isOpen={receiptSpecimenOpen}
        onClose={() => setReceiptSpecimenOpen(false)}
        receipt={selectedReceiptForModal}
      />

      {/* Record Payment Received Modal */}
      <RecordPaymentReceivedModal
        isOpen={recordReceiptOpen}
        onClose={() => setRecordReceiptOpen(false)}
        invoices={invoices.filter((i) => i.status !== 'Paid' && i.status !== 'Void' && !i.isVoid)}
        cashAccounts={data.cashAccounts || []}
        exchangeRates={data.exchangeRates}
        onPaymentRecorded={loadData}
      />

      {/* Transaction Detail Drawer */}
      <FinanceDetailDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={selectedTransactionForDrawer?.title || 'Transaction Details'}
        data={
          selectedTransactionForDrawer
            ? [
                { label: 'Transaction Type', value: selectedTransactionForDrawer.type },
                { label: 'Reference Number', value: selectedTransactionForDrawer.reference },
                { label: 'Date', value: selectedTransactionForDrawer.date },
                {
                  label: 'Amount',
                  value: `${currency} ${Number(selectedTransactionForDrawer.amount || 0).toLocaleString(
                    undefined,
                    { minimumFractionDigits: 2, maximumFractionDigits: 2 }
                  )}`
                },
                {
                  label: 'Running Balance',
                  value: `${currency} ${Number(selectedTransactionForDrawer.runningBalance || 0).toLocaleString(
                    undefined,
                    { minimumFractionDigits: 2, maximumFractionDigits: 2 }
                  )}`
                },
                { label: 'Client Name', value: selectedTransactionForDrawer.clientName || '—' },
                { label: 'Linked Invoice', value: selectedTransactionForDrawer.invoiceNumber || '—' },
                { label: 'Status', value: selectedTransactionForDrawer.status || 'Settled' },
                { label: 'Description', value: selectedTransactionForDrawer.description || '—' }
              ]
            : []
        }
      />
      </div>
    </div>
  );
}
