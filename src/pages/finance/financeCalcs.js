/**
 * Pure calculation functions and integer-cents money math helper
 * for Volvitech Financial Operations.
 */

// --- 1. Integer Cents Money Math Helpers ---

export function toCents(amount) {
  if (amount === null || amount === undefined || isNaN(amount)) return 0;
  return Math.round(Number(amount) * 100);
}

export function fromCents(cents) {
  if (cents === null || cents === undefined || isNaN(cents)) return 0;
  return Number((Number(cents) / 100).toFixed(2));
}

export function roundMoney(amount) {
  return fromCents(toCents(amount));
}

export function getLocalDateString(d = new Date()) {
  const dateObj = d instanceof Date ? d : new Date(d);
  if (isNaN(dateObj.getTime())) return '';
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addMoney(a, b) {
  return fromCents(toCents(a) + toCents(b));
}

export function subMoney(a, b) {
  return fromCents(toCents(a) - toCents(b));
}

export function mulMoney(amount, factor) {
  return fromCents(Math.round(toCents(amount) * Number(factor || 0)));
}

export function divMoney(amount, divisor) {
  const d = Number(divisor);
  if (!d) return 0;
  return fromCents(Math.round(toCents(amount) / d));
}

export function sumMoney(amounts = []) {
  if (!Array.isArray(amounts)) return 0;
  const totalCents = amounts.reduce((acc, curr) => acc + toCents(curr), 0);
  return fromCents(totalCents);
}

// Default FX rates fallback if not supplied
export const DEFAULT_EXCHANGE_RATES = {
  USD: 1.0,
  AED: 3.67,
  SAR: 3.75,
  INR: 83.20,
  GBP: 0.79,
  EUR: 0.92,
};

export function getExchangeRate(currency, exchangeRates = {}) {
  if (!currency || currency === 'USD') return 1.0;
  if (exchangeRates && typeof exchangeRates === 'object' && exchangeRates[currency] !== undefined && exchangeRates[currency] !== null) {
    const val = Number(exchangeRates[currency]);
    if (!isNaN(val) && val > 0) return val;
  }
  return DEFAULT_EXCHANGE_RATES[currency] || 1.0;
}

export function convertToUsd(amountNative, currency = 'USD', exchangeRates = {}) {
  const num = Number(amountNative) || 0;
  if (!currency || currency === 'USD') {
    return roundMoney(num);
  }
  const rate = getExchangeRate(currency, exchangeRates);
  return divMoney(num, rate);
}

export function convertFromUsd(amountUsd, currency = 'USD', exchangeRates = {}) {
  const num = Number(amountUsd) || 0;
  if (!currency || currency === 'USD') {
    return roundMoney(num);
  }
  const rate = getExchangeRate(currency, exchangeRates);
  return mulMoney(num, rate);
}

// --- 2. Invoice & Client Payment Calculation ---

export function getInvoicePayments(invoiceNumber, paymentsReceived = []) {
  if (!invoiceNumber || !Array.isArray(paymentsReceived)) return [];
  return paymentsReceived.filter(p => {
    if (p.isVoid || p.status === 'Void') return false;
    if (p.invoiceNumber === invoiceNumber || p.linkedInvoice === invoiceNumber) return true;
    if (Array.isArray(p.allocations) && p.allocations.some(a => a.invoiceNumber === invoiceNumber)) return true;
    return false;
  });
}

export function calcInvoiceTotalPaidUsd(invoice, payments = [], exchangeRates = {}) {
  if (!Array.isArray(payments) || payments.length === 0) return 0;
  let totalCents = 0;
  for (const p of payments) {
    if (p.isVoid || p.status === 'Void') continue;
    // Check if this payment has an allocation specifically for this invoice
    if (Array.isArray(p.allocations) && p.allocations.length > 0) {
      const alloc = p.allocations.find(a => a.invoiceNumber === invoice?.invoiceNumber);
      if (alloc) {
        if (alloc.allocatedAmountUsd !== undefined && alloc.allocatedAmountUsd !== null && Number(alloc.allocatedAmountUsd) > 0) {
          totalCents += toCents(alloc.allocatedAmountUsd);
        } else if (alloc.amountUsd !== undefined && alloc.amountUsd !== null && Number(alloc.amountUsd) > 0) {
          totalCents += toCents(alloc.amountUsd);
        } else {
          const allocNative = alloc.allocatedAmountNative !== undefined ? alloc.allocatedAmountNative : (alloc.amountNative || 0);
          const pmtRate = alloc.exchangeRate ? Number(alloc.exchangeRate) : (p.exchangeRate ? Number(p.exchangeRate) : getExchangeRate(alloc.currency || p.currency || invoice?.currency || 'USD', exchangeRates));
          const converted = divMoney(allocNative, pmtRate);
          totalCents += toCents(converted);
        }
        continue;
      }
    }
    // Fallback: entire payment is linked to this single invoice
    if (p.amountUsd !== undefined && p.amountUsd !== null && Number(p.amountUsd) > 0) {
      // Historical USD amount recorded at payment time is preserved!
      totalCents += toCents(p.amountUsd);
    } else {
      // Use historical exchange rate stored on payment record first, then fallback to current rates
      const pmtRate = p.exchangeRate ? Number(p.exchangeRate) : getExchangeRate(p.currency || invoice?.currency || 'USD', exchangeRates);
      const converted = divMoney(p.amountNative, pmtRate);
      totalCents += toCents(converted);
    }
  }
  return fromCents(totalCents);
}

export function calcInvoiceState(invoice, payments = [], options = {}) {
  if (!invoice) {
    return {
      totalUsd: 0,
      receivedUsd: 0,
      balanceUsd: 0,
      status: 'Unpaid',
      isOverpaid: false,
      overpaidAmountUsd: 0,
    };
  }

  const exchangeRates = options.exchangeRates || {};
  // If invoice has a historical amountUsd, use it directly!
  // If not, use the historical exchangeRate stored on the invoice if present:
  const invRate = invoice.exchangeRate ? Number(invoice.exchangeRate) : getExchangeRate(invoice.currency || 'USD', exchangeRates);
  const totalUsd = invoice.amountUsd !== undefined && invoice.amountUsd !== null && Number(invoice.amountUsd) > 0
    ? roundMoney(invoice.amountUsd)
    : divMoney(invoice.amountNative, invRate);

  const receivedUsd = calcInvoiceTotalPaidUsd(invoice, payments, exchangeRates);
  const balanceUsd = subMoney(totalUsd, receivedUsd);

  let status = 'Unpaid';
  if (toCents(receivedUsd) <= 0) {
    status = 'Unpaid';
  } else if (toCents(balanceUsd) <= 0) {
    status = 'Paid';
  } else {
    status = 'Partially Paid';
  }

  const isOverpaid = toCents(balanceUsd) < 0;
  const overpaidAmountUsd = isOverpaid ? Math.abs(balanceUsd) : 0;

  return {
    totalUsd,
    receivedUsd,
    balanceUsd: isOverpaid ? 0 : balanceUsd,
    rawBalanceUsd: balanceUsd,
    status,
    isOverpaid,
    overpaidAmountUsd,
  };
}

export function validateClientPayment(invoice, existingPayments = [], newPaymentAmountUsd) {
  const pmtUsd = roundMoney(newPaymentAmountUsd);
  if (toCents(pmtUsd) <= 0) {
    return {
      valid: false,
      error: 'Payment amount must be greater than zero.',
      remainingBalanceUsd: 0,
      isOverpayment: false,
    };
  }

  const state = calcInvoiceState(invoice, existingPayments);
  const remainingBalance = state.balanceUsd;

  if (toCents(pmtUsd) > toCents(remainingBalance)) {
    const excess = subMoney(pmtUsd, remainingBalance);
    return {
      valid: false,
      error: `Payment of $${pmtUsd.toLocaleString()} exceeds invoice remaining balance of $${remainingBalance.toLocaleString()} by $${excess.toLocaleString()}.`,
      remainingBalanceUsd: remainingBalance,
      isOverpayment: true,
      excessUsd: excess,
    };
  }

  const newBalance = subMoney(remainingBalance, pmtUsd);
  return {
    valid: true,
    remainingBalanceUsd: remainingBalance,
    newBalanceUsd: newBalance,
    newStatus: toCents(newBalance) <= 0 ? 'Paid' : 'Partially Paid',
  };
}

// --- 3. Supplier PO & Supplier Payment Calculation ---

export function getSupplierPoPayments(poNumber, paymentsMade = []) {
  if (!poNumber || !Array.isArray(paymentsMade)) return [];
  return paymentsMade.filter(p => p.supplierPoNumber === poNumber);
}

export function calcSupplierPoTotalPaidUsd(supplierPo, payments = [], exchangeRates = {}) {
  if (!Array.isArray(payments) || payments.length === 0) return 0;
  let totalCents = 0;
  for (const p of payments) {
    if (p.amountUsd !== undefined && p.amountUsd !== null && Number(p.amountUsd) > 0) {
      totalCents += toCents(p.amountUsd);
    } else {
      const pmtRate = p.exchangeRate ? Number(p.exchangeRate) : getExchangeRate(p.currency || supplierPo?.currency || 'USD', exchangeRates);
      const converted = divMoney(p.amountNative, pmtRate);
      totalCents += toCents(converted);
    }
  }
  return fromCents(totalCents);
}

export function calcSupplierPoState(supplierPo, payments = [], options = {}) {
  if (!supplierPo) {
    return {
      totalBillUsd: 0,
      paidUsd: 0,
      balanceUsd: 0,
      status: 'Open',
      isOverpaid: false,
      overpaidAmountUsd: 0,
    };
  }

  const exchangeRates = options.exchangeRates || {};
  const spoRate = supplierPo.exchangeRate ? Number(supplierPo.exchangeRate) : getExchangeRate(supplierPo.currency || 'USD', exchangeRates);
  // Bill amount: if billedUsd is present and > 0, use billedUsd; otherwise committedUsd
  const totalBillUsd = supplierPo.billedUsd !== undefined && supplierPo.billedUsd !== null && Number(supplierPo.billedUsd) > 0
    ? roundMoney(supplierPo.billedUsd)
    : (supplierPo.committedUsd !== undefined && supplierPo.committedUsd !== null && Number(supplierPo.committedUsd) > 0
        ? roundMoney(supplierPo.committedUsd)
        : divMoney(supplierPo.committedNative, spoRate));

  const paidUsd = calcSupplierPoTotalPaidUsd(supplierPo, payments, exchangeRates);
  const balanceUsd = subMoney(totalBillUsd, paidUsd);

  let status = supplierPo.status || 'Open';
  if (toCents(paidUsd) <= 0) {
    status = supplierPo.status === 'Bill Overdue' ? 'Bill Overdue' : (supplierPo.status || 'Open');
  } else if (toCents(balanceUsd) <= 0) {
    status = 'Fulfilled';
  } else {
    status = 'Partially Paid';
  }

  const isOverpaid = toCents(balanceUsd) < 0;
  const overpaidAmountUsd = isOverpaid ? Math.abs(balanceUsd) : 0;

  return {
    totalBillUsd,
    paidUsd,
    balanceUsd: isOverpaid ? 0 : balanceUsd,
    rawBalanceUsd: balanceUsd,
    status,
    isOverpaid,
    overpaidAmountUsd,
  };
}

export function validateSupplierPayment(supplierPo, existingPayments = [], newPaymentAmountUsd) {
  const pmtUsd = roundMoney(newPaymentAmountUsd);
  if (toCents(pmtUsd) <= 0) {
    return {
      valid: false,
      error: 'Payment amount must be greater than zero.',
      remainingBalanceUsd: 0,
      isOverpayment: false,
    };
  }

  const state = calcSupplierPoState(supplierPo, existingPayments);
  const remainingBalance = state.balanceUsd;

  if (toCents(pmtUsd) > toCents(remainingBalance)) {
    const excess = subMoney(pmtUsd, remainingBalance);
    return {
      valid: false,
      error: `Payment of $${pmtUsd.toLocaleString()} exceeds PO remaining balance of $${remainingBalance.toLocaleString()} by $${excess.toLocaleString()}.`,
      remainingBalanceUsd: remainingBalance,
      isOverpayment: true,
      excessUsd: excess,
    };
  }

  const newBalance = subMoney(remainingBalance, pmtUsd);
  return {
    valid: true,
    remainingBalanceUsd: remainingBalance,
    newBalanceUsd: newBalance,
    newStatus: toCents(newBalance) <= 0 ? 'Fulfilled' : 'Partially Paid',
  };
}

// --- 4. Overdue Check Helpers ---

export function parseDate(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  return d;
}

export function isInvoiceOverdue(invoice, balanceUsd, refDate = new Date()) {
  if (toCents(balanceUsd) <= 0) return false;
  if (!invoice || !invoice.dueDate) return false;

  const due = parseDate(invoice.dueDate);
  if (!due) return false;

  const current = new Date(refDate);
  current.setHours(0, 0, 0, 0);

  return due < current;
}

export function isSupplierPoOverdue(supplierPo, balanceUsd, refDate = new Date()) {
  if (toCents(balanceUsd) <= 0) return false;
  if (!supplierPo) return false;

  if (supplierPo.status === 'Bill Overdue') return true;
  if (supplierPo.dueDate) {
    const due = parseDate(supplierPo.dueDate);
    if (due) {
      const current = new Date(refDate);
      current.setHours(0, 0, 0, 0);
      return due < current;
    }
  }
  return false;
}

// --- 5. Pure Consolidated KPI Computation ---

export function computeFinancialKpis({
  invoices = [],
  clientPos = [],
  supplierPos = [],
  paymentsReceived = [],
  paymentsMade = [],
  exchangeRates = {},
  refDate = new Date(),
} = {}) {
  // 1. Client PO Total
  let clientPoTotalCents = 0;
  for (const cpo of clientPos || []) {
    if (cpo.status === 'Void' || cpo.isVoid) continue;
    const usdVal = cpo.totalValueUsd !== undefined && cpo.totalValueUsd !== null
      ? cpo.totalValueUsd
      : convertToUsd(cpo.totalValueNative, cpo.currency || 'USD', exchangeRates);
    clientPoTotalCents += toCents(usdVal);
  }
  const clientPoTotal = fromCents(clientPoTotalCents);

  // 2. Invoiced Total & AR Tracking
  let invoicedTotalCents = 0;
  let arOutstandingCents = 0;
  let arOverdueCents = 0;
  let arOverdueCount = 0;
  const overdueClientAccounts = new Set();

  for (const inv of invoices || []) {
    if (inv.status === 'Void' || inv.isVoid) continue;
    const linkedPmts = getInvoicePayments(inv.invoiceNumber, paymentsReceived);
    const state = calcInvoiceState(inv, linkedPmts, { exchangeRates });
    invoicedTotalCents += toCents(state.totalUsd);
    arOutstandingCents += toCents(state.balanceUsd);

    if (isInvoiceOverdue(inv, state.balanceUsd, refDate)) {
      arOverdueCents += toCents(state.balanceUsd);
      arOverdueCount += 1;
      if (inv.clientName) {
        overdueClientAccounts.add(inv.clientName);
      }
    }
  }

  const invoicedTotal = fromCents(invoicedTotalCents);
  const arOutstanding = fromCents(arOutstandingCents);
  const arOverdue = fromCents(arOverdueCents);
  const arOverdueAccountsCount = overdueClientAccounts.size;

  // 3. Collected Total
  let collectedTotalCents = 0;
  for (const pmt of paymentsReceived || []) {
    const usdVal = pmt.amountUsd !== undefined && pmt.amountUsd !== null
      ? pmt.amountUsd
      : convertToUsd(pmt.amountNative, pmt.currency || 'USD', exchangeRates);
    collectedTotalCents += toCents(usdVal);
  }
  const collectedTotal = fromCents(collectedTotalCents);

  // 4. Supplier PO Committed, Billed & AP Tracking
  let supplierPoCommittedCents = 0;
  let supplierBillsBilledCents = 0;
  let apOutstandingCents = 0;
  let apOverdueCents = 0;
  let apOverdueBillsCount = 0;
  const overdueVendors = new Set();

  for (const spo of supplierPos || []) {
    if (spo.status === 'Void' || spo.isVoid) continue;
    const committedUsd = spo.committedUsd !== undefined && spo.committedUsd !== null
      ? spo.committedUsd
      : convertToUsd(spo.committedNative, spo.currency || 'USD', exchangeRates);
    supplierPoCommittedCents += toCents(committedUsd);

    const linkedPmts = getSupplierPoPayments(spo.poNumber, paymentsMade);
    const state = calcSupplierPoState(spo, linkedPmts, { exchangeRates });
    supplierBillsBilledCents += toCents(state.totalBillUsd);
    apOutstandingCents += toCents(state.balanceUsd);

    if (isSupplierPoOverdue(spo, state.balanceUsd, refDate)) {
      apOverdueCents += toCents(state.balanceUsd);
      apOverdueBillsCount += 1;
      if (spo.supplierName) {
        overdueVendors.add(spo.supplierName);
      }
    }
  }

  const supplierPoCommitted = fromCents(supplierPoCommittedCents);
  const supplierBillsBilled = fromCents(supplierBillsBilledCents);
  const apOutstanding = fromCents(apOutstandingCents);
  const apOverdue = fromCents(apOverdueCents);
  const apOverdueVendorsCount = overdueVendors.size;

  // 5. Supplier Paid
  let supplierPaidCents = 0;
  for (const pmt of paymentsMade || []) {
    const usdVal = pmt.amountUsd !== undefined && pmt.amountUsd !== null
      ? pmt.amountUsd
      : convertToUsd(pmt.amountNative, pmt.currency || 'USD', exchangeRates);
    supplierPaidCents += toCents(usdVal);
  }
  const supplierPaid = fromCents(supplierPaidCents);

  // 6. Days Sales Outstanding (DSO) & Days Payable Outstanding (DPO)
  // DSO: (AR / Invoiced) * 365
  const dsoDays = invoicedTotal > 0
    ? Math.min(365, Math.round((arOutstanding / invoicedTotal) * 365))
    : 0;

  // DPO: (AP / Supplier Billed or Committed) * 365
  const apDenominator = supplierBillsBilled > 0 ? supplierBillsBilled : supplierPoCommitted;
  const dpoDays = apDenominator > 0
    ? Math.min(365, Math.round((apOutstanding / apDenominator) * 365))
    : 0;

  // 7. Gross Margin & Rates
  const grossMargin = subMoney(invoicedTotal, supplierBillsBilled);
  const grossMarginPercent = invoicedTotal > 0
    ? Number(((grossMargin / invoicedTotal) * 100).toFixed(1))
    : 0;

  const poDrawdownRate = clientPoTotal > 0
    ? Number(((invoicedTotal / clientPoTotal) * 100).toFixed(1))
    : 0;

  const unbilledTotal = Math.max(0, subMoney(clientPoTotal, invoicedTotal));

  const collectionEfficiency = invoicedTotal > 0
    ? Number(((collectedTotal / invoicedTotal) * 100).toFixed(1))
    : 0;

  return {
    clientPoTotal,
    invoicedTotal,
    collectedTotal,
    supplierPoCommitted,
    supplierBillsBilled,
    supplierPaid,
    grossMargin,
    grossMarginPercent,
    arOutstanding,
    arOverdue,
    arOverdueCount,
    arOverdueAccountsCount,
    dsoDays,
    apOutstanding,
    apOverdue,
    apOverdueBillsCount,
    apOverdueVendorsCount,
    dpoDays,
    poDrawdownRate,
    unbilledTotal,
    collectionEfficiency,
  };
}

// --- 5. Cash Transaction Linking & Reversal Helpers ---

export function createLinkedClientPaymentCashTransaction({ payment, chosenAccount, invoiceNumber = '' }) {
  if (!payment) return null;
  const pmtId = payment.id || `PMT-RCV-${Date.now()}`;
  const acc = chosenAccount || {};
  const amtNative = roundMoney(payment.amountNative || 0);
  const amtUsd = roundMoney(payment.amountUsd || amtNative);
  const exRate = Number(payment.exchangeRate) || 1.0;

  return {
    id: `CB-TXN-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    voucherNo: payment.reference || `VR-${Date.now().toString().slice(-4)}`,
    date: payment.date || new Date().toISOString().slice(0, 10),
    type: 'Inflow',
    category: 'Client Collection',
    accountId: acc.id || '',
    accountName: acc.accountName || 'Primary Operating Treasury Account',
    transferToAccountId: '',
    transferToAccountName: '',
    entity: acc.entity || 'Volvitech US Corp',
    counterparty: payment.clientName || 'Client Account',
    description: payment.notes || `Receipt for invoice ${invoiceNumber || payment.invoiceNumber || ''}`,
    reference: payment.reference || '',
    linkedInvoice: invoiceNumber || payment.invoiceNumber || '',
    linkedPo: payment.linkedPo || '',
    linkedPaymentId: pmtId,
    paymentMode: payment.mode || 'Wire',
    currency: payment.currency || 'USD',
    exchangeRate: exRate,
    amountNative: amtNative,
    amountUsd: amtUsd,
    status: 'Reconciled',
    notes: payment.notes || ''
  };
}

export function createLinkedSupplierPaymentCashTransaction({ payment, chosenAccount, poNumber = '' }) {
  if (!payment) return null;
  const pmtId = payment.id || `PMT-SUP-${Date.now()}`;
  const acc = chosenAccount || {};
  const amtNative = roundMoney(payment.amountNative || 0);
  const amtUsd = roundMoney(payment.amountUsd || amtNative);
  const exRate = Number(payment.exchangeRate) || 1.0;

  return {
    id: `CB-TXN-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    voucherNo: payment.reference || `VR-${Date.now().toString().slice(-4)}`,
    date: payment.date || new Date().toISOString().slice(0, 10),
    type: 'Outflow',
    category: 'Vendor Payment',
    accountId: acc.id || '',
    accountName: acc.accountName || 'Primary Operating Treasury Account',
    transferToAccountId: '',
    transferToAccountName: '',
    entity: acc.entity || 'Volvitech US Corp',
    counterparty: payment.supplierName || 'Vendor Partner',
    description: payment.notes || `Disbursement for supplier PO ${poNumber || payment.supplierPoNumber || ''}`,
    reference: payment.reference || '',
    linkedInvoice: '',
    linkedPo: poNumber || payment.supplierPoNumber || '',
    linkedPaymentId: pmtId,
    paymentMode: payment.mode || 'Wire',
    currency: payment.currency || 'USD',
    exchangeRate: exRate,
    amountNative: amtNative,
    amountUsd: amtUsd,
    status: 'Reconciled',
    notes: payment.notes || ''
  };
}

export function applyCashTransactionToAccounts(cashTxn, cashAccounts = []) {
  if (!cashTxn || !cashTxn.accountId || !Array.isArray(cashAccounts)) {
    return cashAccounts;
  }

  return cashAccounts.map(acc => {
    if (acc.id !== cashTxn.accountId) return acc;

    const currentBal = Number(acc.currentBalance ?? acc.balanceNative ?? 0);
    const amt = Number(cashTxn.amountNative) || 0;
    const delta = cashTxn.type === 'Inflow' ? amt : (cashTxn.type === 'Outflow' ? -amt : 0);
    const newBal = roundMoney(currentBal + delta);
    const exRate = Number(acc.exchangeRate) || 1.0;
    const newBalUsd = exRate > 0 ? roundMoney(newBal / exRate) : newBal;

    return {
      ...acc,
      currentBalance: newBal,
      balanceNative: newBal,
      balanceUsd: newBalUsd
    };
  });
}

export function reverseCashTransactionForPayment(paymentId, cashTransactions = [], cashAccounts = []) {
  if (!paymentId) return { nextTransactions: cashTransactions, nextAccounts: cashAccounts };

  const txnsToRemove = (cashTransactions || []).filter(t => t.linkedPaymentId === paymentId);
  if (txnsToRemove.length === 0) {
    return { nextTransactions: cashTransactions, nextAccounts: cashAccounts };
  }

  let updatedAccounts = [...(cashAccounts || [])];
  for (const txn of txnsToRemove) {
    if (!txn.accountId) continue;
    updatedAccounts = updatedAccounts.map(acc => {
      if (acc.id !== txn.accountId) return acc;
      const currentBal = Number(acc.currentBalance ?? acc.balanceNative ?? 0);
      const amt = Number(txn.amountNative) || 0;
      // Invert: if was Inflow, subtract; if Outflow, add
      const delta = txn.type === 'Inflow' ? -amt : (txn.type === 'Outflow' ? amt : 0);
      const newBal = roundMoney(currentBal + delta);
      const exRate = Number(acc.exchangeRate) || 1.0;
      const newBalUsd = exRate > 0 ? roundMoney(newBal / exRate) : newBal;

      return {
        ...acc,
        currentBalance: newBal,
        balanceNative: newBal,
        balanceUsd: newBalUsd
      };
    });
  }

  const nextTransactions = (cashTransactions || []).filter(t => t.linkedPaymentId !== paymentId);
  return {
    nextTransactions,
    nextAccounts: updatedAccounts,
    remainingTransactions: nextTransactions,
    updatedAccounts
  };
}

export function reconcileInvoiceAfterPaymentDeletion(invoiceNumber, paymentsReceived = [], invoices = [], exchangeRates = {}) {
  if (!invoiceNumber || !Array.isArray(invoices)) return invoices;
  const remainingPayments = (paymentsReceived || []).filter(p => p.invoiceNumber === invoiceNumber);

  return invoices.map(inv => {
    if (inv.invoiceNumber !== invoiceNumber) return inv;
    const state = calcInvoiceState(inv, remainingPayments, { exchangeRates });
    return {
      ...inv,
      receivedUsd: state.receivedUsd,
      balanceUsd: state.balanceUsd,
      status: state.status,
      isPaid: state.status === 'Paid'
    };
  });
}

export function reconcileSupplierPoAfterPaymentDeletion(poNumber, paymentsMade = [], supplierPos = [], exchangeRates = {}) {
  if (!poNumber || !Array.isArray(supplierPos)) return supplierPos;
  const remainingPayments = (paymentsMade || []).filter(p => p.supplierPoNumber === poNumber);

  return supplierPos.map(spo => {
    if (spo.poNumber !== poNumber) return spo;
    const state = calcSupplierPoState(spo, remainingPayments, { exchangeRates });
    return {
      ...spo,
      paidUsd: state.paidUsd,
      balanceUsd: state.balanceUsd,
      remainingUsd: state.balanceUsd,
      status: state.status
    };
  });
}

// --- 6. Void, Drawdown Recalculation & Period Lock Helpers ---

export function isInvoiceVoid(invoice) {
  return Boolean(invoice && (invoice.status === 'Void' || invoice.isVoid));
}

export function isClientPoVoid(clientPo) {
  return Boolean(clientPo && (clientPo.status === 'Void' || clientPo.isVoid));
}

export function isSupplierPoVoid(supplierPo) {
  return Boolean(supplierPo && (supplierPo.status === 'Void' || supplierPo.isVoid));
}

export function canDeleteInvoice(invoice, paymentsReceived = []) {
  if (!invoice) return { canDelete: true, reason: '' };
  const payments = getInvoicePayments(invoice.invoiceNumber, paymentsReceived);
  if (payments.length > 0) {
    return {
      canDelete: false,
      reason: 'Invoice has associated payment receipts. It cannot be hard-deleted and must be voided instead.'
    };
  }
  return { canDelete: true, reason: '' };
}

export function recalculateClientPoDrawdown(clientPo, invoices = []) {
  if (!clientPo) return clientPo;
  const totalNative = Number(clientPo.totalValueNative || 0);
  const exRate = Number(clientPo.exchangeRate) || 1.0;

  // Filter non-void invoices linked to this PO
  const linkedInvoices = (invoices || []).filter(inv =>
    inv.linkedPoNumber === clientPo.poNumber && !isInvoiceVoid(inv)
  );

  let invoicedNativeCents = 0;
  for (const inv of linkedInvoices) {
    invoicedNativeCents += toCents(inv.amountNative || 0);
  }
  const invoicedNative = fromCents(invoicedNativeCents);
  const invoicedUsd = exRate > 0 ? divMoney(invoicedNative, exRate) : invoicedNative;

  const drawdownPercent = totalNative > 0
    ? Number(Math.min(100, (invoicedNative / totalNative) * 100).toFixed(1))
    : 0;
  const remainingNative = Math.max(0, subMoney(totalNative, invoicedNative));
  const remainingPercent = Number(Math.max(0, 100 - drawdownPercent).toFixed(1));

  let status = clientPo.status;
  if (clientPo.status !== 'Void') {
    if (toCents(remainingNative) <= 0 && toCents(totalNative) > 0) {
      status = 'Fulfilled';
    } else if (toCents(invoicedNative) > 0) {
      status = 'In Progress';
    } else {
      status = clientPo.status === 'Draft' ? 'Draft' : 'Active';
    }
  }

  return {
    ...clientPo,
    invoicedNative,
    invoicedUsd,
    drawdownPercent,
    remainingNative,
    remainingPercent,
    status
  };
}

export function recalculateAllClientPos(clientPos = [], invoices = []) {
  if (!Array.isArray(clientPos)) return [];
  return clientPos.map(cpo => recalculateClientPoDrawdown(cpo, invoices));
}

export function isDateInLockedPeriod(dateStr, lockedPeriods = []) {
  if (!dateStr || !Array.isArray(lockedPeriods) || lockedPeriods.length === 0) return false;
  const period = String(dateStr).slice(0, 7); // 'YYYY-MM'
  if (!/^\d{4}-\d{2}$/.test(period)) return false;

  return lockedPeriods.some(lp => {
    if (typeof lp === 'string') return lp === period;
    return lp && lp.period === period;
  });
}

// --- 7. Real AR and AP Ageing Pure Calculations ---

/**
 * Computes AR Ageing from invoices and outstanding balances.
 * Buckets: 'current', '1-30', '31-60', '61-90', '90+'
 * @param {Array} invoices
 * @param {Object} options
 * @param {string|Date} [options.asOfDate] - Cut-off date (defaults to today)
 * @param {string} [options.clientFilter] - 'ALL' or specific client name
 * @returns {Object} { items, summary, byClient, clientsList }
 */
export function calculateArAgeing(invoices = [], options = {}) {
  const asOf = options.asOfDate ? new Date(options.asOfDate) : new Date();
  const clientFilter = (options.clientFilter || 'ALL').trim();
  const currencyFilter = (options.currencyFilter || 'ALL').trim();
  const projectFilter = (options.projectFilter || 'ALL').trim();
  const bucketFilter = (options.bucketFilter || 'ALL').trim();
  const exchangeRates = options.exchangeRates || {};
  const paymentsReceived = options.paymentsReceived || [];

  // Exclude voided invoices
  const activeInvoices = (invoices || []).filter(inv => !isInvoiceVoid(inv));
  const asOfDay = new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate());

  const computedItems = [];

  for (const inv of activeInvoices) {
    if (clientFilter && clientFilter !== 'ALL' && (inv.clientName || '').toLowerCase() !== clientFilter.toLowerCase()) {
      continue;
    }
    if (currencyFilter && currencyFilter !== 'ALL' && (inv.currency || 'USD') !== currencyFilter) {
      continue;
    }
    if (projectFilter && projectFilter !== 'ALL' && (inv.linkedProject || inv.projectName || '') !== projectFilter) {
      continue;
    }

    // Determine actual financial balance from receipts
    let balanceUsd = 0;
    let receivedUsd = 0;
    let totalUsd = 0;

    if (inv.calculatedBalanceUsd !== undefined && inv.calculatedReceivedUsd !== undefined) {
      balanceUsd = Number(inv.calculatedBalanceUsd);
      receivedUsd = Number(inv.calculatedReceivedUsd);
      totalUsd = Number(inv.calculatedTotalUsd || inv.amountUsd || 0);
    } else if (paymentsReceived.length > 0) {
      const linked = getInvoicePayments(inv.invoiceNumber, paymentsReceived);
      const state = calcInvoiceState(inv, linked, { exchangeRates });
      balanceUsd = state.balanceUsd;
      receivedUsd = state.receivedUsd;
      totalUsd = state.totalUsd;
    } else {
      const isPaid = inv.status === 'Paid';
      balanceUsd = isPaid ? 0 : Number(inv.balanceUsd ?? inv.amountUsd ?? 0);
      receivedUsd = Number(inv.receivedUsd || 0);
      totalUsd = Number(inv.amountUsd || 0);
    }

    const isPaid = inv.status === 'Paid' || balanceUsd <= 0.01;

    const dueDateStr = inv.dueDate || inv.date || inv.issueDate;
    const dueDate = dueDateStr ? new Date(dueDateStr) : asOfDay;
    const dueDay = new Date(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate());
    const diffTime = asOfDay.getTime() - dueDay.getTime();
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    const daysOverdue = isPaid ? 0 : Math.max(0, diffDays);

    let bucket = 'current';
    if (!isPaid && balanceUsd > 0.01) {
      if (daysOverdue > 90) bucket = '90+';
      else if (daysOverdue > 60) bucket = '61-90';
      else if (daysOverdue > 30) bucket = '31-60';
      else if (daysOverdue > 0) bucket = '1-30';
      else bucket = 'current';
    }

    if (bucketFilter && bucketFilter !== 'ALL' && bucket !== bucketFilter) {
      continue;
    }

    computedItems.push({
      ...inv,
      totalUsd,
      receivedUsd,
      amountDue: isPaid ? 0 : balanceUsd,
      balanceUsd: isPaid ? 0 : balanceUsd,
      dueDate: dueDateStr,
      daysOverdue,
      bucket,
      isOverdue: daysOverdue > 0 && balanceUsd > 0.01
    });
  }

  // Calculate summary totals in integer-cents
  let currentCents = 0;
  let d1to30Cents = 0;
  let d31to60Cents = 0;
  let d61to90Cents = 0;
  let d90PlusCents = 0;
  let overdueCount = 0;

  for (const item of computedItems) {
    const dueCents = toCents(item.amountDue);
    if (item.bucket === 'current') currentCents += dueCents;
    else if (item.bucket === '1-30') { d1to30Cents += dueCents; overdueCount++; }
    else if (item.bucket === '31-60') { d31to60Cents += dueCents; overdueCount++; }
    else if (item.bucket === '61-90') { d61to90Cents += dueCents; overdueCount++; }
    else if (item.bucket === '90+') { d90PlusCents += dueCents; overdueCount++; }
  }

  const currentTotal = fromCents(currentCents);
  const d1to30Total = fromCents(d1to30Cents);
  const d31to60Total = fromCents(d31to60Cents);
  const d61to90Total = fromCents(d61to90Cents);
  const d90PlusTotal = fromCents(d90PlusCents);
  const totalArOutstanding = fromCents(currentCents + d1to30Cents + d31to60Cents + d61to90Cents + d90PlusCents);
  const overdueTotal = fromCents(d1to30Cents + d31to60Cents + d61to90Cents + d90PlusCents);

  // Group by client
  const clientsList = Array.from(new Set(activeInvoices.map(i => i.clientName).filter(Boolean))).sort();
  const byClient = (clientFilter && clientFilter !== 'ALL' ? [clientFilter] : clientsList).map(client => {
    const clientInvs = computedItems.filter(i => (i.clientName || '').toLowerCase() === client.toLowerCase());
    let curC = 0, b1C = 0, b2C = 0, b3C = 0, b4C = 0;
    for (const inv of clientInvs) {
      const c = toCents(inv.amountDue);
      if (inv.bucket === 'current') curC += c;
      else if (inv.bucket === '1-30') b1C += c;
      else if (inv.bucket === '31-60') b2C += c;
      else if (inv.bucket === '61-90') b3C += c;
      else if (inv.bucket === '90+') b4C += c;
    }
    const totC = curC + b1C + b2C + b3C + b4C;

    return {
      clientName: client,
      current: fromCents(curC),
      d1to30: fromCents(b1C),
      d31to60: fromCents(b2C),
      d61to90: fromCents(b3C),
      d90Plus: fromCents(b4C),
      totalDue: fromCents(totC),
      invoiceCount: clientInvs.length,
      invoices: clientInvs
    };
  }).filter(c => c.totalDue > 0 || (clientFilter !== 'ALL'));

  return {
    items: computedItems,
    summary: {
      totalOutstanding: totalArOutstanding,
      current: currentTotal,
      d1to30: d1to30Total,
      d31to60: d31to60Total,
      d61to90: d61to90Total,
      d90Plus: d90PlusTotal,
      overdueTotal,
      overdueCount
    },
    byClient,
    clientsList
  };
}

