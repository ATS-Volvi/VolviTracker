import React, { useState, useEffect, useMemo, useCallback, useContext } from 'react';
import { DataContext } from '../../context/DataContext';
import { fetchFinanceData, subscribeFinanceData } from '../../services/financeApi';
import { calcInvoiceState, isInvoiceVoid } from './financeCalcs';
import { FinanceErrorBanner } from '../../components/finance/FinancePageStatus';
import { KpiCardsSkeleton, Skeleton } from '../../components/finance/common';

const fmtAmount = (val) => {
  const num = Number(val) || 0;
  const abs = Math.abs(Math.round(num)).toLocaleString('en-US');
  return num < 0 ? `-${abs}` : abs;
};

const formatTodayLong = () => {
  const d = new Date();
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
};

const normalizeStr = (s) => String(s || '').trim().toLowerCase();

const StatusPill = ({ status }) => {
  const s = String(status || 'Pending');
  const styles =
    s === 'Paid'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : s === 'Partially Paid'
      ? 'bg-blue-50 text-blue-700 border-blue-200'
      : s === 'Overdue'
      ? 'bg-rose-50 text-rose-700 border-rose-200'
      : 'bg-amber-50 text-amber-700 border-amber-200';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${styles}`}>
      {s}
    </span>
  );
};

export const ProjectFinancialsPage = () => {
  const dataCtx = useContext(DataContext);
  const trackerProjects = dataCtx?.projects || [];

  const [financeData, setFinanceData] = useState({
    clientPos: [],
    supplierPos: [],
    invoices: [],
    supplierInvoices: [],
    paymentsReceived: [],
    paymentsMade: [],
    exchangeRates: { USD: 1 },
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedProjectKey, setSelectedProjectKey] = useState('');

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetchFinanceData();
      setFinanceData({
        clientPos: res.clientPos || [],
        supplierPos: res.supplierPos || [],
        invoices: res.invoices || [],
        supplierInvoices: res.supplierInvoices || [],
        paymentsReceived: res.paymentsReceived || [],
        paymentsMade: res.paymentsMade || [],
        exchangeRates: res.exchangeRates || { USD: 1 },
      });
    } catch (err) {
      setError(err.message || 'Failed to load project financials');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const unsub = subscribeFinanceData((updated) => {
      if (updated) {
        setFinanceData({
          clientPos: updated.clientPos || [],
          supplierPos: updated.supplierPos || [],
          invoices: updated.invoices || [],
          supplierInvoices: updated.supplierInvoices || [],
          paymentsReceived: updated.paymentsReceived || [],
          paymentsMade: updated.paymentsMade || [],
          exchangeRates: updated.exchangeRates || { USD: 1 },
        });
      }
    });
    return () => unsub();
  }, [loadData]);

  // Build unified list of ongoing projects (from tracker + any project linked in POs)
  const ongoingProjects = useMemo(() => {
    const map = new Map();

    // 1. Live tracker projects (ongoing / active prioritized first, excluding archived/cancelled)
    (trackerProjects || []).forEach((p) => {
      if (!p) return;
      const st = normalizeStr(p.status);
      if (st === 'cancelled' || st === 'archived') return;
      const name = (p.name || p.projectName || '').trim();
      if (!name) return;
      const key = normalizeStr(name);
      if (!map.has(key)) {
        map.set(key, {
          key,
          id: p.id || key,
          name,
          status: p.status || 'In Progress',
          clientName: p.clientName || '',
        });
      }
    });

    // 2. Also include any project referenced on Client POs or Supplier POs
    (financeData.clientPos || []).forEach((po) => {
      if (!po || po.status === 'Void' || po.isVoid) return;
      const pName = (po.projectName || po.linkedProject || '').trim();
      if (!pName || normalizeStr(pName) === 'no project') return;
      const key = normalizeStr(pName);
      if (!map.has(key)) {
        map.set(key, {
          key,
          id: key,
          name: pName,
          status: 'Active',
          clientName: po.clientName || '',
        });
      }
    });

    (financeData.supplierPos || []).forEach((spo) => {
      if (!spo || spo.status === 'Void' || spo.isVoid) return;
      const pName = (spo.linkedProject || '').trim();
      if (!pName || normalizeStr(pName) === 'no project') return;
      const key = normalizeStr(pName);
      if (!map.has(key)) {
        map.set(key, {
          key,
          id: key,
          name: pName,
          status: 'Active',
          clientName: '',
        });
      }
    });

    return Array.from(map.values());
  }, [trackerProjects, financeData.clientPos, financeData.supplierPos]);

  // Default to first ongoing project
  useEffect(() => {
    if (!selectedProjectKey && ongoingProjects.length > 0) {
      setSelectedProjectKey(ongoingProjects[0].key);
    } else if (
      selectedProjectKey &&
      ongoingProjects.length > 0 &&
      !ongoingProjects.some((p) => p.key === selectedProjectKey)
    ) {
      setSelectedProjectKey(ongoingProjects[0].key);
    }
  }, [ongoingProjects, selectedProjectKey]);

  const activeProject = useMemo(
    () => ongoingProjects.find((p) => p.key === selectedProjectKey) || ongoingProjects[0] || null,
    [ongoingProjects, selectedProjectKey]
  );

  // Compute complete financial report for the selected project
  const report = useMemo(() => {
    if (!activeProject) return null;

    const targetKey = activeProject.key;
    const targetId = normalizeStr(activeProject.id);

    const matchesProject = (val) => {
      if (!val) return false;
      const tokens = String(val)
        .split(',')
        .map((t) => normalizeStr(t))
        .filter(Boolean);
      return tokens.some((t) => t === targetKey || (targetId && t === targetId));
    };

    // 1. Linked Client POs
    const projectClientPos = (financeData.clientPos || []).filter((po) => {
      if (!po || po.status === 'Void' || po.isVoid) return false;
      return (
        matchesProject(po.projectName) ||
        matchesProject(po.linkedProject) ||
        matchesProject(po.scope)
      );
    });
    const clientPoNums = new Set(projectClientPos.map((p) => normalizeStr(p.poNumber)).filter(Boolean));
    const clientPoIds = new Set(projectClientPos.map((p) => normalizeStr(p.id)).filter(Boolean));

    // 2. Linked Supplier POs
    const projectSupplierPos = (financeData.supplierPos || []).filter((spo) => {
      if (!spo || spo.status === 'Void' || spo.isVoid) return false;
      const linkedCpo = normalizeStr(spo.linkedClientPo);
      return (
        matchesProject(spo.linkedProject) ||
        (linkedCpo && (clientPoNums.has(linkedCpo) || clientPoIds.has(linkedCpo)))
      );
    });
    const supplierPoNums = new Set(projectSupplierPos.map((p) => normalizeStr(p.poNumber)).filter(Boolean));
    const supplierPoIds = new Set(projectSupplierPos.map((p) => normalizeStr(p.id)).filter(Boolean));

    // 3. Linked Client Invoices
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const projectClientInvoices = (financeData.invoices || [])
      .filter((inv) => {
        if (!inv || isInvoiceVoid(inv)) return false;
        const poTokens = String(inv.linkedPo || inv.linkedPoNumber || '')
          .split(',')
          .map((t) => normalizeStr(t))
          .filter(Boolean);
        return (
          poTokens.some((t) => clientPoNums.has(t) || clientPoIds.has(t)) ||
          matchesProject(inv.projectName) ||
          matchesProject(inv.linkedProject)
        );
      })
      .map((inv) => {
        const state = calcInvoiceState(
          inv,
          financeData.paymentsReceived || [],
          financeData.exchangeRates || { USD: 1 }
        );
        const invoiced = state.totalUsd || Number(inv.amountUsd ?? inv.amountNative ?? 0);
        const paid =
          inv.status === 'Paid'
            ? invoiced
            : state.receivedUsd || Number(inv.receivedUsd ?? inv.amountReceivedSoFar ?? 0);
        const pending = Math.max(0, invoiced - paid);
        const dueDateObj = inv.dueDate ? new Date(inv.dueDate) : null;
        if (dueDateObj) dueDateObj.setHours(0, 0, 0, 0);
        const isOverdue = pending > 0.01 && dueDateObj && dueDateObj < today;
        const status =
          pending <= 0.01 && invoiced > 0
            ? 'Paid'
            : isOverdue
            ? 'Overdue'
            : paid > 0.01
            ? 'Partially Paid'
            : 'Pending';

        return {
          id: inv.id,
          invoiceNumber: inv.invoiceNumber || inv.id,
          invoiced,
          paid,
          pending,
          status,
        };
      });

    // 4. Linked Supplier Invoices
    const paymentsMade = financeData.paymentsMade || [];
    const projectSupplierInvoices = (financeData.supplierInvoices || [])
      .filter((sinv) => {
        if (!sinv || sinv.status === 'Void' || sinv.isVoid || sinv.status === 'Rejected') return false;
        const spoId = normalizeStr(sinv.supplierPoId);
        const spoNum = normalizeStr(sinv.supplierPoNumber);
        return (spoId && supplierPoIds.has(spoId)) || (spoNum && supplierPoNums.has(spoNum));
      })
      .map((sinv) => {
        const invoiced = Number(sinv.amountUsd ?? sinv.amountNative ?? 0);
        const paidFromTxns = paymentsMade
          .filter(
            (pmt) =>
              pmt &&
              pmt.status !== 'Void' &&
              pmt.status !== 'Rejected' &&
              (pmt.supplierInvoiceId === sinv.id ||
                (pmt.invoiceNumber && pmt.invoiceNumber === sinv.invoiceNumber))
          )
          .reduce((sum, pmt) => sum + Number(pmt.amountUsd ?? pmt.amountNative ?? 0), 0);

        const paid =
          sinv.status === 'Paid'
            ? invoiced
            : Math.max(Number(sinv.paidUsd || 0), paidFromTxns);
        const pending = Math.max(0, invoiced - paid);
        const status =
          pending <= 0.01 && invoiced > 0
            ? 'Paid'
            : paid > 0.01
            ? 'Partially Paid'
            : 'Pending';

        return {
          id: sinv.id,
          invoiceNumber: sinv.invoiceNumber || sinv.id,
          invoiced,
          paid,
          pending,
          status,
        };
      });

    // 5. KPI Totals
    const clientPoValue = projectClientPos.reduce(
      (sum, p) => sum + Number(p.totalValueUsd ?? p.totalValueNative ?? 0),
      0
    );
    const supplierPoValue = projectSupplierPos.reduce(
      (sum, p) => sum + Number(p.committedUsd ?? p.committedNative ?? 0),
      0
    );

    const clientInvoicedTotal = projectClientInvoices.reduce((sum, i) => sum + i.invoiced, 0);
    const clientPaidTotal = projectClientInvoices.reduce((sum, i) => sum + i.paid, 0);
    const clientPendingTotal = projectClientInvoices.reduce((sum, i) => sum + i.pending, 0);

    const supplierInvoicedTotal = projectSupplierInvoices.reduce((sum, i) => sum + i.invoiced, 0);
    const supplierPaidTotal = projectSupplierInvoices.reduce((sum, i) => sum + i.paid, 0);
    const supplierPendingTotal = projectSupplierInvoices.reduce((sum, i) => sum + i.pending, 0);

    const plannedMargin = clientPoValue - supplierPoValue;
    const plannedMarginPct = clientPoValue > 0 ? Math.round((plannedMargin / clientPoValue) * 100) : 0;
    const netCashPosition = clientPaidTotal - supplierPaidTotal;

    const clientInvoicedPct = clientPoValue > 0 ? Math.min(100, Math.round((clientInvoicedTotal / clientPoValue) * 100)) : 0;
    const supplierInvoicedPct = supplierPoValue > 0 ? Math.min(100, Math.round((supplierInvoicedTotal / supplierPoValue) * 100)) : 0;
    const clientReceivedPct = clientPoValue > 0 ? Math.min(100, Math.round((clientPaidTotal / clientPoValue) * 100)) : 0;
    const supplierPaidPct = supplierPoValue > 0 ? Math.min(100, Math.round((supplierPaidTotal / supplierPoValue) * 100)) : 0;

    const pendingToBeInvoiced = Math.max(0, clientPoValue - clientInvoicedTotal);
    const pendingToBeReceived = Math.max(0, clientPoValue - clientPaidTotal);
    const pendingToBePaid = Math.max(0, supplierPoValue - supplierPaidTotal);

    // 6. Milestones Table (pairing Client PO milestones & Supplier PO items/milestones)
    const clientMilestones = [];
    projectClientPos.forEach((po) => {
      if (Array.isArray(po.milestones) && po.milestones.length > 0) {
        po.milestones.forEach((m, idx) => {
          clientMilestones.push({
            name: m.name || `Milestone ${idx + 1}`,
            amount: Number(m.amount || 0),
          });
        });
      }
    });

    const supplierMilestones = [];
    projectSupplierPos.forEach((spo) => {
      if (Array.isArray(spo.items) && spo.items.length > 0) {
        spo.items.forEach((it, idx) => {
          supplierMilestones.push({
            name: it.description || it.name || it.milestone || `Milestone ${idx + 1}`,
            amount: Number(it.amount ?? it.total ?? it.cost ?? 0),
          });
        });
      }
    });

    const rowCount = Math.max(clientMilestones.length, supplierMilestones.length);
    const milestoneRows = [];
    for (let i = 0; i < rowCount; i++) {
      const cm = clientMilestones[i];
      const sm = supplierMilestones[i];
      const clientVal = cm ? cm.amount : 0;
      const supplierCost = sm ? sm.amount : 0;
      milestoneRows.push({
        name: cm?.name || sm?.name || `Milestone ${i + 1}`,
        clientValue: clientVal,
        supplierCost,
        margin: clientVal - supplierCost,
      });
    }

    const milestoneTotals = milestoneRows.reduce(
      (acc, r) => ({
        clientValue: acc.clientValue + r.clientValue,
        supplierCost: acc.supplierCost + r.supplierCost,
        margin: acc.margin + r.margin,
      }),
      { clientValue: 0, supplierCost: 0, margin: 0 }
    );

    return {
      clientPoValue,
      supplierPoValue,
      plannedMargin,
      plannedMarginPct,
      netCashPosition,
      clientInvoicedTotal,
      clientPaidTotal,
      clientPendingTotal,
      supplierInvoicedTotal,
      supplierPaidTotal,
      supplierPendingTotal,
      clientInvoicedPct,
      supplierInvoicedPct,
      clientReceivedPct,
      supplierPaidPct,
      pendingToBeInvoiced,
      pendingToBeReceived,
      pendingToBePaid,
      milestoneRows,
      milestoneTotals,
      projectClientInvoices,
      projectSupplierInvoices,
    };
  }, [activeProject, financeData]);

  // Clean hidden-iframe PDF export
  const handleExportPdf = () => {
    const printEl = document.getElementById('project-financials-print-sheet');
    if (!printEl || !activeProject) return;

    const cleanName = activeProject.name.replace(/[\\/:*?"<>|]+/g, '').trim().replace(/\s+/g, '-');
    const pdfTitle = `${cleanName}-Financials`;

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
    const styleNodes = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
      .map((node) => node.outerHTML)
      .join('\n');

    doc.open();
    doc.write(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${pdfTitle}</title>
  ${styleNodes}
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    html, body {
      font-size: 13px !important;
      background: #ffffff !important;
      color: #0f172a !important;
      margin: 0 !important;
      padding: 0 !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .no-print { display: none !important; }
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
      document.title = pdfTitle;

      const cleanup = () => {
        document.title = prevTitle;
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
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
    <div className="min-h-screen bg-[#FBFBFC] text-gray-900 pb-16">
      <div className="w-full px-3 sm:px-4 pt-6 space-y-5 text-left">
        {/* Project Switcher Strip */}
        {ongoingProjects.length > 0 && (
          <div className="bg-white rounded-2xl border border-gray-200/80 px-4 py-3 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 shrink-0 mr-1">
                Ongoing Projects
              </span>
              {ongoingProjects.map((proj) => {
                const isSelected = activeProject?.key === proj.key;
                return (
                  <button
                    key={proj.key}
                    type="button"
                    onClick={() => setSelectedProjectKey(proj.key)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition shrink-0 cursor-pointer ${
                      isSelected
                        ? 'bg-[#0d1b3e] text-white shadow-xs'
                        : 'bg-gray-100/80 text-gray-600 hover:bg-gray-200/80 hover:text-gray-900'
                    }`}
                  >
                    {proj.name}
                  </button>
                );
              })}
            </div>

            <select
              value={activeProject?.key || ''}
              onChange={(e) => setSelectedProjectKey(e.target.value)}
              className="text-xs bg-white border border-gray-200 rounded-xl px-3 py-1.5 font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer shrink-0"
              aria-label="Select Project"
            >
              {ongoingProjects.map((proj) => (
                <option key={proj.key} value={proj.key}>
                  {proj.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {error && <FinanceErrorBanner message={error} onRetry={loadData} />}

        {loading ? (
          <div className="space-y-4">
            <KpiCardsSkeleton count={4} columns="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4" />
            <Skeleton className="h-48 w-full rounded-2xl" />
            <Skeleton className="h-64 w-full rounded-2xl" />
          </div>
        ) : !activeProject || !report ? (
          <div className="bg-white rounded-2xl border border-gray-200/80 p-12 text-center">
            <span className="material-symbols-outlined text-4xl text-gray-300">account_balance_wallet</span>
            <h3 className="text-base font-bold text-gray-900 mt-3">No Ongoing Projects Found</h3>
            <p className="text-xs text-gray-500 mt-1">
              Create a project or link a Client PO / Supplier PO to a project to view its financial breakdown here.
            </p>
          </div>
        ) : (
          <div id="project-financials-print-sheet" className="space-y-5">
            {/* 1. Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight leading-tight">
                  {activeProject.name} Financials
                </h1>
                <p className="text-xs sm:text-sm text-gray-500 mt-1">
                  As of {formatTodayLong()}
                  {activeProject.clientName ? ` · ${activeProject.clientName}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportPdf}
                className="no-print self-start sm:self-auto px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:scale-[0.98] rounded-xl shadow-md shadow-blue-600/20 transition cursor-pointer inline-flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">picture_as_pdf</span>
                <span>Export PDF</span>
              </button>
            </div>

            {/* 2. Top 4 KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Client PO value */}
              <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs flex flex-col justify-between">
                <div className="text-xs font-medium text-gray-500">Client PO value</div>
                <div className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight mt-1.5 tabular-nums">
                  {fmtAmount(report.clientPoValue)}
                </div>
                <div className="text-xs text-gray-500 mt-1.5">
                  {report.clientPoValue === 0
                    ? 'No client PO linked'
                    : report.clientInvoicedPct >= 100
                    ? 'Fully invoiced'
                    : `${report.clientInvoicedPct}% invoiced`}
                </div>
              </div>

              {/* Supplier PO value */}
              <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs flex flex-col justify-between">
                <div className="text-xs font-medium text-gray-500">Supplier PO value</div>
                <div className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight mt-1.5 tabular-nums">
                  {fmtAmount(report.supplierPoValue)}
                </div>
                <div className="text-xs text-gray-500 mt-1.5">
                  {report.supplierPoValue === 0
                    ? 'No supplier PO linked'
                    : report.supplierInvoicedPct >= 100
                    ? 'Fully invoiced'
                    : `${report.supplierInvoicedPct}% invoiced`}
                </div>
              </div>

              {/* Planned margin */}
              <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs flex flex-col justify-between">
                <div className="text-xs font-medium text-gray-500">Planned margin</div>
                <div
                  className={`text-2xl sm:text-3xl font-extrabold tracking-tight mt-1.5 tabular-nums ${
                    report.plannedMargin >= 0 ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {fmtAmount(report.plannedMargin)}
                </div>
                <div className="text-xs text-gray-500 mt-1.5">
                  {report.plannedMarginPct}% of client PO
                </div>
              </div>

              {/* Net cash position */}
              <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs flex flex-col justify-between">
                <div className="text-xs font-medium text-gray-500">Net cash position</div>
                <div
                  className={`text-2xl sm:text-3xl font-extrabold tracking-tight mt-1.5 tabular-nums ${
                    report.netCashPosition >= 0 ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {fmtAmount(report.netCashPosition)}
                </div>
                <div className="text-xs text-gray-500 mt-1.5 tabular-nums">
                  Received {fmtAmount(report.clientPaidTotal)}, paid {fmtAmount(report.supplierPaidTotal)}
                </div>
              </div>
            </div>

            {/* 3. Receivables (client) & Payables (supplier) Progress Cards */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Receivables (client) */}
              <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs space-y-4">
                <h2 className="text-sm font-bold text-gray-900">Receivables (client)</h2>
                <div className="space-y-1.5">
                  <div className="w-full h-2 rounded-full bg-gray-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all duration-500"
                      style={{ width: `${report.clientReceivedPct}%` }}
                    />
                  </div>
                  <div className="text-xs text-gray-500 tabular-nums">
                    {report.clientReceivedPct}% received: {fmtAmount(report.clientPaidTotal)} of {fmtAmount(report.clientPoValue)}
                  </div>
                </div>
                <div className="space-y-2 pt-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-gray-600">Total project amount</span>
                    <span className="font-bold text-gray-900 tabular-nums">{fmtAmount(report.clientPoValue)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-600">Pending to be invoiced</span>
                    <span className="font-bold text-gray-900 tabular-nums">{fmtAmount(report.pendingToBeInvoiced)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-amber-800">Pending to be received</span>
                    <span className="font-bold text-amber-800 tabular-nums">{fmtAmount(report.pendingToBeReceived)}</span>
                  </div>
                </div>
              </div>

              {/* Payables (supplier) */}
              <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs space-y-4">
                <h2 className="text-sm font-bold text-gray-900">Payables (supplier)</h2>
                <div className="space-y-1.5">
                  <div className="w-full h-2 rounded-full bg-gray-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0d1b3e] transition-all duration-500"
                      style={{ width: `${report.supplierPaidPct}%` }}
                    />
                  </div>
                  <div className="text-xs text-gray-500 tabular-nums">
                    {report.supplierPaidPct}% paid: {fmtAmount(report.supplierPaidTotal)} of {fmtAmount(report.supplierPoValue)}
                  </div>
                </div>
                <div className="space-y-2 pt-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-gray-600">Total project amount</span>
                    <span className="font-bold text-gray-900 tabular-nums">{fmtAmount(report.supplierPoValue)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-600">Invoiced by supplier</span>
                    <span className="font-bold text-gray-900 tabular-nums">{fmtAmount(report.supplierInvoicedTotal)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-amber-800">Pending to be paid</span>
                    <span className="font-bold text-amber-800 tabular-nums">{fmtAmount(report.pendingToBePaid)}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 4. Milestones Table */}
            <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs space-y-3">
              <h2 className="text-sm font-bold text-gray-900">Milestones</h2>
              <div className="border border-gray-200/80 rounded-xl overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-gray-50/80 border-b border-gray-200/80 text-gray-500 font-semibold">
                    <tr>
                      <th className="py-2.5 px-4">Milestone</th>
                      <th className="py-2.5 px-4 text-right">Client value</th>
                      <th className="py-2.5 px-4 text-right">Supplier cost</th>
                      <th className="py-2.5 px-4 text-right">Margin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {report.milestoneRows.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 px-4 text-center text-gray-400">
                          No milestones configured on the linked Client or Supplier POs yet.
                        </td>
                      </tr>
                    ) : (
                      report.milestoneRows.map((row, idx) => (
                        <tr key={`${row.name}-${idx}`} className="hover:bg-gray-50/60 transition">
                          <td className="py-3 px-4 font-medium text-gray-900">{row.name}</td>
                          <td className="py-3 px-4 text-right font-mono text-gray-800 tabular-nums">
                            {fmtAmount(row.clientValue)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-gray-800 tabular-nums">
                            {fmtAmount(row.supplierCost)}
                          </td>
                          <td className={`py-3 px-4 text-right font-mono font-semibold tabular-nums ${row.margin >= 0 ? 'text-gray-900' : 'text-rose-600'}`}>
                            {fmtAmount(row.margin)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {report.milestoneRows.length > 0 && (
                    <tfoot className="bg-gray-50/80 border-t border-gray-200/80 font-bold text-gray-900">
                      <tr>
                        <td className="py-3 px-4">Total</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {fmtAmount(report.milestoneTotals.clientValue)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {fmtAmount(report.milestoneTotals.supplierCost)}
                        </td>
                        <td className={`py-3 px-4 text-right font-mono tabular-nums ${report.milestoneTotals.margin >= 0 ? 'text-gray-900' : 'text-rose-600'}`}>
                          {fmtAmount(report.milestoneTotals.margin)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>

            {/* 5. Bottom 2-Column Client & Supplier Invoices Tables */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Client invoices */}
              <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs space-y-3">
                <h2 className="text-sm font-bold text-gray-900">Client invoices</h2>
                <div className="border border-gray-200/80 rounded-xl overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="bg-gray-50/80 border-b border-gray-200/80 text-gray-500 font-semibold">
                      <tr>
                        <th className="py-2.5 px-3.5">Invoice</th>
                        <th className="py-2.5 px-3 text-right">Invoiced</th>
                        <th className="py-2.5 px-3 text-right">Paid</th>
                        <th className="py-2.5 px-3 text-right">Pending</th>
                        <th className="py-2.5 px-3.5 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {report.projectClientInvoices.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 px-4 text-center text-gray-400">
                            No client invoices linked to this project.
                          </td>
                        </tr>
                      ) : (
                        report.projectClientInvoices.map((inv) => (
                          <tr key={inv.id} className="hover:bg-gray-50/60 transition">
                            <td className="py-2.5 px-3.5 font-medium text-gray-900 whitespace-nowrap">
                              {inv.invoiceNumber}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-gray-800 tabular-nums">
                              {fmtAmount(inv.invoiced)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-gray-800 tabular-nums">
                              {fmtAmount(inv.paid)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-gray-800 tabular-nums">
                              {fmtAmount(inv.pending)}
                            </td>
                            <td className="py-2.5 px-3.5 text-center">
                              <StatusPill status={inv.status} />
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    {report.projectClientInvoices.length > 0 && (
                      <tfoot className="bg-gray-50/80 border-t border-gray-200/80 font-bold text-gray-900">
                        <tr>
                          <td className="py-2.5 px-3.5">Total</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {fmtAmount(report.clientInvoicedTotal)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {fmtAmount(report.clientPaidTotal)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {fmtAmount(report.clientPendingTotal)}
                          </td>
                          <td className="py-2.5 px-3.5" />
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>

              {/* Supplier invoices */}
              <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-2xs space-y-3">
                <h2 className="text-sm font-bold text-gray-900">Supplier invoices</h2>
                <div className="border border-gray-200/80 rounded-xl overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="bg-gray-50/80 border-b border-gray-200/80 text-gray-500 font-semibold">
                      <tr>
                        <th className="py-2.5 px-3.5">Invoice</th>
                        <th className="py-2.5 px-3 text-right">Invoiced</th>
                        <th className="py-2.5 px-3 text-right">Paid</th>
                        <th className="py-2.5 px-3 text-right">Pending</th>
                        <th className="py-2.5 px-3.5 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {report.projectSupplierInvoices.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 px-4 text-center text-gray-400">
                            No supplier invoices linked to this project.
                          </td>
                        </tr>
                      ) : (
                        report.projectSupplierInvoices.map((inv) => (
                          <tr key={inv.id} className="hover:bg-gray-50/60 transition">
                            <td className="py-2.5 px-3.5 font-medium text-gray-900 whitespace-nowrap">
                              {inv.invoiceNumber}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-gray-800 tabular-nums">
                              {fmtAmount(inv.invoiced)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-gray-800 tabular-nums">
                              {fmtAmount(inv.paid)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-gray-800 tabular-nums">
                              {fmtAmount(inv.pending)}
                            </td>
                            <td className="py-2.5 px-3.5 text-center">
                              <StatusPill status={inv.status} />
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    {report.projectSupplierInvoices.length > 0 && (
                      <tfoot className="bg-gray-50/80 border-t border-gray-200/80 font-bold text-gray-900">
                        <tr>
                          <td className="py-2.5 px-3.5">Total</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {fmtAmount(report.supplierInvoicedTotal)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {fmtAmount(report.supplierPaidTotal)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {fmtAmount(report.supplierPendingTotal)}
                          </td>
                          <td className="py-2.5 px-3.5" />
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ProjectFinancialsPage;
