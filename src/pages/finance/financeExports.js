// Export Utilities for Volvitech Financial Operations Suite using xlsx
import * as XLSX from 'xlsx';

/**
 * Low-level spreadsheet generator for XLSX or CSV
 */
export function exportToSpreadsheet(dataRows, filename = 'export', sheetName = 'Data', format = 'xlsx') {
  if (!Array.isArray(dataRows) || dataRows.length === 0) {
    throw new Error('No records available to export.');
  }

  const ws = XLSX.utils.json_to_sheet(dataRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, (sheetName || 'Sheet1').slice(0, 31));

  const ext = format === 'csv' ? 'csv' : 'xlsx';
  const cleanFilename = `${filename.replace(/\.[^/.]+$/, '')}.${ext}`;

  XLSX.writeFile(wb, cleanFilename, { bookType: ext });
  return cleanFilename;
}

/**
 * Export Client Invoices
 */
export function exportInvoicesToSpreadsheet(invoices = [], format = 'xlsx') {
  const rows = invoices.map(inv => ({
    'Invoice Number': inv.invoiceNumber || '',
    'Linked Client PO': inv.linkedPo || inv.linkedPoNumber || '',
    'Client Name': inv.clientName || '',
    'Country': inv.country || '',
    'Issue Date': inv.issueDate || inv.date || '',
    'Due Date': inv.dueDate || '',
    'Tax Rate (%)': Number(inv.taxPercent ?? inv.taxRate ?? 0),
    'Taxable Amount (Native)': Number(inv.amountNative || 0),
    'Currency': inv.currency || 'USD',
    'Amount (USD)': Number(inv.amountUsd || 0),
    'Received (USD)': Number(inv.receivedUsd || 0),
    'Outstanding Balance (USD)': Number(inv.balanceUsd || 0),
    'Status': inv.status || 'Pending',
    'Milestone Description': inv.milestone || '',
    'Void Reason': inv.voidReason || ''
  }));

  const dateStr = new Date().toISOString().slice(0, 10);
  return exportToSpreadsheet(rows, `Client_Invoices_${dateStr}`, 'Invoices', format);
}

/**
 * Export Client Purchase Orders
 */
export function exportClientPosToSpreadsheet(clientPos = [], format = 'xlsx') {
  const rows = clientPos.map(cpo => ({
    'PO Number': cpo.poNumber || '',
    'Client Name': cpo.clientName || '',
    'Operating Entity': cpo.entity || '',
    'Issue Date': cpo.issueDate || cpo.date || '',
    'Currency': cpo.currency || 'USD',
    'Total Value (Native)': Number(cpo.totalValueNative || 0),
    'Total Value (USD)': Number(cpo.totalValueUsd || 0),
    'Invoiced (USD)': Number(cpo.invoicedUsd || 0),
    'Drawdown (%)': Number(cpo.drawdownPercent || 0),
    'Remaining Headroom (USD)': Number(cpo.remainingUsd || (cpo.totalValueUsd - (cpo.invoicedUsd || 0))),
    'Payment Terms': cpo.terms || cpo.paymentTerms || '',
    'Status': cpo.status || 'Active',
    'Void Reason': cpo.voidReason || ''
  }));

  const dateStr = new Date().toISOString().slice(0, 10);
  return exportToSpreadsheet(rows, `Client_Purchase_Orders_${dateStr}`, 'Client POs', format);
}

/**
 * Export Supplier Invoices (Vendor Bills)
 */