export function isSupplierInvoiceVoid(invoice) {
  if (!invoice) return false;
  return invoice.status === 'Void' || Boolean(invoice.isVoid);
}

export function calcSupplierInvoiceState(invoice, paymentsMade = []) {
  if (!invoice) {
    return {
      amountUsd: 0,
      paidUsd: 0,
      balanceUsd: 0,
      status: 'Unpaid',
      isVoid: false,
      isOverdue: false
    };
  }

  const isVoid = isSupplierInvoiceVoid(invoice);
  const amountUsd = Number(invoice.amountUsd ?? (invoice.currency === 'USD' ? invoice.amountNative : (invoice.amountNative / (invoice.exchangeRate || 1.0)))) || 0;

  // Calculate matching payments if provided
  let paidUsd = Number(invoice.paidUsd || 0);
  if (paymentsMade && paymentsMade.length > 0) {
    const directPmts = paymentsMade.filter(p =>
      !p.isVoid && p.status !== 'Void' &&
      ((p.supplierInvoiceId && p.supplierInvoiceId === invoice.id) ||
       (p.supplierInvoiceNumber && p.supplierInvoiceNumber === invoice.invoiceNumber))
    );
    if (directPmts.length > 0) {
      paidUsd = directPmts.reduce((sum, p) => sum + (Number(p.amountUsd) || 0), 0);
    }
  }

  const balanceUsd = isVoid ? 0 : Math.max(0, amountUsd - paidUsd);
  const dueDateStr = invoice.dueDate || invoice.issueDate;
  const isOverdue = !isVoid && balanceUsd > 0.01 && dueDateStr && new Date(dueDateStr) < new Date();

  let effectiveStatus = invoice.status || 'Unpaid';
  if (isVoid) {
    effectiveStatus = 'Void';
  } else if (balanceUsd <= 0.01 && amountUsd > 0) {
    effectiveStatus = 'Paid';
  } else if (paidUsd > 0.01) {
    effectiveStatus = 'Partially Paid';
  } else if (isOverdue) {
    effectiveStatus = 'Overdue';
  }

  return {
    amountUsd,
    paidUsd,
    balanceUsd,
    status: effectiveStatus,
    isVoid,
    isOverdue
  };
}

