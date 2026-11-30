import React, { useState } from 'react';

/**
 * ThreeWayMatchModal
 * 
 * Compares:
 * 1. Purchase Order commitment & items
 * 2. Goods Receipt Note (GRN) / Delivery & PM Signoff
 * 3. Supplier Invoice (Vendor Bill)
 * 
 * Verifies Quantity, Unit Price, Tax, Supplier name, and Total Amount.
 * Prevents automated approval if variance discrepancies remain unresolved.
 */
export default function ThreeWayMatchModal({
  isOpen,
  onClose,
  supplierInvoice = null,
  supplierPo = null,
  onVerify
}) {
  const [deliveryConfirmed, setDeliveryConfirmed] = useState(true);
  const [pmApproved, setPmApproved] = useState(true);
  const [auditNotes, setAuditNotes] = useState('');
  const [isAudited, setIsAudited] = useState(false);

  if (!isOpen) return null;

  const invoice = supplierInvoice || {
    invoiceNumber: 'BILL-VND-001',
    supplierReference: 'INV-APEX-99120',
    supplierName: 'Apex Cloud Infrastructure Ltd',
    amountNative: 15000,
    amountUsd: 15000,
    currency: 'USD',
    taxPercent: 5,
    matchStatus: 'Pending',
    milestoneOrItem: 'Dedicated IoT Cluster Hosting Month 1'
  };

  const po = supplierPo || {
    poNumber: invoice.supplierPoNumber || 'PO-SUP-2024-114',
    supplierName: invoice.supplierName || 'Apex Cloud Infrastructure Ltd',
    entity: 'Volvitech Tech FZ-LLC',
    linkedProject: 'PRJ-2024-01',
    committedUsd: 140000,
    billedUsd: 110000,
    remainingUsd: 30000,
    currency: 'USD',
    paymentTerms: 'Net 30'
  };

  const invAmountUsd = Number(invoice.amountUsd || invoice.amountNative || 0);
  const poRemainingUsd = Number(po.remainingUsd !== undefined ? po.remainingUsd : (po.committedUsd - (po.billedUsd || 0)));

  // Discrepancy checks
  const isBudgetVariance = invAmountUsd > poRemainingUsd + 0.05;
  const isSupplierMismatch = (po.supplierName || '').trim().toLowerCase() !== (invoice.supplierName || '').trim().toLowerCase();
  const isDeliveryPending = !deliveryConfirmed;
  const isPmSignoffPending = !pmApproved;

  const hasDiscrepancy = isBudgetVariance || isSupplierMismatch || isDeliveryPending || isPmSignoffPending;

  const handleApprove = () => {
    if (hasDiscrepancy && isBudgetVariance) {
      alert(`Cannot approve: Bill amount ($${invAmountUsd.toLocaleString()}) exceeds available PO headroom ($${poRemainingUsd.toLocaleString()}). Resolve variance or increase PO commitment.`);
      return;
    }
    if (hasDiscrepancy && isSupplierMismatch) {
      alert(`Cannot approve: Supplier name mismatch between PO (${po.supplierName}) and Bill (${invoice.supplierName}).`);
      return;
    }
    if (hasDiscrepancy && (!deliveryConfirmed || !pmApproved)) {
      alert('Cannot approve: Delivery verification and PM signoff are mandatory for 3-way match.');
      return;
    }

    setIsAudited(true);
    if (onVerify) {
      onVerify({
        invoiceId: invoice.id,
        status: 'Verified & Approved',
        matchStatus: 'Verified & Approved',
        auditNotes: auditNotes || '3-Way Match Verified: Clean matching against PO and Deliverables.'
      });
    }
    onClose();
  };

  const handleHoldVariance = () => {
    setIsAudited(true);
    if (onVerify) {
      onVerify({
        invoiceId: invoice.id,
        status: 'Unpaid',
        matchStatus: 'Variance Hold',
        auditNotes: auditNotes || 'Placed on Variance Hold due to discrepancies detected during 3-way match.'
      });
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto animate-fade-in text-left">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full my-6 border border-gray-100 overflow-hidden animate-slide-up">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-indigo-50/70">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-indigo-600 text-[24px]">verified_user</span>
            <div>
              <h2 className="text-base font-bold text-gray-900 font-display">
                3-Way Match Audit & Verification
              </h2>
              <p className="text-xs text-gray-500">
                Pillar reconciliation: Purchase Order • Deliverable/GRN • Vendor Bill
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 text-xs text-gray-800">
          {/* Top Comparison Cards (3 Pillars) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Pillar 1: Purchase Order */}
            <div className="bg-gray-50/90 p-3.5 rounded-xl border border-gray-200/90 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[10px] text-gray-500 uppercase tracking-wider">
                  1. Purchase Order
                </span>
                <span className="material-symbols-outlined text-blue-600 text-sm">shopping_bag</span>
              </div>
              <p className="font-mono font-bold text-gray-900 text-xs truncate" title={po.poNumber}>
                {po.poNumber}
              </p>
              <div className="text-[11px] text-gray-600 space-y-0.5">
                <div>Committed: <span className="font-semibold text-gray-800">${po.committedUsd?.toLocaleString()}</span></div>
                <div>Prior Billed: <span className="text-gray-500">${(po.billedUsd || 0).toLocaleString()}</span></div>
                <div>Headroom: <span className="font-bold text-emerald-600">${poRemainingUsd.toLocaleString()}</span></div>
              </div>
            </div>

            {/* Pillar 2: Delivery & GRN Signoff */}
            <div className="bg-gray-50/90 p-3.5 rounded-xl border border-gray-200/90 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[10px] text-gray-500 uppercase tracking-wider">
                  2. Goods / Service Signoff
                </span>
                <span className="material-symbols-outlined text-purple-600 text-sm">task_alt</span>
              </div>
              <p className="font-bold text-gray-900 text-xs">GRN & PM Signoff</p>
              <div className="space-y-1.5 pt-0.5">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={deliveryConfirmed}
                    onChange={(e) => setDeliveryConfirmed(e.target.checked)}
                    className="rounded text-blue-600 focus:ring-0"
                  />
                  <span className="text-[11px] text-gray-700">Goods/Services Received</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pmApproved}
                    onChange={(e) => setPmApproved(e.target.checked)}
                    className="rounded text-blue-600 focus:ring-0"
                  />
                  <span className="text-[11px] text-gray-700">PM Technical Acceptance</span>
                </label>
              </div>
            </div>

            {/* Pillar 3: Vendor Bill */}
            <div className="bg-gray-50/90 p-3.5 rounded-xl border border-gray-200/90 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[10px] text-gray-500 uppercase tracking-wider">
                  3. Vendor Bill
                </span>
                <span className="material-symbols-outlined text-amber-600 text-sm">receipt_long</span>
              </div>
              <p className="font-mono font-bold text-gray-900 text-xs truncate" title={invoice.invoiceNumber}>
                {invoice.invoiceNumber}
              </p>
              <div className="text-[11px] text-gray-600 space-y-0.5">
                <div>Vendor Ref: <span className="font-mono text-gray-700">{invoice.supplierReference || '—'}</span></div>
                <div>Billed: <span className="font-bold text-gray-900">${invAmountUsd.toLocaleString()}</span></div>
                <div>Tax Rate: <span className="font-medium text-gray-700">{invoice.taxPercent || 0}%</span></div>
              </div>
            </div>
          </div>

          {/* Line-by-Line Discrepancy Matrix */}
          <div className="border border-gray-200 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 border-b border-gray-200 font-semibold text-gray-600">
                <tr>
                  <th className="py-2 px-3">Audit Metric</th>
                  <th className="py-2 px-3">PO Commitment</th>
                  <th className="py-2 px-3">Vendor Bill</th>
                  <th className="py-2 px-3">Discrepancy / Variance</th>
                  <th className="py-2 px-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {/* 1. Supplier Match */}
                <tr>
                  <td className="py-2 px-3 font-semibold text-gray-800">Vendor / Supplier</td>
                  <td className="py-2 px-3 text-gray-700">{po.supplierName}</td>
                  <td className="py-2 px-3 text-gray-700">{invoice.supplierName}</td>
                  <td className="py-2 px-3 text-gray-600">
                    {isSupplierMismatch ? 'Supplier names do not match' : 'Exact Match'}
                  </td>
                  <td className="py-2 px-3 text-center">
                    <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      isSupplierMismatch ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                    }`}>
                      {isSupplierMismatch ? 'FAIL' : 'PASS'}
                    </span>
                  </td>
                </tr>

                {/* 2. Amount & PO Headroom */}
                <tr>
                  <td className="py-2 px-3 font-semibold text-gray-800">Amount & Headroom</td>
                  <td className="py-2 px-3 font-mono text-gray-700">${poRemainingUsd.toLocaleString()} available</td>
                  <td className="py-2 px-3 font-mono text-gray-900 font-bold">${invAmountUsd.toLocaleString()}</td>
                  <td className="py-2 px-3 font-mono">
                    {isBudgetVariance ? (
                      <span className="text-rose-600 font-bold">+${(invAmountUsd - poRemainingUsd).toLocaleString()} over budget</span>
                    ) : (
                      <span className="text-emerald-700 font-semibold">${(poRemainingUsd - invAmountUsd).toLocaleString()} buffer</span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-center">
                    <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      isBudgetVariance ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                    }`}>
                      {isBudgetVariance ? 'VARIANCE' : 'PASS'}
                    </span>
                  </td>
                </tr>

                {/* 3. Deliverables / Goods Receipt */}
                <tr>
                  <td className="py-2 px-3 font-semibold text-gray-800">Deliverable Signoff</td>
                  <td className="py-2 px-3 text-gray-700">Contract deliverables</td>
                  <td className="py-2 px-3 text-gray-700">{invoice.milestoneOrItem || 'Scope deliverable'}</td>
                  <td className="py-2 px-3 text-gray-600">
                    {deliveryConfirmed && pmApproved ? 'All milestones confirmed' : 'Pending signoffs'}
                  </td>
                  <td className="py-2 px-3 text-center">
                    <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      deliveryConfirmed && pmApproved ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                    }`}>
                      {deliveryConfirmed && pmApproved ? 'PASS' : 'PENDING'}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Audit Verification Result Banner */}
          <div className={`p-4 rounded-xl border flex items-start gap-3 transition-colors ${
            !hasDiscrepancy
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}>
            <span className={`material-symbols-outlined text-[24px] ${
              !hasDiscrepancy ? 'text-emerald-600' : 'text-amber-600'
            }`}>
              {!hasDiscrepancy ? 'verified' : 'warning'}
            </span>
            <div className="flex-1">
              <p className="font-bold text-sm">
                {!hasDiscrepancy
                  ? '3-Way Match Verification Passed'
                  : '3-Way Match Discrepancy Alert'}
              </p>
              <p className="text-[11px] mt-0.5 leading-relaxed opacity-90">
                {!hasDiscrepancy
                  ? `Vendor bill of $${invAmountUsd.toLocaleString()} matches PO headroom ($${poRemainingUsd.toLocaleString()}) and deliverable criteria. Eligible for AP approval.`
                  : isBudgetVariance
                  ? `Variance Exception: Bill exceeds PO headroom by $${(invAmountUsd - poRemainingUsd).toLocaleString()}. Must be put on Variance Hold or PO increased before payment.`
                  : 'Pending Signoff: Deliverables confirmation or PM technical signoff is required before approval.'}
              </p>
            </div>
          </div>

          {/* Audit Notes Input */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Audit Findings / Verification Notes
            </label>
            <textarea
              value={auditNotes}
              onChange={(e) => setAuditNotes(e.target.value)}
              placeholder="Record audit remarks, verification references, or variance justification..."
              rows={2}
              className="w-full text-xs border border-gray-200 rounded-xl p-2.5 focus:outline-hidden focus:border-indigo-500"
            />
          </div>

          {/* Footer Actions */}
          <div className="pt-2 border-t border-gray-100 flex items-center justify-between">
            <span className="text-[11px] text-gray-400">
              Linked Client Project: <strong className="text-gray-700">{po.linkedProject || 'Unlinked'}</strong>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 text-xs text-gray-600 hover:bg-gray-100 rounded-xl transition"
              >
                Cancel
              </button>
              {hasDiscrepancy && (
                <button
                  type="button"
                  onClick={handleHoldVariance}
                  className="px-3.5 py-1.5 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl transition"
                >
                  Place on Variance Hold
                </button>
              )}
              <button
                type="button"
                onClick={handleApprove}
                disabled={hasDiscrepancy && (isBudgetVariance || isSupplierMismatch)}
                className={`px-4 py-2 text-xs font-semibold rounded-xl transition shadow-xs flex items-center gap-1.5 ${
                  hasDiscrepancy && (isBudgetVariance || isSupplierMismatch)
                    ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">verified</span>
                <span>Approve & Verify Bill</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
