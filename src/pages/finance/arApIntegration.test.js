import { describe, it, expect } from 'vitest';
import {
  calcInvoiceState,
  getInvoicePayments,
  calculateArAgeing,
  calculateClientStatement,
  calcSupplierInvoiceState,
  calculateApAgeing,
  calculateSupplierStatement,
  validateReceiptAllocation,
  validateSupplierPayment,
  toCents,
  fromCents,
  addMoney,
  subMoney
} from './financeCalcs';

describe('AR & AP Full Workflow Integration and Accounting Reconciliation Tests', () => {
  // ---------------------------------------------------------------------------
  // 1. AR COMPLETE WORKFLOW & RECONCILIATION
  // ---------------------------------------------------------------------------
  describe('Accounts Receivable (AR) Workflow & Reconciliation', () => {
    const exchangeRates = { USD: 1.0, INR: 83.2, AED: 3.67, SAR: 3.75 };

    const clientInvoices = [
      {
        id: 'INV-1',
        invoiceNumber: 'INV-2025-001',
        clientName: 'Global Corp',
        issueDate: '2025-01-10',
        dueDate: '2025-02-10',
        amountUsd: 10000,
        currency: 'USD',
        status: 'Sent'
      },
      {
        id: 'INV-2',
        invoiceNumber: 'INV-2025-002',
        clientName: 'Global Corp',
        issueDate: '2025-02-01',
        dueDate: '2025-03-01',
        amountUsd: 5000,
        currency: 'USD',
        status: 'Sent'
      },
      {
        id: 'INV-3',
        invoiceNumber: 'INV-2025-003',
        clientName: 'Global Corp',
        issueDate: '2025-03-15',
        dueDate: '2025-04-15',
        amountUsd: 7500,
        currency: 'USD',
        status: 'Sent'
      },
      {
        id: 'INV-VOID',
        invoiceNumber: 'INV-2025-VOID',
        clientName: 'Global Corp',
        issueDate: '2025-01-15',
        dueDate: '2025-02-15',
        amountUsd: 3000,
        currency: 'USD',
        status: 'Void',
        isVoid: true
      }
    ];

    it('handles single receipt allocated across multiple invoices with partial payments', () => {
      // Payment of $12,000 allocated:
      // $10,000 to INV-2025-001 (Fully Paid)
      // $2,000 to INV-2025-002 (Partially Paid: $5,000 - $2,000 = $3,000 remaining)
      const multiAllocReceipt = {
        id: 'RCPT-101',
        receiptNumber: 'REC-2025-001',
        reference: 'WIRE-9921',
        clientName: 'Global Corp',
        date: '2025-02-15',
        amountUsd: 12000,
        currency: 'USD',
        allocations: [
          { invoiceNumber: 'INV-2025-001', allocatedAmountUsd: 10000 },
          { invoiceNumber: 'INV-2025-002', allocatedAmountUsd: 2000 }
        ],
        status: 'Reconciled'
      };

      const payments = [multiAllocReceipt];

      // 1. Verify Invoice 1 state (using getInvoicePayments)
      const linked1 = getInvoicePayments(clientInvoices[0].invoiceNumber, payments);
      const state1 = calcInvoiceState(clientInvoices[0], linked1, { exchangeRates });
      expect(state1.totalUsd).toBe(10000);
      expect(state1.receivedUsd).toBe(10000);
      expect(state1.balanceUsd).toBe(0);
      expect(state1.status).toBe('Paid');

      // 2. Verify Invoice 2 state (partial payment)
      const linked2 = getInvoicePayments(clientInvoices[1].invoiceNumber, payments);
      const state2 = calcInvoiceState(clientInvoices[1], linked2, { exchangeRates });
      expect(state2.totalUsd).toBe(5000);
      expect(state2.receivedUsd).toBe(2000);
      expect(state2.balanceUsd).toBe(3000);
      expect(state2.status).toBe('Partially Paid');

      // 3. Verify Invoice 3 state (unpaid)
      const linked3 = getInvoicePayments(clientInvoices[2].invoiceNumber, payments);
      const state3 = calcInvoiceState(clientInvoices[2], linked3, { exchangeRates });
      expect(state3.totalUsd).toBe(7500);
      expect(state3.receivedUsd).toBe(0);
      expect(state3.balanceUsd).toBe(7500);
      expect(state3.status).toBe('Unpaid');

      // Total Expected AR Outstanding = $3,000 + $7,500 = $10,500 (voided $3,000 excluded)
      const expectedArOutstanding = 10500;

      // 4. Verify AR Ageing calculates exactly $10,500 and reconciles strictly
      const invoicesWithState = clientInvoices.map(inv => {
        const linked = getInvoicePayments(inv.invoiceNumber, payments);
        const s = calcInvoiceState(inv, linked, { exchangeRates });
        return {
          ...inv,
          calculatedBalanceUsd: s.balanceUsd,
          calculatedReceivedUsd: s.receivedUsd,
          calculatedTotalUsd: s.totalUsd,
          calculatedStatus: s.status
        };
      });

      const asOfDate = '2025-03-20';
      const arAgeing = calculateArAgeing(invoicesWithState, {
        asOfDate,
        paymentsReceived: payments,
        exchangeRates
      });

      expect(arAgeing.summary.totalOutstanding).toBe(expectedArOutstanding);

      // Verify that Sum of all ageing buckets strictly equals total outstanding
      const bucketSum = addMoney(
        arAgeing.summary.current,
        addMoney(
          arAgeing.summary.d1to30,
          addMoney(
            arAgeing.summary.d31to60,
            addMoney(arAgeing.summary.d61to90, arAgeing.summary.d90Plus)
          )
        )
      );
      expect(bucketSum).toBe(arAgeing.summary.totalOutstanding);

      // 5. Verify Client Statement Reconciliation:
      // Opening (as of 2025-01-01) = 0
      // Invoiced = 10000 + 5000 + 7500 = 22500
      // Receipts = 12000
      // Closing Balance = 22500 - 12000 = 10500 (Matches AR Ageing and open balances strictly!)
      const clientStatement = calculateClientStatement({
        clientName: 'Global Corp',
        startDate: '2025-01-01',
        endDate: '2025-03-31',
        invoices: clientInvoices,
        paymentsReceived: payments
      });

      expect(clientStatement.summary.openingBalance).toBe(0);
      expect(clientStatement.summary.totalInvoiced).toBe(22500);
      expect(clientStatement.summary.totalReceived).toBe(12000);
      expect(clientStatement.summary.closingBalance).toBe(expectedArOutstanding);
      expect(clientStatement.summary.closingBalance).toBe(arAgeing.summary.totalOutstanding);
    });

    it('handles credit notes and adjustments in Client Statements and prevents invalid allocations', () => {
      const invoices = [
        {
          id: 'INV-10',
          invoiceNumber: 'INV-2025-010',
          clientName: 'Beta Systems',
          issueDate: '2025-01-01',
          dueDate: '2025-01-31',
          amountUsd: 4000,
          currency: 'USD'
        }
      ];

      const payments = [
        {
          id: 'RCPT-10',
          receiptNumber: 'REC-2025-010',
          clientName: 'Beta Systems',
          date: '2025-01-15',
          amountUsd: 2500,
          currency: 'USD',
          invoiceNumber: 'INV-2025-010',
          status: 'Reconciled'
        }
      ];

      const adjustments = [
        {
          id: 'CN-1',
          voucherNo: 'CN-2025-001',
          counterparty: 'Beta Systems',
          date: '2025-01-20',
          type: 'Credit Note',
          amountUsd: 500,
          currency: 'USD',
          status: 'Settled'
        }
      ];

      const stmt = calculateClientStatement({
        clientName: 'Beta Systems',
        startDate: '2025-01-01',
        endDate: '2025-01-31',
        invoices,
        paymentsReceived: payments,
        adjustments
      });

      // Closing = 4000 (invoiced) - 2500 (received) - 500 (credit note) = 1000
      expect(stmt.summary.totalInvoiced).toBe(4000);
      expect(stmt.summary.totalReceived).toBe(2500);
      expect(stmt.summary.totalCreditsAdjustments).toBe(500);
      expect(stmt.summary.closingBalance).toBe(1000);

      // Validation: Attempting to allocate more than the remaining balance is rejected
      const validation = validateReceiptAllocation({
        receiptAmount: 2000,
        allocations: [{ invoiceNumber: 'INV-2025-010', allocatedAmountNative: 1600 }], // Remaining balance is 1500
        invoices: [{ invoiceNumber: 'INV-2025-010', balanceUsd: 1500 }]
      });
      expect(validation.valid).toBe(false);
      expect(validation.errors[0]).toContain('exceeds outstanding balance');
    });
  });

  // ---------------------------------------------------------------------------
  // 2. AP COMPLETE WORKFLOW & RECONCILIATION
  // ---------------------------------------------------------------------------
  describe('Accounts Payable (AP) Workflow & Reconciliation', () => {
    const exchangeRates = { USD: 1.0, INR: 83.2, AED: 3.67, SAR: 3.75 };

    const supplierInvoices = [
      {
        id: 'BILL-1',
        invoiceNumber: 'BILL-2025-001',
        supplierReference: 'INV-SUP-881',
        supplierName: 'Alpha Supplies',
        supplierPoNumber: 'PO-2025-01',
        issueDate: '2025-01-05',
        dueDate: '2025-02-05',
        amountUsd: 8000,
        currency: 'USD',
        status: 'Approved'
      },
      {
        id: 'BILL-2',
        invoiceNumber: 'BILL-2025-002',
        supplierReference: 'INV-SUP-902',
        supplierName: 'Alpha Supplies',
        supplierPoNumber: 'PO-2025-02',
        issueDate: '2025-02-01',
        dueDate: '2025-03-01',
        amountUsd: 6000,
        currency: 'USD',
        status: 'Approved'
      },
      {
        id: 'BILL-3',
        invoiceNumber: 'BILL-2025-003',
        supplierReference: 'INV-SUP-915',
        supplierName: 'Alpha Supplies',
        supplierPoNumber: 'PO-2025-03',
        issueDate: '2025-03-10',
        dueDate: '2025-04-10',
        amountUsd: 4000,
        currency: 'USD',
        status: 'Approved'
      },
      {
        id: 'BILL-REJECTED',
        invoiceNumber: 'BILL-2025-REJ',
        supplierReference: 'INV-SUP-REJ',
        supplierName: 'Alpha Supplies',
        issueDate: '2025-01-20',
        dueDate: '2025-02-20',
        amountUsd: 2500,
        currency: 'USD',
        status: 'Rejected',
        matchStatus: 'Rejected'
      },
      {
        id: 'BILL-DRAFT',
        invoiceNumber: 'BILL-2025-DFT',
        supplierReference: 'INV-SUP-DFT',
        supplierName: 'Alpha Supplies',
        issueDate: '2025-01-25',
        dueDate: '2025-02-25',
        amountUsd: 1500,
        currency: 'USD',
        status: 'Draft'
      }
    ];

    it('handles supplier payments with multiple bill allocations, partial payments, and reconciles AP Ageing and Supplier Statement', () => {
      // Payment 1: $8,000 for BILL-1 (Fully Paid)
      // Payment 2: $2,500 for BILL-2 (Partially Paid: $6,000 - $2,500 = $3,500 remaining)
      // BILL-3: $4,000 remaining (Unpaid)
      // Expected AP Outstanding = $3,500 + $4,000 = $7,500 (Rejected and Draft bills strictly excluded)
      const paymentsMade = [
        {
          id: 'PMT-001',
          reference: 'DISB-2025-01',
          supplierName: 'Alpha Supplies',
          supplierInvoiceNumber: 'BILL-2025-001',
          supplierInvoiceId: 'BILL-1',
          date: '2025-02-01',
          amountUsd: 8000,
          currency: 'USD',
          status: 'Paid',
          approvalStatus: 'Approved'
        },
        {
          id: 'PMT-002',
          reference: 'DISB-2025-02',
          supplierName: 'Alpha Supplies',
          supplierInvoiceNumber: 'BILL-2025-002',
          supplierInvoiceId: 'BILL-2',
          date: '2025-02-20',
          amountUsd: 2500,
          currency: 'USD',
          status: 'Paid',
          approvalStatus: 'Approved'
        }
      ];

      // 1. Verify bill state calculation
      const state1 = calcSupplierInvoiceState(supplierInvoices[0], paymentsMade);
      expect(state1.amountUsd).toBe(8000);
      expect(state1.paidUsd).toBe(8000);
      expect(state1.balanceUsd).toBe(0);
      expect(state1.status).toBe('Paid');

      const state2 = calcSupplierInvoiceState(supplierInvoices[1], paymentsMade);
      expect(state2.amountUsd).toBe(6000);
      expect(state2.paidUsd).toBe(2500);
      expect(state2.balanceUsd).toBe(3500);
      expect(state2.status).toBe('Partially Paid');

      const state3 = calcSupplierInvoiceState(supplierInvoices[2], paymentsMade);
      expect(state3.amountUsd).toBe(4000);
      expect(state3.paidUsd).toBe(0);
      expect(state3.balanceUsd).toBe(4000);
      expect(state3.balanceUsd > 0).toBe(true);

      const expectedApOutstanding = 7500;

      // 2. Verify AP Ageing calculation
      const asOfDate = '2025-03-25';
      const apAgeing = calculateApAgeing(supplierInvoices, {
        supplierInvoices,
        asOfDate,
        paymentsMade,
        exchangeRates
      });

      expect(apAgeing.summary.totalOutstanding).toBe(expectedApOutstanding);

      // Verify strict reconciliation: Sum of all ageing brackets strictly equals Total Outstanding
      const bucketSum = addMoney(
        apAgeing.summary.current,
        addMoney(
          apAgeing.summary.d1to30,
          addMoney(
            apAgeing.summary.d31to60,
            addMoney(apAgeing.summary.d61to90, apAgeing.summary.d90Plus)
          )
        )
      );
      expect(bucketSum).toBe(apAgeing.summary.totalOutstanding);

      // 3. Verify Supplier Statement of Account calculation
      // Opening (as of 2025-01-01) = 0
      // Total Bills Recorded (Approved only) = 8000 + 6000 + 4000 = 18000
      // Total Disbursements / Payments Made = 8000 + 2500 = 10500
      // Closing Balance = 18000 - 10500 = 7500 (Matches AP Ageing and open balances strictly!)
      const supplierStatement = calculateSupplierStatement({
        supplierName: 'Alpha Supplies',
        startDate: '2025-01-01',
        endDate: '2025-03-31',
        supplierInvoices,
        paymentsMade
      });

      expect(supplierStatement.summary.openingBalance).toBe(0);
      expect(supplierStatement.summary.totalBills).toBe(18000);
      expect(supplierStatement.summary.totalPayments).toBe(10500);
      expect(supplierStatement.summary.closingBalance).toBe(expectedApOutstanding);
      expect(supplierStatement.summary.closingBalance).toBe(apAgeing.summary.totalOutstanding);
    });

    it('supports multi-currency transactions and historical exchange rates', () => {
      const foreignBill = {
        id: 'BILL-EUR',
        invoiceNumber: 'BILL-2025-EUR1',
        supplierName: 'Euro Logistics',
        issueDate: '2025-02-01',
        dueDate: '2025-03-01',
        amountNative: 5000,
        currency: 'AED',
        exchangeRate: 3.67, // Historical rate stored on record
        amountUsd: 1362.40,
        status: 'Approved'
      };

      const foreignPayment = {
        id: 'PMT-EUR',
        reference: 'DISB-AED-01',
        supplierName: 'Euro Logistics',
        supplierInvoiceNumber: 'BILL-2025-EUR1',
        date: '2025-02-15',
        amountNative: 5000,
        currency: 'AED',
        exchangeRate: 3.67,
        amountUsd: 1362.40,
        status: 'Paid',
        approvalStatus: 'Approved'
      };

      const state = calcSupplierInvoiceState(foreignBill, [foreignPayment]);
      expect(state.balanceUsd).toBe(0);
      expect(state.status).toBe('Paid');
    });
  });
});
