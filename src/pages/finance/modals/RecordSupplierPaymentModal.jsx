import React, { useState, useEffect, useMemo } from 'react';
import {
  convertToUsd,
  getExchangeRate,
  roundMoney
} from '../financeCalcs';

/**
 * RecordSupplierPaymentModal
 * 
 * Inspired by RazorpayX Vendor Payments and Zoho Books Payments Made.
 * Features:
 * - Supplier selection with auto-population of outstanding bills & POs
 * - Disbursed amount, currency & live exchange rate calculation
 * - Multi-bill allocation table with remaining balance caps and unallocated advance tracking
 * - Payment scheduling support (Immediate vs. Scheduled Date)
 * - Approval workflow routing (Draft, Pending Approval, Scheduled, Paid)
 * - Bank/Cash account selection and transaction reference
 */
export default function RecordSupplierPaymentModal({
  isOpen,
  onClose,
  onSave,
  supplierPos = [],
  supplierInvoices = [],
  cashAccounts = [],
  exchangeRates = {},
  presetPoNumber = '',
  presetSupplierName = ''
}) {
  const [selectedSupplier, setSelectedSupplier] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [isScheduled, setIsScheduled] = useState(false);
  const [scheduledDate, setScheduledDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [mode, setMode] = useState('SWIFT Wire Transfer');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('Vendor payment disbursement against verified bills');
  const [allocations, setAllocations] = useState({});
  const [attachmentFileName, setAttachmentFileName] = useState('');
  const [approvalStatus, setApprovalStatus] = useState('Approved');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Build unique supplier list
  const supplierList = useMemo(() => {
    const set = new Set();
    supplierInvoices.forEach((i) => i.supplierName && set.add(i.supplierName.trim()));
    supplierPos.forEach((p) => p.supplierName && set.add(p.supplierName.trim()));
    return Array.from(set).filter(Boolean).sort();
  }, [supplierInvoices, supplierPos]);

  // Outstanding bills for the selected supplier
  const supplierBills = useMemo(() => {
    if (!selectedSupplier) return [];
    return supplierInvoices.filter(
      (inv) =>
        inv.status !== 'Void' &&
        !inv.isVoid &&
        inv.status !== 'Rejected' &&
        inv.status !== 'Paid' &&
        Number(inv.balanceUsd) > 0.01 &&
        (inv.supplierName || '').trim().toLowerCase() === selectedSupplier.trim().toLowerCase()
    );
  }, [supplierInvoices, selectedSupplier]);

  // Linked POs for the selected supplier
  const supplierPoOptions = useMemo(() => {
    if (!selectedSupplier) return [];
    return supplierPos.filter(
      (po) =>
        po.status !== 'Void' &&
        !po.isVoid &&
        (po.supplierName || '').trim().toLowerCase() === selectedSupplier.trim().toLowerCase()
    );
  }, [supplierPos, selectedSupplier]);

  useEffect(() => {
    if (isOpen) {
      const initialSupplier = presetSupplierName || supplierList[0] || '';
      setSelectedSupplier(initialSupplier);
      setDate(new Date().toISOString().slice(0, 10));
      setIsScheduled(false);
      setReference(`TX-DISB-${Math.floor(100000 + Math.random() * 900000)}`);
      setAttachmentFileName('');
      setErrorMsg('');
      setIsSubmitting(false);

      const defAcc =
        cashAccounts.find((a) => a.isPrimary) ||
        cashAccounts[0];
      if (defAcc) setSelectedAccountId(defAcc.id);
    }
  }, [isOpen, presetSupplierName]);

  // When selected supplier changes, initialize bills & allocations
  useEffect(() => {
    if (selectedSupplier && supplierBills.length > 0) {
      const firstBill = supplierBills[0];
      setCurrency(firstBill.currency || 'USD');
      const defaultAmt = Number(firstBill.balanceUsd || firstBill.amountNative || 0);
      setAmount(String(defaultAmt));

      // Auto-allocate to the first bill
      setAllocations({
        [firstBill.invoiceNumber]: defaultAmt
      });
    } else {
      setAllocations({});
    }
  }, [selectedSupplier]);

  if (!isOpen) return null;

  const parsedAmount = parseFloat(amount) || 0;
  const exRate = getExchangeRate(currency, exchangeRates);
  const amountUsd = currency === 'USD' ? parsedAmount : convertToUsd(parsedAmount, currency, exchangeRates);

  // Calculate sum of allocations
  const totalAllocated = Object.values(allocations).reduce((sum, val) => sum + (parseFloat(val) || 0), 0);
  const unallocatedAmount = Math.max(0, parsedAmount - totalAllocated);

  const handleAllocationChange = (invNum, val, maxBal) => {
    setErrorMsg('');
    const parsed = parseFloat(val) || 0;
    if (parsed > maxBal + 0.05) {
      setErrorMsg(`Allocation for ${invNum} cannot exceed outstanding balance (${maxBal}).`);
      return;
    }
    setAllocations((prev) => ({
      ...prev,
      [invNum]: val === '' ? '' : parsed
    }));
  };

  const handleAutoAllocate = () => {
    setErrorMsg('');
    let remainingToAllocate = parsedAmount;
    const newAlloc = {};

    for (const bill of supplierBills) {
      if (remainingToAllocate <= 0) break;
      const billBal = Number(bill.balanceUsd || bill.amountNative || 0);
      const allocAmt = Math.min(remainingToAllocate, billBal);
      newAlloc[bill.invoiceNumber] = allocAmt;
      remainingToAllocate -= allocAmt;
    }
    setAllocations(newAlloc);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedSupplier) {
      setErrorMsg('Please select a supplier.');
      return;
    }
    if (parsedAmount <= 0) {
      setErrorMsg('Payment amount must be greater than zero.');
      return;
    }
    if (totalAllocated > parsedAmount + 0.05) {
      setErrorMsg(`Allocated amount ($${totalAllocated}) exceeds total payment amount ($${parsedAmount}).`);
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMsg('');

      const chosenAcc = cashAccounts.find((a) => a.id === selectedAccountId) || cashAccounts[0];
      const normalizedAllocArray = [];

      for (const [invNum, allocVal] of Object.entries(allocations)) {
        const aAmt = parseFloat(allocVal) || 0;
        if (aAmt <= 0) continue;
        const bill = supplierBills.find((b) => b.invoiceNumber === invNum);
        normalizedAllocArray.push({
          invoiceNumber: invNum,
          invoiceId: bill?.id || '',
          allocatedAmountNative: roundMoney(aAmt),
          allocatedAmountUsd: roundMoney(currency === 'USD' ? aAmt : convertToUsd(aAmt, currency, exchangeRates)),
          currency,
          exchangeRate: exRate
        });
      }

      // Determine primary PO or bill for backward-compatible linking
      const primaryBill = supplierBills.find((b) => allocations[b.invoiceNumber] > 0) || supplierBills[0];
      const primaryPo = supplierPoOptions.find((p) => p.poNumber === presetPoNumber) || supplierPoOptions[0];

      const paymentStatus = isScheduled
        ? 'Scheduled'
        : approvalStatus === 'Approved'
        ? 'Paid'
        : 'Pending Approval';

      const payload = {
        payment: {
          id: `PMT-SUP-${Date.now()}`,
          date: isScheduled ? scheduledDate : date,
          scheduledDate: isScheduled ? scheduledDate : '',
          supplierName: selectedSupplier,
          supplierPoNumber: primaryBill?.supplierPoNumber || primaryPo?.poNumber || '',
          supplierInvoiceNumber: normalizedAllocArray.map((a) => a.invoiceNumber).join(', ') || primaryBill?.invoiceNumber || '',
          supplierInvoiceId: primaryBill?.id || '',
          amountNative: roundMoney(parsedAmount),
          currency,
          exchangeRate: exRate,
          amountUsd: roundMoney(amountUsd),
          accountId: chosenAcc?.id || '',
          accountName: chosenAcc?.accountName || 'Primary Operating Treasury Account',
          mode,
          reference: reference.trim(),
          status: paymentStatus,
          approvalStatus,
          notes: notes.trim(),
          allocations: normalizedAllocArray,
          allocatedAmountNative: roundMoney(totalAllocated),
          allocatedAmountUsd: roundMoney(currency === 'USD' ? totalAllocated : convertToUsd(totalAllocated, currency, exchangeRates)),
          unallocatedAmountNative: roundMoney(unallocatedAmount),
          unallocatedAmountUsd: roundMoney(currency === 'USD' ? unallocatedAmount : convertToUsd(unallocatedAmount, currency, exchangeRates))
        },
        allocations: normalizedAllocArray,
        cashAccountId: chosenAcc?.id || '',
        supplierPoId: primaryPo?.id || '',
        supplierInvoiceId: primaryBill?.id || '',
        supplierInvoiceNumber: primaryBill?.invoiceNumber || ''
      };

      await onSave(payload);
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to record supplier payment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto animate-fade-in text-left">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full my-6 border border-gray-100 overflow-hidden animate-slide-up">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-indigo-600 text-[24px]">payments</span>
            <div>
              <h3 className="text-base font-bold text-gray-900 font-display">
                Record & Schedule Supplier Payment
              </h3>
              <p className="text-xs text-gray-500">
                RazorpayX & Zoho Books compliant disbursement & multi-bill allocation engine
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl font-medium">
              {errorMsg}
            </div>
          )}

          {/* Supplier Selection */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Vendor / Supplier *
              </label>
              <select
                value={selectedSupplier}
                onChange={(e) => setSelectedSupplier(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold text-gray-900 focus:bg-white focus:outline-hidden focus:border-indigo-500 cursor-pointer"
                required
              >
                <option value="">-- Select Supplier --</option>
                {supplierList.map((sup) => (
                  <option key={sup} value={sup}>
                    {sup}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Bank / Cash Account *
              </label>
              <select
                value={selectedAccountId}
                onChange={(e) => setSelectedAccountId(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold text-gray-900 focus:bg-white focus:outline-hidden focus:border-indigo-500 cursor-pointer"
                required
              >
                {cashAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.accountName} ({acc.currency || 'USD'} · ${Number(acc.currentBalance || 0).toLocaleString()})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Amount, Currency & Payment Method */}
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-1">
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Payment Amount *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono font-bold text-gray-900 focus:bg-white focus:outline-hidden focus:border-indigo-500"
                required
              />
            </div>

            <div className="col-span-1">
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Currency
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold text-gray-900 focus:bg-white focus:outline-hidden"
              >
                <option value="USD">USD ($)</option>
                <option value="AED">AED (د.إ)</option>
                <option value="SAR">SAR (﷼)</option>
                <option value="INR">INR (₹)</option>
              </select>
            </div>

            <div className="col-span-1">
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Payment Mode
              </label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-medium text-gray-900 focus:bg-white focus:outline-hidden"
              >
                <option value="SWIFT Wire Transfer">SWIFT Wire Transfer</option>
                <option value="RTGS / NEFT">RTGS / NEFT (India)</option>
                <option value="ACH / Federal Wire">ACH / Federal Wire (USA)</option>
                <option value="SADAD Local Transfer">SADAD Local Transfer (KSA)</option>
                <option value="Corporate Credit Card">Corporate Credit Card</option>
              </select>
            </div>
          </div>

          {/* Scheduling & Approval Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-gray-50/70 p-3 rounded-xl border border-gray-200">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-bold text-gray-700 uppercase tracking-wider">
                  Disbursement Timing
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isScheduled}
                    onChange={(e) => setIsScheduled(e.target.checked)}
                    className="rounded text-indigo-600 focus:ring-0"
                  />
                  <span className="text-[11px] font-semibold text-indigo-700">Schedule for Later</span>
                </label>
              </div>

              {isScheduled ? (
                <input
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full bg-white border border-gray-200 rounded-xl px-3 py-1.5 text-xs font-medium text-gray-900 focus:outline-hidden focus:border-indigo-500"
                  required
                />
              ) : (
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full bg-white border border-gray-200 rounded-xl px-3 py-1.5 text-xs font-medium text-gray-900 focus:outline-hidden focus:border-indigo-500"
                  required
                />
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Approval Workflow Routing
              </label>
              <select
                value={approvalStatus}
                onChange={(e) => setApprovalStatus(e.target.value)}
                className="w-full bg-white border border-gray-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-gray-900 focus:outline-hidden focus:border-indigo-500"
              >
                <option value="Approved">Direct Execution (Approved)</option>
                <option value="Pending Approval">Submit for CFO/Finance Approval</option>
                <option value="Draft">Save as Draft</option>
              </select>
            </div>
          </div>

          {/* Multi-Bill Allocation Register */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-gray-800 uppercase tracking-wider">
                  Allocate Payment to Vendor Bills
                </span>
                <span className="text-[10px] text-gray-500 block">
                  Select outstanding bills or leave unallocated as an advance
                </span>
              </div>
              {supplierBills.length > 0 && parsedAmount > 0 && (
                <button
                  type="button"
                  onClick={handleAutoAllocate}
                  className="px-2.5 py-1 text-[11px] font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition"
                >
                  Auto-Allocate Funds
                </button>
              )}
            </div>

            {supplierBills.length > 0 ? (
              <div className="border border-gray-200 rounded-xl overflow-hidden max-h-48 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 border-b border-gray-200 text-gray-600 font-semibold sticky top-0">
                    <tr>
                      <th className="py-2 px-3">Bill Number</th>
                      <th className="py-2 px-3">Due Date</th>
                      <th className="py-2 px-3 text-right">Bill Total</th>
                      <th className="py-2 px-3 text-right">Balance Due</th>
                      <th className="py-2 px-3 text-right">Allocate ({currency})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {supplierBills.map((bill) => {
                      const bal = Number(bill.balanceUsd || bill.amountNative || 0);
                      const currentAlloc = allocations[bill.invoiceNumber] || '';
                      return (
                        <tr key={bill.id} className="hover:bg-gray-50/50">
                          <td className="py-2 px-3 font-mono font-bold text-gray-900">
                            {bill.invoiceNumber}
                            {bill.supplierPoNumber && (
                              <span className="block text-[10px] text-gray-400 font-normal">
                                PO: {bill.supplierPoNumber}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 font-mono text-gray-600">{bill.dueDate || '—'}</td>
                          <td className="py-2 px-3 text-right font-mono font-medium text-gray-800">
                            ${Number(bill.amountUsd || 0).toLocaleString()}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-amber-700">
                            ${bal.toLocaleString()}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              step="0.01"
                              max={bal}
                              value={currentAlloc}
                              onChange={(e) => handleAllocationChange(bill.invoiceNumber, e.target.value, bal)}
                              placeholder="0.00"
                              className="w-28 text-right font-mono font-bold text-xs px-2 py-1 border border-gray-200 rounded-lg focus:outline-hidden focus:border-indigo-500 bg-white"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200/80 text-amber-800 text-[11px]">
                No pending bills found for {selectedSupplier || 'this supplier'}. This disbursement will be recorded as an <strong>Unallocated Supplier Advance</strong>.
              </div>
            )}

            {/* Fund Allocation Summary Bar */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 flex items-center justify-between text-xs font-mono">
              <div>
                <span className="text-gray-500">Allocated to Bills:</span>{' '}
                <strong className="text-indigo-700">${totalAllocated.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
              </div>
              <div>
                <span className="text-gray-500">Unallocated (Advance):</span>{' '}
                <strong className={unallocatedAmount > 0 ? 'text-amber-700' : 'text-gray-700'}>
                  ${unallocatedAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </strong>
              </div>
            </div>
          </div>

          {/* Reference & Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Transaction / Bank Reference # *
              </label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="e.g. UTR-9821092 / WIRE-CHASE"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono text-gray-900 focus:bg-white focus:outline-hidden"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Remittance Notes
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Cleared via corporate treasury desk"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900 focus:bg-white focus:outline-hidden"
              />
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-xl transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition shadow-xs flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">check_circle</span>
              <span>{isSubmitting ? 'Recording...' : isScheduled ? 'Schedule Payment' : 'Confirm & Disburse'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
