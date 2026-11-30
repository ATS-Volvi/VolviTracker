import React from 'react';

/**
 * SamplePaymentVoucherModal
 * 
 * Generates an official payment disbursement voucher.
 * Formatted for standard A4 printing and PDF export.
 */
export default function SamplePaymentVoucherModal({
  isOpen,
  onClose,
  payment = null,
  cashAccounts = []
}) {
  if (!isOpen || !payment) return null;

  const isVoid = payment.status === 'Void' || payment.status === 'Reversed' || Boolean(payment.isVoid);
  const currency = payment.currency || 'USD';
  const amountNative = Number(payment.amountNative || payment.amountUsd || 0);
  const amountUsd = Number(payment.amountUsd || 0);
  const account = cashAccounts.find((a) => a.id === payment.accountId) || {
    accountName: payment.accountName || 'Primary Operating Treasury Account'
  };

  const allocations = Array.isArray(payment.allocations) && payment.allocations.length > 0
    ? payment.allocations
    : payment.supplierInvoiceNumber
    ? [
        {
          invoiceNumber: payment.supplierInvoiceNumber,
          allocatedAmountNative: amountNative,
          allocatedAmountUsd: amountUsd,
          currency
        }
      ]
    : [];

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn text-left">
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #payment-voucher-area, #payment-voucher-area * {
            visibility: visible;
          }
          #payment-voucher-area {
            position: absolute;
            left: 0;
            top: 0;
            width: 100% !important;
            margin: 0 !important;
            padding: 20px !important;
            background: white !important;
            box-shadow: none !important;
            border: none !important;
          }
          .voucher-no-print {
            display: none !important;
          }
          @page {
            size: A4 portrait;
            margin: 12mm;
          }
        }
      `}</style>

      <div className="bg-white rounded-2xl shadow-2xl border border-gray-100 max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden animate-slide-up">
        {/* Top Action Bar */}
        <div className="voucher-no-print px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/70">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-indigo-600">receipt_long</span>
            <span className="text-sm font-bold text-gray-900">Payment Disbursement Voucher</span>
            {isVoid && (
              <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                REVERSED
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              type="button"
              className="px-3 py-1.5 text-xs font-semibold text-gray-700 bg-white hover:bg-gray-100 border border-gray-200 rounded-xl transition flex items-center gap-1.5 shadow-xs"
            >
              <span className="material-symbols-outlined text-sm">print</span>
              Print Voucher
            </button>
            <button
              onClick={onClose}
              type="button"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition"
            >
              <span className="material-symbols-outlined text-lg">close</span>
            </button>
          </div>
        </div>

        {/* Printable Voucher Body */}
        <div id="payment-voucher-area" className="flex-1 overflow-y-auto p-8 font-sans space-y-6 text-gray-800">
          {/* Header */}
          <div className="flex justify-between items-start border-b border-gray-200 pb-6">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="w-8 h-8 rounded-xl bg-indigo-600 flex items-center justify-center text-white font-extrabold text-sm">
                  V
                </span>
                <span className="text-lg font-bold tracking-tight text-gray-900">VOLVITECH</span>
              </div>
              <p className="text-xs text-gray-500 font-medium">Volvitech Financial Operations Suite</p>
              <p className="text-xs text-gray-500">AP Treasury & Supplier Disbursements</p>
            </div>
            <div className="text-right">
              <span className="text-xs font-bold text-gray-400 uppercase tracking-wider block">
                Payment Voucher
              </span>
              <p className="text-base font-bold font-mono text-gray-900 mt-0.5">{payment.id}</p>
              <p className="text-xs font-mono text-gray-600 mt-1">Date: {payment.date}</p>
              <p className="text-xs font-mono text-gray-500">Ref: {payment.reference || '—'}</p>
            </div>
          </div>

          {/* Disbursement Details Grid */}
          <div className="grid grid-cols-2 gap-4 bg-gray-50/70 p-4 rounded-xl border border-gray-100 text-xs">
            <div>
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                Paid To (Supplier / Payee)
              </span>
              <span className="text-sm font-bold text-gray-900 block mt-1">{payment.supplierName}</span>
              {payment.supplierPoNumber && (
                <span className="text-xs font-mono text-gray-600 block mt-0.5">
                  PO: {payment.supplierPoNumber}
                </span>
              )}
            </div>
            <div>
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                Disbursed From Account
              </span>
              <span className="text-xs font-semibold text-gray-900 block mt-1">{account.accountName}</span>
              <span className="text-xs text-gray-500 block mt-0.5">Method: {payment.mode || 'Bank Wire'}</span>
            </div>
          </div>

          {/* Allocation Breakdown */}
          <div className="space-y-2">
            <span className="text-xs font-bold text-gray-600 uppercase tracking-wider block">
              Bill Settlement Breakdown
            </span>
            <div className="border border-gray-200 rounded-xl overflow-hidden">
              <table className="w-full text-xs text-left">
                <thead className="bg-gray-50 border-b border-gray-200 text-gray-600 font-semibold">
                  <tr>
                    <th className="py-2 px-3">Target Bill Number</th>
                    <th className="py-2 px-3 text-right">Settled Amount ({currency})</th>
                    <th className="py-2 px-3 text-right">Settled Amount (USD)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {allocations.map((alloc, idx) => (
                    <tr key={idx}>
                      <td className="py-2 px-3 font-mono font-bold text-indigo-700">
                        {alloc.invoiceNumber || 'Direct PO Advance'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-medium">
                        {Number(alloc.allocatedAmountNative || alloc.allocatedAmountUsd || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-gray-900">
                        ${Number(alloc.allocatedAmountUsd || alloc.allocatedAmountNative || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                  {Number(payment.unallocatedAmountNative || 0) > 0 && (
                    <tr className="bg-amber-50/50">
                      <td className="py-2 px-3 font-mono font-semibold text-amber-800">
                        Unallocated Advance Balance
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-semibold text-amber-800">
                        {Number(payment.unallocatedAmountNative).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-amber-900">
                        ${Number(payment.unallocatedAmountUsd).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot className="bg-gray-50 border-t border-gray-200 font-bold">
                  <tr>
                    <td className="py-2.5 px-3 uppercase text-[11px] text-gray-600">Total Disbursement</td>
                    <td className="py-2.5 px-3 text-right font-mono text-indigo-700 text-sm">
                      {currency} {amountNative.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-gray-900 text-sm">
                      ${amountUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Remittance Remarks */}
          {payment.notes && (
            <div className="bg-gray-50 p-3 rounded-xl border border-gray-100 text-xs text-gray-600">
              <strong>Notes / Remarks:</strong> {payment.notes}
            </div>
          )}

          {/* Signatures */}
          <div className="pt-8 border-t border-gray-200 grid grid-cols-2 gap-8 text-xs text-gray-500">
            <div>
              <div className="border-b border-gray-300 pb-1 font-mono text-gray-700 font-semibold">
                {payment.approvedBy || 'Finance Officer'}
              </div>
              <p className="mt-1">Prepared & Verified By</p>
            </div>
            <div>
              <div className="border-b border-gray-300 pb-1 font-mono text-gray-700 font-semibold">
                Corporate Treasury Desk
              </div>
              <p className="mt-1">Authorized Signatory / CFO</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
