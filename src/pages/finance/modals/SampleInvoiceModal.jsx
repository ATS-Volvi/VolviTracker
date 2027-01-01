import React from 'react';
import volvitechLogo from '../../../assets/volvitech-logo.png';

export const SampleInvoiceModal = ({ isOpen, onClose, invoice = null, clientPos = [], allInvoices = [], variant = 'tax' }) => {
  if (!isOpen) return null;

  const isProforma = variant === 'proforma';
  const invNum = invoice?.invoiceNumber || 'INV-2025-091';
  const issueDate = invoice?.issueDate || invoice?.date || '2025-03-24';
  const dueDate = invoice?.dueDate || '2025-04-24';
  const client = invoice?.clientName || 'Gulf Utilities Co.';
  const linkedPo = invoice?.linkedPo || invoice?.linkedPoNumber || 'PO-GLF-2024-03';
  const matchedPo = (clientPos || []).find(
    (po) =>
      (invoice?.linkedPoId && po.id === invoice.linkedPoId) ||
      (linkedPo && po.poNumber === linkedPo)
  );
  const rawProjectName =
    invoice?.projectName ||
    invoice?.linkedProject ||
    matchedPo?.projectName ||
    matchedPo?.linkedProject ||
    '';
  const projectName =
    rawProjectName && rawProjectName !== 'No project' ? rawProjectName : '';
  const currency = invoice?.currency || 'USD';
  const amount = Number(invoice?.amountNative || invoice?.amountUsd || 450000);
  const taxRate = Number(invoice?.taxPercent ?? invoice?.taxRate ?? (currency === 'AED' ? 5 : currency === 'SAR' ? 15 : currency === 'INR' ? 18 : 0));
  const taxAmount = (amount * taxRate) / 100;
  const totalWithTax = amount + taxAmount;
  const status = invoice?.status || 'Pending';
  const isPaid = status === 'Paid';
  const isVoid = status === 'Void' || Boolean(invoice?.isVoid);
  const voidReason = invoice?.voidReason || '';
  const milestone = invoice?.milestone || 'Cloud Telemetry Pipeline & IoT Analytics Services';
  const receivedUsd = Number(invoice?.calculatedReceivedUsd ?? invoice?.receivedUsd ?? invoice?.amountReceivedSoFar ?? 0);
  const balanceUsd = Number(invoice?.calculatedBalanceUsd ?? invoice?.balanceUsd ?? Math.max(0, amount - receivedUsd));

  // Build PO Milestone Breakdown rows (Amount, Invoiced, Paid, Pending)
  const poInvoices = (allInvoices || []).filter((inv) => {
    if (!inv || inv.status === 'Void' || inv.isVoid) return false;
    const invPo = String(inv.linkedPo || inv.linkedPoNumber || '').trim();
    const targetPo = String(matchedPo?.poNumber || linkedPo || '').trim();
    if (!invPo || !targetPo) return false;
    return invPo.split(',').map((s) => s.trim()).includes(targetPo);
  });

  const currentMilestoneLower = String(milestone || '').trim().toLowerCase();
  const poMilestones = Array.isArray(matchedPo?.milestones) && matchedPo.milestones.length > 0
    ? matchedPo.milestones
    : [{ name: milestone, amount }];

  const milestoneBreakdownRows = poMilestones.map((m, idx) => {
    const mName = m.name || `Milestone ${idx + 1}`;
    const mNameLower = mName.trim().toLowerCase();
    const mAmount = Number(m.amount || 0);

    const matchingInvs = poInvoices.filter((inv) => {
      const invMs = String(inv.milestone || '').trim().toLowerCase();
      return invMs && (invMs === mNameLower || invMs.includes(mNameLower) || mNameLower.includes(invMs));
    });

    let mInvoiced = matchingInvs.reduce((sum, inv) => sum + Number(inv.amountNative ?? inv.amountUsd ?? 0), 0);
    let mPaid = matchingInvs.reduce((sum, inv) => {
      const invTotal = Number(inv.amountNative ?? inv.amountUsd ?? 0);
      if (inv.calculatedStatus === 'Paid' || inv.status === 'Paid') return sum + invTotal;
      return sum + Number(inv.calculatedReceivedUsd ?? inv.receivedUsd ?? inv.amountReceivedSoFar ?? 0);
    }, 0);

    const isCurrentRow = Boolean(
      currentMilestoneLower &&
      (currentMilestoneLower === mNameLower ||
        currentMilestoneLower.includes(mNameLower) ||
        mNameLower.includes(currentMilestoneLower))
    );

    if (matchingInvs.length === 0 && isCurrentRow && !isVoid) {
      mInvoiced = amount;
      mPaid = isPaid ? amount : receivedUsd;
    }

    const mPending = Math.max(0, mAmount - mPaid);
    return {
      name: mName,
      amount: mAmount,
      invoiced: mInvoiced,
      paid: mPaid,
      pending: mPending,
      isCurrent: isCurrentRow
    };
  });

  const milestoneTotals = milestoneBreakdownRows.reduce(
    (acc, r) => ({
      amount: acc.amount + r.amount,
      invoiced: acc.invoiced + r.invoiced,
      paid: acc.paid + r.paid,
      pending: acc.pending + r.pending
    }),
    { amount: 0, invoiced: 0, paid: 0, pending: 0 }
  );

  // Official company bank / payment method details for all invoices
  const companyBankDetails = {
    paymentMethod: 'Bank Transfer : NEFT',
    beneficiary: 'VOLVITECH SOFTWARE SOLUTIONS L.L.C-FZ',
    accountNumber: '9583218860',
    iban: 'AE970860000009583218860',
    bic: 'WIOBAEADXXX',
    bankAddress: 'Etihad Airways Centre 5th Floor, Abu Dhabi, UAE'
  };

  // Official company address & identity for all invoices
  const companyDetails = {
    companyName: 'VOLVITECH SOFTWARE SOLUTIONS LLC',
    addressLines: [
      'Meydan Grandstand',
      '6th floor, Meydan Road, Nad Al Sheba',
      'Dubai, U.A.E.'
    ],
    crNumber: '2532004',
    website: 'www.volvitech.com'
  };

  // Determine tax jurisdiction based on currency / country
  const isUae = currency === 'AED' || invoice?.country?.includes('UAE');
  const isKsa = currency === 'SAR' || invoice?.country?.includes('KSA') || invoice?.country?.includes('Saudi');
  const isIndia = currency === 'INR' || invoice?.country?.includes('India');

  const entityInfo = {
    ...companyDetails,
    taxType: isUae
      ? 'UAE VAT Law (Cabinet Decision No. 52)'
      : isKsa
        ? 'KSA ZATCA Phase-2 E-Invoicing Standard'
        : isIndia
          ? 'Indian Goods & Services Tax Act, 2017'
          : 'Commercial Export SOW & Tax Compliance'
  };

  const handlePrint = () => {
    const sanitizePart = (str) => String(str || '').replace(/[\\/:*?"<>|]+/g, '').trim();
    const clientWords = sanitizePart(client).split(/\s+/).filter(Boolean);
    const companyPrefix = clientWords.slice(0, 2).join('-');
    const cleanInvNum = sanitizePart(invNum);
    const invoiceIdPart = cleanInvNum.split('-').filter(Boolean).pop() || cleanInvNum;
    const docTypeTag = isProforma ? 'PROFORMA' : 'CLINV';
    const pdfFileName = [companyPrefix, docTypeTag, invoiceIdPart].filter(Boolean).join('-');

    const printEl = document.getElementById('invoice-print-container');
    if (!printEl) {
      const prevTitle = document.title;
      document.title = pdfFileName;
      window.print();
      setTimeout(() => {
        document.title = prevTitle;
      }, 1500);
      return;
    }

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    const styleNodes = Array.from(
      document.querySelectorAll('link[rel="stylesheet"], style')
    )
      .map((node) => node.outerHTML)
      .join('\n');

    doc.open();
    doc.write(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <base href="${window.location.origin}/" />
  <title>${pdfFileName}</title>
  ${styleNodes}
  <style>
    @page {
      size: A4 portrait;
      margin: 0;
    }
    html, body {
      font-size: 14px !important;
      background: #ffffff !important;
      color: #1f2937 !important;
      margin: 0 !important;
      padding: 0 !important;
      width: 100% !important;
      min-height: 297mm !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    #invoice-print-container {
      display: flex !important;
      position: relative !important;
      width: 100% !important;
      min-height: 297mm !important;
      max-height: none !important;
      overflow: visible !important;
      padding: 0 !important;
      background: #ffffff !important;
      box-shadow: none !important;
      border: none !important;
    }
    .invoice-sheet-body {
      flex: 1 1 0% !important;
      padding: 12mm 14mm !important;
    }
  </style>
</head>
<body>
  ${printEl.outerHTML}
</body>
</html>`);
    doc.close();

    let printed = false;
    const triggerPrint = () => {
      if (printed) return;
      printed = true;
      const prevTitle = document.title;
      document.title = pdfFileName;

      const cleanup = () => {
        document.title = prevTitle;
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      };

      iframe.contentWindow.onafterprint = cleanup;
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } finally {
        setTimeout(cleanup, 1500);
      }
    };

    iframe.onload = () => setTimeout(triggerPrint, 250);
    setTimeout(triggerPrint, 500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 sm:p-6 animate-fade-in no-print-bg">
      <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col border border-gray-200 overflow-hidden animate-slide-up text-left">
        {/* Top Modal Navigation & Action Bar (Hidden when printing) */}
        <div className="no-print shrink-0 px-6 py-3.5 bg-gray-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-amber-400 text-[20px]">
              {isProforma ? 'request_quote' : 'receipt_long'}
            </span>
            <span className="text-xs font-bold tracking-wide uppercase text-gray-200">
              {isProforma ? `Proforma Invoice Specimen — ${invNum}` : `Official Tax Invoice Specimen — ${invNum}`}
            </span>
            <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${isVoid
              ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
              : isPaid
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                : 'bg-blue-500/20 text-blue-300 border-blue-500/30'
              }`}>
              {status.toUpperCase()}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-3.5 py-1.5 text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white rounded-xl flex items-center gap-1.5 shadow-xs transition active:scale-95"
              title="Print or Save Invoice as PDF"
            >
              <span className="material-symbols-outlined text-[16px]">picture_as_pdf</span>
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition"
              title="Close Window"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>
        </div>

        {/* Printable Invoice Sheet */}
        <div className="overflow-y-auto flex-1">
          <div
            id="invoice-print-container"
            className="flex min-h-full bg-white text-gray-800 font-sans relative"
          >
            {/* Full-height Vertical 90-degree Left Ribbon for Proforma Invoice */}
            {isProforma && (
              <div
                className="w-10 sm:w-11 shrink-0 bg-amber-50 border-r border-amber-200/80 flex items-center justify-center select-none"
                aria-hidden="true"
              >
                <span
                  className="text-xs sm:text-sm font-black uppercase tracking-[0.4em] text-amber-800/85 whitespace-nowrap"
                  style={{ writingMode: 'vertical-rl' }}
                >
                  PROFORMA INVOICE
                </span>
              </div>
            )}

            <div className="invoice-sheet-body flex-1 min-w-0 p-8 sm:p-10 space-y-6 relative">
              {/* Watermark for Void or Paid */}
              {isVoid && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-15">
                  <span className="text-8xl font-black text-rose-700 uppercase tracking-widest rotate-[-25deg] border-8 border-rose-700 px-8 py-4 rounded-3xl">
                    VOID
                  </span>
                </div>
              )}
              {isPaid && !isVoid && (
                <div className="absolute right-12 top-24 pointer-events-none opacity-20">
                  <span className="text-4xl font-black text-emerald-700 uppercase tracking-wider border-4 border-emerald-700 px-4 py-1.5 rounded-xl rotate-[-12deg] inline-block">
                    PAID & SETTLED
                  </span>
                </div>
              )}

              {/* Header / Brand */}
              <div className="flex flex-col sm:flex-row justify-between items-start gap-6 border-b border-gray-200 pb-6">
                <div>
                  <img
                    src={volvitechLogo}
                    alt="Volvitech"
                    className="h-9 sm:h-10 w-auto object-contain mb-2.5"
                  />
                  <div className="text-xl sm:text-2xl font-black text-blue-700 font-display tracking-tight">
                    {entityInfo.companyName}
                  </div>
                  <div className="text-xs text-gray-600 mt-1.5 max-w-md leading-relaxed space-y-0.5">
                    {entityInfo.addressLines.map((line) => (
                      <div key={line}>{line}</div>
                    ))}
                    <div>
                      <span className="font-semibold text-gray-700">CR No :</span>{' '}
                      <span className="font-mono text-gray-900 font-semibold">{entityInfo.crNumber}</span>
                    </div>
                    <div className="text-blue-600 font-medium">{entityInfo.website}</div>
                  </div>
                </div>
                <div className="text-left sm:text-right sm:min-w-max">
                  <span className={`text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full border inline-block ${isProforma
                    ? 'text-amber-800 bg-amber-50 border-amber-200'
                    : 'text-blue-700 bg-blue-50 border-blue-200'
                    }`}>
                    {isProforma ? 'Proforma Invoice' : 'Commercial Tax Invoice'}
                  </span>
                  <div className="mt-3 space-y-1 text-xs">
                    <div><span className="text-gray-400">{isProforma ? 'Proforma #:' : 'Invoice #:'}</span> <span className="font-mono font-bold text-gray-900">{invNum}</span></div>
                    <div><span className="text-gray-400">{isProforma ? 'Issue Date:' : 'Tax Point Date:'}</span> <span className="font-mono font-medium text-gray-800">{issueDate}</span></div>
                    <div><span className="text-gray-400">Payment Due:</span> <span className="font-mono font-bold text-rose-600">{dueDate}</span></div>
                    <div><span className="text-gray-400">Client PO Ref:</span> <span className="font-mono font-semibold text-blue-600">{linkedPo}</span></div>
                  </div>
                </div>
              </div>

              {/* Billed To / Settlement Box */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8 bg-gray-50/80 p-5 sm:p-6 rounded-xl border border-gray-200/80 text-xs">
                <div className="space-y-1.5">
                  <p className="font-bold text-gray-400 uppercase tracking-wider text-[10px]">Billed To (Client SOW)</p>
                  <p className="font-bold text-sm text-gray-900">{client}</p>
                  <div className="text-gray-500 space-y-1 leading-relaxed pt-0.5">
                    <div>Accounts Payable & Institutional SOW Oversight</div>
                    <div>Region: <span className="font-semibold text-gray-800">{invoice?.country || 'Institutional Client'}</span></div>
                    <div>Settlement Currency: <span className="font-mono font-bold text-blue-700">{currency}</span></div>
                  </div>
                </div>
                <div className="space-y-1.5 sm:border-l sm:border-gray-200/80 sm:pl-6">
                  <p className="font-bold text-gray-400 uppercase tracking-wider text-[10px]">Statutory Compliance & Status</p>
                  <div className="space-y-1.5 text-gray-600 pt-0.5 leading-relaxed">
                    <div><span className="text-gray-400">Jurisdiction:</span> <span className="font-medium text-gray-900">{entityInfo.taxType}</span></div>
                    <div><span className="text-gray-400">Applied Tax Rate:</span> <span className="font-bold text-emerald-700 font-mono">{taxRate}%</span></div>
                    <div><span className="text-gray-400">Invoice Status:</span> <span className="font-bold text-gray-900">{status}</span></div>
                    {isVoid && voidReason && (
                      <div className="text-rose-600 font-semibold pt-0.5">
                        <span className="text-rose-400">Void Reason:</span> {voidReason}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Line Items Table */}
              <div className="border border-gray-200 rounded-xl overflow-hidden shadow-2xs">
                <table className="w-full text-xs text-left">
                  <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 font-semibold uppercase text-[10px]">
                    <tr>
                      <th className="py-2.5 px-4 w-12 text-center">Line</th>
                      <th className="py-2.5 px-4">Milestone Scope / Service Description</th>
                      <th className="py-2.5 px-4 w-24 font-mono text-center">SAC / HSN</th>
                      <th className="py-2.5 px-4 text-right">Taxable ({currency})</th>
                      <th className="py-2.5 px-4 text-right w-20">Tax %</th>
                      <th className="py-2.5 px-4 text-right">Total ({currency})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    <tr>
                      <td className="py-3.5 px-4 font-mono font-bold text-gray-400 text-center">01</td>
                      <td className="py-3.5 px-4">
                        {projectName && (
                          <p className="text-[11px] font-bold text-blue-700 mb-0.5">{projectName}</p>
                        )}
                        <p className="font-bold text-gray-900">{milestone}</p>
                        <p className="text-[11px] text-gray-500 mt-0.5">Contract milestone settlement against Client PO Ref: {linkedPo}</p>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-gray-500 text-center">998314</td>
                      <td className="py-3.5 px-4 text-right font-mono font-semibold text-gray-800">
                        {amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-emerald-700">
                        {taxRate}%
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-gray-900">
                        {totalWithTax.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* PO Milestone Breakdown Summary Table */}
              <div className="border border-gray-200 rounded-xl overflow-hidden shadow-2xs">
                <div className="px-4 py-2.5 bg-slate-50/90 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[15px] text-blue-600">flag</span>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                      Project Milestone Breakdown
                    </span>
                    {projectName && (
                      <>
                        <span className="text-gray-300">·</span>
                        <span className="text-xs font-bold text-gray-900">{projectName}</span>
                      </>
                    )}
                  </div>
                  <span className="text-[10px] font-mono font-semibold text-blue-700 bg-blue-50 border border-blue-200/80 px-2 py-0.5 rounded-md">
                    PO Ref: {linkedPo}
                  </span>
                </div>
                <table className="w-full text-xs text-left">
                  <thead className="bg-gray-50/60 border-b border-gray-200 text-gray-500 font-semibold uppercase text-[10px]">
                    <tr>
                      <th className="py-2 px-4">Milestone</th>
                      <th className="py-2 px-4 text-right">Amount ({currency})</th>
                      <th className="py-2 px-4 text-right">Invoiced ({currency})</th>
                      <th className="py-2 px-4 text-right">Paid ({currency})</th>
                      <th className="py-2 px-4 text-right">Pending ({currency})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {milestoneBreakdownRows.map((row, idx) => (
                      <tr key={`${row.name}-${idx}`} className={row.isCurrent ? 'bg-blue-50/40' : 'bg-white'}>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2">
                            <span className={`font-semibold ${row.isCurrent ? 'text-blue-900' : 'text-gray-800'}`}>
                              {row.name}
                            </span>
                            {row.isCurrent && (
                              <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 border border-blue-200">
                                This Invoice
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-medium text-gray-800 tabular-nums">
                          {row.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-medium text-blue-700 tabular-nums">
                          {row.invoiced.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-medium text-emerald-700 tabular-nums">
                          {row.paid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className={`py-2.5 px-4 text-right font-mono font-semibold tabular-nums ${row.pending > 0 ? 'text-amber-700' : 'text-gray-400'}`}>
                          {row.pending.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-50 border-t border-gray-200 font-bold text-gray-900">
                    <tr>
                      <td className="py-2.5 px-4 text-[11px] uppercase tracking-wider">Total</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {milestoneTotals.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-blue-700 tabular-nums">
                        {milestoneTotals.invoiced.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-emerald-700 tabular-nums">
                        {milestoneTotals.paid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-amber-700 tabular-nums">
                        {milestoneTotals.pending.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Remittance Wire Details & Financial Totals */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
                <div className="bg-blue-50/50 p-4 rounded-xl border border-blue-100 text-xs space-y-1.5">
                  <p className="font-bold text-blue-700 uppercase text-[11px] tracking-wider flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] text-blue-600">account_balance</span>
                    <span>PAYMENT METHOD</span>
                  </p>
                  <div className="text-gray-700 text-[11px] space-y-1 pt-1">
                    <div className="font-medium text-gray-800">{companyBankDetails.paymentMethod}</div>
                    <div className="font-extrabold text-gray-900 tracking-tight">{companyBankDetails.beneficiary}</div>
                    <div><span className="text-gray-500">Account number:</span> <span className="font-mono font-semibold text-gray-900">{companyBankDetails.accountNumber}</span></div>
                    <div><span className="text-gray-500">IBAN:</span> <span className="font-mono font-bold text-blue-800">{companyBankDetails.iban}</span></div>
                    <div><span className="text-gray-500">BIC:</span> <span className="font-mono font-semibold text-gray-900">{companyBankDetails.bic}</span></div>
                    <div><span className="text-gray-500">Add:</span> <span className="font-medium text-gray-800">{companyBankDetails.bankAddress}</span></div>
                    <div className="pt-0.5"><span className="text-gray-500">Remittance Ref:</span> <span className="font-mono font-bold text-indigo-700">{invNum}</span></div>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between text-gray-600">
                    <span>Taxable Subtotal:</span>
                    <span className="font-mono font-semibold text-gray-900">
                      {currency} {amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>

                  {isIndia && taxRate > 0 ? (
                    <>
                      <div className="flex justify-between text-gray-500 text-[11px] pl-3">
                        <span>• CGST ({(taxRate / 2).toFixed(1)}%):</span>
                        <span className="font-mono text-gray-800">
                          {currency} {(taxAmount / 2).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="flex justify-between text-gray-500 text-[11px] pl-3">
                        <span>• SGST ({(taxRate / 2).toFixed(1)}%):</span>
                        <span className="font-mono text-gray-800">
                          {currency} {(taxAmount / 2).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between text-gray-600">
                      <span>Tax / VAT ({taxRate}%):</span>
                      <span className="font-mono font-semibold text-gray-900">
                        {currency} {taxAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}

                  <div className="border-t border-gray-200 pt-2 flex justify-between text-sm font-bold text-gray-900">
                    <span>Grand Total Payable:</span>
                    <span className="font-mono text-blue-700 font-extrabold text-base">
                      {currency} {totalWithTax.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>

                  {receivedUsd > 0 && (
                    <div className="pt-2 border-t border-dashed border-gray-200 text-xs space-y-1">
                      <div className="flex justify-between text-emerald-700 font-semibold">
                        <span>Receipts Cleared So Far:</span>
                        <span className="font-mono">${receivedUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                      </div>
                      <div className="flex justify-between text-rose-700 font-bold">
                        <span>Balance Outstanding:</span>
                        <span className="font-mono">${balanceUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                      </div>
                    </div>
                  )}

                  <p className="text-[10px] text-gray-400 text-right pt-1">
                    {isProforma
                      ? 'Proforma Invoice — For budgetary approval and payment processing only. Not a statutory tax invoice.'
                      : 'Electronic Tax Invoice issued by Volvitech Financial Operations Suite.'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SampleInvoiceModal;
