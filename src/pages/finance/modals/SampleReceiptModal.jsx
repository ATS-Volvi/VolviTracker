import React from 'react';
import { formatFinanceCurrency } from '../../../components/finance/common';

export const SampleReceiptModal = ({ isOpen, onClose, receipt = null }) => {
  if (!isOpen) return null;

  const rcptNum = receipt?.receiptNumber || receipt?.id || 'RCPT-2026-001';
  const paymentDate = receipt?.date || '2026-01-15';
  const client = receipt?.clientName || 'NexaCorp International Ltd.';
  const currency = receipt?.currency || 'USD';
  const amount = Number(receipt?.amountNative !== undefined ? receipt?.amountNative : (receipt?.amountUsd || 0));
  const allocatedAmount = Number(receipt?.allocatedAmountNative !== undefined ? receipt?.allocatedAmountNative : (receipt?.allocatedAmountUsd || 0));
  const unallocatedAmount = Number(receipt?.unallocatedAmountNative !== undefined ? receipt?.unallocatedAmountNative : (receipt?.unallocatedAmountUsd || 0));
  const mode = receipt?.mode || 'SWIFT Wire Remittance';
  const reference = receipt?.reference || 'UTR-WIRE-9921004';
  const status = receipt?.status || 'Allocated';
  const isVoid = receipt?.isVoid || status === 'Void';
  const voidReason = receipt?.voidReason || '';
  const notes = receipt?.notes || 'Client milestone payment credited to primary treasury account.';

  const allocations = Array.isArray(receipt?.allocations) ? receipt.allocations : [];

  // Localized entity credentials based on currency
  const isUae = currency === 'AED' || receipt?.country?.includes('UAE');
  const isKsa = currency === 'SAR' || receipt?.country?.includes('KSA') || receipt?.country?.includes('Saudi');
  const isIndia = currency === 'INR' || receipt?.country?.includes('India');

  const entityInfo = isUae ? {
    companyName: 'VOLVITECH ENTERPRISE SOLUTIONS FZ-LLC',
    address: 'Standard Chartered Tower, Level 18, Downtown Dubai, United Arab Emirates',
    taxLabel: 'FTA TRN',
    taxId: '10028941200003',
    bankName: 'First Abu Dhabi Bank (FAB)',
    iban: 'AE030260000109284719201'
  } : isKsa ? {
    companyName: 'VOLVITECH SAUDI ARABIA LLC',
    address: 'King Fahd Road, Al Olaya District, Riyadh 12214, Kingdom of Saudi Arabia',
    taxLabel: 'CR / ZATCA Tax ID',
    taxId: '310294819200003',
    bankName: 'Al Rajhi Bank Riyadh (Corporate Desk)',
    iban: 'SA44800004421092837192'
  } : isIndia ? {
    companyName: 'VOLVITECH INDIA PVT LTD',
    address: 'DLF Cyber City, Tower 10-B, Sector 24, Gurugram, Haryana 122002, India',
    taxLabel: 'GSTIN / CIN',
    taxId: '06AAACV9821L1Z4',
    bankName: 'HDFC Bank Ltd (Corporate Banking)',
    iban: 'IN55HDFC0000120001928'
  } : {
    companyName: 'VOLVITECH GLOBAL HOLDINGS INC.',
    address: '100 Montgomery St, Suite 2200, San Francisco, CA 94104, USA',
    taxLabel: 'US EIN',
    taxId: '12-3456789',
    bankName: 'JPMorgan Chase Bank, N.A. New York',
    iban: 'US89CHAS021000021982'
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl border border-gray-100 max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Top Action Bar */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50 print:hidden">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-emerald-600">receipt_long</span>
            <span className="text-sm font-bold text-gray-900">Payment Receipt Voucher</span>
            {isVoid && (
              <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                VOIDED
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              type="button"
              className="px-3 py-1.5 text-xs font-semibold text-gray-700 bg-white hover:bg-gray-100 border border-gray-200 rounded-xl transition-colors flex items-center gap-1.5 shadow-sm"
            >
              <span className="material-symbols-outlined text-sm">print</span>
              Print Receipt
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

        {/* Printable Voucher Body */}
        <div className="flex-1 overflow-y-auto p-8 font-sans space-y-6 text-gray-800">
          {/* Header */}
          <div className="flex justify-between items-start border-b border-gray-200 pb-6">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-black text-sm">
                  V
                </span>
                <span className="text-lg font-black tracking-tight text-gray-900">VOLVITECH</span>
              </div>
              <p className="text-xs font-bold text-gray-700 mt-2">{entityInfo.companyName}</p>
              <p className="text-[11px] text-gray-500 max-w-sm mt-0.5">{entityInfo.address}</p>
              <p className="text-[11px] text-gray-500 mt-1">
                <span className="font-semibold text-gray-700">{entityInfo.taxLabel}:</span> {entityInfo.taxId}
              </p>
            </div>

            <div className="text-right">
              <span className="inline-block px-3 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-black uppercase tracking-wider">
                Official Receipt
              </span>
              <h2 className="text-xl font-bold font-mono text-gray-900 mt-2">{rcptNum}</h2>
              <p className="text-xs text-gray-500 mt-1">
                <span className="font-semibold">Receipt Date:</span> {paymentDate}
              </p>
              <p className="text-xs text-gray-500">
                <span className="font-semibold">Payment Status:</span>{' '}
                <span className={`font-bold ${isVoid ? 'text-rose-600' : 'text-emerald-700'}`}>
                  {status}
                </span>
              </p>
            </div>
          </div>

          {/* Void Banner if applicable */}
          {isVoid && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">
              <span className="font-bold">NOTICE:</span> This receipt voucher has been VOIDED.
              {voidReason && <span className="block mt-0.5 text-rose-600">Reason: {voidReason}</span>}
            </div>
          )}

          {/* Counterparty & Payment Info */}
          <div className="grid grid-cols-2 gap-8 py-2">
            <div className="bg-gray-50/70 p-4 rounded-xl border border-gray-100">
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                RECEIVED FROM (CLIENT)
              </span>
              <p className="text-sm font-bold text-gray-900">{client}</p>
              <p className="text-xs text-gray-500 mt-1">Customer Account</p>
            </div>

            <div className="bg-gray-50/70 p-4 rounded-xl border border-gray-100">
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
                TRANSACTION DETAILS
              </span>
              <div className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-gray-500">Payment Mode:</span>
                  <span className="font-semibold text-gray-900">{mode}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Bank Reference:</span>
                  <span className="font-mono font-semibold text-gray-900">{reference || '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Deposit Account:</span>
                  <span className="text-gray-900">{entityInfo.bankName}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Allocation Breakdown */}
          <div>
            <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
              Payment Allocation Details
            </h4>
            <div className="border border-gray-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 text-[10px] font-bold text-gray-500 uppercase tracking-wider border-b border-gray-200">
                  <tr>
                    <th className="py-2.5 px-4">Invoice #</th>
                    <th className="py-2.5 px-4">Allocation Type</th>
                    <th className="py-2.5 px-4 text-right">Allocated Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {allocations.length > 0 ? (
                    allocations.map((alloc, idx) => (
                      <tr key={alloc.id || idx}>
                        <td className="py-2.5 px-4 font-mono font-bold text-gray-900">
                          {alloc.invoiceNumber}
                        </td>
                        <td className="py-2.5 px-4 text-gray-600">
                          Invoice Settlement
                        </td>
                        <td className="py-2.5 px-4 text-right font-bold text-gray-900">
                          {formatFinanceCurrency(alloc.allocatedAmountNative !== undefined ? alloc.allocatedAmountNative : (alloc.amountNative || alloc.amountUsd), currency)}
                        </td>
                      </tr>
                    ))
                  ) : receipt?.invoiceNumber ? (
                    <tr>
                      <td className="py-2.5 px-4 font-mono font-bold text-gray-900">
                        {receipt.invoiceNumber}
                      </td>
                      <td className="py-2.5 px-4 text-gray-600">
                        Invoice Settlement
                      </td>
                      <td className="py-2.5 px-4 text-right font-bold text-gray-900">
                        {formatFinanceCurrency(allocatedAmount || amount, currency)}
                      </td>
                    </tr>
                  ) : (
                    <tr>
                      <td className="py-2.5 px-4 font-mono text-gray-500" colSpan={2}>
                        Unallocated client credit (held on account)
                      </td>
                      <td className="py-2.5 px-4 text-right font-bold text-gray-500">
                        {formatFinanceCurrency(0, currency)}
                      </td>
                    </tr>
                  )}

                  {unallocatedAmount > 0 && (
                    <tr className="bg-amber-50/40">
                      <td className="py-2.5 px-4 font-mono text-amber-900" colSpan={2}>
                        Unallocated Advance Credit (Pending Future Invoices)
                      </td>
                      <td className="py-2.5 px-4 text-right font-bold text-amber-700">
                        {formatFinanceCurrency(unallocatedAmount, currency)}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Total Received Summary Box */}
          <div className="flex justify-end pt-2">
            <div className="w-72 bg-emerald-50/70 p-4 rounded-xl border border-emerald-200/80 space-y-2">
              <div className="flex justify-between text-xs text-gray-600">
                <span>Total Allocated:</span>
                <span className="font-semibold text-gray-900">{formatFinanceCurrency(allocatedAmount, currency)}</span>
              </div>
              {unallocatedAmount > 0 && (
                <div className="flex justify-between text-xs text-amber-700 font-semibold">
                  <span>Unallocated Balance:</span>
                  <span>{formatFinanceCurrency(unallocatedAmount, currency)}</span>
                </div>
              )}
              <div className="border-t border-emerald-200 pt-2 flex justify-between items-baseline">
                <span className="text-xs font-bold text-emerald-950 uppercase tracking-wider">
                  Total Received:
                </span>
                <span className="text-lg font-black text-emerald-700">
                  {formatFinanceCurrency(amount, currency)}
                </span>
              </div>
            </div>
          </div>

          {/* Notes and Signatures */}
          <div className="border-t border-gray-200 pt-6 mt-6 grid grid-cols-2 gap-8 text-xs text-gray-500">
            <div>
              <span className="font-bold text-gray-700 block mb-1">Remarks & Treasury Memo</span>
              <p className="text-[11px] leading-relaxed">{notes}</p>
            </div>
            <div className="text-right flex flex-col justify-end">
              <div className="inline-block border-b border-gray-300 w-48 ml-auto pb-1 mb-1"></div>
              <span className="text-[11px] font-semibold text-gray-700">Authorized Treasury Officer</span>
              <span className="text-[10px] text-gray-400">Volvitech Financial Operations Suite</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SampleReceiptModal;
