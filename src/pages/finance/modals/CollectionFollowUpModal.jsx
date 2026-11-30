import React, { useState, useMemo } from 'react';
import { formatFinanceCurrency } from '../../../components/finance/common';

export default function CollectionFollowUpModal({
  isOpen,
  onClose,
  ageingItems = [],
  masterDirectory = []
}) {
  const [copiedClientId, setCopiedClientId] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [riskTierFilter, setRiskTierFilter] = useState('ALL');

  // Filter only overdue items (amountDue > 0 and daysOverdue > 0)
  const overdueAccounts = useMemo(() => {
    const overdueInvoices = ageingItems.filter(i => i.amountDue > 0 && i.daysOverdue > 0);
    const clientMap = new Map();

    overdueInvoices.forEach(inv => {
      const client = inv.clientName || 'Unknown Client';
      if (!clientMap.has(client)) {
        // Lookup contact in master directory
        const dir = masterDirectory.find(d => d.category === 'Client' && d.name.toLowerCase() === client.toLowerCase());
        clientMap.set(client, {
          clientName: client,
          totalOverdue: 0,
          maxDaysOverdue: 0,
          invoices: [],
          contactPerson: dir?.contactPerson || dir?.contact || 'Accounts Payable Department',
          contactEmail: dir?.companyMail || dir?.contactEmail || '',
          contactPhone: dir?.contactPhone || '',
          taxId: dir?.taxId || ''
        });
      }

      const acc = clientMap.get(client);
      acc.totalOverdue += Number(inv.amountDue || 0);
      acc.maxDaysOverdue = Math.max(acc.maxDaysOverdue, Number(inv.daysOverdue || 0));
      acc.invoices.push(inv);
    });

    const list = Array.from(clientMap.values()).map(acc => {
      let riskTier = 'Low';
      if (acc.maxDaysOverdue > 60) riskTier = 'High';
      else if (acc.maxDaysOverdue > 30) riskTier = 'Medium';

      return {
        ...acc,
        riskTier
      };
    });

    // Sort by highest overdue amount first
    list.sort((a, b) => b.totalOverdue - a.totalOverdue);
    return list;
  }, [ageingItems, masterDirectory]);

  // Filtered accounts
  const filteredAccounts = useMemo(() => {
    return overdueAccounts.filter(acc => {
      if (riskTierFilter !== 'ALL' && acc.riskTier !== riskTierFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchName = acc.clientName.toLowerCase().includes(q);
        const matchContact = acc.contactPerson.toLowerCase().includes(q);
        const matchEmail = acc.contactEmail.toLowerCase().includes(q);
        if (!matchName && !matchContact && !matchEmail) return false;
      }
      return true;
    });
  }, [overdueAccounts, riskTierFilter, searchTerm]);

  // Copy Follow-up Reminder Draft to Clipboard
  const handleCopyDraft = (acc) => {
    const invList = acc.invoices
      .map(i => `  • Invoice #${i.invoiceNumber}: ${formatFinanceCurrency(i.amountDue, i.currency || 'USD')} (Due: ${i.dueDate || 'N/A'}, ${i.daysOverdue} days overdue)`)
      .join('\n');

    const draft = `Subject: Payment Reminder: Outstanding Balance for ${acc.clientName}

Dear ${acc.contactPerson},

We hope this email finds you well.

According to our accounts receivable records, the following invoice(s) for ${acc.clientName} have exceeded their agreed payment terms:

${invList}

Total Outstanding Overdue: ${formatFinanceCurrency(acc.totalOverdue, 'USD')}

We kindly request you to look into this matter and confirm the scheduled remittance date at your earliest convenience. If payment has already been initiated, please share the bank remittance / UTR confirmation with our treasury desk.

Thank you for your continued partnership.

Sincerely,
Finance & Accounts Department
Volvitech Enterprise Solutions`;

    navigator.clipboard.writeText(draft);
    setCopiedClientId(acc.clientName);
    setTimeout(() => setCopiedClientId(null), 2500);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl border border-gray-100 max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
          <div>
            <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <span className="material-symbols-outlined text-rose-600">contact_phone</span>
              Customer Collection Follow-Up List
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Prioritized accounts with overdue receivables requiring collection outreach.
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

        {/* Filter bar */}
        <div className="px-6 py-3 border-b border-gray-100 bg-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1 min-w-[200px] max-w-md">
            <span className="material-symbols-outlined text-gray-400 text-sm">search</span>
            <input
              type="text"
              placeholder="Search customer, contact person or email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full text-xs px-2 py-1.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-gray-400 font-semibold uppercase text-[10px]">Risk Tier:</span>
            {['ALL', 'High', 'Medium', 'Low'].map(tier => (
              <button
                key={tier}
                onClick={() => setRiskTierFilter(tier)}
                className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition-colors ${
                  riskTierFilter === tier
                    ? 'bg-emerald-600 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {tier}
              </button>
            ))}
          </div>
        </div>

        {/* List of Accounts */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {filteredAccounts.length === 0 ? (
            <div className="py-12 text-center text-gray-400 text-xs">
              <span className="material-symbols-outlined text-3xl mb-1 text-emerald-500">task_alt</span>
              <p className="font-semibold text-gray-700">No overdue client accounts found.</p>
              <p className="text-[11px] text-gray-400 mt-0.5">All customer receivables are within their agreed credit terms.</p>
            </div>
          ) : (
            filteredAccounts.map(acc => {
              const isHigh = acc.riskTier === 'High';
              const isMed = acc.riskTier === 'Medium';

              return (
                <div
                  key={acc.clientName}
                  className="bg-white rounded-xl border border-gray-200 p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center font-bold text-xs shrink-0 border border-slate-200">
                        {acc.clientName.charAt(0)}
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-gray-900 text-sm">{acc.clientName}</h4>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                              isHigh
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : isMed
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-blue-50 text-blue-700 border-blue-200'
                            }`}
                          >
                            {acc.riskTier} Risk ({acc.maxDaysOverdue}d max)
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5">
                          Contact: <span className="font-medium text-gray-700">{acc.contactPerson}</span>
                          {acc.contactEmail && <span> • {acc.contactEmail}</span>}
                          {acc.contactPhone && <span> • {acc.contactPhone}</span>}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 text-right">
                      <div>
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                          Overdue Balance
                        </span>
                        <span className="text-base font-black text-rose-600 font-mono">
                          {formatFinanceCurrency(acc.totalOverdue, 'USD')}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyDraft(acc)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm ${
                          copiedClientId === acc.clientName
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white hover:bg-gray-50 text-gray-700 border border-gray-200'
                        }`}
                      >
                        <span className="material-symbols-outlined text-sm">
                          {copiedClientId === acc.clientName ? 'check' : 'content_copy'}
                        </span>
                        {copiedClientId === acc.clientName ? 'Copied Email Draft!' : 'Copy Email Draft'}
                      </button>
                    </div>
                  </div>

                  {/* Overdue Invoices breakdown */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-gray-50/70 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        <tr>
                          <th className="py-2 px-3">Invoice #</th>
                          <th className="py-2 px-3">Due Date</th>
                          <th className="py-2 px-3">Days Overdue</th>
                          <th className="py-2 px-3">Bucket</th>
                          <th className="py-2 px-3 text-right">Overdue Balance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 font-medium text-gray-700">
                        {acc.invoices.map(inv => (
                          <tr key={inv.invoiceNumber} className="hover:bg-gray-50/50">
                            <td className="py-2 px-3 font-mono font-bold text-gray-900">
                              {inv.invoiceNumber}
                            </td>
                            <td className="py-2 px-3 text-rose-600 font-semibold">
                              {inv.dueDate || '—'}
                            </td>
                            <td className="py-2 px-3 font-bold text-rose-600">
                              {inv.daysOverdue} days
                            </td>
                            <td className="py-2 px-3">
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-gray-100 text-gray-700">
                                {inv.bucket}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right font-bold text-gray-900 font-mono">
                              {formatFinanceCurrency(inv.amountDue, inv.currency || 'USD')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-gray-100 flex justify-between items-center bg-gray-50/50 text-xs text-gray-500">
          <span>{filteredAccounts.length} overdue accounts listed</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-gray-700 bg-white border border-gray-200 hover:bg-gray-100 rounded-xl transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