/**
 * Computes AP Ageing from supplier invoices / bills (or falls back to supplier purchase orders).
 * Buckets: 'current', '1-30', '31-60', '61-90', '90+'
 * @param {Array} supplierPosOrInvoices
 * @param {Object} options
 * @param {Array} [options.supplierInvoices] - Actual vendor bills if available
 * @param {string|Date} [options.asOfDate] - Cut-off date (defaults to today)
 * @param {string} [options.supplierFilter] - 'ALL' or specific vendor name
 * @returns {Object} { items, summary, bySupplier, suppliersList }
 */
export function calculateApAgeing(supplierPosOrInvoices = [], options = {}) {
  const asOf = options.asOfDate ? new Date(options.asOfDate) : new Date();
  const asOfDay = new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate());
  const supplierFilter = (options.supplierFilter || 'ALL').trim();
  const currencyFilter = options.currency || 'ALL';
  const projectFilter = options.project || 'ALL';
  const paymentsMade = options.paymentsMade || [];
  const exchangeRates = options.exchangeRates || {};

  // Use explicit supplierInvoices if provided, else check if first parameter is invoices
  const sourceInvoices = options.supplierInvoices || (
    supplierPosOrInvoices.length > 0 && supplierPosOrInvoices[0]?.invoiceNumber ? supplierPosOrInvoices : null
  );

  if (sourceInvoices && sourceInvoices.length > 0) {
    // Exclude voided and rejected bills
    const activeInvoices = sourceInvoices.filter(inv => {
      if (isSupplierInvoiceVoid(inv)) return false;
      if (inv.status === 'Rejected' || inv.matchStatus === 'Rejected') return false;
      if (inv.status === 'Draft') return false;
      return true;
    });

    const computedItems = [];
    let totalApOutstandingCents = 0;
    let currentTotalCents = 0;
    let d1to30TotalCents = 0;
    let d31to60TotalCents = 0;
    let d61to90TotalCents = 0;
    let d90PlusTotalCents = 0;
    let overdueTotalCents = 0;
    let overdueCount = 0;

    for (const inv of activeInvoices) {
      if (supplierFilter && supplierFilter !== 'ALL') {
        if ((inv.supplierName || '').trim().toLowerCase() !== supplierFilter.toLowerCase()) continue;
      }
      if (currencyFilter && currencyFilter !== 'ALL') {
        if (inv.currency !== currencyFilter) continue;
      }

      // Compute actual balance based on payments if provided
      const invState = calcSupplierInvoiceState(inv, paymentsMade);
      const isPaid = invState.status === 'Paid' || invState.balanceUsd <= 0.01;
      const amountDue = isPaid ? 0 : invState.balanceUsd;
      const amountDueCents = toCents(amountDue);

      const dueDateStr = inv.dueDate || inv.issueDate || inv.date;
      const dueDate = dueDateStr ? new Date(dueDateStr) : asOf;
      const dueDay = new Date(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate());
      const diffTime = asOfDay.getTime() - dueDay.getTime();
      const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
      const daysOverdue = isPaid ? 0 : diffDays;

      let bucket = 'current';
      if (!isPaid && amountDueCents > 0) {
        if (daysOverdue > 90) bucket = '90+';
        else if (daysOverdue > 60) bucket = '61-90';
        else if (daysOverdue > 30) bucket = '31-60';
        else if (daysOverdue > 0) bucket = '1-30';
        else bucket = 'current';
      }

      if (amountDueCents > 0) {
        totalApOutstandingCents += amountDueCents;
        if (bucket === 'current') currentTotalCents += amountDueCents;
        else if (bucket === '1-30') {
          d1to30TotalCents += amountDueCents;
          overdueTotalCents += amountDueCents;
          overdueCount++;
        } else if (bucket === '31-60') {
          d31to60TotalCents += amountDueCents;
          overdueTotalCents += amountDueCents;
          overdueCount++;
        } else if (bucket === '61-90') {
          d61to90TotalCents += amountDueCents;
          overdueTotalCents += amountDueCents;
          overdueCount++;
        } else if (bucket === '90+') {
          d90PlusTotalCents += amountDueCents;
          overdueTotalCents += amountDueCents;
          overdueCount++;
        }
      }

      computedItems.push({
        ...inv,
        supplierInvoiceNumber: inv.invoiceNumber,
        supplierReference: inv.supplierReference || '',
        supplierPoNumber: inv.supplierPoNumber || '',
        originalAmount: inv.amountUsd || inv.amountNative,
        amountPaid: invState.paidUsd,
        outstandingAmount: amountDue,
        amountDue,
        dueDate: dueDateStr,
        daysOverdue: Math.max(0, daysOverdue),
        bucket,
        isOverdue: daysOverdue > 0 && amountDue > 0
      });
    }

    const suppliersList = Array.from(new Set(activeInvoices.map(s => s.supplierName).filter(Boolean))).sort();
    const bySupplier = (supplierFilter && supplierFilter !== 'ALL' ? [supplierFilter] : suppliersList).map(supplier => {
      const supItems = computedItems.filter(s => (s.supplierName || '').trim().toLowerCase() === supplier.trim().toLowerCase());
      let curC = 0, b1C = 0, b2C = 0, b3C = 0, b4C = 0;

      for (const item of supItems) {
        const amtC = toCents(item.amountDue);
        if (item.bucket === 'current') curC += amtC;
        else if (item.bucket === '1-30') b1C += amtC;
        else if (item.bucket === '31-60') b2C += amtC;
        else if (item.bucket === '61-90') b3C += amtC;
        else if (item.bucket === '90+') b4C += amtC;
      }
      const totC = curC + b1C + b2C + b3C + b4C;

      return {
        supplierName: supplier,
        current: fromCents(curC),
        d1to30: fromCents(b1C),
        d31to60: fromCents(b2C),
        d61to90: fromCents(b3C),
        d90Plus: fromCents(b4C),
        totalDue: fromCents(totC),
        billCount: supItems.filter(i => i.amountDue > 0).length,
        bills: supItems
      };
    }).filter(s => s.totalDue > 0 || (supplierFilter !== 'ALL'));

    return {
      items: computedItems,
      summary: {
        totalOutstanding: fromCents(totalApOutstandingCents),
        current: fromCents(currentTotalCents),
        d1to30: fromCents(d1to30TotalCents),
        d31to60: fromCents(d31to60TotalCents),
        d61to90: fromCents(d61to90TotalCents),
        d90Plus: fromCents(d90PlusTotalCents),
        overdueTotal: fromCents(overdueTotalCents),
        overdueCount
      },
      bySupplier,
      suppliersList
    };
  }

  // Fallback to supplier PO commitments if bills are not supplied
  const activeSupplierPos = (supplierPosOrInvoices || []).filter(spo => !isSupplierPoVoid(spo));

  const items = activeSupplierPos
    .filter(spo => {
      if (supplierFilter && supplierFilter !== 'ALL') {
        return (spo.supplierName || '').toLowerCase() === supplierFilter.toLowerCase();
      }
      return true;
    })
    .map(spo => {
      const isSettled = spo.paymentStatus === 'Paid' || spo.status === 'Fulfilled';
      const amountDue = isSettled ? 0 : Number(spo.remainingUsd ?? spo.remainingNative ?? spo.totalValueUsd ?? spo.committedUsd ?? 0);
      const dueDateStr = spo.paymentTermsDueDate || spo.dueDate || spo.issueDate || spo.date;
      const dueDate = dueDateStr ? new Date(dueDateStr) : asOf;

      const dueDay = new Date(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate());
      const diffTime = asOfDay.getTime() - dueDay.getTime();
      const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
      const daysOverdue = isSettled ? 0 : Math.max(0, diffDays);

      let bucket = 'current';
      if (!isSettled && amountDue > 0) {
        if (daysOverdue > 90) bucket = '90+';
        else if (daysOverdue > 60) bucket = '61-90';
        else if (daysOverdue > 30) bucket = '31-60';
        else if (daysOverdue > 0) bucket = '1-30';
        else bucket = 'current';
      }

      return {
        ...spo,
        amountDue,
        dueDate: dueDateStr,
        daysOverdue,
        bucket,
        isOverdue: daysOverdue > 0 && amountDue > 0
      };
    });

  const totalApOutstanding = roundMoney(items.reduce((acc, s) => acc + s.amountDue, 0));
  const currentTotal = roundMoney(items.filter(s => s.bucket === 'current' && s.amountDue > 0).reduce((acc, s) => acc + s.amountDue, 0));
  const d1to30Total = roundMoney(items.filter(s => s.bucket === '1-30').reduce((acc, s) => acc + s.amountDue, 0));
  const d31to60Total = roundMoney(items.filter(s => s.bucket === '31-60').reduce((acc, s) => acc + s.amountDue, 0));
  const d61to90Total = roundMoney(items.filter(s => s.bucket === '61-90').reduce((acc, s) => acc + s.amountDue, 0));
  const d90PlusTotal = roundMoney(items.filter(s => s.bucket === '90+').reduce((acc, s) => acc + s.amountDue, 0));

  const suppliersList = Array.from(new Set(activeSupplierPos.map(s => s.supplierName).filter(Boolean))).sort();
  const bySupplier = (supplierFilter && supplierFilter !== 'ALL' ? [supplierFilter] : suppliersList).map(supplier => {
    const supItems = items.filter(s => (s.supplierName || '').toLowerCase() === supplier.toLowerCase());
    const cur = roundMoney(supItems.filter(s => s.bucket === 'current').reduce((a, b) => a + b.amountDue, 0));
    const b1 = roundMoney(supItems.filter(s => s.bucket === '1-30').reduce((a, b) => a + b.amountDue, 0));
    const b2 = roundMoney(supItems.filter(s => s.bucket === '31-60').reduce((a, b) => a + b.amountDue, 0));
    const b3 = roundMoney(supItems.filter(s => s.bucket === '61-90').reduce((a, b) => a + b.amountDue, 0));
    const b4 = roundMoney(supItems.filter(s => s.bucket === '90+').reduce((a, b) => a + b.amountDue, 0));
    const total = roundMoney(cur + b1 + b2 + b3 + b4);

    return {
      supplierName: supplier,
      current: cur,
      d1to30: b1,
      d31to60: b2,
      d61to90: b3,
      d90Plus: b4,
      totalDue: total,
      billCount: supItems.length,
      bills: supItems
    };
  }).filter(s => s.totalDue > 0 || (supplierFilter !== 'ALL'));

  return {
    items,
    summary: {
      totalOutstanding: totalApOutstanding,
      current: currentTotal,
      d1to30: d1to30Total,
      d31to60: d31to60Total,
      d61to90: d61to90Total,
      d90Plus: d90PlusTotal
    },
    bySupplier,
    suppliersList
  };
}

