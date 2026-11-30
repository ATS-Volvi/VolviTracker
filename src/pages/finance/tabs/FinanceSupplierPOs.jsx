import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { exportSupplierPosToSpreadsheet } from '../financeExports';

const FinanceSupplierPOs = ({
  supplierPos = [],
  onOpenIssueSupplierPo,
  onOpenThreeWayMatch,
  onViewSampleSupplierPo,
  canManageFinance = true,
  onEditSupplierPo,
  onVoidSupplierPo
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedPoId, setExpandedPoId] = useState(null);

  const toggleExpand = (id) => {
    setExpandedPoId(prev => (prev === id ? null : id));
  };

  const filtered = supplierPos.filter(spo =>
    spo.poNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
    spo.supplierName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    spo.entity.toLowerCase().includes(searchTerm.toLowerCase()) ||
    spo.linkedProject.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const [pageSpo, setPageSpo] = useState(1);
  const [pageSizeSpo, setPageSizeSpo] = useState(25);
  const totalPagesSpo = Math.max(1, Math.ceil(filtered.length / pageSizeSpo));
  const paginatedSpo = filtered.slice((pageSpo - 1) * pageSizeSpo, pageSpo * pageSizeSpo);

  return (
    <div className="space-y-6 text-left">
      {/* Top Action Bar */}
      <div className="bg-white p-4.5 rounded-2xl border border-gray-100 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Search Input and PO count */}
        <div className="flex items-center gap-3 flex-wrap flex-1 max-w-md">
          <div className="relative w-full">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-[18px]">
              search
            </span>
            <input
              type="text"
              placeholder="Search PO #, supplier, entity, or linked project..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPageSpo(1);
              }}
              className="w-full pl-9 pr-4 py-2 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium text-gray-800 placeholder-gray-400 transition"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Direct link to dedicated Accounts Payable Supplier Invoices */}
          <Link
            to="/finance/supplier-invoices"
            className="px-3.5 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50/70 hover:bg-indigo-100/80 rounded-xl transition border border-indigo-200/80 flex items-center gap-1.5 shadow-2xs"
            title="Manage Vendor Bills in Accounts Payable"
          >
            <span className="material-symbols-outlined text-[16px] text-indigo-600">receipt_long</span>
            <span>Supplier Invoices</span>
            <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
          </Link>

          {/* Quick Export for Supplier POs */}
          <div className="inline-flex rounded-xl shadow-2xs border border-gray-200 bg-white overflow-hidden">
            <button
              onClick={() => exportSupplierPosToSpreadsheet(filtered, 'xlsx')}
              className="px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 flex items-center gap-1.5 transition active:scale-95"
              title="Export Supplier POs to Excel (.XLSX)"
            >
              <span className="material-symbols-outlined text-[16px] text-emerald-600">table_view</span>
              <span>Export Supplier POs (.XLSX)</span>
            </button>
            <button
              onClick={() => exportSupplierPosToSpreadsheet(filtered, 'csv')}
              className="px-2.5 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-50 border-l border-gray-200 transition active:scale-95"
              title="Export Supplier POs to CSV"
            >
              .CSV
            </button>
          </div>

          <button
            onClick={() => onOpenThreeWayMatch && onOpenThreeWayMatch()}
            className="px-3.5 py-2 text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-xl transition border border-emerald-200 flex items-center gap-1.5 shadow-xs active:scale-95"
          >
            <span className="material-symbols-outlined text-[16px]">verified_user</span>
            <span>3-Way Match Audit</span>
          </button>

          {canManageFinance ? (
            <button
              onClick={onOpenIssueSupplierPo}
              className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl transition shadow-xs flex items-center gap-1.5 active:scale-95"
            >
              <span className="material-symbols-outlined text-[16px]">add_shopping_cart</span>
              <span>+ Issue Supplier PO</span>
            </button>
          ) : (
            <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-500 font-semibold text-xs flex items-center gap-1.5 border border-slate-200">
              <span className="material-symbols-outlined text-[16px] text-slate-400">visibility</span>
              <span>Read-Only Access</span>
            </span>
          )}
        </div>
      </div>

      {/* Supplier Purchase Orders Table */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50 text-xs">
          <div>
            <h3 className="text-sm font-bold text-gray-900 font-display">Supplier Purchase Orders & Procurement Register</h3>
            <p className="text-xs text-gray-400 mt-0.5">Procurement commitments cost-mapped to active Client Projects</p>
          </div>
          <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-100">
            {filtered.length} Active Supplier POs
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-gray-50/50 border-b border-gray-100 text-gray-400 font-bold uppercase text-[10px]">
              <tr>
                <th className="py-3 px-4">Supplier PO & Entity</th>
                <th className="py-3 px-4">Vendor & Jurisdiction</th>
                <th className="py-3 px-4">Linked Client SOW</th>
                <th className="py-3 px-4 text-right">Committed Value</th>
                <th className="py-3 px-4 text-right">Billed (% Progress)</th>
                <th className="py-3 px-4 text-right">Remaining Headroom</th>
                <th className="py-3 px-4 text-center">Payment Terms</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center">Audit Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 font-medium">
              {paginatedSpo.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-gray-400 text-xs">
                    No supplier purchase orders found matching your search.
                  </td>
                </tr>
              ) : (
                paginatedSpo.map((spo) => {
                  const isExpanded = expandedPoId === spo.id;
                  return (
                    <React.Fragment key={spo.id}>
                      <tr
                        onClick={() => toggleExpand(spo.id)}
                        className={`cursor-pointer transition ${
                          isExpanded ? 'bg-indigo-50/40' : 'hover:bg-gray-50/80'
                        }`}
                      >
                        <td className="py-3.5 px-4 font-mono">
                          <div className="flex items-center gap-2">
                            <span className="material-symbols-outlined text-gray-400 text-[16px]">
                              {isExpanded ? 'expand_less' : 'expand_more'}
                            </span>
                            <div>
                              <span className="font-bold text-gray-900 block">{spo.poNumber}</span>
                              <span className="text-gray-400 text-[10px] block">{spo.entity}</span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <span className="font-bold text-gray-900 block">{spo.supplierName}</span>
                          <span className="text-gray-400 text-[11px] block">{spo.origin} {spo.taxId && `· Tax: ${spo.taxId}`}</span>
                        </td>

                        <td className="py-3.5 px-4">
                          <span className="font-semibold text-blue-700 block">{spo.linkedProject || spo.projectName || '—'}</span>
                          {spo.linkedClientPo && (
                            <span className="text-gray-400 text-[10px] font-mono block">Client PO: {spo.linkedClientPo}</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right font-bold text-gray-900 font-mono">
                          ${spo.committedUsd?.toLocaleString()}
                          {spo.currency !== 'USD' && (
                            <span className="text-[10px] text-gray-400 block font-normal">
                              {spo.currency} {spo.committedNative?.toLocaleString()}
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right font-mono">
                          <span className="text-gray-900 block font-semibold">
                            ${spo.billedUsd?.toLocaleString()}
                          </span>
                          <span className="text-[10px] text-gray-400 block">
                            {spo.drawdownProgress}% drawn
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-right font-mono">
                          <span className={`block font-bold ${
                            spo.remainingHeadroomUsd <= 0 ? 'text-rose-600 font-extrabold' : 'text-emerald-700'
                          }`}>
                            ${spo.remainingHeadroomUsd?.toLocaleString()}
                          </span>
                          <span className="text-[10px] text-gray-400 block">Available</span>
                        </td>

                        <td className="py-3.5 px-4 text-center font-mono text-[11px] text-gray-600">
                          {spo.paymentTerms}
                        </td>

                        <td className="py-3.5 px-4 text-center">
                          <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            spo.status === 'Active' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                            spo.status === 'Completed' ? 'bg-blue-50 text-blue-700 border border-blue-200' :
                            spo.status === 'Exhausted' ? 'bg-purple-50 text-purple-700 border border-purple-200' :
                            spo.status === 'Draft' ? 'bg-slate-100 text-slate-700 border border-slate-200' :
                            spo.status === 'Void' ? 'bg-rose-50 text-rose-700 border border-rose-200 line-through' :
                            'bg-gray-100 text-gray-700 border border-gray-200'
                          }`}>
                            {spo.status}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => onViewSampleSupplierPo && onViewSampleSupplierPo(spo)}
                              className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition"
                              title="View PO PDF Document"
                            >
                              <span className="material-symbols-outlined text-[16px]">picture_as_pdf</span>
                            </button>
                            <button
                              onClick={() => onOpenThreeWayMatch && onOpenThreeWayMatch(spo.poNumber)}
                              className="p-1.5 text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition"
                              title="Perform 3-Way Match Audit"
                            >
                              <span className="material-symbols-outlined text-[16px]">verified</span>
                            </button>
                            {canManageFinance && (
                              <>
                                <button
                                  onClick={() => onEditSupplierPo && onEditSupplierPo(spo)}
                                  className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition"
                                  title="Edit Supplier PO"
                                >
                                  <span className="material-symbols-outlined text-[16px]">edit</span>
                                </button>
                                <button
                                  onClick={() => onVoidSupplierPo && onVoidSupplierPo(spo)}
                                  className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                                  title="Void Supplier PO"
                                >
                                  <span className="material-symbols-outlined text-[16px]">block</span>
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>

                      {/* Expandable Line Items Drawer */}
                      {isExpanded && (
                        <tr className="bg-indigo-50/20">
                          <td colSpan={9} className="p-4 sm:p-5">
                            <div className="bg-white rounded-xl border border-indigo-100 p-4 space-y-4 shadow-2xs">
                              <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
                                <div className="flex items-center gap-2">
                                  <span className="material-symbols-outlined text-indigo-600 text-[18px]">list_alt</span>
                                  <span className="font-bold text-gray-900 text-xs">
                                    PO Line Items Breakdown & Milestone Deliverables ({spo.lineItems?.length || 0})
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Link
                                    to={`/finance/supplier-invoices?supplier=${encodeURIComponent(spo.supplierName)}`}
                                    className="text-[11px] font-semibold text-indigo-600 hover:underline flex items-center gap-0.5"
                                  >
                                    <span>View Supplier Invoices</span>
                                    <span className="material-symbols-outlined text-[12px]">open_in_new</span>
                                  </Link>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs bg-gray-50/60 p-3 rounded-lg border border-gray-100">
                                <div>
                                  <span className="text-[10px] text-gray-400 uppercase font-bold block">Scope / SOW</span>
                                  <span className="font-semibold text-gray-800">{spo.scope || 'General Vendor Subcontracting & Materials'}</span>
                                </div>
                                <div>
                                  <span className="text-[10px] text-gray-400 uppercase font-bold block">Payment Terms & Schedule</span>
                                  <span className="font-semibold text-gray-800">{spo.paymentTerms}</span>
                                </div>
                                <div>
                                  <span className="text-[10px] text-gray-400 uppercase font-bold block">Tax Regime</span>
                                  <span className="font-semibold text-gray-800">{spo.taxRegime || 'Standard Corporate AP'}</span>
                                </div>
                              </div>

                              <table className="w-full text-xs text-left">
                                <thead className="bg-gray-50/80 text-gray-400 uppercase text-[9px] font-bold">
                                  <tr>
                                    <th className="py-2 px-3">Description</th>
                                    <th className="py-2 px-3 text-center">Qty</th>
                                    <th className="py-2 px-3 text-right">Unit Price</th>
                                    <th className="py-2 px-3 text-right">Tax</th>
                                    <th className="py-2 px-3 text-right">Total</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                  {spo.lineItems && spo.lineItems.length > 0 ? (
                                    spo.lineItems.map((li, idx) => (
                                      <tr key={idx} className="hover:bg-gray-50/50">
                                        <td className="py-2 px-3 font-medium text-gray-800">{li.description}</td>
                                        <td className="py-2 px-3 text-center font-mono">{li.quantity}</td>
                                        <td className="py-2 px-3 text-right font-mono">${li.unitPrice?.toLocaleString()}</td>
                                        <td className="py-2 px-3 text-right font-mono">${li.tax?.toLocaleString() || '0'}</td>
                                        <td className="py-2 px-3 text-right font-mono font-bold text-gray-900">${li.total?.toLocaleString()}</td>
                                      </tr>
                                    ))
                                  ) : (
                                    <tr>
                                      <td colSpan={5} className="py-3 text-center text-gray-400">
                                        No line items specified for this Purchase Order contract.
                                      </td>
                                    </tr>
                                  )}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {totalPagesSpo > 1 && (
          <div className="p-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500 bg-gray-50/30">
            <div>
              Showing {(pageSpo - 1) * pageSizeSpo + 1} to{' '}
              {Math.min(filtered.length, pageSpo * pageSizeSpo)} of {filtered.length} entries
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setPageSpo(1)}
                disabled={pageSpo === 1}
                className="px-2 py-1 rounded-lg border border-gray-200 bg-white text-gray-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50"
                title="First Page"
              >
                «
              </button>
              <button
                onClick={() => setPageSpo(p => Math.max(1, p - 1))}
                disabled={pageSpo === 1}
                className="px-2.5 py-1 rounded-lg border border-gray-200 bg-white text-gray-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50 font-medium"
              >
                Prev
              </button>
              <span className="px-3 py-1 font-semibold text-gray-800">
                {pageSpo} / {totalPagesSpo}
              </span>
              <button
                onClick={() => setPageSpo(p => Math.min(totalPagesSpo, p + 1))}
                disabled={pageSpo === totalPagesSpo}
                className="px-2.5 py-1 rounded-lg border border-gray-200 bg-white text-gray-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50 font-medium"
              >
                Next
              </button>
              <button
                onClick={() => setPageSpo(totalPagesSpo)}
                disabled={pageSpo === totalPagesSpo}
                className="px-2 py-1 rounded-lg border border-gray-200 bg-white text-gray-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50"
                title="Last Page"
              >
                »
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default FinanceSupplierPOs;
