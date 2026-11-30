import React, { useState } from 'react';

/**
 * RejectInvoiceModal
 * Captures mandatory reason when rejecting a vendor bill/invoice.
 */
export default function RejectInvoiceModal({
  isOpen,
  onClose,
  invoice = null,
  onReject
}) {
  const [reason, setReason] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen || !invoice) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!reason.trim()) {
      setErrorMsg('A rejection reason is mandatory.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMsg('');
      await onReject(invoice.id, reason.trim());
      setReason('');
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to reject invoice.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn text-left">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-gray-100 overflow-hidden animate-slide-up">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-rose-50/70">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-rose-600 text-[22px]">cancel</span>
            <div>
              <h2 className="text-base font-bold text-gray-900 font-display">Reject Supplier Bill</h2>
              <p className="text-xs text-gray-500">{invoice.invoiceNumber} • {invoice.supplierName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl font-medium">
              {errorMsg}
            </div>
          )}

          <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 text-gray-700 space-y-1">
            <div className="flex justify-between">
              <span className="text-gray-500">Bill Amount:</span>
              <span className="font-mono font-bold">${Number(invoice.amountUsd || invoice.amountNative || 0).toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Linked PO:</span>
              <span className="font-mono text-gray-800">{invoice.supplierPoNumber || 'Unlinked'}</span>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
              Rejection Reason *
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="State the reason for rejecting this bill (e.g. Rate variance against PO, unauthorized charges, defective deliverable)..."
              rows={3}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl p-3 text-xs text-gray-900 focus:bg-white focus:outline-hidden focus:border-rose-500"
              required
            />
          </div>

          <div className="pt-2 border-t border-gray-100 flex items-center justify-end gap-2">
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
              className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition shadow-xs flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-sm">block</span>
              <span>{isSubmitting ? 'Rejecting...' : 'Reject Bill'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