/**
 * Calculate KPI summary metrics for Client Receipts (Zoho Books pattern)
 */
export function calcReceiptsMetrics(receipts = [], refDate = new Date(), exchangeRates = {}) {
  const targetDate = refDate instanceof Date ? refDate : new Date(refDate);
  const targetYear = targetDate.getFullYear();
  const targetMonth = targetDate.getMonth();
  const targetDateStr = getLocalDateString(targetDate);

  let totalReceivedThisMonthCents = 0;
  let totalReceivedTodayCents = 0;
  let unallocatedTotalCents = 0;
  let unallocatedCount = 0;
  let partialReceiptsCount = 0;
  let partialUnallocatedCents = 0;
  let activeTransactionsCount = 0;

  for (const rcpt of receipts || []) {
    if (rcpt.isVoid || rcpt.status === 'Void') continue;
    activeTransactionsCount++;

    const amtUsd = rcpt.amountUsd !== undefined && rcpt.amountUsd !== null && Number(rcpt.amountUsd) > 0
      ? Number(rcpt.amountUsd)
      : convertToUsd(rcpt.amountNative, rcpt.currency || 'USD', exchangeRates);

    const unallocUsd = rcpt.unallocatedAmountUsd !== undefined && rcpt.unallocatedAmountUsd !== null
      ? Number(rcpt.unallocatedAmountUsd)
      : Math.max(0, amtUsd - (Number(rcpt.allocatedAmountUsd) || 0));

    // Check date for month and today
    if (rcpt.date) {
      const d = new Date(rcpt.date);
      if (!isNaN(d.getTime())) {
        if (d.getFullYear() === targetYear && d.getMonth() === targetMonth) {
          totalReceivedThisMonthCents += toCents(amtUsd);
        }
        const dStr = getLocalDateString(d);
        if (dStr === targetDateStr) {
          totalReceivedTodayCents += toCents(amtUsd);
        }
      }
    }

    if (unallocUsd > 0.01) {
      unallocatedTotalCents += toCents(unallocUsd);
      unallocatedCount++;
    }

    if (rcpt.status === 'Partially Allocated' || (unallocUsd > 0.01 && (Number(rcpt.allocatedAmountUsd) > 0.01 || Number(rcpt.allocatedAmountNative) > 0.01))) {
      partialReceiptsCount++;
      partialUnallocatedCents += toCents(unallocUsd);
    }
  }

  return {
    totalReceivedThisMonth: fromCents(totalReceivedThisMonthCents),
    totalReceivedToday: fromCents(totalReceivedTodayCents),
    unallocatedAmount: fromCents(unallocatedTotalCents),
    unallocatedCount,
    partialReceiptsCount,
    partialUnallocatedAmount: fromCents(partialUnallocatedCents),
    totalTransactionsCount: activeTransactionsCount
  };
}