export function exportSupplierInvoicesToSpreadsheet(invoices = [], format = 'xlsx') {
  const rows = invoices.map(inv => ({
    'Internal Bill #': inv.invoiceNumber || '',
    'Supplier Invoice Reference': inv.supplierReference || '',
    'Vendor / Supplier': inv.supplierName || '',
    'Linked Supplier PO': inv.supplierPoNumber || '',
    'Issue Date': inv.issueDate || '',
    'Due Date': inv.dueDate || '',
    'Payment Terms': inv.paymentTerms || 'Net 30',
    'Currency': inv.currency || 'USD',
    'Billed Amount (Native)': Number(inv.amountNative || 0),
    'Amount (USD)': Number(inv.amountUsd || 0),
    'Paid (USD)': Number(inv.paidUsd || 0),
    'Outstanding Balance (USD)': Number(inv.balanceUsd || 0),
    '3-Way Match Status': inv.matchStatus || 'Pending',
    'Settlement Status': inv.status || 'Unpaid',
    'Scope / Deliverable': inv.milestoneOrItem || '',
    'Rejection Reason': inv.rejectionReason || '',
    'Void Reason': inv.voidReason || '',
    'Notes': inv.notes || ''
  }));

  const dateStr = new Date().toISOString().slice(0, 10);
  return exportToSpreadsheet(rows, `Supplier_Invoices_${dateStr}`, 'Vendor Bills', format);
}

/**
 * Export Supplier Purchase Orders
 */
export function exportSupplierPosToSpreadsheet(supplierPos = [], format = 'xlsx') {
  const rows = supplierPos.map(spo => ({
    'Supplier PO Number': spo.poNumber || '',
    'Supplier / Vendor': spo.supplierName || '',
    'Operating Entity': spo.entity || '',
    'Jurisdiction / Origin': spo.origin || '',
    'Linked Client PO': spo.linkedClientPo || '',
    'Issue Date': spo.issueDate || spo.date || '',
    'Payment Terms': spo.terms || spo.paymentTerms || '',
    'Currency': spo.currency || 'USD',
    'Committed Value (Native)': Number(spo.committedNative || spo.totalValueNative || 0),
    'Committed Value (USD)': Number(spo.committedUsd || spo.totalValueUsd || 0),
    'Billed (USD)': Number(spo.billedUsd || 0),
    'Billed (%)': Number(spo.billedPercent || 0),
    'Remaining Headroom (USD)': Number(spo.remainingUsd || 0),
    'Status': spo.status || 'Open',
    'Void Reason': spo.voidReason || ''
  }));

  const dateStr = new Date().toISOString().slice(0, 10);
  return exportToSpreadsheet(rows, `Supplier_Purchase_Orders_${dateStr}`, 'Supplier POs', format);
}

/**
 * Export Payments Received (Inflow Collections)
 */
export function exportPaymentsReceivedToSpreadsheet(payments = [], format = 'xlsx') {
  const rows = payments.map(pmt => ({
    'Receipt Number': pmt.receiptNumber || pmt.id || '',
    'Payment Date': pmt.date || '',
    'Client Name': pmt.clientName || '',
    'Invoice Number(s)': pmt.invoiceNumber || (Array.isArray(pmt.allocations) ? pmt.allocations.map(a => a.invoiceNumber).join(', ') : ''),
    'Payment Reference / UTR': pmt.reference || '',
    'Payment Method': pmt.mode || pmt.paymentMode || '',
    'Currency': pmt.currency || 'USD',
    'Amount Received (Native)': Number(pmt.amountNative !== undefined ? pmt.amountNative : pmt.amountUsd || 0),
    'Amount Received (USD)': Number(pmt.amountUsd || 0),
    'Allocated Amount': Number(pmt.allocatedAmountNative !== undefined ? pmt.allocatedAmountNative : (pmt.amountNative || pmt.amountUsd || 0)),
    'Unallocated Amount': Number(pmt.unallocatedAmountNative || 0),
    'Status': pmt.status || 'Allocated',
    'Notes / Description': pmt.notes || ''
  }));

  const dateStr = new Date().toISOString().slice(0, 10);
  return exportToSpreadsheet(rows, `Client_Receipts_${dateStr}`, 'Receipts', format);
}

/**
 * Export Payments Made (Vendor Disbursements)
 */
