import React, { useState, useEffect, useMemo } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import {
  loadFinanceData,
  saveFinanceData,
  subscribeFinanceData,
  fetchFinanceData,
  hasLoadedFinanceData,
  INITIAL_CASH_ACCOUNTS,
  INITIAL_CASH_TRANSACTIONS,
  INITIAL_MASTER_DIRECTORY,
  INITIAL_EXCHANGE_RATES
} from './financeData';
import { FinanceBrowserImportBanner } from '../../components/finance/FinanceBrowserImportBanner';
import { FinanceErrorBanner } from '../../components/finance/FinancePageStatus';
import { FinancePageSkeleton } from '../../components/common/Skeleton';
import RecordCashTransactionModal from './modals/RecordCashTransactionModal';
import {
  isExtraPaymentTxn,
  isSalaryTxn,
  isVendorOutflowTxn
} from './cashbook/cashbookHelpers';
import { convertToUsd } from './financeCalcs';
import CashflowVoucherModal from './cashbook/CashflowVoucherModal';

// Re-export helper functions for backwards compatibility
export { isExtraPaymentTxn, isSalaryTxn, isVendorOutflowTxn };

const CURRENCY_SYMBOLS = {
  INR: '₹',
  USD: '$',
  AED: 'AED ',
  SAR: 'SAR ',
  EUR: '€',
  GBP: '£'
};

const formatNativeAmount = (amount, cur = 'USD') => {
  const num = Number(amount || 0);
  const abs = Math.abs(num);
  const sym = CURRENCY_SYMBOLS[cur] || `${cur} `;
  const hasDecimals = Math.abs(abs - Math.round(abs)) > 0.001;
  const formatted = abs.toLocaleString(undefined, {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0
  });
  return `${num < 0 ? '-' : ''}${sym}${formatted}`;
};

