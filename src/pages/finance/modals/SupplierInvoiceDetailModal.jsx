import React, { useState } from 'react';
import { FinanceStatusBadge } from '../../../components/finance/common';

/**
 * SupplierInvoiceDetailModal
 * 
 * Displays:
 * - Supplier details & contact
 * - Supplier invoice reference & internal bill number
 * - Linked PO details
 * - Invoice date, due date, payment terms
 * - Line items breakdown (Quantity, Unit Price, Tax, Total)
 * - Total, paid amount, outstanding amount
 * - Attached invoice PDF documents
 * - Approval & 3-way match verification history
 * - Payment disbursement history
 */
export default function SupplierInvoiceDetailModal({
  isOpen,
  onClose,
  invoice = null,
  supplierPo = null,
  paymentsMade = [],
  onPay = null,
  onVerify = null,
  onReject = null,
  onVoid = null
}) {
  if (!isOpen || !invoice) return null;

  const isVoid = invoice.status === 'Void' || invoice.isVoid;
  const isRejected = invoice.status === 'Rejected' || invoice.matchStatus === 'Rejected';
  const isPaid = invoice.status === 'Paid';
  const currency = invoice.currency || 'USD';
  const amountNative = Number(invoice.amountNative || invoice.amountUsd || 0);
  const amountUsd = Number(invoice.amountUsd || 0);
  const paidUsd = Number(invoice.paidUsd || 0);
  const balanceUsd = Number(invoice.balanceUsd !== undefined ? invoice.balanceUsd : Math.max(0, amountUsd - paidUsd));
  const taxPercent = Number(invoice.taxPercent || 0);
  const taxAmount = (amountNative * taxPercent) / 100;

  // Filter linked payments made
  const linkedPayments = (paymentsMade || []).filter(
    (p) =>
      p.supplierInvoiceId === invoice.id ||
      p.supplierInvoiceNumber === invoice.invoiceNumber ||
      p.supplierInvoiceNumber === invoice.supplierReference
  );

  const lineItems = Array.isArray(invoice.lineItems) && invoice.lineItems.length > 0
    ? invoice.lineItems
    : [
        {
          description: invoice.milestoneOrItem || 'Scope of services / procurement deliverable',
          quantity: 1,
          unitPrice: amountNative,
          taxPercent,
          total: amountNative
        }
      ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn text-left">
      <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[92vh] flex flex-col border border-gray-100 overflow-hidden animate-slide-up">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/80">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-sm">
              <span className="material-symbols-outlined text-lg">receipt_long</span>
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-gray-900 font-mono">
                  {invoice.invoiceNumber}
                </h2>
                {invoice.supplierReference && (
                  <span className="text-xs font-mono text-gray-500">
                    (Vendor Ref: {invoice.supplierReference})
                  </span>
                )}
                <FinanceStatusBadge status={invoice.status} />
                <FinanceStatusBadge status={invoice.matchStatus} />
              </div>
              <p className="text-xs text-gray-500">{invoice.supplierName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition"
          >
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs text-gray-800">
          {/* Rejection / Void Alert Banner */}
          {isVoid && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl flex items-start gap-2.5">
              <span className="material-symbols-outlined text-rose-600 text-lg">do_not_disturb</span>
              <div>
                <p className="font-bold">This Vendor Bill was Voided</p>
                <p className="text-[11px] mt-0.5">Reason: {invoice.voidReason || 'No reason specified'}</p>
                {invoice.voidedAt && <p className="text-[10px] text-rose-600 mt-0.5">Voided on {invoice.voidedAt.slice(0, 10)}</p>}
              </div>
            </div>
          )}

          {isRejected && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl flex items-start gap-2.5">
              <span className="material-symbols-outlined text-rose-600 text-lg">block</span>
              <div>
                <p className="font-bold">This Vendor Bill was Rejected</p>
                <p className="text-[11px] mt-0.5">Reason: {invoice.rejectionReason || 'No reason specified'}</p>
                {invoice.rejectedAt && <p className="text-[10px] text-rose-600 mt-0.5">Rejected on {invoice.rejectedAt.slice(0, 10)}</p>}
              </div>
            </div>
          )}

          {/* Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-gray-50/70 p-4 rounded-xl border border-gray-100">
            <div>
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Vendor / Supplier</span>
              <span className="font-bold text-gray-900 block mt-0.5">{invoice.supplierName}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Linked Supplier PO</span>
              <span className="font-mono font-bold text-indigo-700 block mt-0.5">
                {invoice.supplierPoNumber || 'Unlinked Direct Bill'}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Issue Date</span>
              <span className="font-mono text-gray-700 block mt-0.5">{invoice.issueDate || '—'}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Due Date & Terms</span>
              <span className="font-mono font-semibold text-gray-900 block mt-0.5">
                {invoice.dueDate || '—'} ({invoice.paymentTerms || 'Net 30'})
              </span>
            </div>
          </div>

          {/* Line Items Table */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
              Billed Line Items & Scope
            </h3>
            <div className="border border-gray-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 border-b border-gray-200 text-gray-600 font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Description</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                    <th className="py-2.5 px-3 text-right">Unit Price ({currency})</th>
                    <th className="py-2.5 px-3 text-right">Tax (%)</th>
                    <th className="py-2.5 px-3 text-right">Total ({currency})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {lineItems.map((item, idx) => (
                    <tr key={idx} className="hover:bg-gray-50/50">
                      <td className="py-2 px-3 text-gray-800 font-medium">{item.description}</td>
                      <td className="py-2 px-3 text-right font-mono">{item.quantity || 1}</td>
                      <td className="py-2 px-3 text-right font-mono">
                        {Number(item.unitPrice || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-2 px-3 text-right font-mono">{item.taxPercent || 0}%</td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-gray-900">
                        {Number(item.total || item.unitPrice || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Totals Summary */}
          <div className="flex justify-end">
            <div className="w-72 bg-gray-50 rounded-xl p-4 border border-gray-200 space-y-2 text-xs">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal ({currency}):</span>
                <span className="font-mono font-semibold text-gray-900">
                  {amountNative.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              {taxPercent > 0 && (
                <div className="flex justify-between text-gray-600">
                  <span>Tax ({taxPercent}%):</span>
                  <span className="font-mono font-semibold text-gray-900">
                    {taxAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              )}
              <div className="border-t border-gray-200 pt-2 flex justify-between font-bold text-gray-900">
                <span>Total Billed ({currency}):</span>
                <span className="font-mono text-indigo-700 text-sm">
                  {currency} {(amountNative + taxAmount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              {currency !== 'USD' && (
                <div className="flex justify-between text-gray-500 text-[11px] font-mono">
                  <span>Base Liability:</span>
                  <span>${amountUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD</span>
                </div>
              )}
              <div className="border-t border-dashed border-gray-200 pt-2 flex justify-between text-emerald-700 font-semibold">
                <span>Amount Disbursed:</span>
                <span className="font-mono">
                  ${paidUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                </span>
              </div>
              <div className="flex justify-between text-amber-700 font-bold">
                <span>Outstanding Balance:</span>
                <span className="font-mono text-sm">
                  ${balanceUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                </span>
              </div>
            </div>
          </div>

          {/* Linked Payments History */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
              Payment & Settlement History
            </h3>
            {linkedPayments.length > 0 ? (
              <div className="border border-gray-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 border-b border-gray-200 text-gray-600 font-semibold">
                    <tr>
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Payment #</th>
                      <th className="py-2 px-3">Mode</th>
                      <th className="py-2 px-3">Reference</th>
                      <th className="py-2 px-3 text-right">Amount (USD)</th>
                      <th className="py-2 px-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 font-mono">
                    {linkedPayments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2 px-3 text-gray-700">{p.date}</td>
                        <td className="py-2 px-3 font-bold text-indigo-700">{p.id}</td>
                        <td className="py-2 px-3 text-gray-600">{p.mode || 'Bank Transfer'}</td>
                        <td className="py-2 px-3 text-gray-600">{p.reference || '—'}</td>
                        <td className="py-2 px-3 text-right font-bold text-emerald-700">
                          ${Number(p.amountUsd || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-2 px-3 text-center">
                          <FinanceStatusBadge status={p.status || 'Settled'} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-3 bg-gray-50 rounded-xl text-gray-500 text-center border border-gray-100">
                No payment disbursements have been made for this bill yet.
              </div>
            )}
          </div>

          {/* Notes and Attachment info */}
          {(invoice.notes || invoice.attachmentUrl) && (
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/70 space-y-1 text-xs">
              {invoice.notes && (
                <p className="text-gray-700">
                  <strong>Notes:</strong> {invoice.notes}
                </p>
              )}
              {invoice.attachmentUrl && (
                <p className="text-indigo-700 font-medium flex items-center gap-1.5 pt-1">
                  <span className="material-symbols-outlined text-sm">attachment</span>
                  <span>Document Vault Path: <span className="font-mono">{invoice.attachmentUrl}</span></span>
                </p>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer Actions */}
        <div className="px-6 py-3.5 border-t border-gray-100 bg-gray-50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {!isVoid && !isRejected && (
              <>
                {onReject && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onReject(invoice);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition flex items-center gap-1"
                  >
                    <span className="material-symbols-outlined text-sm">block</span>
                    Reject Bill
                  </button>
                )}
                {onVoid && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onVoid(invoice);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-gray-700 bg-white hover:bg-gray-100 border border-gray-200 rounded-xl transition flex items-center gap-1"
                  >
                    <span className="material-symbols-outlined text-sm">delete_sweep</span>
                    Void
                  </button>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-200 rounded-xl transition"
            >
              Close
            </button>
            {!isVoid && !isRejected && onVerify && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onVerify(invoice);
                }}
                className="px-4 py-2 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl transition flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-sm">verified_user</span>
                3-Way Match
              </button>
            )}
            {!isVoid && !isRejected && !isPaid && onPay && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPay(invoice);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition shadow-xs flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-sm">payments</span>
                Disburse Payment
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