export function exportPaymentsMadeToSpreadsheet(payments = [], format = 'xlsx') {
  const rows = payments.map(pmt => ({
    'Payment Reference #': pmt.reference || pmt.id || '',
    'Disbursement Date': pmt.date || '',
    'Scheduled Date': pmt.scheduledDate || '',
    'Supplier / Vendor': pmt.supplierName || '',
    'Supplier Invoice #': pmt.supplierInvoiceNumber || '',
    'Target Supplier PO': pmt.supplierPoNumber || '',
    'Payment Method': pmt.mode || pmt.paymentMode || '',
    'Disbursed Amount (Native)': Number(pmt.amountNative || 0),
    'Currency': pmt.currency || 'USD',
    'Disbursed Amount (USD)': Number(pmt.amountUsd || 0),
    'Allocated Amount (USD)': Number(pmt.allocatedAmountUsd || pmt.amountUsd || 0),
    'Unallocated Advance (USD)': Number(pmt.unallocatedAmountUsd || 0),
    'Exchange Rate': Number(pmt.exchangeRate || 1.0),
    'Bank Account': pmt.accountName || pmt.accountId || '',
    'Approval Status': pmt.approvalStatus || 'Approved',
    'Payment Status': pmt.status || 'Paid',
    'Notes': pmt.notes || '',
    'Rejection Reason': pmt.rejectionReason || '',
    'Void Reason': pmt.voidReason || ''
  }));

  const dateStr = new Date().toISOString().slice(0, 10);
  return exportToSpreadsheet(rows, `Supplier_Payments_${dateStr}`, 'Payments Made', format);
}

/**
 * Export AR Ageing Report
 */
export function exportArAgeingToSpreadsheet(arReport, asOfDate, format = 'xlsx') {
  const asOf = asOfDate || new Date().toISOString().slice(0, 10);
  const rows = (arReport.items || []).map(inv => ({
    'Client Name': inv.clientName || '',
    'Invoice Number': inv.invoiceNumber || '',
    'Linked PO': inv.linkedPo || inv.linkedPoNumber || '',
    'Issue Date': inv.issueDate || inv.date || '',
    'Due Date': inv.dueDate || '',
    'As Of Date': asOf,
    'Days Overdue': Number(inv.daysOverdue || 0),
    'Ageing Bucket': inv.bucket || 'current',
    'Outstanding Balance (USD)': Number(inv.amountDue || 0),
    'Total Invoice (USD)': Number(inv.amountUsd || 0),
    'Status': inv.status || 'Pending'
  }));

  return exportToSpreadsheet(rows, `AR_Ageing_Report_AsOf_${asOf}`, 'AR Ageing', format);
}

/**
 * Export AP Ageing Report
 */
export function exportApAgeingToSpreadsheet(apReport, asOfDate, format = 'xlsx') {
  const asOf = asOfDate || new Date().toISOString().slice(0, 10);
  const rows = (apReport.items || []).map(bill => ({
    'Supplier Name': bill.supplierName || '',
    'Bill / Invoice Number': bill.invoiceNumber || bill.supplierInvoiceNumber || bill.poNumber || '',
    'Supplier Invoice Reference': bill.supplierReference || '',
    'Linked PO': bill.supplierPoNumber || bill.poNumber || '',
    'Issue Date': bill.issueDate || bill.date || '',
    'Payment Due Date': bill.dueDate || '',
    'As Of Date': asOf,
    'Currency': bill.currency || 'USD',
    'Original Amount': Number(bill.originalAmount || bill.amountUsd || bill.committedUsd || 0),
    'Amount Paid (USD)': Number(bill.amountPaid || bill.paidUsd || 0),
    'Outstanding Balance (USD)': Number(bill.outstandingAmount || bill.amountDue || 0),
    'Days Overdue': Number(bill.daysOverdue || 0),
    'Ageing Bucket': bill.bucket || 'current',
    'Status': bill.status || 'Unpaid'
  }));

  return exportToSpreadsheet(rows, `AP_Ageing_Report_AsOf_${asOf}`, 'AP Ageing', format);
}

/**
 * Export Cash Book Transactions
 */
export function exportCashBookToSpreadsheet(transactions = [], format = 'xlsx') {
  const rows = transactions.map(t => ({
    'Date': t.date || '',
    'Voucher No': t.voucherNo || t.id || '',
    'Flow Type': t.type || '',
    'Category': t.category || '',
    'Operating Entity': t.entity || '',
    'Counterparty': t.counterparty || '',
    'Bank Account': t.accountName || '',
    'Currency': t.currency || 'USD',
    'Amount (Native)': Number(t.amountNative || 0),
    'Amount (USD)': Number(t.amountUsd || 0),
    'Exchange Rate': Number(t.exchangeRate || 1.0),
    'Reference / Check #': t.reference || '',
    'Linked Invoice': t.linkedInvoice || '',
    'Linked PO': t.linkedPo || '',
    'Status': t.status || 'Cleared',
    'Description / Notes': t.description || t.notes || ''
  }));

  const dateStr = new Date().toISOString().slice(0, 10);
  return exportToSpreadsheet(rows, `Cash_Book_Ledger_${dateStr}`, 'Cash Book', format);
}