/**
 * Validate receipt allocation constraints
 */
export function validateReceiptAllocation({ receiptAmount, currency = 'USD', allocations = [], invoices = [], exchangeRates = {} }) {
  const errors = [];
  const rcptAmt = Number(receiptAmount) || 0;
  if (rcptAmt <= 0) {
    errors.push('Receipt amount must be greater than zero.');
  }

  let totalAllocatedNative = 0;
  for (const alloc of allocations) {
    const invNum = alloc.invoiceNumber;
    const allocAmt = Number(alloc.allocatedAmountNative || alloc.amountNative) || 0;
    if (allocAmt <= 0) continue;
    totalAllocatedNative += allocAmt;

    // Check invoice remaining balance
    const inv = invoices.find(i => i.invoiceNumber === invNum);
    if (inv) {
      const invBalNative = Number(inv.balanceNative !== undefined ? inv.balanceNative : (inv.calculatedBalanceUsd || inv.balanceUsd || 0));
      if (allocAmt > invBalNative + 0.05) {
        errors.push(`Allocation for invoice ${invNum} (${allocAmt}) exceeds outstanding balance (${invBalNative}).`);
      }
    }
  }

  if (totalAllocatedNative > rcptAmt + 0.05) {
    errors.push(`Total allocated (${totalAllocatedNative}) exceeds receipt amount (${rcptAmt}).`);
  }

  return {
    valid: errors.length === 0,
    errors,
    totalAllocatedNative: roundMoney(totalAllocatedNative),
    unallocatedNative: Math.max(0, roundMoney(rcptAmt - totalAllocatedNative))
  };
}

