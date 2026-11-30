import React, { useState, useEffect } from 'react';
import { roundMoney, convertToUsd, getExchangeRate } from '../financeCalcs';

/**
 * Record / Intake Vendor Bill Modal
 * Connects Vendor Invoices to Supplier POs, captures line items, attachments, and initial match state.
 */
export default function RecordSupplierInvoiceModal({
  isOpen,
  onClose,
  supplierPos = [],
  exchangeRates = { USD: 1.0, INR: 83.2, AED: 3.67, SAR: 3.75 },
  onSave
}) {
  const [selectedPoId, setSelectedPoId] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [supplierReference, setSupplierReference] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });
  const [paymentTerms, setPaymentTerms] = useState('Net 30');
  const [amountNative, setAmountNative] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [taxPercent, setTaxPercent] = useState('0');
  const [milestoneOrItem, setMilestoneOrItem] = useState('');
  const [attachmentFileName, setAttachmentFileName] = useState('');
  const [notes, setNotes] = useState('');
  const [deliveryConfirmed, setDeliveryConfirmed] = useState(true);
  const [pmApproved, setPmApproved] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Active POs
  const activePos = (supplierPos || []).filter((s) => s.status !== 'Void' && !s.isVoid);

  useEffect(() => {
    if (isOpen) {
      setInvoiceNumber(`BILL-${Math.floor(10000 + Math.random() * 90000)}`);
      setSupplierReference(`INV-VND-${Math.floor(1000 + Math.random() * 9000)}`);
      setIssueDate(new Date().toISOString().slice(0, 10));
      const d = new Date();
      d.setDate(d.getDate() + 30);
      setDueDate(d.toISOString().slice(0, 10));
      setPaymentTerms('Net 30');
      setAttachmentFileName('');
      setErrorMsg('');
      setIsSubmitting(false);

      if (activePos.length > 0) {
        const po = activePos[0];
        setSelectedPoId(po.id);
        setSupplierName(po.supplierName || '');
        setCurrency(po.currency || 'USD');
        const defaultAmt = po.balanceUsd > 0 ? po.balanceUsd : (po.committedUsd || 5000);
        setAmountNative(String(defaultAmt));
        setMilestoneOrItem(po.scope || `Procurement disbursement for ${po.poNumber}`);
      }
    }
  }, [isOpen]);

  const handlePoChange = (poId) => {
    setSelectedPoId(poId);
    setErrorMsg('');
    const po = activePos.find((p) => p.id === poId);
    if (po) {
      setSupplierName(po.supplierName || '');
      setCurrency(po.currency || 'USD');
      const defaultAmt = po.balanceUsd > 0 ? po.balanceUsd : (po.committedUsd || 5000);
      setAmountNative(String(defaultAmt));
      setMilestoneOrItem(po.scope || `Services for ${po.poNumber}`);
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setAttachmentFileName(file.name);
    }
  };

  if (!isOpen) return null;

  const currentPo = activePos.find((p) => p.id === selectedPoId);
  const parsedAmt = parseFloat(amountNative) || 0;
  const exRate = getExchangeRate(currency, exchangeRates);
  const calculatedUsd = currency === 'USD' ? parsedAmt : convertToUsd(parsedAmt, currency, exchangeRates);

  // 3-way match validation check against PO remaining balance
  const poRemaining = currentPo ? Number(currentPo.remainingUsd !== undefined ? currentPo.remainingUsd : (currentPo.committedUsd - (currentPo.billedUsd || 0))) : 0;
  const isVariance = currentPo && calculatedUsd > poRemaining + 0.05;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!invoiceNumber.trim()) {
      setErrorMsg('Internal bill number is required.');
      return;
    }
    if (!supplierName.trim()) {
      setErrorMsg('Supplier name is required.');
      return;
    }
    if (parsedAmt <= 0) {
      setErrorMsg('Invoice amount must be greater than zero.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMsg('');

      const matchStatus = isVariance ? 'Variance Hold' : (deliveryConfirmed && pmApproved ? 'Verified & Approved' : 'Pending');

      const payload = {
        invoiceNumber: invoiceNumber.trim(),
        supplierReference: supplierReference.trim(),
        supplierName: supplierName.trim(),
        supplierPoId: selectedPoId || '',
        supplierPoNumber: currentPo ? currentPo.poNumber : '',
        issueDate,
        dueDate,
        paymentTerms,
        amountNative: roundMoney(parsedAmt),
        currency,
        exchangeRate: exRate,
        amountUsd: roundMoney(calculatedUsd),
        taxPercent: parseFloat(taxPercent) || 0,
        paidUsd: 0,
        balanceUsd: roundMoney(calculatedUsd),
        status: 'Unpaid',
        matchStatus,
        milestoneOrItem: milestoneOrItem.trim() || 'Procurement deliverable',
        attachmentUrl: attachmentFileName ? `vault/bills/${attachmentFileName}` : '',
        lineItems: [
          {
            description: milestoneOrItem.trim() || 'Procurement deliverable',
            quantity: 1,
            unitPrice: roundMoney(parsedAmt),
            taxPercent: parseFloat(taxPercent) || 0,
            total: roundMoney(parsedAmt)
          }
        ],
        notes: notes.trim()
      };

      await onSave(payload);
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to record supplier bill.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto animate-fade-in text-left">
      <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full my-6 border border-gray-100 overflow-hidden animate-slide-up">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-indigo-600 text-[24px]">receipt_long</span>
            <div>
              <h2 className="text-base font-bold text-gray-900 font-display">Record Supplier Bill</h2>
              <p className="text-xs text-gray-500">Intake vendor invoice, link PO commitment and verify deliverables</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl font-medium">
              {errorMsg}
            </div>
          )}

          {/* Linked Supplier PO */}
          <div>
            <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
              Linked Supplier PO
            </label>
            <select
              value={selectedPoId}
              onChange={(e) => handlePoChange(e.target.value)}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold text-gray-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer"
            >
              <option value="">-- No PO Link (Direct Vendor Bill) --</option>
              {activePos.map((po) => (
                <option key={po.id} value={po.id}>
                  {po.poNumber} — {po.supplierName} (${Number(po.committedUsd || 0).toLocaleString()} committed)
                </option>
              ))}
            </select>
          </div>

          {/* Bill Number & Vendor Reference */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Internal Bill Number *
              </label>
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="e.g. BILL-99120"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono font-bold text-gray-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Supplier Invoice Reference #
              </label>
              <input
                type="text"
                value={supplierReference}
                onChange={(e) => setSupplierReference(e.target.value)}
                placeholder="e.g. INV-APEX-99120"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono text-gray-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Vendor Name & Payment Terms */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Supplier / Vendor Name *
              </label>
              <input
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="e.g. Apex Cloud Infrastructure Ltd"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold text-gray-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Payment Terms
              </label>
              <select
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-medium text-gray-900 focus:bg-white focus:outline-hidden"
              >
                <option value="Net 15">Net 15</option>
                <option value="Net 30">Net 30</option>
                <option value="Net 45">Net 45</option>
                <option value="Net 60">Net 60</option>
                <option value="Due on Receipt">Due on Receipt</option>
              </select>
            </div>
          </div>

          {/* Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Invoice Date *
              </label>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-medium text-gray-900 focus:bg-white focus:outline-hidden"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Due Date *
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-medium text-gray-900 focus:bg-white focus:outline-hidden"
                required
              />
            </div>
          </div>

          {/* Amount, Currency & Tax */}
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-1">
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Currency
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold text-gray-900 focus:bg-white focus:outline-hidden"
              >
                <option value="USD">USD ($)</option>
                <option value="AED">AED (د.إ)</option>
                <option value="SAR">SAR (﷼)</option>
                <option value="INR">INR (₹)</option>
              </select>
            </div>

            <div className="col-span-1">
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Invoice Amount *
              </label>
              <input
                type="number"
                step="0.01"
                value={amountNative}
                onChange={(e) => setAmountNative(e.target.value)}
                placeholder="0.00"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono font-bold text-gray-900 focus:bg-white focus:outline-hidden"
                required
              />
            </div>

            <div className="col-span-1">
              <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Tax Rate (%)
              </label>
              <input
                type="number"
                step="0.1"
                value={taxPercent}
                onChange={(e) => setTaxPercent(e.target.value)}
                placeholder="0"
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono text-gray-900 focus:bg-white focus:outline-hidden"
              />
            </div>
          </div>

          {currency !== 'USD' && (
            <div className="p-2.5 bg-blue-50/70 rounded-xl text-[11px] text-blue-800 flex justify-between font-medium">
              <span>Exchange Rate: 1 USD = {exRate} {currency}</span>
              <span className="font-bold">Base Liability: ${calculatedUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
          )}

          {/* Scope / Deliverable description */}
          <div>
            <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
              Deliverable / Line Item Scope
            </label>
            <input
              type="text"
              value={milestoneOrItem}
              onChange={(e) => setMilestoneOrItem(e.target.value)}
              placeholder="e.g. Month 1 Dedicated IoT Cluster Hosting"
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-medium text-gray-900 focus:bg-white focus:outline-hidden"
            />
          </div>

          {/* Upload Supplier Invoice PDF */}
          <div>
            <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
              Upload Supplier Invoice PDF / Document
            </label>
            <div className="flex items-center gap-2">
              <label className="cursor-pointer px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl border border-gray-200 transition text-xs font-semibold flex items-center gap-1.5 shadow-xs">
                <span className="material-symbols-outlined text-sm">upload_file</span>
                <span>Choose PDF</span>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              <span className="text-gray-500 font-mono text-xs truncate max-w-xs">
                {attachmentFileName || 'No PDF attached'}
              </span>
            </div>
          </div>

          {/* 3-Way Match Verification checklist */}
          <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
            <span className="font-bold text-[10px] text-gray-500 uppercase tracking-wider block">
              3-Way Match Verification Checklist
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={deliveryConfirmed}
                  onChange={(e) => setDeliveryConfirmed(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-0"
                />
                <span className="text-gray-800 font-medium">Goods / Deliverables Received</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pmApproved}
                  onChange={(e) => setPmApproved(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-0"
                />
                <span className="text-gray-800 font-medium">PM Signoff Signed</span>
              </label>
            </div>

            {isVariance && (
              <div className="p-2 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-[11px] flex items-center gap-1.5">
                <span className="material-symbols-outlined text-sm text-rose-600">warning</span>
                <span>
                  Bill exceeds remaining PO headroom (${poRemaining.toLocaleString()}). Will be flagged with <strong>Variance Hold</strong>.
                </span>
              </div>
            )}
          </div>

          {/* Notes */}
          <div>
            <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
              Internal Remarks / Notes
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Rate card verified against vendor Master Services Agreement"
              rows={2}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900 focus:bg-white focus:outline-hidden"
            />
          </div>

          {/* Actions */}
          <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-xl transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px]">save</span>
              <span>{isSubmitting ? 'Recording Bill...' : 'Save Vendor Bill'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
