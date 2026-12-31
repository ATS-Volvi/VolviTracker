import React, { useState, useEffect } from 'react';
import { roundMoney } from '../financeCalcs';

export default function EditSupplierInvoiceModal({
  isOpen,
  onClose,
  invoice,
  onSave
}) {
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [amountNative, setAmountNative] = useState('');
  const [taxPercent, setTaxPercent] = useState('0');
  const [status, setStatus] = useState('Unpaid');
  const [matchStatus, setMatchStatus] = useState('Pending');
  const [milestoneOrItem, setMilestoneOrItem] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen && invoice) {
      setInvoiceNumber(invoice.invoiceNumber || '');
      setSupplierName(invoice.supplierName || '');
      setIssueDate(invoice.issueDate || '');
      setDueDate(invoice.dueDate || '');
      setAmountNative(String(invoice.amountNative || invoice.amountUsd || ''));
      setTaxPercent(String(invoice.taxPercent || '0'));
      setStatus(invoice.status || 'Unpaid');
      setMatchStatus(invoice.matchStatus || 'Pending');
      setMilestoneOrItem(invoice.milestoneOrItem || '');
      setNotes(invoice.notes || '');
      setErrorMsg('');
      setIsSubmitting(false);
    }
  }, [isOpen, invoice]);

  if (!isOpen || !invoice) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!invoiceNumber.trim()) {
      setErrorMsg('Invoice number is required.');
      return;
    }
    const amt = parseFloat(amountNative) || 0;
    if (amt <= 0) {
      setErrorMsg('Amount must be greater than zero.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMsg('');

      const updated = {
        ...invoice,
        invoiceNumber: invoiceNumber.trim(),
        supplierName: supplierName.trim(),
        issueDate,
        dueDate,
        amountNative: roundMoney(amt),
        taxPercent: parseFloat(taxPercent) || 0,
        status,
        matchStatus,
        milestoneOrItem: milestoneOrItem.trim(),
        notes: notes.trim()
      };

      await onSave(updated);
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to update invoice.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 overflow-y-auto animate-fade-in text-left">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full my-8 border border-gray-100 overflow-hidden animate-slide-up">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-slate-50">
          <div>
            <h2 className="text-base font-bold text-gray-900 font-display">Edit Supplier Bill</h2>
            <p className="text-xs text-gray-500">{invoice.invoiceNumber} • {invoice.supplierName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl font-medium">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Bill #
              </label>
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono font-bold text-gray-900 focus:bg-white focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Vendor Name
              </label>
              <input
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 focus:bg-white focus:outline-none"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Issue Date
              </label>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Amount ({invoice.currency || 'USD'})
              </label>
              <input
                type="number"
                step="any"
                value={amountNative}
                onChange={(e) => setAmountNative(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono font-bold text-gray-900 focus:bg-white focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                3-Way Match Status
              </label>
              <select
                value={matchStatus}
                onChange={(e) => setMatchStatus(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-bold text-gray-900 focus:bg-white focus:outline-none cursor-pointer"
              >
                <option value="Verified & Approved">Verified & Approved</option>
                <option value="Variance Hold">Variance Hold</option>
                <option value="Pending Signoff">Pending Signoff</option>
                <option value="Pending">Pending</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
              Scope / Milestone / Items
            </label>
            <input
              type="text"
              value={milestoneOrItem}
              onChange={(e) => setMilestoneOrItem(e.target.value)}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
              Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900 focus:bg-white focus:outline-none resize-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 rounded-xl transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