const formatShortDate = (dateStr) => {
  if (!dateStr) return '—';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

const getEmployeeDisplay = (txn, employeeNamesSet) => {
  if (txn.employee && txn.employee.trim()) return txn.employee.trim();
  if (txn.counterparty) {
    const cp = txn.counterparty.trim();
    if (employeeNamesSet.has(cp.toLowerCase())) {
      return cp;
    }
    if (isSalaryTxn(txn)) {
      const ignored = ['general counterparty', 'internal treasury', 'corporate treasury', 'payroll', 'salary'];
      if (cp && !ignored.includes(cp.toLowerCase()) && !cp.toLowerCase().startsWith('volvitech')) {
        return cp;
      }
    }
  }
  return '—';
};

export const CashBookFinance = ({ pageMode = null }) => {
  const { user, loading, canManageFinance } = useAuth();
  const { employees = [] } = useData();
  const { addToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const employeeNamesSet = useMemo(
    () => new Set(employees.map((e) => (e.fullName || '').trim().toLowerCase()).filter(Boolean)),
    [employees]
  );

  const [data, setData] = useState(() => loadFinanceData());
  const [isLoading, setIsLoading] = useState(() => !hasLoadedFinanceData());
  const [error, setError] = useState(null);

  const loadData = async (force = false) => {
    try {
      if (!hasLoadedFinanceData() || force) {
        setIsLoading(true);
      }
      setError(null);
      const res = await fetchFinanceData({ force });
      setData(res);
    } catch (err) {
      console.error('[CashBook] Error loading data:', err);
      setError(err.message || 'Failed to load cash book records.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const unsub = subscribeFinanceData((updatedData) => {
      setData(updatedData);
    });
    return unsub;
  }, []);

  const exchangeRates = data.exchangeRates || INITIAL_EXCHANGE_RATES;
  const accounts = data.cashAccounts || INITIAL_CASH_ACCOUNTS;
  const rawTransactions = data.cashTransactions || INITIAL_CASH_TRANSACTIONS;
  const masterDirectory = data.masterDirectory || INITIAL_MASTER_DIRECTORY;

  // Resolve active mode: dedicated pageMode prop takes precedence over ?stream= query param
  const streamParam = (pageMode || searchParams.get('stream') || 'all').toLowerCase();
  const streamFilter =
    streamParam === 'inflow' ? 'Inflow' : streamParam === 'outflow' ? 'Outflow' : 'all';

  // Filter rows by stream (All / Inflow / Outflow)
  const streamTransactions = useMemo(() => {
    if (streamFilter === 'Inflow') {
      return rawTransactions.filter((t) => t.type === 'Inflow');
    }
    if (streamFilter === 'Outflow') {
      return rawTransactions.filter((t) => t.type !== 'Inflow' && t.type !== 'Transfer');
    }
    return rawTransactions;
  }, [rawTransactions, streamFilter]);

  // Build currency tabs from all company account transactions (matching KPI totals per currency)
  const currencyTabs = useMemo(() => {
    const counts = new Map();
    rawTransactions.forEach((t) => {
      const cur = (t.currency || 'USD').toUpperCase();
      counts.set(cur, (counts.get(cur) || 0) + 1);
    });
    if (counts.size === 0) {
      return [{ code: 'INR', count: 0 }, { code: 'USD', count: 0 }];
    }
    const order = ['INR', 'USD', 'AED', 'SAR'];
    return Array.from(counts.entries())
      .map(([code, count]) => ({ code, count }))
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        const ia = order.indexOf(a.code);
        const ib = order.indexOf(b.code);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      });
  }, [rawTransactions]);

  const [selectedCurrency, setSelectedCurrency] = useState('');

  // Ensure selectedCurrency always points to a valid tab
  useEffect(() => {
    if (currencyTabs.length > 0) {
      const exists = currencyTabs.some((c) => c.code === selectedCurrency);
      if (!exists) {
        setSelectedCurrency(currencyTabs[0].code);
      }
    }
  }, [currencyTabs, selectedCurrency]);

  const activeCurrency = selectedCurrency || currencyTabs[0]?.code || 'USD';

  // Transactions for the selected currency tab, newest first
  const visibleTransactions = useMemo(() => {
    return streamTransactions
      .filter((t) => (t.currency || 'USD').toUpperCase() === activeCurrency)
      .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
  }, [streamTransactions, activeCurrency]);

  // Summary KPIs for the selected currency (native currency totals)
  const summary = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    rawTransactions.forEach((t) => {
      if ((t.currency || 'USD').toUpperCase() !== activeCurrency) return;
      const amt = Number(t.amountNative || 0);
      if (t.type === 'Inflow') {
        inflow += amt;
      } else if (t.type !== 'Transfer') {
        outflow += amt;
      }
    });
    return {
      inflow,
      outflow,
      balance: inflow - outflow
    };
  }, [rawTransactions, activeCurrency]);

  // Modal states
  const [recordModalOpen, setRecordModalOpen] = useState(() => {
    const act = searchParams.get('action');
    return act === 'add' || act === 'add-entry';
  });
  const [editingTxn, setEditingTxn] = useState(null);
  const [selectedTxnForDetail, setSelectedTxnForDetail] = useState(null);

  useEffect(() => {
    const act = searchParams.get('action');
    if (act === 'add' || act === 'add-entry') {
      setEditingTxn(null);
      setRecordModalOpen(true);
    }
  }, [searchParams]);

  const handleOpenAddModal = () => {
    setEditingTxn(null);
    setRecordModalOpen(true);
  };

  const handleOpenEditModal = (txn) => {
    setEditingTxn(txn);
    setRecordModalOpen(true);
  };

  const handleCloseModal = () => {
    setRecordModalOpen(false);
    setEditingTxn(null);
    if (searchParams.get('action')) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('action');
      setSearchParams(nextParams, { replace: true });
    }
  };

  const handleSaveTransaction = (savedTxn) => {
    const isEdit = Boolean(editingTxn);
    setData((prev) => {
      const existing = prev.cashTransactions || [];
      const nextTxns = isEdit
        ? existing.map((t) => (t.id === savedTxn.id ? savedTxn : t))
        : [savedTxn, ...existing];
      const nextData = { ...prev, cashTransactions: nextTxns };
      saveFinanceData(nextData);
      return nextData;
    });
    addToast(
      isEdit
        ? `Cash Book entry ${savedTxn.voucherNo} updated.`
        : `Cash Book entry ${savedTxn.voucherNo} added.`,
      'success'
    );
  };

  const handleDeleteTransaction = (txn) => {
    const label = txn.reference || txn.voucherNo || txn.description || 'this entry';
    if (!window.confirm(`Are you sure you want to delete "${label}"?`)) return;
    setData((prev) => {
      const nextTxns = (prev.cashTransactions || []).filter((t) => t.id !== txn.id);
      const nextData = { ...prev, cashTransactions: nextTxns };
      saveFinanceData(nextData);
      return nextData;
    });
    addToast(`Entry removed from Cash Book.`, 'info');
  };

  const toUsd = (amount, cur) => convertToUsd(amount, cur, exchangeRates);

  if (!loading && !user) {
    return <Navigate to="/login" replace />;
  }

  const pageTitle =
    streamFilter === 'Inflow'
      ? 'Inflow'
      : streamFilter === 'Outflow'
        ? 'Outflow'
        : 'Cash Book';

  const subtitle =
    streamFilter === 'Inflow'
      ? 'Credits received into the company account'
      : streamFilter === 'Outflow'
        ? 'Debits paid out of the company account'
        : 'Company account transactions';

  const emptyMessage =
    streamFilter === 'Inflow'
      ? `No ${activeCurrency} inflow transactions yet`
      : streamFilter === 'Outflow'
        ? `No ${activeCurrency} outflow transactions yet`
        : `No ${activeCurrency} transactions yet`;

  return (
    <div className="w-full min-h-screen bg-[#F8FAFC] px-3 sm:px-4 py-6 space-y-6 text-left animate-fade-in">
      {/* Simple Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-display tracking-tight">
            {pageTitle}
          </h1>
          <p className="text-sm text-slate-500 mt-1">{subtitle}</p>
        </div>

        {canManageFinance && (
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="btn-primary self-start sm:self-auto"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            <span>Add entry</span>
          </button>
        )}
      </div>

      <FinanceBrowserImportBanner onImportSuccess={setData} />
      {error && <FinanceErrorBanner error={error} onRetry={loadData} />}

      {isLoading ? (
        <FinancePageSkeleton kpiCount={3} tableColumns={7} tableRows={6} />
      ) : (
        <>
          {/* Currency Tabs */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
              Currency
            </span>
            {currencyTabs.map((tab) => {
              const isActive = tab.code === activeCurrency;
              return (
                <button
                  key={tab.code}
                  type="button"
                  onClick={() => setSelectedCurrency(tab.code)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all duration-150 cursor-pointer ${
                    isActive
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-white text-slate-600 border-slate-200/90 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {tab.code} ({tab.count})
                </button>
              );
            })}
          </div>

          {/* 3 Summary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <span className="material-symbols-outlined text-[14px] text-emerald-600">south_west</span>
                <span>Inflow</span>
              </div>
              <div className="mt-2 text-2xl font-extrabold text-slate-900 font-mono tabular-nums tracking-tight">
                {formatNativeAmount(summary.inflow, activeCurrency)}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <span className="material-symbols-outlined text-[14px] text-rose-500">north_east</span>
                <span>Outflow</span>
              </div>
              <div className="mt-2 text-2xl font-extrabold text-slate-900 font-mono tabular-nums tracking-tight">
                {formatNativeAmount(summary.outflow, activeCurrency)}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Current Balance
              </div>
              <div
                className={`mt-2 text-2xl font-extrabold font-mono tabular-nums tracking-tight ${
                  summary.balance < 0 ? 'text-rose-600' : 'text-slate-900'
                }`}
              >
                {formatNativeAmount(summary.balance, activeCurrency)}
              </div>
            </div>
          </div>

          {/* Transactions Table */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="py-3.5 px-5">Date</th>
                    <th className="py-3.5 px-4">Description</th>
                    <th className="py-3.5 px-4">Employee</th>
                    <th className="py-3.5 px-4">Reference</th>
                    <th className="py-3.5 px-4">Type</th>
                    <th className="py-3.5 px-4 text-right">Amount</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {visibleTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-14 text-center text-slate-400">
                        <span className="material-symbols-outlined text-[36px] text-slate-300 block mb-2">
                          account_balance_wallet
                        </span>
                        <p className="font-semibold text-slate-600">
                          {emptyMessage}
                        </p>
                        <p className="text-xs text-slate-400 mt-1">
                          Click &ldquo;Add entry&rdquo; to record a cash book transaction.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    visibleTransactions.map((txn) => {
                      const isCredit = txn.type === 'Inflow';
                      const isFromInvoice = Boolean(txn.linkedInvoice || txn.linkedPaymentId);
                      const reference = txn.linkedInvoice || txn.linkedPo || txn.reference || txn.voucherNo || '—';
                      const employee = getEmployeeDisplay(txn, employeeNamesSet);

                      return (
                        <tr
                          key={txn.id}
                          className="hover:bg-slate-50/70 transition-colors"
                        >
                          <td className="py-4 px-5 whitespace-nowrap text-slate-700 font-medium">
                            {formatShortDate(txn.date)}
                          </td>

                          <td className="py-4 px-4 max-w-[320px]">
                            <button
                              type="button"
                              onClick={() => setSelectedTxnForDetail(txn)}
                              className="text-left font-semibold text-slate-900 hover:text-blue-600 transition truncate block max-w-full"
                              title={txn.description}
                            >
                              {txn.description || txn.category || '—'}
                            </button>
                          </td>

                          <td className="py-4 px-4 whitespace-nowrap text-slate-500">
                            {employee}
                          </td>

                          <td className="py-4 px-4 whitespace-nowrap text-slate-500">
                            {reference}
                          </td>

                          <td className="py-4 px-4 whitespace-nowrap">
                            {isCredit ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                                <span className="material-symbols-outlined text-[13px]">south_west</span>
                                <span>Credit</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200/70">
                                <span className="material-symbols-outlined text-[13px]">north_east</span>
                                <span>Debit</span>
                              </span>
                            )}
                          </td>

                          <td className="py-4 px-4 text-right whitespace-nowrap font-mono font-semibold text-slate-900 tabular-nums">
                            {formatNativeAmount(txn.amountNative, txn.currency || activeCurrency)}
                          </td>

                          <td className="py-4 px-5 text-right whitespace-nowrap">
                            {isFromInvoice ? (
                              <button
                                type="button"
                                onClick={() => setSelectedTxnForDetail(txn)}
                                className="text-xs font-medium text-slate-400 hover:text-blue-600 transition"
                              >
                                From invoice
                              </button>
                            ) : canManageFinance ? (
                              <div className="inline-flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditModal(txn)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition"
                                  title="Edit entry"
                                >
                                  <span className="material-symbols-outlined text-[18px]">edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTransaction(txn)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                                  title="Delete entry"
                                >
                                  <span className="material-symbols-outlined text-[18px]">delete</span>
                                </button>
                              </div>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Add / Edit Cash Book Entry Modal */}
      <RecordCashTransactionModal
        isOpen={recordModalOpen}
        onClose={handleCloseModal}
        accounts={accounts}
        companies={masterDirectory}
        exchangeRates={exchangeRates}
        onSave={handleSaveTransaction}
        initialType={streamFilter === 'Outflow' ? 'Outflow' : 'Inflow'}
        initialCurrency={activeCurrency}
        editingTxn={editingTxn}
      />

      {/* Voucher Detail Modal (when clicking description or "From invoice") */}
      <CashflowVoucherModal
        selectedTxn={selectedTxnForDetail}
        onClose={() => setSelectedTxnForDetail(null)}
        toUsd={toUsd}
      />
    </div>
  );
};

export default CashBookFinance;
