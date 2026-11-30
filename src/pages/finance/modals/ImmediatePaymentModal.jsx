import React, { useMemo } from 'react';
import { formatFinanceCurrency } from '../../../components/finance/common';

export default function ImmediatePaymentObligationsModal({
  isOpen,
  onClose,
  items = [],
  onPayBill
}) {
  // Rank bills requiring urgent/immediate payment:
  // Must have outstanding balance > 0, sorted by highest days overdue desc, then highest amount due desc
  const urgentBills = useMemo(() => {
    return (items || [])
      .filter(item => item.amountDue > 0 && (item.daysOverdue > 0 || item.bucket !== 'current'))
      .sort((a, b) => {
        if (b.daysOverdue !== a.daysOverdue) {
          return b.daysOverdue - a.daysOverdue;
        }
        return b.amountDue - a.amountDue;
      });
  }, [items]);

  const totalUrgentOutstanding = useMemo(() => {
    return urgentBills.reduce((sum, b) => sum + (Number(b.amountDue) || 0), 0);
  }, [urgentBills]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full overflow-hidden border border-gray-100 flex flex-col max-h-[90vh] animate-in fade-in duration-200">
        {/* Header */}
        <div className="px-6 py-5 bg-rose-50 border-b border-rose-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-200 flex items-center justify-center text-rose-600">
              <span className="material-symbols-outlined text-2xl">priority_high</span>
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-900 tracking-tight">
                Immediate Payment Obligations
              </h2>
              <p className="text-xs text-rose-700 mt-0.5">
                Overdue supplier bills ranked by collection risk and outstanding liability
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-white rounded-lg transition-colors"
          >
            <span className="material-symbols-outlined text-xl">close</span>
          </button>
        </div>

        {/* Summary Bar */}
        <div className="px-6 py-4 bg-gray-50/80 border-b border-gray-200 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <div>
              <div className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Overdue Bills</div>
              <div className="text-xl font-bold text-gray-900 font-mono mt-0.5">{urgentBills.length}</div>
            </div>
            <div className="h-8 w-px bg-gray-200" />
            <div>
              <div className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Total Urgent Payables</div>
              <div className="text-xl font-bold text-rose-600 font-mono mt-0.5">
                {formatFinanceCurrency(totalUrgentOutstanding, 'USD')}
              </div>
            </div>
          </div>
          <div className="text-xs text-gray-500 max-w-xs text-right">
            Disburse payments to avoid vendor credit holds and maintain supply chain delivery schedules.
          </div>
        </div>

        {/* List of Urgent Bills */}
        <div className="overflow-y-auto flex-1 p-6">
          {urgentBills.length === 0 ? (
            <div className="text-center py-12">
              <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center mb-3">
                <span className="material-symbols-outlined text-2xl">check_circle</span>
              </div>
              <h3 className="text-sm font-semibold text-gray-900">No overdue obligations</h3>
              <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto">
                All supplier liabilities are currently within agreed payment terms or fully settled.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-gray-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 text-gray-600 border-b border-gray-200 font-semibold uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3 px-4">Supplier & Bill #</th>
                    <th className="py-3 px-3">Linked PO</th>
                    <th className="py-3 px-3">Due Date</th>
                    <th className="py-3 px-3 text-center">Days Overdue</th>
                    <th className="py-3 px-3 text-right">Outstanding (USD)</th>
                    <th className="py-3 px-3 text-center">Bucket</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {urgentBills.map((bill, idx) => (
                    <tr key={bill.id || bill.invoiceNumber || idx} className="hover:bg-rose-50/30 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-gray-900">{bill.supplierName}</div>
                        <div className="font-mono text-indigo-600 text-[11px] mt-0.5">
                          {bill.invoiceNumber || bill.supplierInvoiceNumber}
                          {bill.supplierReference && (
                            <span className="text-gray-400 font-sans ml-1.5 font-normal">
                              (Ref: {bill.supplierReference})
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-gray-600">
                        {bill.supplierPoNumber || bill.poNumber || '—'}
                      </td>
                      <td className="py-3 px-3 font-mono text-gray-600">
                        {bill.dueDate || '—'}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold font-mono ${
                          bill.daysOverdue > 60
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {bill.daysOverdue}d
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-gray-900">
                        {formatFinanceCurrency(bill.amountDue, 'USD')}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-gray-100 text-gray-700">
                          {bill.bucket}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {onPayBill ? (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onPayBill(bill);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors"
                          >
                            <span className="material-symbols-outlined text-sm">payments</span>
                            Pay Now
                          </button>
                        ) : (
                          <span className="text-gray-400 text-[11px]">View in bills</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex items-center justify-between">
          <span className="text-xs text-gray-500">
            Showing all outstanding liabilities requiring urgent settlement
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
