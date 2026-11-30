import React, { useState } from 'react';

/**
 * StatementViewModal
 * 
 * Formal Statement of Account (SOA) preview and print document.
 * Inspired by Zoho Books Customer Statement of Account.
 * Provides clean print styling, client details, period activity table, and summary boxes.
 */
export default function StatementViewModal({
  isOpen,
  onClose,
  statementReport = null,
  clientDetails = null,
  onEmailStatement = null
}) {
  const [copiedEmail, setCopiedEmail] = useState(false);

  if (!isOpen || !statementReport) return null;

  const {
    clientName,
    startDate,
    endDate,
    currency = 'USD',
    summary = {},
    displayLedger = []
  } = statementReport;

  const openingBalance = Number(summary.openingBalance || 0);
  const totalInvoiced = Number(summary.totalInvoiced || 0);
  const totalReceived = Number(summary.totalReceived || 0);
  const totalCreditsAdjustments = Number(summary.totalCreditsAdjustments || 0);
  const closingBalance = Number(summary.closingBalance || 0);

  const contactPerson = clientDetails?.contactPerson || clientDetails?.contact || '';
  const contactEmail = clientDetails?.contactEmail || clientDetails?.companyMail || '';
  const contactPhone = clientDetails?.contactPhone || '';
  const taxId = clientDetails?.taxId || '';
  const country = clientDetails?.country || '';
  const creditTerms = clientDetails?.creditTerms || 'Net 30';

  const handlePrint = () => {
    window.print();
  };

  const handleCopyEmail = () => {
    const text = `Dear ${contactPerson || clientName},\n\nPlease find attached your Statement of Account for the period ${startDate} to ${endDate}.\n\nStatement Summary (${currency}):\n- Opening Balance: ${currency} ${openingBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n- Total Invoiced: ${currency} ${totalInvoiced.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n- Total Receipts / Paid: ${currency} ${totalReceived.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n- Adjustments & Credits: ${currency} ${totalCreditsAdjustments.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n- Net Closing Balance Due: ${currency} ${closingBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n\nKindly review and let us know if you have any questions or require copies of specific invoices.\n\nBest regards,\nVolvitech Finance & Accounts\nar@volvitech.com`;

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
          #statement-print-area, #statement-print-area * {
            visibility: visible;
          }
          #statement-print-area {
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
            <span className="material-symbols-outlined text-blue-600">account_balance_wallet</span>
            <div>
              <span className="text-sm font-bold text-gray-900">Statement of Account Specimen</span>
              <span className="text-xs text-gray-500 block">Zoho Books standard customer statement</span>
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
              className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
            >
              <span className="material-symbols-outlined text-lg">close</span>
            </button>
          </div>
        </div>

        {/* Printable Statement Document */}
        <div id="statement-print-area" className="flex-1 overflow-y-auto p-8 font-sans space-y-6 text-gray-800">
          {/* Header & Logo */}
          <div className="flex justify-between items-start border-b border-gray-200 pb-6">
            <div>
              <div className="flex items-center gap-2.5 mb-1.5">
                <span className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center text-white font-extrabold text-sm">
                  V
                </span>
                <span className="text-xl font-bold tracking-tight text-gray-900">VOLVITECH</span>
              </div>
              <p className="text-xs text-gray-500 font-medium">Volvitech Financial Operations Suite</p>
              <p className="text-xs text-gray-500">Global Corporate Engineering & Consulting Services</p>
              <p className="text-xs text-gray-500">finance@volvitech.com • www.volvitech.com</p>
            </div>

            <div className="text-right">
              <h1 className="text-xl font-bold tracking-tight text-gray-900 uppercase">Statement of Account</h1>
              <p className="text-xs font-mono text-gray-600 mt-1">
                <span className="text-gray-400">Statement Period:</span> {startDate || '—'} <span className="text-gray-400">to</span> {endDate || '—'}
              </p>
              <p className="text-xs font-mono text-gray-500 mt-0.5">
                <span className="text-gray-400">Currency:</span> {currency}
              </p>
              <p className="text-xs font-mono text-gray-500 mt-0.5">
                <span className="text-gray-400">Generated:</span> {new Date().toISOString().slice(0, 10)}
              </p>
            </div>
          </div>

          {/* Statement To & Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            {/* Customer Details Box */}
            <div className="bg-gray-50/70 rounded-xl p-4 border border-gray-100 space-y-2">
              <div className="text-xs font-bold text-gray-400 uppercase tracking-wider">Statement For</div>
              <div className="text-base font-bold text-gray-900">{clientName}</div>
              {contactPerson && (
                <div className="text-xs text-gray-600 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[14px] text-gray-400">person</span>
                  <span>Attn: {contactPerson}</span>
                </div>
              )}
              {contactEmail && (
                <div className="text-xs text-gray-600 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[14px] text-gray-400">mail</span>
                  <span>{contactEmail}</span>
                </div>
              )}
              {contactPhone && (
                <div className="text-xs text-gray-600 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[14px] text-gray-400">call</span>
                  <span>{contactPhone}</span>
                </div>
              )}
              {taxId && (
                <div className="text-xs text-gray-600 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[14px] text-gray-400">badge</span>
                  <span>Tax ID / TRN: <strong className="font-mono text-gray-800">{taxId}</strong></span>
                </div>
              )}
              {country && (
                <div className="text-xs text-gray-500">
                  <span>Region: {country}</span> • <span>Terms: {creditTerms}</span>
                </div>
              )}
            </div>

            {/* Account Summary Mini Table */}
            <div className="bg-gray-50/70 rounded-xl p-4 border border-gray-100 space-y-2">
              <div className="text-xs font-bold text-gray-400 uppercase tracking-wider">Account Summary ({currency})</div>
              <div className="divide-y divide-gray-200 text-xs">
                <div className="py-1.5 flex justify-between">
                  <span className="text-gray-600">Opening Balance ({startDate}):</span>
                  <span className="font-mono font-semibold text-gray-900">
                    {currency} {openingBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="py-1.5 flex justify-between">
                  <span className="text-gray-600">Invoiced Amount (+):</span>
                  <span className="font-mono font-semibold text-blue-700">
                    +{currency} {totalInvoiced.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="py-1.5 flex justify-between">
                  <span className="text-gray-600">Amount Received (-):</span>
                  <span className="font-mono font-semibold text-emerald-700">
                    -{currency} {totalReceived.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
                {totalCreditsAdjustments > 0 && (
                  <div className="py-1.5 flex justify-between">
                    <span className="text-gray-600">Adjustments / Credits (-):</span>
                    <span className="font-mono font-semibold text-purple-700">
                      -{currency} {totalCreditsAdjustments.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                )}
                <div className="pt-2 flex justify-between font-bold text-sm">
                  <span className="text-gray-900">Closing Balance Due:</span>
                  <span className={`font-mono ${closingBalance > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                    {currency} {closingBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Statement Transaction Table */}
          <div className="space-y-2">
            <h2 className="text-xs font-bold text-gray-500 uppercase tracking-wider">Transaction Activity</h2>
            <div className="border border-gray-200 rounded-xl overflow-hidden">
              <table className="w-full text-xs text-left">
                <thead className="bg-gray-50 border-b border-gray-200 text-gray-600 font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Transaction</th>
                    <th className="py-2.5 px-3">Invoice #</th>
                    <th className="py-2.5 px-3">Description</th>
                    <th className="py-2.5 px-3 text-right">Debit ({currency})</th>
                    <th className="py-2.5 px-3 text-right">Credit ({currency})</th>
                    <th className="py-2.5 px-3 text-right">Balance ({currency})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {displayLedger.map((row) => (
                    <tr
                      key={row.id}
                      className={row.isOpeningBalanceRow ? 'bg-amber-50/40 font-semibold' : 'hover:bg-gray-50/50'}
                    >
                      <td className="py-2 px-3 font-mono text-gray-600 whitespace-nowrap">{row.date}</td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold uppercase mr-1.5 ${
                            row.type === 'Invoice'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : row.type === 'Receipt'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : row.type === 'Opening Balance'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-purple-50 text-purple-700 border border-purple-200'
                          }`}
                        >
                          {row.typeLabel || row.type}
                        </span>
                        <span className="font-mono font-medium text-gray-900">{row.ref}</span>
                      </td>
                      <td className="py-2 px-3 font-mono text-gray-700 whitespace-nowrap">
                        {row.invoiceNumber || '—'}
                      </td>
                      <td className="py-2 px-3 text-gray-600 max-w-xs truncate">{row.description}</td>
                      <td className="py-2 px-3 text-right font-mono font-medium text-gray-900">
                        {row.debit > 0
                          ? row.debit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                          : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-medium text-emerald-700">
                        {row.credit > 0
                          ? `-${row.credit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                          : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-gray-900">
                        {row.runningBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}

                  {displayLedger.length === 0 && (
                    <tr>
                      <td colSpan="7" className="py-6 text-center text-gray-400">
                        No transaction activity recorded for this period.
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot className="bg-gray-50 border-t border-gray-200 font-bold text-gray-900">
                  <tr>
                    <td colSpan="4" className="py-2.5 px-3 text-right uppercase text-[11px] text-gray-500">
                      Total Activity & Closing Balance
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-gray-900">
                      {totalInvoiced > 0
                        ? totalInvoiced.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                        : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-emerald-700">
                      {totalReceived > 0
                        ? `-${totalReceived.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                        : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-base font-extrabold text-blue-700">
                      {currency} {closingBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Payment Terms & Instructions Footer */}
          <div className="pt-4 border-t border-gray-200 text-xs text-gray-500 space-y-1">
            <p className="font-semibold text-gray-700">Remittance Instructions:</p>
            <p>
              Please wire payments referencing invoice numbers or client account ID to the bank account specified on your official tax invoice.
            </p>
            <p className="text-[10px] text-gray-400 pt-2">
              This statement of account is automatically generated by VolviTracker Financial Suite. For inquiries regarding balance discrepancies, please contact ar@volvitech.com.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