/**
 * -------------------------------------------------------------
 * 13. Client Statement of Account Ledger & Balance Engine
 * -------------------------------------------------------------
 * 
 * Computes:
 * - Opening balance as of startDate (all prior non-void debits minus credits)
 * - Period activity (Invoices, Receipts, Credit Notes, Adjustments, Refunds)
 * - Chronological ledger with strict integer-cents running balance
 * - Summary: openingBalance, totalInvoiced, totalReceived, totalCreditsAdjustments, closingBalance
 * 
 * Reconciles strictly: closingBalance === openingBalance + debits - credits
 */
export function calculateClientStatement({
  clientName = 'ALL',
  startDate = '',
  endDate = '',
  currency = 'USD',
  statementType = 'ALL', // 'ALL' | 'OUTSTANDING' | 'SETTLED'
  invoices = [],
  paymentsReceived = [],
  adjustments = [], // cash transactions or credit notes if present
  exchangeRates = {}
}) {
  const normClient = (clientName || '').trim().toLowerCase();
  const filterByClient = normClient && normClient !== 'all';

  const startIso = startDate ? `${startDate.slice(0, 10)}T00:00:00.000Z` : '';
  const endIso = endDate ? `${endDate.slice(0, 10)}T23:59:59.999Z` : '';

  // 1. Gather all raw candidate transactions from non-void invoices
  const rawTxns = [];

  for (const inv of (invoices || [])) {
    if (inv.isVoid || inv.status === 'Void') continue;
    if (filterByClient && (inv.clientName || '').trim().toLowerCase() !== normClient) continue;

    const rawDate = inv.issueDate || inv.date || '2024-01-01';
    const invCurrency = inv.currency || 'USD';
    // Convert to target currency if needed
    let debitAmount = 0;
    if (currency === invCurrency) {
      debitAmount = Number(inv.amountNative !== undefined ? inv.amountNative : (inv.amountUsd || 0));
    } else if (currency === 'USD') {
      debitAmount = Number(inv.amountUsd !== undefined ? inv.amountUsd : convertToUsd(inv.amountNative, invCurrency, exchangeRates));
    } else {
      const amtUsd = Number(inv.amountUsd !== undefined ? inv.amountUsd : convertToUsd(inv.amountNative, invCurrency, exchangeRates));
      debitAmount = convertFromUsd(amtUsd, currency, exchangeRates);
    }
    debitAmount = roundMoney(debitAmount);

    rawTxns.push({
      id: `INV-${inv.id || inv.invoiceNumber}`,
      rawDate: rawDate.slice(0, 10),
      timestamp: new Date(rawDate).getTime() || 0,
      type: 'Invoice',
      typeLabel: 'Sales Invoice',
      ref: inv.invoiceNumber || '',
      invoiceNumber: inv.invoiceNumber || '',
      clientName: inv.clientName || '',
      description: inv.milestone || `Billing for PO ${inv.linkedPo || inv.linkedPoNumber || 'Unlinked'}`,
      debit: debitAmount,
      credit: 0,
      currency,
      status: inv.status || 'Pending',
      rawRecord: inv
    });
  }

  // 2. Gather raw candidate transactions from non-void receipts
  for (const pmt of (paymentsReceived || [])) {
    if (pmt.isVoid || pmt.status === 'Void') continue;
    if (filterByClient && (pmt.clientName || '').trim().toLowerCase() !== normClient) continue;

    const rawDate = pmt.date || '2024-01-01';
    const pmtCurrency = pmt.currency || 'USD';
    let creditAmount = 0;
    if (currency === pmtCurrency) {
      creditAmount = Number(pmt.amountNative !== undefined ? pmt.amountNative : (pmt.amountUsd || 0));
    } else if (currency === 'USD') {
      creditAmount = Number(pmt.amountUsd !== undefined ? pmt.amountUsd : convertToUsd(pmt.amountNative, pmtCurrency, exchangeRates));
    } else {
      const amtUsd = Number(pmt.amountUsd !== undefined ? pmt.amountUsd : convertToUsd(pmt.amountNative, pmtCurrency, exchangeRates));
      creditAmount = convertFromUsd(amtUsd, currency, exchangeRates);
    }
    creditAmount = roundMoney(creditAmount);

    const linkedInvs = Array.isArray(pmt.allocations) && pmt.allocations.length > 0
      ? pmt.allocations.map(a => a.invoiceNumber).filter(Boolean).join(', ')
      : (pmt.invoiceNumber || '');

    rawTxns.push({
      id: `PMT-${pmt.id || pmt.receiptNumber || pmt.reference}`,
      rawDate: rawDate.slice(0, 10),
      timestamp: new Date(rawDate).getTime() || 0,
      type: 'Receipt',
      typeLabel: 'Customer Payment',
      ref: pmt.receiptNumber || pmt.reference || pmt.id || '',
      invoiceNumber: linkedInvs,
      clientName: pmt.clientName || '',
      description: pmt.notes || (linkedInvs ? `Settlement for Invoice ${linkedInvs}` : `Direct account remittance (${pmt.mode || 'Bank Transfer'})`),
      debit: 0,
      credit: creditAmount,
      currency,
      status: pmt.status || 'Settled',
      rawRecord: pmt
    });
  }

  // 3. Gather optional adjustments / credit notes / refunds (from cash transactions or explicit adjustments array)
  for (const adj of (adjustments || [])) {
    if (adj.isVoid || adj.status === 'Void') continue;
    const counterparty = adj.counterparty || adj.clientName || '';
    if (filterByClient && counterparty.trim().toLowerCase() !== normClient) continue;

    const rawDate = adj.date || '2024-01-01';
    const adjCurrency = adj.currency || 'USD';
    let amt = 0;
    if (currency === adjCurrency) {
      amt = Number(adj.amountNative !== undefined ? adj.amountNative : (adj.amountUsd || 0));
    } else if (currency === 'USD') {
      amt = Number(adj.amountUsd !== undefined ? adj.amountUsd : convertToUsd(adj.amountNative, adjCurrency, exchangeRates));
    } else {
      const amtUsd = Number(adj.amountUsd !== undefined ? adj.amountUsd : convertToUsd(adj.amountNative, adjCurrency, exchangeRates));
      amt = convertFromUsd(amtUsd, currency, exchangeRates);
    }
    amt = roundMoney(amt);

    const isCreditNote = adj.type === 'Credit Note' || adj.category === 'Credit Note';
    const isRefund = adj.type === 'Refund' || adj.category === 'Refund' || adj.type === 'Outflow';
    const isDebitAdj = adj.type === 'Debit Adjustment' || adj.category === 'Debit Adjustment';

    let debit = 0;
    let credit = 0;
    let typeName = 'Adjustment';

    if (isCreditNote) {
      credit = amt;
      typeName = 'Credit Note';
    } else if (isRefund) {
      debit = amt; // refund increases client receivable balance
      typeName = 'Refund';
    } else if (isDebitAdj) {
      debit = amt;
      typeName = 'Debit Adjustment';
    } else if (adj.type === 'Inflow') {
      credit = amt;
      typeName = 'Receipt';
    } else {
      credit = amt;
      typeName = 'Adjustment';
    }

    rawTxns.push({
      id: `ADJ-${adj.id || adj.voucherNo}`,
      rawDate: rawDate.slice(0, 10),
      timestamp: new Date(rawDate).getTime() || 0,
      type: typeName,
      typeLabel: typeName,
      ref: adj.voucherNo || adj.reference || adj.id || '',
      invoiceNumber: adj.linkedInvoice || '',
      clientName: counterparty,
      description: adj.description || `${typeName} - ${adj.category || ''}`,
      debit,
      credit,
      currency,
      status: adj.status || 'Settled',
      rawRecord: adj
    });
  }

  // Sort ALL transactions chronologically ascending (oldest to newest)
  rawTxns.sort((a, b) => {
    if (a.rawDate !== b.rawDate) {
      return a.rawDate.localeCompare(b.rawDate);
    }
    // Invoices should precede payments on same date
    if (a.type === 'Invoice' && b.type !== 'Invoice') return -1;
    if (a.type !== 'Invoice' && b.type === 'Invoice') return 1;
    return a.id.localeCompare(b.id);
  });

  // 4. Calculate Opening Balance (all transactions strictly before startDate)
  let openingBalanceCents = 0;
  const periodTxns = [];

  const startDateStr = startDate ? startDate.slice(0, 10) : '';
  const endDateStr = endDate ? endDate.slice(0, 10) : '';

  for (const txn of rawTxns) {
    if (startDateStr && txn.rawDate < startDateStr) {
      openingBalanceCents += toCents(txn.debit) - toCents(txn.credit);
    } else if (endDateStr && txn.rawDate > endDateStr) {
      // Transaction is after period window, ignore for this statement
      continue;
    } else {
      periodTxns.push(txn);
    }
  }

  const openingBalance = fromCents(openingBalanceCents);

  // 5. Build Period Activity with Running Balance
  let runningBalanceCents = openingBalanceCents;
  let totalInvoicedCents = 0;
  let totalReceivedCents = 0;
  let totalCreditsAdjustmentsCents = 0;
  let totalDebitsCents = 0;

  const ledger = [];

  // If there's an opening balance and a startDate is specified, show Opening Balance as row 0
  if (startDateStr) {
    ledger.push({
      id: 'OPENING-BAL',
      rawDate: startDateStr,
      date: startDateStr,
      type: 'Opening Balance',
      typeLabel: 'Opening Balance',
      ref: 'OPENING',
      invoiceNumber: '—',
      clientName: filterByClient ? clientName : 'Consolidated Ledger',
      description: `Opening balance brought forward as of ${startDateStr}`,
      debit: openingBalance >= 0 ? openingBalance : 0,
      credit: openingBalance < 0 ? Math.abs(openingBalance) : 0,
      runningBalance: openingBalance,
      status: 'Settled',
      isOpeningBalanceRow: true
    });
  }

  for (const txn of periodTxns) {
    const debCents = toCents(txn.debit);
    const credCents = toCents(txn.credit);

    runningBalanceCents += debCents - credCents;
    totalDebitsCents += debCents;

    if (txn.type === 'Invoice') {
      totalInvoicedCents += debCents;
    } else if (txn.type === 'Receipt') {
      totalReceivedCents += credCents;
    } else if (txn.type === 'Credit Note' || txn.type === 'Adjustment') {
      totalCreditsAdjustmentsCents += credCents;
    } else {
      // Refunds or Debit Adjustments
      if (credCents > 0) totalCreditsAdjustmentsCents += credCents;
    }

    ledger.push({
      ...txn,
      date: txn.rawDate,
      runningBalance: fromCents(runningBalanceCents)
    });
  }

  const closingBalance = fromCents(runningBalanceCents);
  const totalInvoiced = fromCents(totalInvoicedCents);
  const totalReceived = fromCents(totalReceivedCents);
  const totalCreditsAdjustments = fromCents(totalCreditsAdjustmentsCents);

  // Apply statementType filter to displayed rows if requested ('OUTSTANDING' or 'SETTLED')
  let displayLedger = ledger;
  if (statementType === 'OUTSTANDING') {
    displayLedger = ledger.filter(row => row.isOpeningBalanceRow || row.runningBalance > 0 || row.debit > 0);
  } else if (statementType === 'SETTLED') {
    displayLedger = ledger.filter(row => row.status === 'Paid' || row.status === 'Settled' || row.credit > 0);
  }

  return {
    clientName: filterByClient ? clientName : 'All Clients (Consolidated)',
    startDate: startDateStr || (rawTxns[0]?.rawDate || ''),
    endDate: endDateStr || (rawTxns[rawTxns.length - 1]?.rawDate || getLocalDateString()),
    currency,
    statementType,
    summary: {
      openingBalance,
      totalInvoiced,
      totalReceived,
      totalCreditsAdjustments,
      totalDebits: fromCents(totalDebitsCents),
      closingBalance,
      netChange: fromCents(runningBalanceCents - openingBalanceCents)
    },
    ledger,
    displayLedger,
    totalCount: ledger.length
  };
}