/**
 * Export Client Statement of Account
 */
export function exportClientStatementToSpreadsheet(statementReport, format = 'xlsx') {
  if (!statementReport || !Array.isArray(statementReport.ledger)) {
    throw new Error('No statement ledger records to export.');
  }

  const { clientName, startDate, endDate, currency, summary, ledger } = statementReport;

  const rows = ledger.map(item => ({
    'Date': item.date || item.rawDate || '',
    'Transaction Reference': item.ref || '',
    'Transaction Type': item.typeLabel || item.type || '',
    'Invoice Number': item.invoiceNumber || '',
    'Description': item.description || '',
    [`Debit (${currency})`]: item.debit > 0 ? Number(item.debit) : 0,
    [`Credit (${currency})`]: item.credit > 0 ? Number(item.credit) : 0,
    [`Running Balance (${currency})`]: Number(item.runningBalance || 0),
    'Status': item.status || 'Settled'
  }));

  // Append summary row
  rows.push({
    'Date': '—',
    'Transaction Reference': 'CLOSING BALANCE',
    'Transaction Type': 'Summary',
    'Invoice Number': '—',
    'Description': `Net closing balance as of ${endDate}`,
    [`Debit (${currency})`]: summary?.totalInvoiced || 0,
    [`Credit (${currency})`]: summary?.totalReceived || 0,
    [`Running Balance (${currency})`]: summary?.closingBalance || 0,
    'Status': summary?.closingBalance > 0 ? 'Pending' : 'Settled'
  });

  const sanitizedClient = (clientName || 'Client').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `Statement_${sanitizedClient}_${startDate}_to_${endDate}`;
  return exportToSpreadsheet(rows, filename, 'Statement of Account', format);
}

/**
 * Export Supplier Statement of Account
 */
export function exportSupplierStatementToSpreadsheet(statementReport, format = 'xlsx') {
  if (!statementReport || !Array.isArray(statementReport.ledger)) {
    throw new Error('No supplier statement ledger records to export.');
  }

  const { supplierName, startDate, endDate, currency, summary, ledger } = statementReport;

  const rows = ledger.map(item => ({
    'Date': item.date || item.rawDate || '',
    'Transaction Reference': item.ref || '',
    'Transaction Type': item.typeLabel || item.type || '',
    'Supplier Bill Number': item.billNumber || '',
    'Supplier Invoice Reference': item.supplierReference || '',
    'Description': item.description || '',
    [`Debit (${currency})`]: item.debit > 0 ? Number(item.debit) : 0,
    [`Credit (${currency})`]: item.credit > 0 ? Number(item.credit) : 0,
    [`Running Balance (${currency})`]: Number(item.runningBalance || 0),
    'Status': item.status || 'Settled'
  }));

  // Append summary row
  rows.push({
    'Date': '—',
    'Transaction Reference': 'CLOSING BALANCE',
    'Transaction Type': 'Summary',
    'Supplier Bill Number': '—',
    'Supplier Invoice Reference': '—',
    'Description': `Net closing payable liability as of ${endDate}`,
    [`Debit (${currency})`]: summary?.totalBills || 0,
    [`Credit (${currency})`]: summary?.totalPayments || 0,
    [`Running Balance (${currency})`]: summary?.closingBalance || 0,
    'Status': summary?.closingBalance > 0 ? 'Pending' : 'Settled'
  });

  const sanitizedSupplier = (supplierName || 'Supplier').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `Supplier_Statement_${sanitizedSupplier}_${startDate}_to_${endDate}`;
  return exportToSpreadsheet(rows, filename, 'Supplier Statement', format);
}

