import React, { useState } from 'react';

/**
 * SupplierStatementViewModal
 * 
 * Formal Vendor Statement of Account (SOA) preview and print document.
 * Inspired by Zoho Books Vendor Statement of Account.
 * Provides clean print styling, supplier details, period activity table, and summary boxes.
 */
export default function SupplierStatementViewModal({
  isOpen,
  onClose,
  statementReport = null,
  supplierDetails = null,
  onEmailStatement = null
}) {
  const [copiedEmail, setCopiedEmail] = useState(false);

  if (!isOpen || !statementReport) return null;

  const {
    supplierName,
    startDate,
    endDate,
    currency = 'USD',
    summary = {},
    displayLedger = []
  } = statementReport;

  const openingBalance = Number(summary.openingBalance || 0);
  const totalBills = Number(summary.totalBills || 0);
  const totalPayments = Number(summary.totalPayments || 0);
  const creditNotes = Number(summary.creditNotes || 0);
  const debitAdjustments = Number(summary.debitAdjustments || 0);
  const closingBalance = Number(summary.closingBalance || 0);

  const contactPerson = supplierDetails?.contactPerson || supplierDetails?.contact || '';
  const contactEmail = supplierDetails?.contactEmail || supplierDetails?.companyMail || '';
  const contactPhone = supplierDetails?.contactPhone || '';
  const taxId = supplierDetails?.taxId || '';
  const country = supplierDetails?.country || '';
  const paymentTerms = supplierDetails?.paymentTerms || 'Net 30';

  const handlePrint = () => {
    window.print();
  };

  const handleCopyEmail = () => {
    const text = `Dear Accounts Team at ${contactPerson || supplierName},\n\nPlease find attached the Vendor Statement of Account for ${supplierName} for the period ${startDate} to ${endDate}.\n\nStatement Summary (${currency}):\n- Opening Payable Balance: ${currency} ${openingBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n- Total Bills Recorded: ${currency} ${totalBills.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n- Total Disbursements / Payments Made: ${currency} ${totalPayments.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n- Credit Notes / Adjustments: ${currency} ${creditNotes.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n- Debit Adjustments: ${currency} ${debitAdjustments.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n- Net Closing Balance Due: ${currency} ${closingBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n\nPlease review this ledger against your books and advise if there are any discrepancies or unrecorded settlements.\n\nBest regards,\nVolvitech Accounts Payable\nap@volvitech.com`;

    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2500);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
      {/* Print styles */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #supplier-statement-print-area, #supplier-statement-print-area * {
            visibility: visible;
          }
          #supplier-statement-print-area {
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
          .statement-no-print {
            display: none !important;
          }
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
        }
      `}</style>

      <div className="bg-white rounded-2xl shadow-2xl border border-gray-100 max-w-4xl w-full max-h-[94vh] flex flex-col overflow-hidden">
        {/* Top Action Bar */}
        <div className="statement-no-print px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/70">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-indigo-600">receipt_long</span>
            <div>
              <span className="text-sm font-bold text-gray-900">Supplier Statement of Account</span>
              <span className="text-xs text-gray-500 block">Zoho Books standard vendor statement</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyEmail}
              type="button"
              className="px-3 py-1.5 text-xs font-semibold text-gray-700 bg-white hover:bg-gray-100 border border-gray-200 rounded-xl transition-colors flex items-center gap-1.5 shadow-sm"
              title="Copy formal email notification text"
            >
              <span className="material-symbols-outlined text-sm">
                {copiedEmail ? 'check' : 'mail'}
              </span>
              {copiedEmail ? 'Email Copied!' : 'Email Statement'}
            </button>

            <button
              onClick={handlePrint}
              type="button"
              className="px-3 py-1.5 text-xs font-semibold text-gray-700 bg-white hover:bg-gray-100 border border-gray-200 rounded-xl transition-colors flex items-center gap-1.5 shadow-sm"
            >
              <span className="material-symbols-outlined text-sm">print</span>
              Print Statement
            </button>

            <button
              onClick={onClose}
              type="button"
              className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-xl transition-colors ml-2"
            >
              <span className="material-symbols-outlined text-lg">close</span>
            </button>
          </div>
        </div>

        {/* Printable Statement Document */}
        <div className="overflow-y-auto flex-1 p-8 sm:p-10" id="supplier-statement-print-area">
          {/* Header & Logo */}
          <div className="flex flex-col sm:flex-row items-start justify-between gap-6 border-b border-gray-200 pb-8">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl font-black text-indigo-700 tracking-tight font-mono">VOLVITECH</span>
                <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">Finance</span>
              </div>
              <p className="text-xs text-gray-600 mt-2 font-medium">Volvitech Infrastructure Technologies Inc.</p>
              <p className="text-xs text-gray-500">100 Tech Park Drive, Suite 400</p>
              <p className="text-xs text-gray-500">San Jose, CA 95110, United States</p>
              <p className="text-xs text-gray-500">ap@volvitech.com | +1 (408) 555-0199</p>
              <p className="text-xs text-gray-500 font-mono mt-1">Tax ID: US-EIN-94-3829104</p>
            </div>

            <div className="text-left sm:text-right">
              <h1 className="text-2xl font-black text-gray-900 uppercase tracking-tight">
                STATEMENT OF ACCOUNT
              </h1>
              <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100 mt-2">
                Accounts Payable (Vendor)
              </span>
              <p className="text-xs font-semibold text-gray-700 mt-3">
                Statement Period: <span className="font-mono text-gray-900">{startDate} to {endDate}</span>
              </p>
              <p className="text-xs text-gray-500 mt-0.5">
                Currency: <span className="font-mono font-bold text-gray-700">{currency}</span>
              </p>
            </div>
          </div>

          {/* Supplier Info & Statement Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 my-8 pb-8 border-b border-gray-200">
            {/* To Vendor Box */}
            <div className="bg-gray-50/70 p-5 rounded-xl border border-gray-200/70">
              <h2 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Vendor / Supplier:</h2>
              <div className="text-base font-bold text-gray-900">{supplierName}</div>
              {contactPerson && (
                <p className="text-xs text-gray-700 font-medium mt-1">Attn: {contactPerson}</p>
              )}
              {contactEmail && (
                <p className="text-xs text-gray-500 mt-0.5">{contactEmail}</p>
              )}
              {contactPhone && (
                <p className="text-xs text-gray-500">{contactPhone}</p>
              )}
              {country && (
                <p className="text-xs text-gray-500 mt-0.5">Country: {country}</p>
              )}
              {taxId && (
                <p className="text-xs text-gray-500 font-mono mt-0.5">Vendor Tax ID: {taxId}</p>
              )}
              <p className="text-xs text-gray-500 mt-1">Payment Terms: <span className="font-medium text-gray-800">{paymentTerms}</span></p>
            </div>

            {/* Account Summary Metrics */}
            <div className="bg-indigo-50/30 p-5 rounded-xl border border-indigo-100 flex flex-col justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-indigo-700 mb-2">Summary of Account</h2>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-gray-600">
                  <span>Opening Balance:</span>
                  <span className="font-mono font-semibold text-gray-900">
                    {currency} {openingBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Total Bills Recorded (+):</span>
                  <span className="font-mono font-semibold text-gray-900">
                    {currency} {totalBills.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Total Payments Made (-):</span>
                  <span className="font-mono font-semibold text-emerald-700">
                    {currency} {totalPayments.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
                {creditNotes > 0 && (
                  <div className="flex justify-between text-gray-600">
                    <span>Credit Notes / Adjustments (-):</span>
                    <span className="font-mono font-semibold text-emerald-700">
                      {currency} {creditNotes.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                )}
                {debitAdjustments > 0 && (
                  <div className="flex justify-between text-gray-600">
                    <span>Debit Adjustments (+):</span>
                    <span className="font-mono font-semibold text-gray-900">
                      {currency} {debitAdjustments.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                )}
                <div className="pt-2 border-t border-indigo-200/60 flex justify-between text-sm font-bold text-gray-900">
                  <span>Closing Payable Balance:</span>
                  <span className={`font-mono ${closingBalance > 0 ? 'text-indigo-700' : 'text-gray-900'}`}>
                    {currency} {closingBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Transaction Activity Table */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3">
              Transaction Details ({displayLedger.length} Records)
            </h3>
            <div className="border border-gray-200 rounded-xl overflow-hidden shadow-xs">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-gray-100 text-gray-700 font-bold uppercase tracking-wider text-[10px] border-b border-gray-200">
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Transaction Ref</th>
                    <th className="py-2.5 px-3">Details</th>
                    <th className="py-2.5 px-3">Bill / PO #</th>
                    <th className="py-2.5 px-3 text-right">Debit (+)</th>
                    <th className="py-2.5 px-3 text-right">Credit (-)</th>
                    <th className="py-2.5 px-3 text-right">Balance Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 font-medium">
                  {displayLedger.map((row) => {
                    const isOpening = row.isOpeningBalanceRow;
                    return (
                      <tr
                        key={row.id}
                        className={`${
                          isOpening ? 'bg-indigo-50/20 font-semibold text-indigo-950' : 'hover:bg-gray-50/50'
                        }`}
                      >
                        <td className="py-2 px-3 font-mono text-gray-600 text-[11px] whitespace-nowrap">
                          {row.date}
                        </td>
                        <td className="py-2 px-3 font-mono font-semibold text-indigo-700 text-[11px] whitespace-nowrap">
                          {row.ref || '—'}
                        </td>
                        <td className="py-2 px-3 text-gray-800 text-[11px] max-w-xs truncate" title={row.description}>
                          <span className="font-semibold block">{row.typeLabel || row.type}</span>
                          <span className="text-[10px] text-gray-500 block truncate">{row.description}</span>
                        </td>
                        <td className="py-2 px-3 font-mono text-gray-600 text-[11px] whitespace-nowrap">
                          {row.billNumber || row.invoiceNumber || '—'}
                          {row.supplierReference && (
                            <span className="text-gray-400 font-sans ml-1 text-[10px]">
                              ({row.supplierReference})
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-gray-900 text-[11px] whitespace-nowrap">
                          {row.debit > 0
                            ? row.debit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                            : '—'}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-emerald-700 text-[11px] whitespace-nowrap">
                          {row.credit > 0
                            ? row.credit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                            : '—'}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-gray-900 text-[11px] whitespace-nowrap">
                          {row.runningBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-gray-50 font-bold border-t-2 border-gray-300 text-gray-900 text-xs">
                    <td colSpan={4} className="py-2.5 px-3 uppercase tracking-wider text-[11px]">
                      Closing Payable Balance as of {endDate}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-gray-900">
                      {totalBills.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-emerald-700">
                      {(totalPayments + creditNotes).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-indigo-700 font-bold text-sm">
                      {currency} {closingBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Statement Footer Note */}
          <div className="mt-8 pt-6 border-t border-gray-200 text-gray-500 text-[11px] flex flex-col sm:flex-row items-start justify-between gap-4">
            <div>
              <p className="font-semibold text-gray-700">Terms & Reconciliation Notice:</p>
              <p>This statement reflects all approved vendor invoices and disbursements in our accounting system.</p>
              <p>Please contact ap@volvitech.com within 15 business days for reconciliation queries.</p>
            </div>
            <div className="text-left sm:text-right font-mono text-[10px]">
              <p>Generated by Volvitech Finance Suite</p>
              <p>{new Date().toISOString()}</p>
            </div>
          </div>
        </div>

        {/* Modal Bottom Bar */}
        <div className="statement-no-print px-6 py-3.5 border-t border-gray-100 flex items-center justify-between bg-gray-50/70">
          <div className="text-xs text-gray-500">
            Previewing vendor statement in {currency}
          </div>
          <button
            onClick={onClose}
            type="button"
            className="px-4 py-2 text-xs font-semibold text-gray-700 bg-white hover:bg-gray-100 border border-gray-300 rounded-xl transition-colors shadow-sm"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