/**
 * calculateSupplierStatement
 * 
 * Computes a formal Statement of Account (SOA) for accounts payable (Suppliers/Vendors).
 * Reference: Zoho Books Vendor Statement of Account.
 * 
 * Accounting logic:
 * Opening Balance + Supplier Bill Debits - Payment Credits - Credit Adjustments = Closing Balance.
 * 
 * Reconciles with:
 * - Actual approved supplier invoices / bills (`supplier_invoices`)
 * - Supplier payment disbursements (`payments_made`)
 * - Debit/Credit notes and cashbook adjustments
 * - Does NOT substitute PO commitment values for bill liabilities.
 * 
 * @param {Object} options
 * @param {Array} options.supplierInvoices - Supplier bills from DB
 * @param {Array} options.paymentsMade - Payments disbursed to suppliers
 * @param {Array} options.adjustments - Cashbook adjustments / vendor credit notes / refunds
 * @param {string} options.supplierName - Name of supplier or 'ALL'
 * @param {string} options.startDate - Start of statement period (YYYY-MM-DD)
 * @param {string} options.endDate - End of statement period (YYYY-MM-DD)
 * @param {string} options.currency - Target currency (USD, INR, AED, SAR)
 * @param {string} options.statementType - 'ALL' | 'OUTSTANDING' | 'SETTLED'
 * @param {Object} options.exchangeRates - Forex rates map
 * @returns {Object} Statement Report
 */
