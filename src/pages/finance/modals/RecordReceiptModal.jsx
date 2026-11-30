import React, { useState, useEffect, useMemo } from 'react';
import {
  calcInvoiceState,
  getInvoicePayments,
  convertToUsd,
  getExchangeRate,
  roundMoney
} from '../financeCalcs';
import { formatFinanceCurrency } from '../../../components/finance/common';

const PAYMENT_METHODS = [
  'Bank Transfer / Fedwire',
  'Corporate ACH',
  'SWIFT Wire Remittance',
  'Credit Card',
  'Company Check',
  'Treasury Electronic Transfer',
  'Cash Remittance'
];

export default function RecordReceiptModal({
  isOpen,
  onClose,
  onSave,
  receiptToEdit = null,
  presetInvoiceNumber = null,
  invoices = [],
  paymentsReceived = [],
  clients = [],
  cashAccounts = [],
  exchangeRates = {}
}) {
  const isEditMode = Boolean(receiptToEdit?.id);

  // Form states
  const [clientName, setClientName] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [mode, setMode] = useState(PAYMENT_METHODS[0]);
  const [reference, setReference] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [notes, setNotes] = useState('');
  // Map of invoiceNumber -> string allocated amount
  const [allocationsMap, setAllocationsMap] = useState({});
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Available unique clients
  const clientOptions = useMemo(() => {
    const names = new Set();
    if (Array.isArray(clients)) {
      clients.forEach(c => c.name && names.add(c.name));
    }
    if (Array.isArray(invoices)) {
      invoices.forEach(i => i.clientName && names.add(i.clientName));
    }
    return Array.from(names).sort();
  }, [clients, invoices]);

  // Pre-calculate live invoice state (with actual payments allocated)
  const openInvoicesForClient = useMemo(() => {
    if (!clientName) return [];
    const clientInvs = invoices.filter(
      inv => !inv.isVoid && inv.status !== 'Void' && (inv.clientName || '').toLowerCase() === clientName.toLowerCase()
    );

    return clientInvs.map(inv => {
      // Exclude current receipt if editing so its prior allocation doesn't artificially reduce available balance
      const otherPayments = isEditMode
        ? paymentsReceived.filter(p => p.id !== receiptToEdit.id)
        : paymentsReceived;

      const linked = getInvoicePayments(inv.invoiceNumber, otherPayments);
      const state = calcInvoiceState(inv, linked, { exchangeRates });

      // Native balance calculation
      const invRate = inv.exchangeRate ? Number(inv.exchangeRate) : getExchangeRate(inv.currency || 'USD', exchangeRates);
      const totalNative = Number(inv.amountNative !== undefined && inv.amountNative !== null ? inv.amountNative : (inv.amountUsd * invRate));
      const receivedNative = roundMoney(state.receivedUsd * invRate);
      const balanceNative = Math.max(0, roundMoney(totalNative - receivedNative));

      return {
        ...inv,
        calculatedBalanceUsd: state.balanceUsd,
        calculatedReceivedUsd: state.receivedUsd,
        totalNative,
        balanceNative,
        calculatedStatus: state.status
      };
    }).sort((a, b) => new Date(a.issueDate || a.date || 0) - new Date(b.issueDate || b.date || 0)); // Oldest first
  }, [invoices, clientName, paymentsReceived, isEditMode, receiptToEdit, exchangeRates]);

  // Synchronize on modal open
  useEffect(() => {
    if (!isOpen) {
      setAllocationsMap({});
      setErrorMsg('');
      return;
    }

    if (receiptToEdit) {
      setClientName(receiptToEdit.clientName || '');
      setDate(receiptToEdit.date || new Date().toISOString().slice(0, 10));
      setAmount(String(receiptToEdit.amountNative || receiptToEdit.amountUsd || ''));
      setCurrency(receiptToEdit.currency || 'USD');
      setMode(receiptToEdit.mode || PAYMENT_METHODS[0]);
      setReference(receiptToEdit.reference || '');
      setSelectedAccountId(receiptToEdit.accountId || '');
      setNotes(receiptToEdit.notes || '');

      // Load existing allocations
      const map = {};
      if (Array.isArray(receiptToEdit.allocations) && receiptToEdit.allocations.length > 0) {
        receiptToEdit.allocations.forEach(a => {
          if (a.invoiceNumber) {
            map[a.invoiceNumber] = String(a.allocatedAmountNative !== undefined ? a.allocatedAmountNative : a.amountNative || '');
          }
        });
      } else if (receiptToEdit.invoiceNumber) {
        map[receiptToEdit.invoiceNumber] = String(receiptToEdit.allocatedAmountNative || receiptToEdit.amountNative || receiptToEdit.amountUsd || '');
      }
      setAllocationsMap(map);
    } else {
      // New receipt
      setDate(new Date().toISOString().slice(0, 10));
      setReference(`RCPT-${Math.floor(100000 + Math.random() * 900000)}`);
      setNotes('Payment collection credited to operating account');

      if (presetInvoiceNumber) {
        const targetInv = invoices.find(i => i.invoiceNumber === presetInvoiceNumber);
        if (targetInv) {
          setClientName(targetInv.clientName || '');
          setCurrency(targetInv.currency || 'USD');
          const targetBal = targetInv.balanceNative !== undefined
            ? targetInv.balanceNative
            : (targetInv.balanceUsd || targetInv.amountUsd || 0);
          setAmount(String(targetBal));
          setAllocationsMap({ [presetInvoiceNumber]: String(targetBal) });
        }
      } else {
        setAmount('');
        setAllocationsMap({});
      }

      // Default treasury account
      const defAcc = cashAccounts.find(a => a.currency === currency) ||
                     cashAccounts.find(a => a.isPrimary) ||
                     cashAccounts[0];
      if (defAcc) setSelectedAccountId(defAcc.id);
    }
  }, [isOpen, receiptToEdit, presetInvoiceNumber]);

  // Update default cash account when currency changes
  const handleCurrencyChange = (newCurr) => {
    setCurrency(newCurr);
    const matchingAcc = cashAccounts.find(a => a.currency === newCurr) || cashAccounts[0];
    if (matchingAcc) setSelectedAccountId(matchingAcc.id);
  };

  // Allocation computations
  const numReceiptAmount = parseFloat(amount) || 0;

  const totalAllocated = useMemo(() => {
    return Object.values(allocationsMap).reduce((sum, val) => {
      const n = parseFloat(val) || 0;
      return sum + n;
    }, 0);
  }, [allocationsMap]);

  const unallocatedAmount = Math.max(0, roundMoney(numReceiptAmount - totalAllocated));
  const isOverAllocated = roundMoney(totalAllocated) > roundMoney(numReceiptAmount) + 0.05;

  // Change allocation for specific invoice
  const handleInvoiceAllocChange = (invNum, val) => {
    setErrorMsg('');
    setAllocationsMap(prev => {
      const next = { ...prev };
      if (!val || val === '0') {
        delete next[invNum];
      } else {
        next[invNum] = val;
      }
      return next;
    });
  };

  // "Pay in Full" on a single invoice
  const handlePayInFull = (inv) => {
    const curAllocOther = Object.entries(allocationsMap).reduce((sum, [key, v]) => {
      if (key === inv.invoiceNumber) return sum;
      return sum + (parseFloat(v) || 0);
    }, 0);

    const availableToAllocate = Math.max(0, numReceiptAmount - curAllocOther);
    const maxNeeded = inv.balanceNative;
    const amountToSet = Math.min(availableToAllocate, maxNeeded);

    setAllocationsMap(prev => ({
      ...prev,
      [inv.invoiceNumber]: String(amountToSet)
    }));
  };

  // "Auto-Allocate" (Oldest invoices first up to receipt amount)
  const handleAutoAllocate = () => {
    let remaining = numReceiptAmount;
    const newMap = {};

    for (const inv of openInvoicesForClient) {
      if (remaining <= 0) break;
      const needed = inv.balanceNative;
      if (needed <= 0) continue;
      const alloc = Math.min(remaining, needed);
      if (alloc > 0) {
        newMap[inv.invoiceNumber] = String(roundMoney(alloc));
        remaining = roundMoney(remaining - alloc);
      }
    }

    setAllocationsMap(newMap);
  };

  // "Clear Allocations"
  const handleClearAllocations = () => {
    setAllocationsMap({});
  };

  // Submission
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!clientName.trim()) {
      setErrorMsg('Please select a client.');
      return;
    }
    if (numReceiptAmount <= 0) {
      setErrorMsg('Receipt amount must be greater than zero.');
      return;
    }
    if (isOverAllocated) {
      setErrorMsg(`Total allocated amount (${totalAllocated}) cannot exceed total receipt amount (${numReceiptAmount}).`);
      return;
    }

    // Validate each allocation doesn't exceed invoice remaining balance
    for (const [invNum, allocVal] of Object.entries(allocationsMap)) {
      const allocNum = parseFloat(allocVal) || 0;
      if (allocNum <= 0) continue;
      const targetInv = openInvoicesForClient.find(i => i.invoiceNumber === invNum);
      if (targetInv && allocNum > targetInv.balanceNative + 0.05) {
        setErrorMsg(`Allocation for invoice ${invNum} (${allocNum}) exceeds its outstanding balance (${targetInv.balanceNative}).`);
        return;
      }
    }

    try {
      setIsSubmitting(true);
      setErrorMsg('');

      const exRate = getExchangeRate(currency, exchangeRates);
      const amtUsd = currency === 'USD' ? numReceiptAmount : roundMoney(numReceiptAmount / (exRate || 1.0));

      // Build structured allocations array
      const structuredAllocations = Object.entries(allocationsMap)
        .filter(([_, v]) => (parseFloat(v) || 0) > 0)
        .map(([invNum, v], idx) => {
          const allocNative = parseFloat(v);
          const allocUsd = currency === 'USD' ? allocNative : roundMoney(allocNative / (exRate || 1.0));
          const targetInv = openInvoicesForClient.find(i => i.invoiceNumber === invNum);
          return {
            id: `ALC-${Date.now().toString(36)}-${idx + 1}`,
            invoiceNumber: invNum,
            invoiceId: targetInv?.id || '',
            allocatedAmountNative: allocNative,
            allocatedAmountUsd: allocUsd,
            currency,
            exchangeRate: exRate,
            date,
            notes: `Receipt allocation from ${reference || 'Receipt'}`
          };
        });

      const payload = {
        id: receiptToEdit?.id || `RCPT-${Date.now().toString(36).toUpperCase()}`,
        receiptNumber: reference || receiptToEdit?.receiptNumber || `RCPT-${Date.now().toString().slice(-6)}`,
        date,
        clientName,
        currency,
        exchangeRate: exRate,
        amountNative: numReceiptAmount,
        amountUsd: amtUsd,
        mode,
        reference,
        notes,
        accountId: selectedAccountId,
        cashAccountId: selectedAccountId,
        allocations: structuredAllocations,
        invoiceNumber: structuredAllocations.map(a => a.invoiceNumber).join(', ')
      };

      await onSave(payload);
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save receipt.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl border border-gray-100 max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
          <div>
            <h3 className="text-base font-bold text-gray-900">
              {isEditMode ? 'Edit Receipt & Allocations' : 'Record Client Receipt'}
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Record payment received from client and allocate across open customer invoices.
            </p>
          </div>
          <button
            onClick={onClose}
            type="button"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
          >
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {errorMsg && (
            <div className="p-3 text-xs bg-rose-50 border border-rose-200 text-rose-700 rounded-xl flex items-center gap-2">
              <span className="material-symbols-outlined text-base shrink-0">error</span>
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Core Receipt Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Client Selection */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Client / Customer <span className="text-rose-500">*</span>
              </label>
              <select
                value={clientName}
                onChange={(e) => {
                  setClientName(e.target.value);
                  setAllocationsMap({});
                }}
                disabled={isEditMode}
                className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all font-medium disabled:bg-gray-50 disabled:text-gray-500"
              >
                <option value="">Select a client...</option>
                {clientOptions.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            {/* Receipt Date */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Receipt Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                required
              />
            </div>

            {/* Receipt Amount & Currency */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Amount Received <span className="text-rose-500">*</span>
              </label>
              <div className="flex gap-2">
                <select
                  value={currency}
                  onChange={(e) => handleCurrencyChange(e.target.value)}
                  className="w-24 px-2 py-2 text-xs font-bold border border-gray-200 rounded-xl bg-gray-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                >
                  <option value="USD">USD ($)</option>
                  <option value="INR">INR (₹)</option>
                  <option value="AED">AED</option>
                  <option value="SAR">SAR</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="flex-1 px-3 py-2 text-xs font-bold border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                  required
                />
              </div>
            </div>

            {/* Payment Method */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Payment Method / Mode <span className="text-rose-500">*</span>
              </label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
              >
                {PAYMENT_METHODS.map(m => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>

            {/* Transaction / Reference # */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Transaction / Reference # (UTR / Cheque)
              </label>
              <input
                type="text"
                placeholder="e.g. UTR-99210-FX, WIRE-2026-01"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all font-mono"
              />
            </div>

            {/* Deposit Treasury Cash Account */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Deposit Bank / Cash Account <span className="text-rose-500">*</span>
              </label>
              <select
                value={selectedAccountId}
                onChange={(e) => setSelectedAccountId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                required
              >
                <option value="">Select Treasury Account...</option>
                {cashAccounts.map(acc => (
                  <option key={acc.id} value={acc.id}>
                    {acc.accountName} ({acc.currency || 'USD'}) — Bal: {formatFinanceCurrency(acc.currentBalance || 0, acc.currency || 'USD')}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              Internal Notes / Remittance Description
            </label>
            <input
              type="text"
              placeholder="e.g. Milestone settlement received via Fedwire"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
            />
          </div>

          {/* Invoice Allocation Section */}
          <div className="border border-gray-200 rounded-2xl p-4 bg-gray-50/40 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-200/80 pb-3">
              <div>
                <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-sm text-emerald-600">call_split</span>
                  Invoice Allocations
                </h4>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  {clientName
                    ? `Allocate this receipt across open invoices for ${clientName}.`
                    : 'Select a client above to view open invoices.'}
                </p>
              </div>

              {clientName && openInvoicesForClient.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAutoAllocate}
                    disabled={numReceiptAmount <= 0}
                    className="px-2.5 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg border border-emerald-200/80 transition-colors flex items-center gap-1 disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-xs">auto_fix_high</span>
                    Auto-Allocate
                  </button>
                  <button
                    type="button"
                    onClick={handleClearAllocations}
                    className="px-2.5 py-1 text-[11px] font-semibold text-gray-600 bg-white hover:bg-gray-100 rounded-lg border border-gray-200 transition-colors"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            {/* Open Invoices Table */}
            {clientName && openInvoicesForClient.length > 0 ? (
              <div className="overflow-x-auto border border-gray-200 rounded-xl bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50/80 text-[10px] font-bold text-gray-500 uppercase tracking-wider border-b border-gray-200">
                    <tr>
                      <th className="py-2.5 px-3">Invoice #</th>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3 text-right">Invoice Total</th>
                      <th className="py-2.5 px-3 text-right">Balance Due</th>
                      <th className="py-2.5 px-3 text-right w-36">Allocated Amount</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 font-medium text-gray-700">
                    {openInvoicesForClient.map((inv) => {
                      const curAlloc = parseFloat(allocationsMap[inv.invoiceNumber]) || 0;
                      const remInvBal = Math.max(0, roundMoney(inv.balanceNative - curAlloc));

                      return (
                        <tr key={inv.invoiceNumber} className="hover:bg-gray-50/50 transition-colors">
                          <td className="py-2 px-3 font-bold text-gray-900 font-mono">
                            {inv.invoiceNumber}
                          </td>
                          <td className="py-2 px-3 text-gray-500 text-[11px]">
                            {inv.issueDate || inv.date || '—'}
                          </td>
                          <td className="py-2 px-3 text-right text-gray-600">
                            {formatFinanceCurrency(inv.totalNative, inv.currency || currency)}
                          </td>
                          <td className="py-2 px-3 text-right font-bold text-gray-900">
                            {formatFinanceCurrency(inv.balanceNative, inv.currency || currency)}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              max={inv.balanceNative}
                              placeholder="0.00"
                              value={allocationsMap[inv.invoiceNumber] || ''}
                              onChange={(e) => handleInvoiceAllocChange(inv.invoiceNumber, e.target.value)}
                              className="w-full px-2 py-1 text-right text-xs font-bold border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500"
                            />
                          </td>
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => handlePayInFull(inv)}
                              className="text-[10px] text-emerald-600 hover:text-emerald-700 font-bold hover:underline"
                            >
                              Full
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : clientName ? (
              <div className="py-6 text-center text-xs text-gray-500 bg-white rounded-xl border border-gray-200/80">
                <span className="material-symbols-outlined text-gray-400 text-2xl mb-1">done_all</span>
                <p>No open unpaid invoices found for {clientName}.</p>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  This payment will be recorded as an unallocated advance credit on the client account.
                </p>
              </div>
            ) : null}

            {/* Allocation Summary Bar */}
            <div className="bg-white p-3 rounded-xl border border-gray-200 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-6">
                <div>
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                    RECEIPT TOTAL
                  </span>
                  <span className="font-bold text-gray-900 text-sm">
                    {formatFinanceCurrency(numReceiptAmount, currency)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                    TOTAL ALLOCATED
                  </span>
                  <span className={`font-bold text-sm ${isOverAllocated ? 'text-rose-600' : 'text-emerald-600'}`}>
                    {formatFinanceCurrency(totalAllocated, currency)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                    UNALLOCATED ADVANCE
                  </span>
                  <span className="font-bold text-sm text-amber-600">
                    {formatFinanceCurrency(unallocatedAmount, currency)}
                  </span>
                </div>
              </div>

              {unallocatedAmount > 0 && !isOverAllocated && (
                <span className="text-[11px] text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200/70 font-medium">
                  {formatFinanceCurrency(unallocatedAmount, currency)} held as client credit on account
                </span>
              )}
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-2 flex items-center justify-end gap-3 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isOverAllocated || numReceiptAmount <= 0}
              className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-xl shadow-sm transition-colors flex items-center gap-1.5"
            >
              {isSubmitting ? (
                <>
                  <span className="material-symbols-outlined text-sm animate-spin">progress_activity</span>
                  Saving Receipt...
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-sm">check_circle</span>
                  {isEditMode ? 'Update Receipt' : 'Record Receipt'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