export function calculateSupplierStatement({
  supplierInvoices = [],
  paymentsMade = [],
  adjustments = [],
  supplierName = '',
  startDate = '',
  endDate = '',
  currency = 'USD',
  statementType = 'ALL',
  exchangeRates = {}
} = {}) {
  const normSupplier = (supplierName || '').trim().toLowerCase();
  const filterBySupplier = Boolean(normSupplier && normSupplier !== 'all');

  const rawTxns = [];

  // 1. Gather raw transactions from non-void, non-draft, non-rejected supplier bills
  for (const bill of (supplierInvoices || [])) {
    if (isSupplierInvoiceVoid(bill)) continue;
    if (bill.status === 'Draft' || bill.status === 'Rejected') continue;
    if (filterBySupplier && (bill.supplierName || '').trim().toLowerCase() !== normSupplier) continue;

    const rawDate = bill.issueDate || bill.date || '2024-01-01';
    const billCurrency = bill.currency || 'USD';
    let debitAmount = 0;
    if (currency === billCurrency) {
      debitAmount = Number(bill.amountNative !== undefined ? bill.amountNative : (bill.amountUsd || 0));
    } else if (currency === 'USD') {
      debitAmount = Number(bill.amountUsd !== undefined ? bill.amountUsd : convertToUsd(bill.amountNative, billCurrency, exchangeRates));
    } else {
      const amtUsd = Number(bill.amountUsd !== undefined ? bill.amountUsd : convertToUsd(bill.amountNative, billCurrency, exchangeRates));
      debitAmount = convertFromUsd(amtUsd, currency, exchangeRates);
    }
    debitAmount = roundMoney(debitAmount);

    const desc = bill.notes || bill.milestoneOrItem || bill.scope || (bill.supplierPoNumber ? `Vendor Bill for PO ${bill.supplierPoNumber}` : 'Vendor Bill');

    rawTxns.push({
      id: `BILL-${bill.id || bill.invoiceNumber}`,
      rawDate: rawDate.slice(0, 10),
      timestamp: new Date(rawDate).getTime() || 0,
      type: 'Supplier Invoice',
      typeLabel: 'Vendor Bill',
      ref: bill.invoiceNumber || bill.supplierReference || '',
      billNumber: bill.invoiceNumber || '',
      supplierReference: bill.supplierReference || '',
      supplierName: bill.supplierName || '',
      description: desc,
      debit: debitAmount,
      credit: 0,
      currency,
      status: bill.status || 'Approved',
      rawRecord: bill
    });
  }

  // 2. Gather raw candidate transactions from non-void payments made
  for (const pmt of (paymentsMade || [])) {
    if (pmt.isVoid || pmt.status === 'Void' || pmt.approvalStatus === 'Rejected') continue;
    if (filterBySupplier && (pmt.supplierName || '').trim().toLowerCase() !== normSupplier) continue;

    const rawDate = pmt.date || pmt.scheduledDate || '2024-01-01';
    const pmtCurrency = pmt.currency || 'USD';
    let creditAmount = 0;
    if (currency === pmtCurrency) {
      creditAmount = Number(pmt.amountNative !== undefined ? pmt.amountNative : (pmt.amountUsd || 0));
    } else if (currency === 'USD') {
      creditAmount = Number(pmt.amountUsd !== undefined ? pmt.amountUsd : convertToUsd(pmt.amountNative, pmtCurrency, exchangeRates));
    } else {
      const amtUsd = Number(pmt.amountUsd !== undefined ? pmt.amountUsd : convertToUsd(pmt.amountNative, pmtCurrency, exchangeRates));
      creditAmount = convertFromUsd(amtUsd, currency, exchangeRates);
    }
    creditAmount = roundMoney(creditAmount);

    const linkedBills = Array.isArray(pmt.allocations) && pmt.allocations.length > 0
      ? pmt.allocations.map(a => a.invoiceNumber || a.billNumber).filter(Boolean).join(', ')
      : (pmt.supplierInvoiceNumber || pmt.supplierPoNumber || '');

    rawTxns.push({
      id: `PMT-${pmt.id || pmt.reference}`,
      rawDate: rawDate.slice(0, 10),
      timestamp: new Date(rawDate).getTime() || 0,
      type: 'Payment',
      typeLabel: 'Disbursement',
      ref: pmt.reference || pmt.id || '',
      billNumber: linkedBills,
      supplierReference: pmt.reference || '',
      supplierName: pmt.supplierName || '',
      description: pmt.notes || (linkedBills ? `Disbursement for Bill ${linkedBills}` : `Supplier Payment (${pmt.mode || 'Bank Transfer'})`),
      debit: 0,
      credit: creditAmount,
      currency,
      status: pmt.status || 'Paid',
      rawRecord: pmt
    });
  }

  // 3. Gather optional adjustments / vendor credit notes / refunds from adjustments
  for (const adj of (adjustments || [])) {
    if (adj.isVoid || adj.status === 'Void') continue;
    const counterparty = adj.counterparty || adj.supplierName || '';
    if (filterBySupplier && counterparty.trim().toLowerCase() !== normSupplier) continue;

    const rawDate = adj.date || '2024-01-01';
    const adjCurrency = adj.currency || 'USD';
    let amt = 0;
    if (currency === adjCurrency) {
      amt = Number(adj.amountNative !== undefined ? adj.amountNative : (adj.amountUsd || 0));
    } else if (currency === 'USD') {
      amt = Number(adj.amountUsd !== undefined ? adj.amountUsd : convertToUsd(adj.amountNative, adjCurrency, exchangeRates));
    } else {
      const amtUsd = Number(adj.amountUsd !== undefined ? adj.amountUsd : convertToUsd(adj.amountNative, adjCurrency, exchangeRates));
      amt = convertFromUsd(amtUsd, currency, exchangeRates);
    }
    amt = roundMoney(amt);

    const isCreditNote = adj.type === 'Credit Note' || adj.category === 'Credit Note';
    const isRefund = adj.type === 'Refund' || adj.category === 'Refund' || adj.type === 'Inflow';
    const isDebitAdj = adj.type === 'Debit Adjustment' || adj.category === 'Debit Adjustment';

    let debit = 0;
    let credit = 0;
    let typeName = 'Adjustment';

    if (isCreditNote) {
      credit = amt; // Credit note reduces our payable liability to supplier
      typeName = 'Credit Note';
    } else if (isDebitAdj) {
      debit = amt; // Debit adjustment increases liability to supplier
      typeName = 'Debit Adjustment';
    } else if (isRefund) {
      debit = amt; // Supplier refunded cash, replenishing liability or reversing overpayment
      typeName = 'Refund';
    } else if (adj.type === 'Outflow') {
      credit = amt;
      typeName = 'Payment';
    } else {
      credit = amt;
      typeName = 'Adjustment';
    }

    rawTxns.push({
      id: `ADJ-${adj.id || adj.voucherNo}`,
      rawDate: rawDate.slice(0, 10),
      timestamp: new Date(rawDate).getTime() || 0,
      type: typeName,
      typeLabel: typeName,
      ref: adj.voucherNo || adj.reference || adj.id || '',
      billNumber: adj.linkedInvoice || adj.linkedPo || '',
      supplierReference: adj.reference || '',
      supplierName: counterparty,
      description: adj.description || `${typeName} - ${adj.category || ''}`,
      debit,
      credit,
      currency,
      status: adj.status || 'Settled',
      rawRecord: adj
    });
  }

  // Sort ALL transactions chronologically ascending (oldest to newest)
  rawTxns.sort((a, b) => {
    if (a.rawDate !== b.rawDate) {
      return a.rawDate.localeCompare(b.rawDate);
    }
    // Supplier Invoices precede payments on the same date
    if (a.type === 'Supplier Invoice' && b.type !== 'Supplier Invoice') return -1;
    if (a.type !== 'Supplier Invoice' && b.type === 'Supplier Invoice') return 1;
    return a.id.localeCompare(b.id);
  });

  // 4. Calculate Opening Balance (all transactions strictly before startDate)
  let openingBalanceCents = 0;
  const periodTxns = [];

  const startDateStr = startDate ? startDate.slice(0, 10) : '';
  const endDateStr = endDate ? endDate.slice(0, 10) : '';

  for (const txn of rawTxns) {
    if (startDateStr && txn.rawDate < startDateStr) {
      openingBalanceCents += toCents(txn.debit) - toCents(txn.credit);
    } else if (endDateStr && txn.rawDate > endDateStr) {
      // Transaction is after period window, ignore for this statement
      continue;
    } else {
      periodTxns.push(txn);
    }
  }

  const openingBalance = fromCents(openingBalanceCents);

  // 5. Build Period Activity with Running Balance
  // Opening Balance + Supplier Bill Debits - Payment Credits - Credit Adjustments = Closing Balance
  let runningBalanceCents = openingBalanceCents;
  let totalBillsCents = 0;
  let totalPaymentsCents = 0;
  let totalCreditNotesCents = 0;
  let totalDebitAdjustmentsCents = 0;

  const ledger = [];

  // Show Opening Balance as row 0 if startDate is specified
  if (startDateStr) {
    ledger.push({
      id: 'OPENING-BAL',
      rawDate: startDateStr,
      date: startDateStr,
      type: 'Opening Balance',
      typeLabel: 'Opening Balance',
      ref: 'OPENING',
      billNumber: '—',
      supplierReference: '—',
      supplierName: filterBySupplier ? supplierName : 'Consolidated Supplier Ledger',
      description: `Opening liability balance brought forward as of ${startDateStr}`,
      debit: openingBalance >= 0 ? openingBalance : 0,
      credit: openingBalance < 0 ? Math.abs(openingBalance) : 0,
      runningBalance: openingBalance,
      status: 'Settled',
      isOpeningBalanceRow: true
    });
  }

  for (const txn of periodTxns) {
    const debCents = toCents(txn.debit);
    const credCents = toCents(txn.credit);

    runningBalanceCents += debCents - credCents;

    if (txn.type === 'Supplier Invoice') {
      totalBillsCents += debCents;
    } else if (txn.type === 'Payment') {
      totalPaymentsCents += credCents;
    } else if (txn.type === 'Credit Note') {
      totalCreditNotesCents += credCents;
    } else if (txn.type === 'Debit Adjustment') {
      totalDebitAdjustmentsCents += debCents;
    } else {
      if (credCents > 0) totalCreditNotesCents += credCents;
      if (debCents > 0) totalDebitAdjustmentsCents += debCents;
    }

    ledger.push({
      ...txn,
      date: txn.rawDate,
      runningBalance: fromCents(runningBalanceCents)
    });
  }

  const closingBalance = fromCents(runningBalanceCents);
  const totalBills = fromCents(totalBillsCents);
  const totalPayments = fromCents(totalPaymentsCents);
  const totalCreditNotes = fromCents(totalCreditNotesCents);
  const totalDebitAdjustments = fromCents(totalDebitAdjustmentsCents);

  // Apply statementType filter to displayed rows if requested ('OUTSTANDING' or 'SETTLED')
  let displayLedger = ledger;
  if (statementType === 'OUTSTANDING') {
    displayLedger = ledger.filter(row => row.isOpeningBalanceRow || row.runningBalance > 0 || row.debit > 0);
  } else if (statementType === 'SETTLED') {
    displayLedger = ledger.filter(row => row.status === 'Paid' || row.status === 'Settled' || row.credit > 0);
  }

  return {
    supplierName: filterBySupplier ? supplierName : 'All Suppliers (Consolidated)',
    startDate: startDateStr || (rawTxns[0]?.rawDate || ''),
    endDate: endDateStr || (rawTxns[rawTxns.length - 1]?.rawDate || getLocalDateString()),
    currency,
    statementType,
    summary: {
      openingBalance,
      totalBills,
      totalPayments,
      creditNotes: totalCreditNotes,
      debitAdjustments: totalDebitAdjustments,
      closingBalance,
      netChange: fromCents(runningBalanceCents - openingBalanceCents)
    },
    ledger,
    displayLedger,
    totalCount: ledger.length
  };
}




