import dns from 'node:dns';
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { neon } from '@neondatabase/serverless';
import * as seedFinance from './seedFinance.js';

// Prefer IPv4 to avoid Windows/Node undici IPv6 connect timeouts against Neon endpoints
dns.setDefaultResultOrder?.('ipv4first');

const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;

if (!dbUrl) {
  throw new Error('[DB] Neither DATABASE_URL nor POSTGRES_URL is defined in environment variables.');
}

export const sql = neon(dbUrl);

export const toNum = (val, fallback = 0) => {
  const n = Number(val);
  return Number.isNaN(n) ? fallback : n;
};

export const safeJson = (val, fallback = []) => {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
};

// Transform DB snake_case to frontend camelCase (never exposes password hashes)
export const toEmployeeDto = (row) => row ? ({
  id: row.id,
  fullName: row.full_name,
  email: row.email,
  role: row.role || 'Member',
  avatar: row.avatar || '',
  isAdmin: Boolean(row.is_admin || (row.role || '').toLowerCase() === 'admin'),
  userType: row.user_type || 'internal',
  externalType: row.external_type || null,
  organization: row.organization || (row.user_type === 'external' ? '' : 'Volvitech')
}) : null;

// Finance DTO Converters
export const toFinanceProjectDto = (row) => row ? ({
  id: row.id,
  projectName: row.project_name,
  clientName: row.client_name || '',
  country: row.country || '',
  currency: row.currency || 'USD',
  exchangeRate: toNum(row.exchange_rate, 1.0),
  contractValue: toNum(row.contract_value),
  contractValueNative: toNum(row.contract_value_native),
  invoicedAmount: toNum(row.invoiced_amount),
  invoicedPercent: toNum(row.invoiced_percent),
  supplierCosts: toNum(row.supplier_costs),
  laborCosts: toNum(row.labor_costs),
  grossMargin: toNum(row.gross_margin),
  grossMarginPercent: toNum(row.gross_margin_percent),
  status: row.status || 'Healthy',
  unit: row.unit || '',
  poNumber: row.po_number || ''
}) : null;

export const toClientPoDto = (row) => row ? ({
  id: row.id,
  poNumber: row.po_number,
  issueDate: row.issue_date || '',
  clientName: row.client_name || '',
  flag: row.flag || '',
  country: row.country || '',
  location: row.location || '',
  importExport: row.import_export || 'Export',
  expectedCompletion: row.expected_completion || '',
  projectName: row.project_name || '',
  linkedProject: row.project_name || '',
  notes: row.notes || '',
  scope: row.scope || '',
  totalValueNative: toNum(row.total_value_native),
  currency: row.currency || 'USD',
  exchangeRate: toNum(row.exchange_rate, 1.0),
  totalValueUsd: toNum(row.total_value_usd),
  invoicedNative: toNum(row.invoiced_native),
  drawdownPercent: toNum(row.drawdown_percent),
  remainingNative: toNum(row.remaining_native),
  remainingPercent: toNum(row.remaining_percent),
  terms: row.terms || 'Net 30',
  status: row.status || 'Active',
  voidReason: row.void_reason || '',
  voidedAt: row.voided_at ? new Date(row.voided_at).toISOString() : '',
  voidedBy: row.voided_by || '',
  isVoid: row.status === 'Void',
  milestones: safeJson(row.milestones, [])
}) : null;

export const toInvoiceDto = (row) => row ? ({
  id: row.id,
  invoiceNumber: row.invoice_number,
  linkedPo: row.linked_po || '',
  clientName: row.client_name || '',
  country: row.country || '',
  issueDate: row.issue_date || '',
  dueDate: row.due_date || '',
  amountNative: toNum(row.amount_native),
  currency: row.currency || 'USD',
  exchangeRate: toNum(row.exchange_rate, 1.0),
  amountUsd: toNum(row.amount_usd),
  receivedUsd: toNum(row.received_usd),
  balanceUsd: toNum(row.balance_usd),
  status: row.status || 'Pending',
  voidReason: row.void_reason || '',
  voidedAt: row.voided_at ? new Date(row.voided_at).toISOString() : '',
  voidedBy: row.voided_by || '',
  isVoid: row.status === 'Void',
  milestone: row.milestone || '',
  taxPercent: toNum(row.tax_percent)
}) : null;

export const toSupplierPoDto = (row) => row ? ({
  id: row.id,
  poNumber: row.po_number,
  entity: row.entity || '',
  supplierName: row.supplier_name || '',
  origin: row.origin || '',
  taxId: row.tax_id || '',
  linkedProject: row.linked_project || '',
  linkedClientPo: row.linked_client_po || '',
  committedUsd: toNum(row.committed_usd),
  committedNative: toNum(row.committed_native),
  currency: row.currency || 'USD',
  exchangeRate: toNum(row.exchange_rate, 1.0),
  billedUsd: toNum(row.billed_usd),
  billedPercent: toNum(row.billed_percent),
  paidUsd: toNum(row.paid_usd),
  balanceUsd: toNum(row.balance_usd),
  paymentTerms: row.payment_terms || '',
  status: row.status || 'Open',
  voidReason: row.void_reason || '',
  voidedAt: row.voided_at ? new Date(row.voided_at).toISOString() : '',
  voidedBy: row.voided_by || '',
  isVoid: row.status === 'Void',
  items: safeJson(row.items, [])
}) : null;

export const toSupplierInvoiceDto = (row) => row ? ({
  id: row.id,
  invoiceNumber: row.invoice_number,
  supplierReference: row.supplier_reference || '',
  supplierPoId: row.supplier_po_id || '',
  supplierPoNumber: row.supplier_po_number || '',
  supplierName: row.supplier_name || '',
  issueDate: row.issue_date || '',
  dueDate: row.due_date || '',
  paymentTerms: row.payment_terms || 'Net 30',
  amountNative: toNum(row.amount_native),
  currency: row.currency || 'USD',
  exchangeRate: toNum(row.exchange_rate, 1.0),
  amountUsd: toNum(row.amount_usd),
  taxPercent: toNum(row.tax_percent),
  paidUsd: toNum(row.paid_usd),
  balanceUsd: toNum(row.balance_usd),
  status: row.status || 'Unpaid',
  matchStatus: row.match_status || 'Pending',
  milestoneOrItem: row.milestone_or_item || '',
  lineItems: safeJson(row.line_items, []),
  attachmentUrl: row.attachment_url || '',
  notes: row.notes || '',
  rejectionReason: row.rejection_reason || '',
  rejectedAt: row.rejected_at ? new Date(row.rejected_at).toISOString() : '',
  rejectedBy: row.rejected_by || '',
  voidReason: row.void_reason || '',
  voidedAt: row.voided_at ? new Date(row.voided_at).toISOString() : '',
  voidedBy: row.voided_by || '',
  isVoid: row.status === 'Void'
}) : null;

export const toAuditLogDto = (row) => row ? ({
  id: row.id,
  userEmail: row.user_email || '',
  userName: row.user_name || '',
  action: row.action || '',
  entityType: row.entity_type || '',
  entityId: row.entity_id || '',
  oldValues: safeJson(row.old_values, {}),
  newValues: safeJson(row.new_values, {}),
  reason: row.reason || '',
  timestamp: row.timestamp ? new Date(row.timestamp).toISOString() : new Date().toISOString()
}) : null;

export const toLockedPeriodDto = (row) => row ? ({
  period: row.period,
  lockedAt: row.locked_at ? new Date(row.locked_at).toISOString() : '',
  lockedBy: row.locked_by || '',
  reason: row.reason || ''
}) : null;

export const toPaymentReceivedDto = (row) => {
  if (!row) return null;
  const rawAlloc = row.allocations;
  let allocations = [];
  if (Array.isArray(rawAlloc)) {
    allocations = rawAlloc;
  } else if (typeof rawAlloc === 'string' && rawAlloc.trim()) {
    try { allocations = JSON.parse(rawAlloc); } catch { allocations = []; }
  } else if (row.invoice_number) {
    // Legacy fallback: single invoice allocation
    allocations = [{
      id: `ALC-${row.id}`,
      receiptId: row.id,
      invoiceNumber: row.invoice_number,
      allocatedAmountNative: toNum(row.amount_native),
      allocatedAmountUsd: toNum(row.amount_usd),
      currency: row.currency || 'USD',
      exchangeRate: toNum(row.exchange_rate, 1.0)
    }];
  }

  const amtNative = toNum(row.amount_native);
  const amtUsd = toNum(row.amount_usd);
  const allocNative = row.allocated_amount_native !== undefined && row.allocated_amount_native !== null && row.allocated_amount_native !== ''
    ? toNum(row.allocated_amount_native)
    : (allocations.reduce((s, a) => s + toNum(a.allocatedAmountNative || a.amountNative), 0));
  const allocUsd = row.allocated_amount_usd !== undefined && row.allocated_amount_usd !== null && row.allocated_amount_usd !== ''
    ? toNum(row.allocated_amount_usd)
    : (allocations.reduce((s, a) => s + toNum(a.allocatedAmountUsd || a.amountUsd), 0));
  const unallocNative = row.unallocated_amount_native !== undefined && row.unallocated_amount_native !== null && row.unallocated_amount_native !== ''
    ? toNum(row.unallocated_amount_native)
    : Math.max(0, amtNative - allocNative);
  const unallocUsd = row.unallocated_amount_usd !== undefined && row.unallocated_amount_usd !== null && row.unallocated_amount_usd !== ''
    ? toNum(row.unallocated_amount_usd)
    : Math.max(0, amtUsd - allocUsd);

  const status = row.status === 'Void' || row.voided_at
    ? 'Void'
    : (row.status || (unallocNative > 0.01 && allocNative > 0.01 ? 'Partially Allocated' : unallocNative > 0.01 ? 'Unallocated' : 'Allocated'));

  return {
    id: row.id,
    receiptNumber: row.receipt_number || row.id,
    date: row.date || '',
    clientName: row.client_name || '',
    clientId: row.client_id || '',
    invoiceNumber: row.invoice_number || (allocations.map(a => a.invoiceNumber).filter(Boolean).join(', ')),
    linkedPo: row.linked_po || '',
    amountNative: amtNative,
    currency: row.currency || 'USD',
    exchangeRate: toNum(row.exchange_rate, 1.0),
    amountUsd: amtUsd,
    allocatedAmountNative: allocNative,
    allocatedAmountUsd: allocUsd,
    unallocatedAmountNative: unallocNative,
    unallocatedAmountUsd: unallocUsd,
    allocations,
    mode: row.mode || '',
    reference: row.reference || '',
    status,
    notes: row.notes || '',
    accountId: row.account_id || '',
    voidReason: row.void_reason || '',
    voidedAt: row.voided_at || null,
    voidedBy: row.voided_by || '',
    isVoid: status === 'Void'
  };
};

export const toPaymentMadeDto = (row) => row ? ({
  id: row.id,
  date: row.date || '',
  supplierName: row.supplier_name || '',
  supplierPoNumber: row.supplier_po_number || '',
  supplierInvoiceNumber: row.supplier_invoice_number || '',
  supplierInvoiceId: row.supplier_invoice_id || '',
  amountNative: toNum(row.amount_native),
  currency: row.currency || 'USD',
  exchangeRate: toNum(row.exchange_rate, 1.0),
  amountUsd: toNum(row.amount_usd),
  mode: row.mode || '',
  reference: row.reference || '',
  status: row.status || 'Paid',
  approvalStatus: row.approval_status || 'Approved',
  scheduledDate: row.scheduled_date || '',
  allocatedAmountNative: toNum(row.allocated_amount_native),
  allocatedAmountUsd: toNum(row.allocated_amount_usd),
  unallocatedAmountNative: toNum(row.unallocated_amount_native),
  unallocatedAmountUsd: toNum(row.unallocated_amount_usd),
  allocations: safeJson(row.allocations, []),
  rejectionReason: row.rejection_reason || '',
  rejectedAt: row.rejected_at ? new Date(row.rejected_at).toISOString() : '',
  rejectedBy: row.rejected_by || '',
  approvedAt: row.approved_at ? new Date(row.approved_at).toISOString() : '',
  approvedBy: row.approved_by || '',
  voidReason: row.void_reason || '',
  voidedAt: row.voided_at ? new Date(row.voided_at).toISOString() : '',
  voidedBy: row.voided_by || '',
  notes: row.notes || '',
  accountId: row.account_id || '',
  isVoid: row.status === 'Void' || row.status === 'Reversed'
}) : null;

export const toCashAccountDto = (row) => row ? ({
  id: row.id,
  accountName: row.account_name || '',
  accountType: row.account_type || 'Bank Account',
  accountNumber: row.account_number || '',
  bankName: row.bank_name || '',
  entity: row.entity || '',
  currency: row.currency || 'USD',
  exchangeRate: toNum(row.exchange_rate, 1.0),
  openingBalance: toNum(row.opening_balance),
  currentBalance: toNum(row.current_balance),
  balanceNative: toNum(row.current_balance),
  balanceUsd: toNum(row.exchange_rate, 1.0) > 0 ? toNum(row.current_balance) / toNum(row.exchange_rate, 1.0) : toNum(row.current_balance),
  status: row.status || 'Active',
  isPrimary: Boolean(row.is_primary)
}) : null;

export const toCashTransactionDto = (row) => row ? ({
  id: row.id,
  date: row.date || '',
  voucherNo: row.voucher_no || '',
  type: row.type || 'Inflow',
  category: row.category || '',
  accountId: row.account_id || '',
  accountName: row.account_name || '',
  transferToAccountId: row.transfer_to_account_id || '',
  transferToAccountName: row.transfer_to_account_name || '',
  entity: row.entity || '',
  counterparty: row.counterparty || '',
  description: row.description || '',
  reference: row.reference || '',
  linkedInvoice: row.linked_invoice || '',
  linkedPo: row.linked_po || '',
  linkedPaymentId: row.linked_payment_id || '',
  paymentMode: row.payment_mode || '',
  currency: row.currency || 'USD',
  exchangeRate: toNum(row.exchange_rate, 1.0),
  amountNative: toNum(row.amount_native),
  amountUsd: toNum(row.amount_usd),
  status: row.status || 'Reconciled',
  notes: row.notes || ''
}) : null;

export const toMasterDirectoryDto = (row) => row ? ({
  id: row.id,
  name: row.name || '',
  category: row.category || 'Client',
  classification: row.classification || 'International',
  country: row.country || '',
  avatarText: row.avatar_text || '',
  department: row.department || '',
  companyMail: row.company_mail || '',
  taxId: row.tax_id || '',
  taxDescription: row.tax_description || '',
  contactPerson: row.contact_person || '',
  contactEmail: row.contact_email || '',
  contactPhone: row.contact_phone || '',
  contact: row.contact || '',
  stakeholders: safeJson(row.stakeholders, []),
  creditTerms: row.credit_terms || '',
  creditLimit: row.credit_limit || '',
  currency: row.currency || 'USD',
  exchangeRate: toNum(row.exchange_rate, 1.0),
  activePoVolume: row.active_po_volume || '',
  activePoCount: toNum(row.active_po_count),
  compliance: row.compliance || '',
  docsCount: toNum(row.docs_count),
  lifetimeBilled: row.lifetime_billed || '',
  unbilledCap: row.unbilled_cap || '',
  avgDso: row.avg_dso || '',
  bankDetails: safeJson(row.bank_details, {}),
  attachedDocs: safeJson(row.attached_docs, [])
}) : null;

export const toDocumentVaultDto = (row) => row ? ({
  id: row.id,
  title: row.title || '',
  category: row.category || 'General',
  entityName: row.entity_name || '',
  fileType: row.file_type || 'PDF',
  size: row.size || '',
  updatedDate: row.updated_date || '',
  expiryDate: row.expiry_date || '',
  hash: row.hash || '',
  tags: safeJson(row.tags, []),
  url: row.url || '',
  currency: row.currency || 'USD',
  exchangeRate: toNum(row.exchange_rate, 1.0)
}) : null;

const parseJsonArray = (val) => safeJson(val, []);

export const toProjectDto = (row) => row ? ({
  id: row.id,
  name: row.name,
  createdBy: row.created_by ? String(row.created_by) : '',
  projectManagerId: row.project_manager_id ? String(row.project_manager_id) : (row.created_by ? String(row.created_by) : ''),
  projectManagerName: row.project_manager_name || '',
  clientName: row.client_name || '',
  contactDesignation: row.contact_designation || row.client_designation || '',
  clientDesignation: row.contact_designation || row.client_designation || '',
  pocName: row.poc_name || '',
  refererName: row.referer_name || '',
  contactNumber: row.contact_number || '',
  contactEmail: row.contact_email || '',
  status: row.status || 'Not started',
  startDate: row.start_date || '',
  endDate: row.end_date || '',
  startValue: Number(row.start_value) || 0,
  endValue: Number(row.end_value) || 100,
  progress: Number(row.progress) || 0,
  assigneeIds: parseJsonArray(row.assignee_ids),
  assigneeId: row.assignee_id ? String(row.assignee_id) : ''
}) : null;

export const toTaskDto = (row) => row ? ({
  id: String(row.id),
  name: row.name,
  taskCode: row.task_code || '',
  code: row.task_code || '',
  projectId: row.project_id ? String(row.project_id) : '',
  parentId: row.parent_id ? String(row.parent_id) : null,
  sprintPhase: row.sprint_phase || '',
  sprintId: row.sprint_id ? String(row.sprint_id) : '',
  gateId: row.gate_id ? String(row.gate_id) : null,
  status: row.status || 'Not started',
  dueDate: row.due_date || '',
  createdDate: row.created_date || (row.created_at ? new Date(row.created_at).toISOString().slice(0, 10) : ''),
  createdAt: row.created_at ? new Date(row.created_at).toISOString() : '',
  completedDate: row.completed_date || '',
  priority: row.priority || 'Medium',
  description: row.description || '',
  assigneeIds: parseJsonArray(row.assignee_ids),
  assigneeId: row.assignee_id ? String(row.assignee_id) : ''
}) : null;

// Project Plan DTO Converters
export const toSprintDto = (row) => row ? ({
  id: String(row.id),
  projectId: String(row.project_id),
  code: row.code,
  name: row.name || '',
  phase: row.phase || '',
  startDate: row.start_date || '',
  endDate: row.end_date || '',
  goal: row.goal || '',
  sortOrder: toNum(row.sort_order, 0),
  createdAt: row.created_at ? new Date(row.created_at).toISOString() : '',
  updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : ''
}) : null;

export const toGateDto = (row) => row ? ({
  id: String(row.id),
  projectId: String(row.project_id),
  code: row.code,
  name: row.name,
  phase: row.phase || '',
  targetDate: row.target_date || '',
  approvers: row.approvers || '',
  requiredEvidence: row.required_evidence || '',
  exitCriteria: row.exit_criteria || '',
  percentComplete: toNum(row.percent_complete, 0),
  actualApprovalDate: row.actual_approval_date || '',
  approvedBy: row.approved_by || '',
  decisionNotes: row.decision_notes || '',
  notesRisk: row.notes_risk || '',
  sortOrder: toNum(row.sort_order, 0),
  createdAt: row.created_at ? new Date(row.created_at).toISOString() : '',
  updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : ''
}) : null;

export const toSprintTaskDto = (row) => row ? ({
  id: String(row.id),
  projectId: String(row.project_id),
  sprintId: String(row.sprint_id),
  gateId: row.gate_id ? String(row.gate_id) : null,
  taskCode: row.task_code,
  workstream: row.workstream || '',
  title: row.title,
  plannedStart: row.planned_start || '',
  plannedFinish: row.planned_finish || '',
  owner: row.owner || '',
  dependency: row.dependency || '',
  weight: toNum(row.weight, 1),
  percentComplete: toNum(row.percent_complete, 0),
  actualCompletionDate: row.actual_completion_date || '',
  planningBasis: row.planning_basis || '',
  sortOrder: toNum(row.sort_order, 0),
  createdBy: row.created_by || '',
  createdAt: row.created_at ? new Date(row.created_at).toISOString() : '',
  updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : ''
}) : null;

export const toChecklistItemDto = (row) => row ? ({
  id: String(row.id),
  gateId: String(row.gate_id),
  projectId: String(row.project_id),
  label: row.label,
  isDone: Boolean(row.is_done),
  doneBy: row.done_by || '',
  doneAt: row.done_at ? new Date(row.done_at).toISOString() : null,
  sortOrder: toNum(row.sort_order, 0)
}) : null;

export const toPlanAuditLogDto = (row) => row ? ({
  id: String(row.id),
  projectId: String(row.project_id),
  entityType: row.entity_type,
  entityId: row.entity_id ? String(row.entity_id) : null,
  action: row.action,
  field: row.field || '',
  oldValue: row.old_value || '',
  newValue: row.new_value || '',
  actorId: row.actor_id || '',
  actorEmail: row.actor_email || '',
  createdAt: row.created_at ? new Date(row.created_at).toISOString() : ''
}) : null;

export const toMeetingDto = (row) => row ? ({
  id: row.id,
  name: row.name,
  dateTime: row.date_time || '',
  status: row.status || 'Not started',
  url: row.url || '',
  attendeeIds: parseJsonArray(row.attendee_ids),
  attendeeId: row.attendee_id ? String(row.attendee_id) : ''
}) : null;

export const toDocDto = (row) => row ? ({
  id: row.id,
  title: row.title,
  category: row.category || 'General',
  summary: row.summary || '',
  content: row.content || '',
  tags: parseJsonArray(row.tags),
  externalUrl: row.external_url || '',
  authorId: row.author_id ? String(row.author_id) : '',
  authorName: row.author_name || '',
  authorRole: row.author_role || '',
  authorAvatar: row.author_avatar || '',
  isPinned: Boolean(row.is_pinned),
  createdAt: row.created_at ? new Date(row.created_at).toISOString() : '',
  updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : ''
}) : null;

const SCHEMA_VERSION = '2026-12-31-v2';
let isInitialized = false;
let initPromise = null;

// Initialize database schema tables & seed if empty
export async function initDb() {
  if (isInitialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      // Fast-path: if schema is already at SCHEMA_VERSION, skip 138+ DDL round-trips
      if (process.env.SEED_FINANCE !== 'true') {
        try {
          const metaRows = await sql`
            SELECT value FROM app_schema_meta WHERE key = 'schema_version' LIMIT 1;
          `;
          if (metaRows[0]?.value === SCHEMA_VERSION) {
            isInitialized = true;
            console.log(`[DB] Neon PostgreSQL schema up-to-date (${SCHEMA_VERSION}).`);
            return;
          }
        } catch {
          // Table doesn't exist yet on first boot — fall through to full initialization
        }
      }

      // 1. Employees Table
    await sql`
      CREATE TABLE IF NOT EXISTS employees (
        id VARCHAR(100) PRIMARY KEY,
        full_name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        role TEXT DEFAULT 'Member',
        avatar TEXT DEFAULT '',
        password_hash TEXT DEFAULT '',
        is_admin BOOLEAN DEFAULT FALSE,
        user_type TEXT DEFAULT 'internal',
        external_type TEXT DEFAULT NULL,
        organization TEXT DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `;
    await sql`ALTER TABLE employees ADD COLUMN IF NOT EXISTS is_admin BOOLEAN DEFAULT FALSE;`;
    await sql`ALTER TABLE employees ADD COLUMN IF NOT EXISTS user_type TEXT DEFAULT 'internal';`;
    await sql`ALTER TABLE employees ADD COLUMN IF NOT EXISTS external_type TEXT DEFAULT NULL;`;
    await sql`ALTER TABLE employees ADD COLUMN IF NOT EXISTS organization TEXT DEFAULT '';`;

    // 2. Projects Table
    await sql`
      CREATE TABLE IF NOT EXISTS projects (
        id VARCHAR(100) PRIMARY KEY,
        name TEXT NOT NULL,
        client_name TEXT DEFAULT '',
        contact_designation TEXT DEFAULT '',
        client_designation TEXT DEFAULT '',
        poc_name TEXT DEFAULT '',
        referer_name TEXT DEFAULT '',
        contact_number TEXT DEFAULT '',
        contact_email TEXT DEFAULT '',
        status VARCHAR(50) DEFAULT 'Not started',
        start_date TEXT,
        end_date TEXT,
        start_value NUMERIC DEFAULT 0,
        end_value NUMERIC DEFAULT 100,
        progress NUMERIC DEFAULT 0,
        assignee_ids JSONB DEFAULT '[]'::jsonb,
        assignee_id VARCHAR(100),
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `;
    await sql`ALTER TABLE projects ADD COLUMN IF NOT EXISTS client_name TEXT DEFAULT '';`;
    await sql`ALTER TABLE projects ADD COLUMN IF NOT EXISTS created_by VARCHAR(100) DEFAULT '';`;
    await sql`ALTER TABLE projects ADD COLUMN IF NOT EXISTS contact_designation TEXT DEFAULT '';`;
    await sql`ALTER TABLE projects ADD COLUMN IF NOT EXISTS client_designation TEXT DEFAULT '';`;
    await sql`ALTER TABLE projects ADD COLUMN IF NOT EXISTS poc_name TEXT DEFAULT '';`;
    await sql`ALTER TABLE projects ADD COLUMN IF NOT EXISTS referer_name TEXT DEFAULT '';`;
    await sql`ALTER TABLE projects ADD COLUMN IF NOT EXISTS contact_number TEXT DEFAULT '';`;
    await sql`ALTER TABLE projects ADD COLUMN IF NOT EXISTS contact_email TEXT DEFAULT '';`;
    await sql`ALTER TABLE projects ADD COLUMN IF NOT EXISTS assignee_ids JSONB DEFAULT '[]'::jsonb;`;
    await sql`ALTER TABLE projects ADD COLUMN IF NOT EXISTS assignee_id VARCHAR(100);`;
    await sql`ALTER TABLE projects ADD COLUMN IF NOT EXISTS project_manager_id VARCHAR(100) DEFAULT '';`;
    await sql`ALTER TABLE projects ADD COLUMN IF NOT EXISTS project_manager_name TEXT DEFAULT '';`;

    // 3. Tasks Table
    await sql`
      CREATE TABLE IF NOT EXISTS tasks (
        id VARCHAR(100) PRIMARY KEY,
        name TEXT NOT NULL,
        project_id VARCHAR(100),
        parent_id VARCHAR(100),
        status VARCHAR(50) DEFAULT 'Not started',
        due_date TEXT,
        priority VARCHAR(50) DEFAULT 'Medium',
        description TEXT DEFAULT '',
        assignee_ids JSONB DEFAULT '[]'::jsonb,
        assignee_id VARCHAR(100),
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `;
    await sql`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS parent_id VARCHAR(100);`;
    await sql`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS completed_date TEXT DEFAULT '';`;
    await sql`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS sprint_phase TEXT DEFAULT '';`;
    await sql`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS sprint_id VARCHAR(100);`;
    await sql`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS gate_id VARCHAR(100);`;
    await sql`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS task_code VARCHAR(50) DEFAULT '';`;
    await sql`CREATE INDEX IF NOT EXISTS idx_tasks_parent_id ON tasks(parent_id);`;
    await sql`CREATE INDEX IF NOT EXISTS idx_tasks_task_code ON tasks(project_id, task_code);`;

    // 4. Meetings Table
    await sql`
      CREATE TABLE IF NOT EXISTS meetings (
        id VARCHAR(100) PRIMARY KEY,
        name TEXT NOT NULL,
        date_time TEXT,
        status VARCHAR(50) DEFAULT 'Not started',
        url TEXT DEFAULT '',
        attendee_ids JSONB DEFAULT '[]'::jsonb,
        attendee_id VARCHAR(100),
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `;

    // 5. Docs Table
    await sql`
      CREATE TABLE IF NOT EXISTS docs (
        id VARCHAR(100) PRIMARY KEY,
        title TEXT NOT NULL,
        category TEXT DEFAULT 'General',
        summary TEXT DEFAULT '',
        content TEXT DEFAULT '',
        tags JSONB DEFAULT '[]'::jsonb,
        external_url TEXT DEFAULT '',
        author_id VARCHAR(100),
        author_name TEXT DEFAULT '',
        author_role TEXT DEFAULT '',
        author_avatar TEXT DEFAULT '',
        is_pinned BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `;

    // 6. Exchange Rates Table
    await sql`
      CREATE TABLE IF NOT EXISTS exchange_rates (
        currency VARCHAR(10) PRIMARY KEY,
        rate NUMERIC(18,4) NOT NULL,
        effective_date TEXT DEFAULT '',
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `;

    // 7. Finance Projects Table
    await sql`
      CREATE TABLE IF NOT EXISTS finance_projects (
        id VARCHAR(100) PRIMARY KEY,
        project_name TEXT NOT NULL,
        client_name TEXT DEFAULT '',
        country TEXT DEFAULT '',
        currency VARCHAR(10) DEFAULT 'USD',
        exchange_rate NUMERIC(18,4) DEFAULT 1.0,
        contract_value NUMERIC(18,2) DEFAULT 0,
        contract_value_native NUMERIC(18,2) DEFAULT 0,
        invoiced_amount NUMERIC(18,2) DEFAULT 0,
        invoiced_percent NUMERIC(18,2) DEFAULT 0,
        supplier_costs NUMERIC(18,2) DEFAULT 0,
        labor_costs NUMERIC(18,2) DEFAULT 0,
        gross_margin NUMERIC(18,2) DEFAULT 0,
        gross_margin_percent NUMERIC(18,2) DEFAULT 0,
        status VARCHAR(50) DEFAULT 'Healthy',
        unit TEXT DEFAULT '',
        po_number TEXT DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `;

    // 8. Client POs Table
    await sql`
      CREATE TABLE IF NOT EXISTS client_pos (
        id VARCHAR(100) PRIMARY KEY,
        po_number TEXT NOT NULL,
        issue_date TEXT DEFAULT '',
        client_name TEXT NOT NULL,
        flag TEXT DEFAULT '',
        country TEXT DEFAULT '',
        location TEXT DEFAULT '',
        import_export TEXT DEFAULT 'Export',
        expected_completion TEXT DEFAULT '',
        project_name TEXT DEFAULT '',
        notes TEXT DEFAULT '',
        scope TEXT DEFAULT '',
        total_value_native NUMERIC(18,2) DEFAULT 0,
        currency VARCHAR(10) DEFAULT 'USD',
        exchange_rate NUMERIC(18,4) DEFAULT 1.0,
        total_value_usd NUMERIC(18,2) DEFAULT 0,
        invoiced_native NUMERIC(18,2) DEFAULT 0,
        drawdown_percent NUMERIC(18,2) DEFAULT 0,
        remaining_native NUMERIC(18,2) DEFAULT 0,
        remaining_percent NUMERIC(18,2) DEFAULT 0,
        terms TEXT DEFAULT 'Net 30',
        status VARCHAR(50) DEFAULT 'Active',
        milestones JSONB DEFAULT '[]'::jsonb,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `;
    await sql`ALTER TABLE client_pos ADD COLUMN IF NOT EXISTS location TEXT DEFAULT '';`;
    await sql`ALTER TABLE client_pos ADD COLUMN IF NOT EXISTS import_export TEXT DEFAULT 'Export';`;
    await sql`ALTER TABLE client_pos ADD COLUMN IF NOT EXISTS expected_completion TEXT DEFAULT '';`;
    await sql`ALTER TABLE client_pos ADD COLUMN IF NOT EXISTS project_name TEXT DEFAULT '';`;
    await sql`ALTER TABLE client_pos ADD COLUMN IF NOT EXISTS notes TEXT DEFAULT '';`;

    // 9. Invoices Table
    await sql`
      CREATE TABLE IF NOT EXISTS invoices (
        id VARCHAR(100) PRIMARY KEY,
        invoice_number TEXT NOT NULL,
        linked_po TEXT DEFAULT '',
        client_name TEXT DEFAULT '',
        country TEXT DEFAULT '',
        issue_date TEXT DEFAULT '',
        due_date TEXT DEFAULT '',
        amount_native NUMERIC(18,2) DEFAULT 0,
        currency VARCHAR(10) DEFAULT 'USD',
        exchange_rate NUMERIC(18,4) DEFAULT 1.0,
        amount_usd NUMERIC(18,2) DEFAULT 0,
        received_usd NUMERIC(18,2) DEFAULT 0,
        balance_usd NUMERIC(18,2) DEFAULT 0,
        status VARCHAR(50) DEFAULT 'Pending',
        milestone TEXT DEFAULT '',
        tax_percent NUMERIC(18,2) DEFAULT 0,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `;

    // 10. Supplier POs Table
    await sql`
      CREATE TABLE IF NOT EXISTS supplier_pos (
        id VARCHAR(100) PRIMARY KEY,
        po_number TEXT NOT NULL,
        entity TEXT DEFAULT '',
        supplier_name TEXT NOT NULL,
        origin TEXT DEFAULT '',
        tax_id TEXT DEFAULT '',
        linked_project TEXT DEFAULT '',
        linked_client_po TEXT DEFAULT '',
        committed_usd NUMERIC(18,2) DEFAULT 0,
        committed_native NUMERIC(18,2) DEFAULT 0,
        currency VARCHAR(10) DEFAULT 'USD',
        exchange_rate NUMERIC(18,4) DEFAULT 1.0,
        billed_usd NUMERIC(18,2) DEFAULT 0,
        billed_percent NUMERIC(18,2) DEFAULT 0,
        paid_usd NUMERIC(18,2) DEFAULT 0,
        balance_usd NUMERIC(18,2) DEFAULT 0,
        payment_terms TEXT DEFAULT '',
        status VARCHAR(50) DEFAULT 'Open',
        items JSONB DEFAULT '[]'::jsonb,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `;

    // 11. Payments Received Table
    await sql`
      CREATE TABLE IF NOT EXISTS payments_received (
        id VARCHAR(100) PRIMARY KEY,
        date TEXT DEFAULT '',
        client_name TEXT DEFAULT '',
        invoice_number TEXT DEFAULT '',
        linked_po TEXT DEFAULT '',
        amount_native NUMERIC(18,2) DEFAULT 0,
        currency VARCHAR(10) DEFAULT 'USD',
        exchange_rate NUMERIC(18,4) DEFAULT 1.0,
        amount_usd NUMERIC(18,2) DEFAULT 0,
        mode TEXT DEFAULT '',
        reference TEXT DEFAULT '',
        status VARCHAR(50) DEFAULT 'Settled',
        notes TEXT DEFAULT '',
        account_id VARCHAR(100) DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `;

    // 12. Payments Made Table
    await sql`
      CREATE TABLE IF NOT EXISTS payments_made (
        id VARCHAR(100) PRIMARY KEY,
        date TEXT DEFAULT '',
        supplier_name TEXT DEFAULT '',
        supplier_po_number TEXT DEFAULT '',
        amount_native NUMERIC(18,2) DEFAULT 0,
        currency VARCHAR(10) DEFAULT 'USD',
        exchange_rate NUMERIC(18,4) DEFAULT 1.0,
        amount_usd NUMERIC(18,2) DEFAULT 0,
        mode TEXT DEFAULT '',
        reference TEXT DEFAULT '',
        status VARCHAR(50) DEFAULT 'Paid',
        notes TEXT DEFAULT '',
        account_id VARCHAR(100) DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `;

    // 13. Cash Accounts Table
    await sql`
      CREATE TABLE IF NOT EXISTS cash_accounts (
        id VARCHAR(100) PRIMARY KEY,
        account_name TEXT NOT NULL,
        account_type TEXT DEFAULT 'Bank Account',
        account_number TEXT DEFAULT '',
        bank_name TEXT DEFAULT '',
        entity TEXT DEFAULT '',
        currency VARCHAR(10) DEFAULT 'USD',
        exchange_rate NUMERIC(18,4) DEFAULT 1.0,
        opening_balance NUMERIC(18,2) DEFAULT 0,
        current_balance NUMERIC(18,2) DEFAULT 0,
        status VARCHAR(50) DEFAULT 'Active',
        is_primary BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `;

    // 14. Cash Transactions Table
    await sql`
      CREATE TABLE IF NOT EXISTS cash_transactions (
        id VARCHAR(100) PRIMARY KEY,
        date TEXT DEFAULT '',
        voucher_no TEXT DEFAULT '',
        type VARCHAR(50) DEFAULT 'Inflow',
        category TEXT DEFAULT '',
        account_id VARCHAR(100) DEFAULT '',
        account_name TEXT DEFAULT '',
        transfer_to_account_id VARCHAR(100) DEFAULT '',
        transfer_to_account_name TEXT DEFAULT '',
        entity TEXT DEFAULT '',
        counterparty TEXT DEFAULT '',
        description TEXT DEFAULT '',
        reference TEXT DEFAULT '',
        linked_invoice TEXT DEFAULT '',
        linked_po TEXT DEFAULT '',
        linked_payment_id VARCHAR(100) DEFAULT '',
        payment_mode TEXT DEFAULT '',
        currency VARCHAR(10) DEFAULT 'USD',
        exchange_rate NUMERIC(18,4) DEFAULT 1.0,
        amount_native NUMERIC(18,2) DEFAULT 0,
        amount_usd NUMERIC(18,2) DEFAULT 0,
        status VARCHAR(50) DEFAULT 'Reconciled',
        notes TEXT DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `;

    // 15. Master Directory Table
    await sql`
      CREATE TABLE IF NOT EXISTS master_directory (
        id VARCHAR(100) PRIMARY KEY,
        name TEXT NOT NULL,
        category VARCHAR(50) DEFAULT 'Client',
        classification VARCHAR(50) DEFAULT 'International',
        country TEXT DEFAULT '',
        avatar_text VARCHAR(10) DEFAULT '',
        department TEXT DEFAULT '',
        company_mail TEXT DEFAULT '',
        tax_id TEXT DEFAULT '',
        tax_description TEXT DEFAULT '',
        contact_person TEXT DEFAULT '',
        contact_email TEXT DEFAULT '',
        contact_phone TEXT DEFAULT '',
        contact TEXT DEFAULT '',
        stakeholders JSONB DEFAULT '[]'::jsonb,
        credit_terms TEXT DEFAULT '',
        credit_limit TEXT DEFAULT '',
        currency VARCHAR(10) DEFAULT 'USD',
        exchange_rate NUMERIC(18,4) DEFAULT 1.0,
        active_po_volume TEXT DEFAULT '',
        active_po_count INT DEFAULT 0,
        compliance TEXT DEFAULT '',
        docs_count INT DEFAULT 0,
        lifetime_billed TEXT DEFAULT '',
        unbilled_cap TEXT DEFAULT '',
        avg_dso TEXT DEFAULT '',
        bank_details JSONB DEFAULT '{}'::jsonb,
        attached_docs JSONB DEFAULT '[]'::jsonb,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `;

    // 16. Document Vault Table
    await sql`
      CREATE TABLE IF NOT EXISTS document_vault (
        id VARCHAR(100) PRIMARY KEY,
        title TEXT NOT NULL,
        category VARCHAR(50) DEFAULT 'General',
        entity_name TEXT DEFAULT '',
        file_type VARCHAR(20) DEFAULT 'PDF',
        size TEXT DEFAULT '',
        updated_date TEXT DEFAULT '',
        expiry_date TEXT DEFAULT '',
        hash TEXT DEFAULT '',
        tags JSONB DEFAULT '[]'::jsonb,
        url TEXT DEFAULT '',
        currency VARCHAR(10) DEFAULT 'USD',
        exchange_rate NUMERIC(18,4) DEFAULT 1.0,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `;

    // 17. Finance Audit Log Table
    await sql`
      CREATE TABLE IF NOT EXISTS finance_audit_logs (
        id VARCHAR(100) PRIMARY KEY,
        user_email VARCHAR(255) NOT NULL,
        user_name VARCHAR(255) DEFAULT '',
        action VARCHAR(50) NOT NULL,
        entity_type VARCHAR(50) NOT NULL,
        entity_id VARCHAR(100) NOT NULL,
        old_values JSONB DEFAULT '{}'::jsonb,
        new_values JSONB DEFAULT '{}'::jsonb,
        reason TEXT DEFAULT '',
        timestamp TIMESTAMPTZ DEFAULT NOW()
      );
    `;

    // 18. Finance Locked Periods Table
    await sql`
      CREATE TABLE IF NOT EXISTS finance_locked_periods (
        period VARCHAR(7) PRIMARY KEY,
        locked_at TIMESTAMPTZ DEFAULT NOW(),
        locked_by VARCHAR(255) NOT NULL,
        reason TEXT DEFAULT ''
      );
    `;

    // 19. Project Sprints Table
    await sql`
      CREATE TABLE IF NOT EXISTS project_sprints (
        id VARCHAR(100) PRIMARY KEY,
        project_id VARCHAR(100) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        code TEXT NOT NULL,
        name TEXT DEFAULT '',
        phase TEXT DEFAULT '',
        start_date TEXT,
        end_date TEXT,
        goal TEXT DEFAULT '',
        sort_order INT DEFAULT 0,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE (project_id, code)
      );
    `;

    // 20. Project Gates Table
    await sql`
      CREATE TABLE IF NOT EXISTS project_gates (
        id VARCHAR(100) PRIMARY KEY,
        project_id VARCHAR(100) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        code TEXT NOT NULL,
        name TEXT NOT NULL,
        phase TEXT DEFAULT '',
        target_date TEXT,
        approvers TEXT DEFAULT '',
        required_evidence TEXT DEFAULT '',
        exit_criteria TEXT DEFAULT '',
        percent_complete NUMERIC DEFAULT 0 CHECK (percent_complete BETWEEN 0 AND 100),
        actual_approval_date TEXT DEFAULT '',
        approved_by TEXT DEFAULT '',
        decision_notes TEXT DEFAULT '',
        notes_risk TEXT DEFAULT '',
        sort_order INT DEFAULT 0,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE (project_id, code)
      );
    `;

    // Idempotent column check for gate phase
    await sql`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns 
          WHERE table_name = 'project_gates' AND column_name = 'phase'
        ) THEN
          ALTER TABLE project_gates ADD COLUMN phase TEXT DEFAULT '';
        END IF;
      END $$;
    `;

    // 21. Project Sprint Tasks Table
    await sql`
      CREATE TABLE IF NOT EXISTS project_sprint_tasks (
        id VARCHAR(100) PRIMARY KEY,
        project_id VARCHAR(100) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        sprint_id VARCHAR(100) NOT NULL REFERENCES project_sprints(id) ON DELETE CASCADE,
        gate_id VARCHAR(100) REFERENCES project_gates(id) ON DELETE SET NULL,
        task_code TEXT NOT NULL,
        workstream TEXT DEFAULT '',
        title TEXT NOT NULL,
        planned_start TEXT,
        planned_finish TEXT,
        owner TEXT DEFAULT '',
        dependency TEXT DEFAULT '',
        weight NUMERIC DEFAULT 1 CHECK (weight >= 0),
        percent_complete NUMERIC DEFAULT 0 CHECK (percent_complete BETWEEN 0 AND 100),
        actual_completion_date TEXT DEFAULT '',
        planning_basis TEXT DEFAULT '',
        sort_order INT DEFAULT 0,
        created_by VARCHAR(100) DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE (project_id, task_code)
      );
    `;

    // 22. Project Gate Checklist Items Table
    await sql`
      CREATE TABLE IF NOT EXISTS project_gate_checklist_items (
        id VARCHAR(100) PRIMARY KEY,
        gate_id VARCHAR(100) NOT NULL REFERENCES project_gates(id) ON DELETE CASCADE,
        project_id VARCHAR(100) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        label TEXT NOT NULL,
        is_done BOOLEAN DEFAULT FALSE,
        done_by TEXT DEFAULT '',
        done_at TIMESTAMPTZ,
        sort_order INT DEFAULT 0
      );
    `;

    // 23. Project Plan Audit Logs Table
    await sql`
      CREATE TABLE IF NOT EXISTS project_plan_audit_logs (
        id VARCHAR(100) PRIMARY KEY,
        project_id VARCHAR(100) NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id VARCHAR(100),
        action TEXT NOT NULL,
        field TEXT DEFAULT '',
        old_value TEXT DEFAULT '',
        new_value TEXT DEFAULT '',
        actor_id VARCHAR(100),
        actor_email TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `;

    // Project Plan Indexes
    try {
      await sql`CREATE INDEX IF NOT EXISTS idx_project_sprints_project_id ON project_sprints(project_id);`;
      await sql`CREATE INDEX IF NOT EXISTS idx_project_sprint_tasks_project_id ON project_sprint_tasks(project_id);`;
      await sql`CREATE INDEX IF NOT EXISTS idx_project_sprint_tasks_sprint_id ON project_sprint_tasks(sprint_id);`;
      await sql`CREATE INDEX IF NOT EXISTS idx_project_sprint_tasks_gate_id ON project_sprint_tasks(gate_id);`;
      await sql`CREATE INDEX IF NOT EXISTS idx_project_gates_project_id ON project_gates(project_id);`;
      await sql`CREATE INDEX IF NOT EXISTS idx_project_gate_checklist_items_gate_id ON project_gate_checklist_items(gate_id);`;
      await sql`CREATE INDEX IF NOT EXISTS idx_project_gate_checklist_items_project_id ON project_gate_checklist_items(project_id);`;
      await sql`CREATE INDEX IF NOT EXISTS idx_project_plan_audit_logs_project_created ON project_plan_audit_logs(project_id, created_at DESC);`;
    } catch (idxErr) {
      console.warn('[DB] Plan index creation notice:', idxErr?.message || idxErr);
    }

    // Schema Migrations for Foreign Keys & Metadata
    try {
      await sql`ALTER TABLE cash_transactions ADD COLUMN IF NOT EXISTS linked_payment_id VARCHAR(100) DEFAULT '';`;
      await sql`ALTER TABLE exchange_rates ADD COLUMN IF NOT EXISTS effective_date TEXT DEFAULT '';`;
      await sql`ALTER TABLE invoices ADD COLUMN IF NOT EXISTS void_reason TEXT DEFAULT '';`;
      await sql`ALTER TABLE invoices ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ;`;
      await sql`ALTER TABLE invoices ADD COLUMN IF NOT EXISTS voided_by TEXT DEFAULT '';`;
      await sql`ALTER TABLE client_pos ADD COLUMN IF NOT EXISTS void_reason TEXT DEFAULT '';`;
      await sql`ALTER TABLE client_pos ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ;`;
      await sql`ALTER TABLE client_pos ADD COLUMN IF NOT EXISTS voided_by TEXT DEFAULT '';`;
      await sql`ALTER TABLE supplier_pos ADD COLUMN IF NOT EXISTS void_reason TEXT DEFAULT '';`;
      await sql`ALTER TABLE supplier_pos ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ;`;
      await sql`ALTER TABLE supplier_pos ADD COLUMN IF NOT EXISTS voided_by TEXT DEFAULT '';`;

      // Supplier Invoices & AP settlements
      await sql`ALTER TABLE payments_made ADD COLUMN IF NOT EXISTS supplier_invoice_number TEXT DEFAULT '';`;
      await sql`ALTER TABLE payments_made ADD COLUMN IF NOT EXISTS supplier_invoice_id VARCHAR(100) DEFAULT '';`;
      await sql`
        CREATE TABLE IF NOT EXISTS supplier_invoices (
          id VARCHAR(100) PRIMARY KEY,
          invoice_number TEXT NOT NULL,
          supplier_reference TEXT DEFAULT '',
          supplier_po_id VARCHAR(100),
          supplier_po_number TEXT DEFAULT '',
          supplier_name TEXT NOT NULL,
          issue_date TEXT DEFAULT '',
          due_date TEXT DEFAULT '',
          payment_terms TEXT DEFAULT 'Net 30',
          amount_native NUMERIC(18,2) DEFAULT 0,
          currency VARCHAR(10) DEFAULT 'USD',
          exchange_rate NUMERIC(18,4) DEFAULT 1.0,
          amount_usd NUMERIC(18,2) DEFAULT 0,
          tax_percent NUMERIC(18,2) DEFAULT 0,
          paid_usd NUMERIC(18,2) DEFAULT 0,
          balance_usd NUMERIC(18,2) DEFAULT 0,
          status VARCHAR(50) DEFAULT 'Unpaid',
          match_status VARCHAR(50) DEFAULT 'Pending',
          milestone_or_item TEXT DEFAULT '',
          line_items JSONB DEFAULT '[]'::jsonb,
          attachment_url TEXT DEFAULT '',
          notes TEXT DEFAULT '',
          rejection_reason TEXT DEFAULT '',
          rejected_at TIMESTAMPTZ,
          rejected_by TEXT DEFAULT '',
          void_reason TEXT DEFAULT '',
          voided_at TIMESTAMPTZ,
          voided_by TEXT DEFAULT '',
          created_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
      `;
      await sql`ALTER TABLE supplier_invoices ADD COLUMN IF NOT EXISTS supplier_reference TEXT DEFAULT '';`;
      await sql`ALTER TABLE supplier_invoices ADD COLUMN IF NOT EXISTS payment_terms TEXT DEFAULT 'Net 30';`;
      await sql`ALTER TABLE supplier_invoices ADD COLUMN IF NOT EXISTS line_items JSONB DEFAULT '[]'::jsonb;`;
      await sql`ALTER TABLE supplier_invoices ADD COLUMN IF NOT EXISTS attachment_url TEXT DEFAULT '';`;
      await sql`ALTER TABLE supplier_invoices ADD COLUMN IF NOT EXISTS rejection_reason TEXT DEFAULT '';`;
      await sql`ALTER TABLE supplier_invoices ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMPTZ;`;
      await sql`ALTER TABLE supplier_invoices ADD COLUMN IF NOT EXISTS rejected_by TEXT DEFAULT '';`;
      await sql`CREATE INDEX IF NOT EXISTS idx_supplier_invoices_supplier ON supplier_invoices(supplier_name);`;
      await sql`CREATE INDEX IF NOT EXISTS idx_supplier_invoices_po ON supplier_invoices(supplier_po_number);`;

      if (process.env.SEED_FINANCE === 'true') {
        const sinvCount = await sql`SELECT COUNT(*)::int as count FROM supplier_invoices;`;
        if (sinvCount[0]?.count === 0 && seedFinance.INITIAL_SUPPLIER_INVOICES) {
          for (const sinv of seedFinance.INITIAL_SUPPLIER_INVOICES) {
            await sql`
              INSERT INTO supplier_invoices (
                id, invoice_number, supplier_po_id, supplier_po_number, supplier_name,
                issue_date, due_date, amount_native, currency, exchange_rate, amount_usd,
                tax_percent, paid_usd, balance_usd, status, match_status, milestone_or_item, notes
              ) VALUES (
                ${sinv.id}, ${sinv.invoiceNumber}, ${sinv.supplierPoId || ''}, ${sinv.supplierPoNumber || ''},
                ${sinv.supplierName}, ${sinv.issueDate || ''}, ${sinv.dueDate || ''}, ${sinv.amountNative || 0},
                ${sinv.currency || 'USD'}, ${sinv.exchangeRate || 1.0}, ${sinv.amountUsd || 0},
                ${sinv.taxPercent || 0}, ${sinv.paidUsd || 0}, ${sinv.balanceUsd || 0},
                ${sinv.status || 'Unpaid'}, ${sinv.matchStatus || 'Pending'}, ${sinv.milestoneOrItem || ''}, ${sinv.notes || ''}
              ) ON CONFLICT (id) DO NOTHING;
            `;
          }
        }
      }

      // 24. Receipt Allocations & AR Collections Multi-Invoice Lifecycle
      await sql`ALTER TABLE payments_received ADD COLUMN IF NOT EXISTS receipt_number TEXT DEFAULT '';`;
      await sql`ALTER TABLE payments_received ADD COLUMN IF NOT EXISTS client_id VARCHAR(100) DEFAULT '';`;
      await sql`ALTER TABLE payments_received ADD COLUMN IF NOT EXISTS allocated_amount_native NUMERIC(18,2) DEFAULT 0;`;
      await sql`ALTER TABLE payments_received ADD COLUMN IF NOT EXISTS allocated_amount_usd NUMERIC(18,2) DEFAULT 0;`;
      await sql`ALTER TABLE payments_received ADD COLUMN IF NOT EXISTS unallocated_amount_native NUMERIC(18,2) DEFAULT 0;`;
      await sql`ALTER TABLE payments_received ADD COLUMN IF NOT EXISTS unallocated_amount_usd NUMERIC(18,2) DEFAULT 0;`;
      await sql`ALTER TABLE payments_received ADD COLUMN IF NOT EXISTS allocations JSONB DEFAULT '[]'::jsonb;`;
      await sql`ALTER TABLE payments_received ADD COLUMN IF NOT EXISTS void_reason TEXT DEFAULT '';`;
      await sql`ALTER TABLE payments_received ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ;`;
      await sql`ALTER TABLE payments_received ADD COLUMN IF NOT EXISTS voided_by TEXT DEFAULT '';`;

      // 25. Payments Made / AP Supplier Disbursements Approval Lifecycle & Multi-Bill Allocations
      await sql`ALTER TABLE payments_made ADD COLUMN IF NOT EXISTS approval_status VARCHAR(50) DEFAULT 'Approved';`;
      await sql`ALTER TABLE payments_made ADD COLUMN IF NOT EXISTS scheduled_date TEXT DEFAULT '';`;
      await sql`ALTER TABLE payments_made ADD COLUMN IF NOT EXISTS allocated_amount_native NUMERIC(18,2) DEFAULT 0;`;
      await sql`ALTER TABLE payments_made ADD COLUMN IF NOT EXISTS allocated_amount_usd NUMERIC(18,2) DEFAULT 0;`;
      await sql`ALTER TABLE payments_made ADD COLUMN IF NOT EXISTS unallocated_amount_native NUMERIC(18,2) DEFAULT 0;`;
      await sql`ALTER TABLE payments_made ADD COLUMN IF NOT EXISTS unallocated_amount_usd NUMERIC(18,2) DEFAULT 0;`;
      await sql`ALTER TABLE payments_made ADD COLUMN IF NOT EXISTS allocations JSONB DEFAULT '[]'::jsonb;`;
      await sql`ALTER TABLE payments_made ADD COLUMN IF NOT EXISTS rejection_reason TEXT DEFAULT '';`;
      await sql`ALTER TABLE payments_made ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMPTZ;`;
      await sql`ALTER TABLE payments_made ADD COLUMN IF NOT EXISTS rejected_by TEXT DEFAULT '';`;
      await sql`ALTER TABLE payments_made ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;`;
      await sql`ALTER TABLE payments_made ADD COLUMN IF NOT EXISTS approved_by TEXT DEFAULT '';`;
      await sql`ALTER TABLE payments_made ADD COLUMN IF NOT EXISTS void_reason TEXT DEFAULT '';`;
      await sql`ALTER TABLE payments_made ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ;`;
      await sql`ALTER TABLE payments_made ADD COLUMN IF NOT EXISTS voided_by TEXT DEFAULT '';`;

      // Backfill migration for existing payments_made records
      await sql`
        UPDATE payments_made
        SET 
          allocated_amount_native = amount_native,
          allocated_amount_usd = amount_usd,
          unallocated_amount_native = 0,
          unallocated_amount_usd = 0,
          approval_status = COALESCE(NULLIF(approval_status, ''), 'Approved'),
          allocations = CASE 
            WHEN supplier_invoice_number != '' AND (allocations IS NULL OR jsonb_array_length(allocations) = 0) THEN
              jsonb_build_array(
                jsonb_build_object(
                  'invoiceNumber', supplier_invoice_number,
                  'invoiceId', supplier_invoice_id,
                  'allocatedAmountNative', amount_native,
                  'allocatedAmountUsd', amount_usd,
                  'currency', currency,
                  'exchangeRate', exchange_rate
                )
              )
            ELSE COALESCE(allocations, '[]'::jsonb)
          END
        WHERE allocations IS NULL OR jsonb_array_length(allocations) = 0;
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS receipt_allocations (
          id VARCHAR(100) PRIMARY KEY,
          receipt_id VARCHAR(100) NOT NULL,
          invoice_id VARCHAR(100) DEFAULT '',
          invoice_number VARCHAR(100) NOT NULL,
          client_name TEXT DEFAULT '',
          allocated_amount_native NUMERIC(18,2) NOT NULL,
          currency VARCHAR(10) DEFAULT 'USD',
          exchange_rate NUMERIC(18,4) DEFAULT 1.0,
          allocated_amount_usd NUMERIC(18,2) NOT NULL,
          allocation_date TEXT DEFAULT '',
          notes TEXT DEFAULT '',
          created_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
      `;
      await sql`CREATE INDEX IF NOT EXISTS idx_receipt_allocations_receipt ON receipt_allocations(receipt_id);`;
      await sql`CREATE INDEX IF NOT EXISTS idx_receipt_allocations_invoice ON receipt_allocations(invoice_number);`;

      // Backfill migration for existing payments_received records to ensure full backward compatibility
      await sql`
        UPDATE payments_received
        SET
          receipt_number = COALESCE(NULLIF(receipt_number, ''), id),
          allocated_amount_native = amount_native,
          allocated_amount_usd = amount_usd,
          unallocated_amount_native = 0,
          unallocated_amount_usd = 0,
          allocations = jsonb_build_array(
            jsonb_build_object(
              'id', 'ALC-' || id,
              'receiptId', id,
              'invoiceNumber', invoice_number,
              'allocatedAmountNative', amount_native,
              'allocatedAmountUsd', amount_usd,
              'currency', currency,
              'exchangeRate', exchange_rate
            )
          )
        WHERE (allocations IS NULL OR allocations = '[]'::jsonb) AND invoice_number != '' AND invoice_number IS NOT NULL;
      `;

      await sql`
        UPDATE payments_received
        SET
          receipt_number = COALESCE(NULLIF(receipt_number, ''), id),
          allocated_amount_native = 0,
          allocated_amount_usd = 0,
          unallocated_amount_native = amount_native,
          unallocated_amount_usd = amount_usd,
          status = 'Unallocated'
        WHERE (allocations IS NULL OR allocations = '[]'::jsonb) AND (invoice_number = '' OR invoice_number IS NULL);
      `;

      await sql`
        INSERT INTO receipt_allocations (
          id, receipt_id, invoice_number, client_name, allocated_amount_native, currency, exchange_rate, allocated_amount_usd, allocation_date
        )
        SELECT
          'ALC-' || id, id, invoice_number, client_name, amount_native, currency, exchange_rate, amount_usd, date
        FROM payments_received
        WHERE invoice_number != '' AND invoice_number IS NOT NULL
        ON CONFLICT (id) DO NOTHING;
      `;

      // -----------------------------------------------------------------------
      // 25. Dynamic RBAC Schema: modules, roles, permissions, role_permissions,
      //     user_role_assignments, user_account_status, security_audit_events
      // -----------------------------------------------------------------------
      await sql`
        CREATE TABLE IF NOT EXISTS modules (
          id VARCHAR(100) PRIMARY KEY,
          name TEXT NOT NULL,
          code VARCHAR(100) UNIQUE NOT NULL,
          description TEXT DEFAULT '',
          icon TEXT DEFAULT '',
          order_index INT DEFAULT 0,
          is_active BOOLEAN DEFAULT TRUE,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS roles (
          id VARCHAR(100) PRIMARY KEY,
          name VARCHAR(100) UNIQUE NOT NULL,
          description TEXT DEFAULT '',
          is_system BOOLEAN DEFAULT FALSE,
          is_active BOOLEAN DEFAULT TRUE,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS permissions (
          id VARCHAR(100) PRIMARY KEY,
          action VARCHAR(100) NOT NULL,
          subject VARCHAR(100) NOT NULL,
          description TEXT DEFAULT '',
          module_id VARCHAR(100) REFERENCES modules(id) ON DELETE SET NULL,
          is_active BOOLEAN DEFAULT TRUE,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          UNIQUE(action, subject)
        );
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS role_permissions (
          role_id VARCHAR(100) REFERENCES roles(id) ON DELETE CASCADE,
          permission_id VARCHAR(100) REFERENCES permissions(id) ON DELETE CASCADE,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          PRIMARY KEY (role_id, permission_id)
        );
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS user_role_assignments (
          user_id VARCHAR(100) REFERENCES employees(id) ON DELETE CASCADE,
          role_id VARCHAR(100) REFERENCES roles(id) ON DELETE CASCADE,
          assigned_at TIMESTAMPTZ DEFAULT NOW(),
          PRIMARY KEY (user_id, role_id)
        );
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS user_account_status (
          user_id VARCHAR(100) PRIMARY KEY REFERENCES employees(id) ON DELETE CASCADE,
          is_active BOOLEAN DEFAULT TRUE,
          must_change_password BOOLEAN DEFAULT FALSE,
          activation_status VARCHAR(50) DEFAULT 'ACTIVE',
          last_login_at TIMESTAMPTZ DEFAULT NULL,
          failed_login_count INT DEFAULT 0,
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS security_audit_events (
          id VARCHAR(100) PRIMARY KEY,
          kind VARCHAR(50) NOT NULL,
          actor_id VARCHAR(100),
          actor_email VARCHAR(255),
          route TEXT NOT NULL,
          method VARCHAR(20) NOT NULL,
          required_check JSONB DEFAULT '{}'::jsonb,
          details TEXT DEFAULT '',
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
      `;
      await sql`CREATE INDEX IF NOT EXISTS idx_security_audit_events_created ON security_audit_events(created_at DESC);`;
      await sql`CREATE INDEX IF NOT EXISTS idx_user_role_assignments_role ON user_role_assignments(role_id);`;

      // Seed default modules
      await sql`
        INSERT INTO modules (id, name, code, description, icon, order_index) VALUES
        ('mod_dash', 'Dashboard', 'dashboard', 'Executive overview and KPIs', 'dashboard', 1),
        ('mod_proj', 'Projects & Sprints', 'projects', 'Project delivery, tasks, and sprint plans', 'folder', 2),
        ('mod_fin', 'Finance & Accounting', 'finance', 'Invoices, bills, payments, and ledgers', 'account_balance', 3),
        ('mod_master', 'Master Data', 'master_data', 'Client, supplier, and organizational records', 'database', 4),
        ('mod_users', 'User Management', 'users', 'User accounts and activation status', 'group', 5),
        ('mod_roles', 'Roles & Permissions', 'roles', 'Access policies and role assignments', 'security', 6),
        ('mod_audit', 'Security Audit', 'audit', 'Security audit trail and denial events', 'history', 7)
        ON CONFLICT (id) DO NOTHING;
      `;

      // Seed default permissions
      await sql`
        INSERT INTO permissions (id, action, subject, description, module_id) VALUES
        ('perm_admin_manage', 'manage', 'admin', 'Super-admin unrestricted bypass and system management', 'mod_roles'),
        ('perm_users_manage', 'manage', 'users', 'Create, edit, toggle users, and assign multiple roles', 'mod_users'),
        ('perm_users_view', 'view', 'users', 'View user directory, profiles, and account details', 'mod_users'),
        ('perm_roles_manage', 'manage', 'roles', 'Create custom roles, edit roles and toggle permission matrix', 'mod_roles'),
        ('perm_roles_view', 'view', 'roles', 'View roles and permission definitions', 'mod_roles'),
        ('perm_projects_manage', 'manage', 'projects', 'Create, edit, delete projects, tasks, and sprint plans', 'mod_proj'),
        ('perm_projects_view', 'view', 'projects', 'View projects, tasks, and sprint plans', 'mod_proj'),
        ('perm_finance_manage', 'manage', 'finance', 'Manage invoices, bills, disbursements, and accounting records', 'mod_fin'),
        ('perm_finance_view', 'view', 'finance', 'View finance ledgers, aging cohorts, and statements', 'mod_fin'),
        ('perm_master_manage', 'manage', 'master_data', 'Manage client and supplier master directory records', 'mod_master'),
        ('perm_master_view', 'view', 'master_data', 'View master registry directories', 'mod_master'),
        ('perm_audit_read', 'read', 'audit', 'Read security audit trail and access denial events', 'mod_audit'),
        ('perm_reports_view', 'view', 'reports', 'Generate and export financial and operational reports', 'mod_dash')
        ON CONFLICT (action, subject) DO NOTHING;
      `;

      // Seed built-in system roles
      await sql`
        INSERT INTO roles (id, name, description, is_system, is_active) VALUES
        ('role_admin', 'Admin', 'Super-administrator with unrestricted authority and security management', true, true),
        ('role_pm', 'Project Manager', 'Oversee project execution, stage gates, and sprint planning', true, true),
        ('role_fin', 'Finance Manager', 'Manage AR/AP workflows, supplier bills, payment allocations, and ledger audits', true, true),
        ('role_member', 'Member', 'General team member with standard task collaboration access', true, true),
        ('role_viewer', 'Viewer', 'Read-only access across assigned projects and directories', true, true)
        ON CONFLICT (name) DO NOTHING;
      `;

      // Seed role_permissions join
      // Admin gets all permissions
      await sql`
        INSERT INTO role_permissions (role_id, permission_id)
        SELECT 'role_admin', id FROM permissions
        ON CONFLICT (role_id, permission_id) DO NOTHING;
      `;

      // Project Manager permissions
      await sql`
        INSERT INTO role_permissions (role_id, permission_id)
        SELECT 'role_pm', id FROM permissions
        WHERE subject IN ('projects', 'reports', 'master_data', 'users') AND action IN ('manage', 'view')
           OR (subject = 'finance' AND action = 'view')
        ON CONFLICT (role_id, permission_id) DO NOTHING;
      `;

      // Finance Manager permissions
      await sql`
        INSERT INTO role_permissions (role_id, permission_id)
        SELECT 'role_fin', id FROM permissions
        WHERE subject IN ('finance', 'master_data', 'reports')
           OR (subject = 'projects' AND action = 'view')
           OR (subject = 'users' AND action = 'view')
        ON CONFLICT (role_id, permission_id) DO NOTHING;
      `;

      // Member permissions
      await sql`
        INSERT INTO role_permissions (role_id, permission_id)
        SELECT 'role_member', id FROM permissions
        WHERE (subject = 'projects' AND action IN ('view', 'manage'))
           OR (subject = 'master_data' AND action = 'view')
        ON CONFLICT (role_id, permission_id) DO NOTHING;
      `;

      // Viewer permissions
      await sql`
        INSERT INTO role_permissions (role_id, permission_id)
        SELECT 'role_viewer', id FROM permissions
        WHERE action = 'view'
        ON CONFLICT (role_id, permission_id) DO NOTHING;
      `;

      // Backfill user_account_status for existing employees
      await sql`
        INSERT INTO user_account_status (user_id, is_active, must_change_password, activation_status)
        SELECT id, true, false, 'ACTIVE'
        FROM employees
        ON CONFLICT (user_id) DO NOTHING;
      `;

      // Backfill user_role_assignments for existing employees
      await sql`
        INSERT INTO user_role_assignments (user_id, role_id)
        SELECT
          e.id,
          CASE
            WHEN e.is_admin = true OR LOWER(e.role) = 'admin' THEN 'role_admin'
            WHEN LOWER(e.role) LIKE '%project manager%' THEN 'role_pm'
            WHEN LOWER(e.role) LIKE '%finance%' THEN 'role_fin'
            WHEN LOWER(e.role) = 'viewer' THEN 'role_viewer'
            ELSE 'role_member'
          END
        FROM employees e
        ON CONFLICT (user_id, role_id) DO NOTHING;
      `;
    } catch (migErr) {
      console.warn('[DB] Schema migration notice:', migErr?.message || migErr);
    }

    // Check if initial seeding is needed
    const empCount = await sql`SELECT COUNT(*)::int as count FROM employees;`;
    if (empCount[0]?.count === 0) {
      console.log('[DB] Seeding initial data into Neon PostgreSQL...');
      // Seed default admin and team with bcrypt password
      const initialSeedHash = await bcrypt.hash('swastik', 10);
      
      await sql`
        INSERT INTO employees (id, full_name, email, role, avatar, password_hash) VALUES
        ('1', 'Swastik Kumar', 'swastikk005@gmail.com', 'Admin', 'https://i.pravatar.cc/150?u=swastik', ${initialSeedHash}),
        ('2', 'Amara Patel', 'amara@example.com', 'Designer', 'https://i.pravatar.cc/150?u=amara', ${initialSeedHash}),
        ('3', 'Liam Chen', 'liam@example.com', 'Engineer', 'https://i.pravatar.cc/150?u=liam', ${initialSeedHash}),
        ('4', 'Noor Hassan', 'noor@example.com', 'Engineer', 'https://i.pravatar.cc/150?u=noor', ${initialSeedHash})
        ON CONFLICT (id) DO NOTHING;
      `;

      await sql`
        INSERT INTO projects (id, name, assignee_id, assignee_ids, status, start_date, end_date, start_value, end_value, progress) VALUES
        ('p1', 'Public launch of iOS app', '1', '["1"]'::jsonb, 'In progress', '2025-04-09', '2025-04-30', 0, 100, 0.5),
        ('p2', 'Revamp new hire onboarding', '', '[]'::jsonb, 'Done', '2025-01-20', '2025-02-04', 0, 100, 1.0),
        ('p3', 'Quarterly sales planning', '', '[]'::jsonb, 'Not started', '2025-03-24', '2025-03-28', 0, 100, 0)
        ON CONFLICT (id) DO NOTHING;
      `;

      await sql`
        INSERT INTO tasks (id, name, project_id, assignee_id, assignee_ids, status, due_date, priority, description) VALUES
        ('t1', 'Design homepage hero', 'p1', '2', '["2"]'::jsonb, 'In progress', '2026-07-20', 'High', 'New hero section with gradient.'),
        ('t5', 'iOS Beta TestFlight build', 'p1', '1', '["1"]'::jsonb, 'Done', '2026-07-10', 'High', 'TestFlight build submitted and approved.'),
        ('t2', 'Set up CI pipeline', 'p3', '3', '["3"]'::jsonb, 'Not started', '2026-07-25', 'Medium', 'GitHub Actions for lint + test.'),
        ('t3', 'Write API docs', 'p2', '4', '["4"]'::jsonb, 'Done', '2026-07-05', 'Low', 'Document the v1 endpoints.'),
        ('t4', 'User interview synthesis', 'p1', '1', '["1"]'::jsonb, 'In progress', '2026-07-18', 'Medium', 'Summarize 10 interviews.')
        ON CONFLICT (id) DO NOTHING;
      `;

      await sql`
        INSERT INTO meetings (id, name, attendee_id, attendee_ids, date_time, status, url) VALUES
        ('m1', 'Sprint Planning', '1', '["1"]'::jsonb, '2026-07-13T09:00:00.000Z', 'Done', 'https://meet.example.com/sprint'),
        ('m2', 'Design Review', '2', '["2"]'::jsonb, '2026-07-20T14:30:00.000Z', 'Not started', ''),
        ('m3', '1:1 with Liam', '3', '["3"]'::jsonb, '2026-07-17T11:00:00.000Z', 'In progress', 'https://meet.example.com/11')
        ON CONFLICT (id) DO NOTHING;
      `;
      console.log('[DB] Seeding completed successfully.');
    }

    if (process.env.SEED_FINANCE === 'true') {
      const finCount = await sql`SELECT COUNT(*)::int as count FROM finance_projects;`;
      if (finCount[0]?.count === 0) {
        console.log('[DB] SEED_FINANCE=true: Seeding finance suite data into Neon PostgreSQL...');
        await seedFinanceData();
        console.log('[DB] Finance suite seeding completed.');
      }
    }

    await sql`
      CREATE TABLE IF NOT EXISTS app_schema_meta (
        key VARCHAR(100) PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `;
    await sql`
      INSERT INTO app_schema_meta (key, value, updated_at)
      VALUES ('schema_version', ${SCHEMA_VERSION}, NOW())
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW();
    `;

    isInitialized = true;
    console.log(`[DB] Neon PostgreSQL schema ready (${SCHEMA_VERSION}).`);
  } catch (err) {
    initPromise = null;
    console.error('[DB] Schema initialization error:', err);
    throw err;
  }
  })();

  return initPromise;
}

// Data retrieval for client hydration
export async function getBootstrapData() {
  await initDb();
  let docRows = [];
  const [empRows, projRows, taskRows, meetRows] = await Promise.all([
    sql`SELECT * FROM employees ORDER BY created_at ASC`,
    sql`SELECT * FROM projects ORDER BY created_at ASC`,
    sql`SELECT * FROM tasks ORDER BY created_at ASC`,
    sql`SELECT * FROM meetings ORDER BY created_at ASC`
  ]);

  try {
    docRows = await sql`SELECT * FROM docs ORDER BY created_at DESC`;
  } catch {
    docRows = [];
  }

  return {
    employees: empRows.map(toEmployeeDto),
    projects: projRows.map(toProjectDto),
    tasks: taskRows.map(toTaskDto),
    meetings: meetRows.map(toMeetingDto),
    docs: docRows.map(toDocDto)
  };
}

// Project Operations
export async function createProjectRecord(project, tasks = []) {
  await initDb();
  const id = project.id || ('proj_' + Date.now() + Math.random().toString(36).substring(2, 6));
  const assigneeIdsJson = JSON.stringify(Array.isArray(project.assigneeIds) ? project.assigneeIds : []);
  const assigneeId = (project.assigneeIds && project.assigneeIds[0]) || project.assigneeId || '';
  
  // Calculate progress based on tasks if present
  let progress = Number(project.progress) || 0;
  if (tasks.length > 0) {
    const doneCount = tasks.filter(t => t.status === 'Done').length;
    progress = doneCount / tasks.length;
  }
  let status = progress === 1 ? 'Done' : (progress === 0 ? 'Not started' : (project.status || 'In progress'));

  const clientName = project.clientName || '';
  const contactDesignation = project.contactDesignation || project.clientDesignation || '';
  const pocName = project.pocName || project.pointOfContactName || '';
  const refererName = project.refererName || '';
  const contactNumber = project.contactNumber || project.contactPhone || '';
  const contactEmail = project.contactEmail || '';
  const projectManagerId = project.projectManagerId || project.createdBy || '';
  const projectManagerName = project.projectManagerName || '';
  const createdBy = project.createdBy || projectManagerId || project.creatorId || '';

  await sql`
    INSERT INTO projects (
      id, name, created_by, project_manager_id, project_manager_name, client_name, contact_designation, client_designation, poc_name, referer_name, contact_number, contact_email, status, start_date, end_date, start_value, end_value, progress, assignee_ids, assignee_id
    ) VALUES (
      ${id}, ${project.name}, ${createdBy}, ${projectManagerId}, ${projectManagerName}, ${clientName}, ${contactDesignation}, ${contactDesignation}, ${pocName}, ${refererName}, ${contactNumber}, ${contactEmail}, ${status}, ${project.startDate || ''}, ${project.endDate || ''},
      0, 100, ${progress}, ${assigneeIdsJson}::jsonb, ${assigneeId}
    )
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      created_by = COALESCE(NULLIF(EXCLUDED.created_by, ''), projects.created_by),
      project_manager_id = EXCLUDED.project_manager_id,
      project_manager_name = EXCLUDED.project_manager_name,
      client_name = EXCLUDED.client_name,
      contact_designation = EXCLUDED.contact_designation,
      client_designation = EXCLUDED.client_designation,
      poc_name = EXCLUDED.poc_name,
      referer_name = EXCLUDED.referer_name,
      contact_number = EXCLUDED.contact_number,
      contact_email = EXCLUDED.contact_email,
      status = EXCLUDED.status,
      start_date = EXCLUDED.start_date,
      end_date = EXCLUDED.end_date,
      progress = EXCLUDED.progress,
      assignee_ids = EXCLUDED.assignee_ids,
      assignee_id = EXCLUDED.assignee_id;
  `;

  // Insert or update bundled tasks
  for (const t of tasks) {
    const tId = t.id && !t.id.startsWith('temp_') ? t.id : ('task_' + Date.now() + Math.random().toString(36).substring(2, 6));
    const tAssigneeIdsJson = JSON.stringify(Array.isArray(t.assigneeIds) ? t.assigneeIds : []);
    const tAssigneeId = (t.assigneeIds && t.assigneeIds[0]) || t.assigneeId || '';
    const tParentId = t.parentId ? String(t.parentId) : null;

    await sql`
      INSERT INTO tasks (
        id, name, project_id, parent_id, status, due_date, priority, description, assignee_ids, assignee_id, completed_date
      ) VALUES (
        ${tId}, ${t.name}, ${id}, ${tParentId}, ${t.status || 'Not started'}, ${t.dueDate || ''},
        ${t.priority || 'Medium'}, ${t.description || ''}, ${tAssigneeIdsJson}::jsonb, ${tAssigneeId}, ${t.completedDate || (t.status === 'Done' ? (t.dueDate || '') : '')}
      )
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        project_id = EXCLUDED.project_id,
        parent_id = EXCLUDED.parent_id,
        status = EXCLUDED.status,
        due_date = EXCLUDED.due_date,
        priority = EXCLUDED.priority,
        description = EXCLUDED.description,
        assignee_ids = EXCLUDED.assignee_ids,
        assignee_id = EXCLUDED.assignee_id,
        completed_date = EXCLUDED.completed_date;
    `;
  }

  const saved = await sql`SELECT * FROM projects WHERE id = ${id}`;
  return toProjectDto(saved[0]);
}

export async function updateProjectRecord(id, updates) {
  await initDb();
  const existing = await sql`SELECT * FROM projects WHERE id = ${id}`;
  if (!existing || existing.length === 0) return null;

  const current = existing[0];
  const name = updates.name !== undefined ? updates.name : current.name;
  const projectManagerId = updates.projectManagerId !== undefined ? updates.projectManagerId : (current.project_manager_id || current.created_by || '');
  const projectManagerName = updates.projectManagerName !== undefined ? updates.projectManagerName : (current.project_manager_name || '');
  const createdBy = updates.createdBy !== undefined ? updates.createdBy : (projectManagerId || current.created_by || '');
  let progress = updates.progress !== undefined ? Number(updates.progress) : Number(current.progress);
  let status = updates.status !== undefined ? updates.status : current.status;

  if (progress === 0) status = 'Not started';
  else if (progress === 1) status = 'Done';
  else if (status === 'Not started' && progress > 0) status = 'In progress';

  const startDate = updates.startDate !== undefined ? updates.startDate : current.start_date;
  const endDate = updates.endDate !== undefined ? updates.endDate : current.end_date;
  const assigneeIds = updates.assigneeIds !== undefined ? updates.assigneeIds : (current.assignee_ids || []);
  const assigneeIdsJson = JSON.stringify(Array.isArray(assigneeIds) ? assigneeIds : []);
  const assigneeId = updates.assigneeId !== undefined ? updates.assigneeId : ((assigneeIds && assigneeIds[0]) || current.assignee_id || '');

  const clientName = updates.clientName !== undefined ? updates.clientName : (current.client_name || '');
  const contactDesignation = updates.contactDesignation !== undefined ? updates.contactDesignation : (updates.clientDesignation !== undefined ? updates.clientDesignation : (current.contact_designation || current.client_designation || ''));
  const pocName = updates.pocName !== undefined ? updates.pocName : (current.poc_name || '');
  const refererName = updates.refererName !== undefined ? updates.refererName : (current.referer_name || '');
  const contactNumber = updates.contactNumber !== undefined ? updates.contactNumber : (updates.contactPhone !== undefined ? updates.contactPhone : (current.contact_number || ''));
  const contactEmail = updates.contactEmail !== undefined ? updates.contactEmail : (current.contact_email || '');

  await sql`
    UPDATE projects SET
      name = ${name},
      created_by = ${createdBy},
      project_manager_id = ${projectManagerId},
      project_manager_name = ${projectManagerName},
      client_name = ${clientName},
      contact_designation = ${contactDesignation},
      client_designation = ${contactDesignation},
      poc_name = ${pocName},
      referer_name = ${refererName},
      contact_number = ${contactNumber},
      contact_email = ${contactEmail},
      status = ${status},
      progress = ${progress},
      start_date = ${startDate},
      end_date = ${endDate},
      assignee_ids = ${assigneeIdsJson}::jsonb,
      assignee_id = ${assigneeId}
    WHERE id = ${id};
  `;

  const updated = await sql`SELECT * FROM projects WHERE id = ${id}`;
  return toProjectDto(updated[0]);
}

export async function deleteProjectRecord(id) {
  await initDb();
  await sql`DELETE FROM project_plan_audit_logs WHERE project_id = ${id}`;
  await sql`DELETE FROM project_gate_checklist_items WHERE project_id = ${id}`;
  await sql`DELETE FROM project_sprint_tasks WHERE project_id = ${id}`;
  await sql`DELETE FROM project_gates WHERE project_id = ${id}`;
  await sql`DELETE FROM project_sprints WHERE project_id = ${id}`;
  await sql`DELETE FROM tasks WHERE project_id = ${id}`;
  await sql`DELETE FROM projects WHERE id = ${id}`;
  return { success: true };
}

const DB_GATE_CODE_TO_PHASE = {
  'SG-00': 'Prepare',
  'SG-01': 'Explore',
  'SG-02': 'Realize – Build',
  'SG-03': 'Realize – Test & Train',
  'SG-04': 'Realize – Test & Train',
  'SG-05': 'Deploy',
  'SG-06': 'Run'
};

const normalizeDbPhase = (p) => {
  if (!p) return '';
  return String(p)
    .replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
};

const DB_PROJECT_PHASES = [
  'Prepare',
  'Explore',
  'Realize – Build',
  'Realize – Test & Train',
  'Deploy',
  'Run'
];

export function getDbPhaseIndex(phase) {
  if (!phase) return 999;
  const norm = normalizeDbPhase(phase);
  for (let i = 0; i < DB_PROJECT_PHASES.length; i++) {
    if (normalizeDbPhase(DB_PROJECT_PHASES[i]) === norm) return i;
  }
  if (norm.includes('prepare') || norm.includes('initiat') || norm.includes('charter')) return 0;
  if (norm.includes('explore') || norm.includes('blueprint') || norm.includes('discovery')) return 1;
  if (norm.includes('test') || norm.includes('train') || norm.includes('sit') || norm.includes('uat') || norm.includes('qa')) return 3;
  if (norm.includes('build') || norm.includes('construct') || norm.includes('realize') || norm.includes('dev')) return 2;
  if (norm.includes('deploy') || norm.includes('go-live') || norm.includes('cutover') || norm.includes('release')) return 4;
  if (norm.includes('run') || norm.includes('hypercare') || norm.includes('transition') || norm.includes('support')) return 5;
  return 999;
}

export function sortDbSprintsByPhaseHierarchy(sprints = []) {
  if (!Array.isArray(sprints) || sprints.length <= 1) return sprints;
  return [...sprints].sort((a, b) => {
    const pA = getDbPhaseIndex(a?.phase);
    const pB = getDbPhaseIndex(b?.phase);
    if (pA !== pB) return pA - pB;

    const orderA = a?.sortOrder !== undefined && a?.sortOrder !== null ? Number(a.sortOrder) : null;
    const orderB = b?.sortOrder !== undefined && b?.sortOrder !== null ? Number(b.sortOrder) : null;
    if (orderA !== null && orderB !== null && orderA !== orderB && !isNaN(orderA) && !isNaN(orderB)) {
      return orderA - orderB;
    }

    const extractNum = (s) => {
      if (!s) return null;
      const str = `${s.code || ''} ${s.name || ''}`;
      const match = str.match(/(?:sprint\s*)?(\d+)/i);
      return match ? parseInt(match[1], 10) : null;
    };
    const numA = extractNum(a);
    const numB = extractNum(b);
    if (numA !== null && numB !== null && numA !== numB) {
      return numA - numB;
    }

    if (a?.startDate && b?.startDate && a.startDate !== b.startDate) {
      return String(a.startDate).localeCompare(String(b.startDate));
    }

    const codeA = String(a?.code || a?.name || '');
    const codeB = String(b?.code || b?.name || '');
    return codeA.localeCompare(codeB, undefined, { numeric: true, sensitivity: 'base' });
  });
}

// Task Operations
export async function createTaskRecord(task) {
  await initDb();
  const id = task.id && !task.id.startsWith('temp_') ? task.id : ('task_' + Date.now() + Math.random().toString(36).substring(2, 6));
  const taskName = (task.name || task.title || '').trim();
  const assigneeIdsJson = JSON.stringify(Array.isArray(task.assigneeIds) ? task.assigneeIds : []);
  const assigneeId = (task.assigneeIds && task.assigneeIds[0]) || task.assigneeId || '';
  const projectId = task.projectId || '';
  if (projectId) {
    const existingProj = await sql`SELECT id FROM projects WHERE id = ${projectId} LIMIT 1`;
    if (existingProj.length === 0) {
      throw new Error(`Cannot create task: project "${projectId}" does not exist.`);
    }
  }
  const parentId = task.parentId ? String(task.parentId) : null;
  const sprintPhase = task.sprintPhase || task.sprint_phase || '';
  let sprintId = task.sprintId || task.sprint_id || '';
  let gateId = task.gateId ? String(task.gateId) : (task.gate_id ? String(task.gate_id) : null);
  const status = task.status || 'Not started';

  if (sprintPhase && projectId) {
    const norm = normalizeDbPhase(sprintPhase);
    try {
      const sprints = await sql`SELECT id, phase FROM project_sprints WHERE project_id = ${projectId} ORDER BY sort_order ASC, code ASC`;
      const matchSp = sprints.find(s => normalizeDbPhase(s.phase) === norm);
      if (matchSp) {
        sprintId = matchSp.id;
      }

      const gates = await sql`SELECT id, phase, code FROM project_gates WHERE project_id = ${projectId} ORDER BY sort_order ASC, code ASC`;
      const matchGate = gates.find(g => 
        normalizeDbPhase(g.phase) === norm ||
        (DB_GATE_CODE_TO_PHASE[g.code] && normalizeDbPhase(DB_GATE_CODE_TO_PHASE[g.code]) === norm)
      );
      if (matchGate) {
        gateId = matchGate.id;
      }
    } catch (e) {
      console.error('[DB] Error aligning sprint and gate for phase in create:', e);
    }
  }

  let taskCode = (task.taskCode || task.code || task.task_code || '').trim();
  if (!taskCode && projectId) {
    try {
      const existingCodes = await sql`SELECT task_code FROM tasks WHERE project_id = ${projectId} AND task_code != ''`;
      let maxNum = 0;
      existingCodes.forEach(r => {
        const match = (r.task_code || '').match(/\d+/);
        if (match) {
          const num = parseInt(match[0], 10);
          if (num > maxNum) maxNum = num;
        }
      });
      taskCode = `TSK-${String(maxNum + 1).padStart(2, '0')}`;
    } catch {}
  }

  await sql`
    INSERT INTO tasks (
      id, name, project_id, parent_id, sprint_phase, sprint_id, gate_id, status, due_date, priority, description, assignee_ids, assignee_id, completed_date, task_code
    ) VALUES (
      ${id}, ${taskName}, ${projectId}, ${parentId}, ${sprintPhase}, ${sprintId}, ${gateId}, ${status}, ${task.dueDate || ''},
      ${task.priority || 'Medium'}, ${task.description || ''}, ${assigneeIdsJson}::jsonb, ${assigneeId}, ${task.completedDate || (status === 'Done' ? (task.dueDate || new Date().toISOString().slice(0, 10)) : '')}, ${taskCode}
    )
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      project_id = EXCLUDED.project_id,
      parent_id = EXCLUDED.parent_id,
      sprint_phase = EXCLUDED.sprint_phase,
      sprint_id = EXCLUDED.sprint_id,
      gate_id = EXCLUDED.gate_id,
      status = EXCLUDED.status,
      due_date = EXCLUDED.due_date,
      priority = EXCLUDED.priority,
      description = EXCLUDED.description,
      assignee_ids = EXCLUDED.assignee_ids,
      assignee_id = EXCLUDED.assignee_id,
      completed_date = EXCLUDED.completed_date,
      task_code = COALESCE(NULLIF(EXCLUDED.task_code, ''), tasks.task_code);
  `;

  // Sync to project_sprint_tasks
  if (projectId) {
    try {
      const pstId1 = 'stk_' + id;
      const pstId2 = 'stk_' + id.replace(/-/g, '_');
      await sql`
        UPDATE project_sprint_tasks SET
          sprint_id = ${sprintId || null},
          gate_id = ${gateId || null},
          title = ${taskName},
          task_code = COALESCE(NULLIF(${taskCode}, ''), task_code),
          updated_at = NOW()
        WHERE project_id = ${projectId} AND (id = ${id} OR id = ${pstId1} OR id = ${pstId2} OR title = ${taskName});
      `;
    } catch (e) {
      console.error('[DB] Error syncing project_sprint_tasks in create:', e);
    }
  }

  // Auto-recalculate project progress if associated with a project
  if (projectId) {
    await recalcProjectProgress(projectId);
  }

  const created = await sql`SELECT * FROM tasks WHERE id = ${id}`;
  return toTaskDto(created[0]);
}

export async function updateTaskRecord(id, updates) {
  await initDb();
  const existing = await sql`SELECT * FROM tasks WHERE id = ${id}`;
  if (!existing || existing.length === 0) {
    return await createTaskRecord({ id, ...updates });
  }

  const current = existing[0];
  const name = updates.name !== undefined ? updates.name : current.name;
  const projectId = updates.projectId !== undefined ? updates.projectId : current.project_id;
  const parentId = updates.parentId !== undefined ? (updates.parentId ? String(updates.parentId) : null) : current.parent_id;
  const sprintPhase = updates.sprintPhase !== undefined ? updates.sprintPhase : (updates.sprint_phase !== undefined ? updates.sprint_phase : (current.sprint_phase || ''));
  let sprintId = updates.sprintId !== undefined ? (updates.sprintId ? String(updates.sprintId) : '') : (current.sprint_id || '');
  let gateId = updates.gateId !== undefined ? (updates.gateId ? String(updates.gateId) : null) : (updates.gate_id !== undefined ? (updates.gate_id ? String(updates.gate_id) : null) : (current.gate_id || null));

  // If sprintPhase is provided or updated, align sprintId and gateId with that phase!
  if (sprintPhase && projectId) {
    const norm = normalizeDbPhase(sprintPhase);
    try {
      const sprints = await sql`SELECT id, phase FROM project_sprints WHERE project_id = ${projectId} ORDER BY sort_order ASC, code ASC`;
      const matchSp = sprints.find(s => normalizeDbPhase(s.phase) === norm);
      if (matchSp) {
        sprintId = matchSp.id;
      }

      const gates = await sql`SELECT id, phase, code FROM project_gates WHERE project_id = ${projectId} ORDER BY sort_order ASC, code ASC`;
      const matchGate = gates.find(g => 
        normalizeDbPhase(g.phase) === norm ||
        (DB_GATE_CODE_TO_PHASE[g.code] && normalizeDbPhase(DB_GATE_CODE_TO_PHASE[g.code]) === norm)
      );
      if (matchGate) {
        gateId = matchGate.id;
      }
    } catch (e) {
      console.error('[DB] Error aligning sprint and gate for phase:', e);
    }
  }

  const status = updates.status !== undefined ? updates.status : current.status;
  const dueDate = updates.dueDate !== undefined ? updates.dueDate : current.due_date;
  const completedDate = updates.completedDate !== undefined
    ? updates.completedDate
    : (status === 'Done'
        ? (current.completed_date || (current.status !== 'Done' ? new Date().toISOString().slice(0, 10) : ''))
        : '');
  const priority = updates.priority !== undefined ? updates.priority : current.priority;
  const description = updates.description !== undefined ? updates.description : current.description;
  const assigneeIds = updates.assigneeIds !== undefined ? updates.assigneeIds : (current.assignee_ids || []);
  const assigneeIdsJson = JSON.stringify(Array.isArray(assigneeIds) ? assigneeIds : []);
  const assigneeId = updates.assigneeId !== undefined ? updates.assigneeId : ((assigneeIds && assigneeIds[0]) || current.assignee_id || '');
  const taskCode = updates.taskCode !== undefined ? updates.taskCode : (updates.code !== undefined ? updates.code : (current.task_code || ''));

  await sql`
    UPDATE tasks SET
      name = ${name},
      project_id = ${projectId},
      parent_id = ${parentId},
      sprint_phase = ${sprintPhase},
      sprint_id = ${sprintId},
      gate_id = ${gateId},
      status = ${status},
      due_date = ${dueDate},
      completed_date = ${completedDate},
      priority = ${priority},
      description = ${description},
      assignee_ids = ${assigneeIdsJson}::jsonb,
      assignee_id = ${assigneeId},
      task_code = ${taskCode}
    WHERE id = ${id};
  `;

  // Keep project_sprint_tasks row in sync
  if (projectId) {
    try {
      const pstId1 = 'stk_' + id;
      const pstId2 = 'stk_' + id.replace(/-/g, '_');
      const isDone = String(status || '').toLowerCase() === 'done';
      await sql`
        UPDATE project_sprint_tasks SET
          sprint_id = ${sprintId || null},
          gate_id = ${gateId || null},
          title = ${name},
          task_code = COALESCE(NULLIF(${taskCode}, ''), task_code),
          percent_complete = ${isDone ? 100 : (status === 'In progress' ? 50 : 0)},
          actual_completion_date = ${isDone ? (completedDate || new Date().toISOString().slice(0, 10)) : null},
          updated_at = NOW()
        WHERE project_id = ${projectId} AND (id = ${id} OR id = ${pstId1} OR id = ${pstId2} OR title = ${name});
      `;
    } catch (e) {
      console.error('[DB] Error syncing project_sprint_tasks in update:', e);
    }
  }

  // Cascade sprintPhase, sprintId, gateId, and projectId to all subsequent subtasks recursively!
  if (sprintPhase !== undefined || projectId !== undefined) {
    try {
      await sql`
        WITH RECURSIVE task_tree AS (
          SELECT id FROM tasks WHERE parent_id = ${id}
          UNION ALL
          SELECT t.id FROM tasks t INNER JOIN task_tree tt ON t.parent_id = tt.id
        )
        UPDATE tasks SET
          sprint_phase = ${sprintPhase},
          sprint_id = ${sprintId || null},
          gate_id = ${gateId || null},
          project_id = ${projectId}
        WHERE id IN (SELECT id FROM task_tree);
      `;

      if (projectId) {
        await sql`
          WITH RECURSIVE task_tree AS (
            SELECT id FROM tasks WHERE parent_id = ${id}
            UNION ALL
            SELECT t.id FROM tasks t INNER JOIN task_tree tt ON t.parent_id = tt.id
          )
          UPDATE project_sprint_tasks SET
            sprint_id = ${sprintId || null},
            gate_id = ${gateId || null},
            project_id = ${projectId},
            updated_at = NOW()
          WHERE (
            id IN (SELECT id FROM task_tree) OR
            id IN (SELECT 'stk_' || id FROM task_tree) OR
            id IN (SELECT 'stk_' || replace(id, '-', '_') FROM task_tree)
          );
        `;
      }
    } catch (e) {
      console.error('[DB] Error cascading sprintPhase to subtasks:', e);
    }
  }

  if (projectId) await recalcProjectProgress(projectId);
  if (current.project_id && current.project_id !== projectId) {
    await recalcProjectProgress(current.project_id);
  }

  const updated = await sql`SELECT * FROM tasks WHERE id = ${id}`;
  return toTaskDto(updated[0]);
}

export async function deleteTaskRecord(id) {
  await initDb();
  const existing = await sql`SELECT project_id FROM tasks WHERE id = ${id}`;
  const projectId = existing[0]?.project_id;

  await sql`DELETE FROM tasks WHERE id = ${id}`;
  if (projectId) await recalcProjectProgress(projectId);
  return { success: true };
}

// Meeting Operations
export async function createMeetingRecord(meeting) {
  await initDb();
  const id = meeting.id || ('meet_' + Date.now() + Math.random().toString(36).substring(2, 6));
  const meetingName = (meeting.name || meeting.title || '').trim();
  const attendeeIdsJson = JSON.stringify(Array.isArray(meeting.attendeeIds) ? meeting.attendeeIds : []);
  const attendeeId = (meeting.attendeeIds && meeting.attendeeIds[0]) || meeting.attendeeId || '';

  await sql`
    INSERT INTO meetings (
      id, name, date_time, status, url, attendee_ids, attendee_id
    ) VALUES (
      ${id}, ${meetingName}, ${meeting.dateTime || ''}, ${meeting.status || 'Not started'},
      ${meeting.url || ''}, ${attendeeIdsJson}::jsonb, ${attendeeId}
    )
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      date_time = EXCLUDED.date_time,
      status = EXCLUDED.status,
      url = EXCLUDED.url,
      attendee_ids = EXCLUDED.attendee_ids,
      attendee_id = EXCLUDED.attendee_id;
  `;

  const created = await sql`SELECT * FROM meetings WHERE id = ${id}`;
  return toMeetingDto(created[0]);
}

export async function updateMeetingRecord(id, updates) {
  await initDb();
  const existing = await sql`SELECT * FROM meetings WHERE id = ${id}`;
  if (!existing || existing.length === 0) return null;

  const current = existing[0];
  const name = updates.name !== undefined ? updates.name : current.name;
  const dateTime = updates.dateTime !== undefined ? updates.dateTime : current.date_time;
  const status = updates.status !== undefined ? updates.status : current.status;
  const url = updates.url !== undefined ? updates.url : current.url;
  const attendeeIds = updates.attendeeIds !== undefined ? updates.attendeeIds : (current.attendee_ids || []);
  const attendeeIdsJson = JSON.stringify(Array.isArray(attendeeIds) ? attendeeIds : []);
  const attendeeId = updates.attendeeId !== undefined ? updates.attendeeId : ((attendeeIds && attendeeIds[0]) || current.attendee_id || '');

  await sql`
    UPDATE meetings SET
      name = ${name},
      date_time = ${dateTime},
      status = ${status},
      url = ${url},
      attendee_ids = ${attendeeIdsJson}::jsonb,
      attendee_id = ${attendeeId}
    WHERE id = ${id};
  `;

  const updated = await sql`SELECT * FROM meetings WHERE id = ${id}`;
  return toMeetingDto(updated[0]);
}

export async function deleteMeetingRecord(id) {
  await initDb();
  await sql`DELETE FROM meetings WHERE id = ${id}`;
  return { success: true };
}

// Employee Operations
export async function getEmployeeByEmailWithPassword(email) {
  await initDb();
  const cleanEmail = (email || '').toLowerCase().trim();
  const rows = await sql`SELECT * FROM employees WHERE LOWER(email) = ${cleanEmail} LIMIT 1`;
  if (!rows || rows.length === 0) return null;
  return rows[0];
}

export async function getEmployeeByIdWithPassword(id) {
  await initDb();
  const rows = await sql`SELECT * FROM employees WHERE id = ${id} LIMIT 1`;
  if (!rows || rows.length === 0) return null;
  return rows[0];
}

export async function createEmployeeRecord(emp) {
  await initDb();
  const id = emp.id || ('emp_' + Date.now() + Math.random().toString(36).substring(2, 6));
  const isAdmin = Boolean(emp.isAdmin || (emp.role || '').toLowerCase() === 'admin');
  const userType = emp.userType || 'internal';
  const externalType = emp.externalType || null;
  const organization = emp.organization || (userType === 'internal' ? 'Volvitech' : '');

  await sql`
    INSERT INTO employees (
      id, full_name, email, role, avatar, password_hash, is_admin, user_type, external_type, organization
    ) VALUES (
      ${id}, ${emp.fullName}, ${emp.email.toLowerCase().trim()}, ${emp.role || 'Member'},
      ${emp.avatar || ''}, ${emp.passwordHash || ''}, ${isAdmin}, ${userType}, ${externalType}, ${organization}
    )
    ON CONFLICT (email) DO UPDATE SET
      full_name = EXCLUDED.full_name,
      role = EXCLUDED.role,
      avatar = EXCLUDED.avatar,
      password_hash = COALESCE(NULLIF(EXCLUDED.password_hash, ''), employees.password_hash),
      is_admin = EXCLUDED.is_admin,
      user_type = EXCLUDED.user_type,
      external_type = EXCLUDED.external_type,
      organization = EXCLUDED.organization;
  `;

  const created = await sql`SELECT * FROM employees WHERE id = ${id} OR LOWER(email) = ${emp.email.toLowerCase().trim()}`;
  return toEmployeeDto(created[0]);
}

export async function updateEmployeeRecord(id, updates) {
  await initDb();
  const existing = await sql`SELECT * FROM employees WHERE id = ${id} OR email = ${updates.email || ''}`;
  if (!existing || existing.length === 0) return null;

  const current = existing[0];
  const fullName = updates.fullName !== undefined ? updates.fullName : current.full_name;
  let role = updates.role !== undefined ? updates.role : current.role;
  const avatar = updates.avatar !== undefined ? updates.avatar : current.avatar;
  const passwordHash = updates.passwordHash !== undefined ? updates.passwordHash : current.password_hash;
  const userType = updates.userType !== undefined ? updates.userType : (current.user_type || 'internal');
  const externalType = updates.externalType !== undefined ? updates.externalType : (current.external_type || null);
  const organization = updates.organization !== undefined ? updates.organization : (current.organization || '');

  let isAdmin;
  if (updates.isAdmin !== undefined) {
    isAdmin = Boolean(updates.isAdmin);
    if (!isAdmin && (role || '').toLowerCase() === 'admin') {
      role = 'Member';
    }
  } else {
    isAdmin = Boolean(current.is_admin || (current.role || '').toLowerCase() === 'admin');
  }

  await sql`
    UPDATE employees SET
      full_name = ${fullName},
      role = ${role},
      avatar = ${avatar},
      password_hash = ${passwordHash},
      is_admin = ${isAdmin},
      user_type = ${userType},
      external_type = ${externalType},
      organization = ${organization}
    WHERE id = ${current.id};
  `;

  const updated = await sql`SELECT * FROM employees WHERE id = ${current.id}`;
  return toEmployeeDto(updated[0]);
}

export async function updatePasswordByEmail(email, newPasswordHash) {
  await initDb();
  const cleanEmail = email.toLowerCase().trim();
  await sql`
    UPDATE employees SET password_hash = ${newPasswordHash}
    WHERE LOWER(email) = ${cleanEmail};
  `;
  const updated = await sql`SELECT * FROM employees WHERE LOWER(email) = ${cleanEmail}`;
  return toEmployeeDto(updated[0]);
}

export async function deleteEmployeeRecord(id) {
  await initDb();
  if (!id) return { success: false };
  const strId = String(id).trim();
  await sql`DELETE FROM employees WHERE id = ${strId} OR LOWER(email) = LOWER(${strId})`;
  try {
    await sql`UPDATE projects SET assignee_id = '' WHERE assignee_id = ${strId}`;
    await sql`UPDATE tasks SET assignee_id = '' WHERE assignee_id = ${strId}`;
    await sql`UPDATE meetings SET attendee_id = '' WHERE attendee_id = ${strId}`;
  } catch (err) {
    console.warn('[DB] Non-critical warning cleaning up employee references:', err.message);
  }
  return { success: true, id: strId };
}

// Helper: Calculate project progress from its tasks in DB
async function recalcProjectProgress(projectId) {
  if (!projectId) return;
  const tasks = await sql`SELECT status FROM tasks WHERE project_id = ${projectId}`;
  if (tasks.length === 0) return;

  const doneCount = tasks.filter(t => t.status === 'Done').length;
  const progress = doneCount / tasks.length;
  const status = progress === 1 ? 'Done' : (progress === 0 ? 'Not started' : 'In progress');

  await sql`
    UPDATE projects SET
      progress = ${progress},
      status = ${status}
    WHERE id = ${projectId};
  `;
}

// ----------------------------------------------------
// Doc Operations
// ----------------------------------------------------
export async function createDocRecord(doc) {
  await initDb();
  const id = doc.id || ('doc_' + Date.now() + Math.random().toString(36).substring(2, 6));
  const tagsJson = JSON.stringify(Array.isArray(doc.tags) ? doc.tags : []);

  await sql`
    INSERT INTO docs (id, title, category, summary, content, tags, external_url, author_id, author_name, author_role, author_avatar, is_pinned)
    VALUES (${id}, ${doc.title || ''}, ${doc.category || 'General'}, ${doc.summary || ''}, ${doc.content || ''}, ${tagsJson}::jsonb, ${doc.externalUrl || ''}, ${doc.authorId || ''}, ${doc.authorName || ''}, ${doc.authorRole || ''}, ${doc.authorAvatar || ''}, ${Boolean(doc.isPinned)})
    ON CONFLICT (id) DO UPDATE SET
      title = EXCLUDED.title,
      category = EXCLUDED.category,
      summary = EXCLUDED.summary,
      content = EXCLUDED.content,
      tags = EXCLUDED.tags,
      external_url = EXCLUDED.external_url,
      is_pinned = EXCLUDED.is_pinned,
      updated_at = NOW();
  `;

  const res = await sql`SELECT * FROM docs WHERE id = ${id}`;
  return toDocDto(res[0]);
}

export async function updateDocRecord(id, updates) {
  await initDb();
  const existing = await sql`SELECT * FROM docs WHERE id = ${id}`;
  if (existing.length === 0) return createDocRecord({ id, ...updates });

  const current = existing[0];
  const title = updates.title !== undefined ? updates.title : current.title;
  const category = updates.category !== undefined ? updates.category : current.category;
  const summary = updates.summary !== undefined ? updates.summary : current.summary;
  const content = updates.content !== undefined ? updates.content : current.content;
  const tagsJson = JSON.stringify(updates.tags !== undefined ? updates.tags : (current.tags || []));
  const externalUrl = updates.externalUrl !== undefined ? updates.externalUrl : current.external_url;
  const isPinned = updates.isPinned !== undefined ? Boolean(updates.isPinned) : Boolean(current.is_pinned);

  await sql`
    UPDATE docs SET
      title = ${title},
      category = ${category},
      summary = ${summary},
      content = ${content},
      tags = ${tagsJson}::jsonb,
      external_url = ${externalUrl},
      is_pinned = ${isPinned},
      updated_at = NOW()
    WHERE id = ${id};
  `;

  const res = await sql`SELECT * FROM docs WHERE id = ${id}`;
  return toDocDto(res[0]);
}

export async function deleteDocRecord(id) {
  await initDb();
  await sql`DELETE FROM docs WHERE id = ${id}`;
  return true;
}

// ==========================================
// FINANCE SUITE DATA LAYER
// ==========================================

export async function seedFinanceData() {
  console.log('[DB] Seeding finance suite tables from seedFinance.js...');

  // 1. Exchange Rates
  for (const [curr, rate] of Object.entries(seedFinance.INITIAL_EXCHANGE_RATES)) {
    await sql`
      INSERT INTO exchange_rates (currency, rate, updated_at)
      VALUES (${curr}, ${rate}, NOW())
      ON CONFLICT (currency) DO UPDATE SET rate = EXCLUDED.rate, updated_at = NOW();
    `;
  }

  // 2. Finance Projects
  for (const p of seedFinance.INITIAL_PROJECTS_FINANCIALS) {
    await sql`
      INSERT INTO finance_projects (
        id, project_name, client_name, country, currency, exchange_rate,
        contract_value, contract_value_native, invoiced_amount, invoiced_percent,
        supplier_costs, labor_costs, gross_margin, gross_margin_percent,
        status, unit, po_number
      ) VALUES (
        ${p.id}, ${p.projectName}, ${p.clientName || ''}, ${p.country || ''}, ${p.currency || 'USD'}, ${p.exchangeRate || 1.0},
        ${p.contractValue || 0}, ${p.contractValueNative || 0}, ${p.invoicedAmount || 0}, ${p.invoicedPercent || 0},
        ${p.supplierCosts || 0}, ${p.laborCosts || 0}, ${p.grossMargin || 0}, ${p.grossMarginPercent || 0},
        ${p.status || 'Healthy'}, ${p.unit || ''}, ${p.poNumber || ''}
      ) ON CONFLICT (id) DO NOTHING;
    `;
  }

  // 3. Client POs
  for (const po of seedFinance.INITIAL_CLIENT_POS) {
    await sql`
      INSERT INTO client_pos (
        id, po_number, issue_date, client_name, flag, country, scope,
        total_value_native, currency, exchange_rate, total_value_usd, invoiced_native,
        drawdown_percent, remaining_native, remaining_percent, terms, status, milestones
      ) VALUES (
        ${po.id}, ${po.poNumber}, ${po.issueDate || ''}, ${po.clientName}, ${po.flag || ''}, ${po.country || ''}, ${po.scope || ''},
        ${po.totalValueNative || 0}, ${po.currency || 'USD'}, ${po.exchangeRate || 1.0}, ${po.totalValueUsd || 0}, ${po.invoicedNative || 0},
        ${po.drawdownPercent || 0}, ${po.remainingNative || 0}, ${po.remainingPercent || 0}, ${po.terms || 'Net 30'}, ${po.status || 'Active'},
        ${JSON.stringify(po.milestones || [])}::jsonb
      ) ON CONFLICT (id) DO NOTHING;
    `;
  }

  // 4. Invoices
  for (const inv of seedFinance.INITIAL_INVOICES) {
    await sql`
      INSERT INTO invoices (
        id, invoice_number, linked_po, client_name, country, issue_date, due_date,
        amount_native, currency, exchange_rate, amount_usd, received_usd, balance_usd,
        status, milestone, tax_percent
      ) VALUES (
        ${inv.id}, ${inv.invoiceNumber}, ${inv.linkedPo || ''}, ${inv.clientName || ''}, ${inv.country || ''}, ${inv.issueDate || ''}, ${inv.dueDate || ''},
        ${inv.amountNative || 0}, ${inv.currency || 'USD'}, ${inv.exchangeRate || 1.0}, ${inv.amountUsd || 0}, ${inv.receivedUsd || 0}, ${inv.balanceUsd || 0},
        ${inv.status || 'Pending'}, ${inv.milestone || ''}, ${inv.taxPercent || 0}
      ) ON CONFLICT (id) DO NOTHING;
    `;
  }

  // 5. Supplier POs
  for (const spo of seedFinance.INITIAL_SUPPLIER_POS) {
    await sql`
      INSERT INTO supplier_pos (
        id, po_number, entity, supplier_name, origin, tax_id, linked_project, linked_client_po,
        committed_usd, committed_native, currency, exchange_rate, billed_usd, billed_percent,
        paid_usd, balance_usd, payment_terms, status, items
      ) VALUES (
        ${spo.id}, ${spo.poNumber}, ${spo.entity || ''}, ${spo.supplierName}, ${spo.origin || ''}, ${spo.taxId || ''}, ${spo.linkedProject || ''}, ${spo.linkedClientPo || ''},
        ${spo.committedUsd || 0}, ${spo.committedNative || 0}, ${spo.currency || 'USD'}, ${spo.exchangeRate || 1.0}, ${spo.billedUsd || 0}, ${spo.billedPercent || 0},
        ${spo.paidUsd || 0}, ${spo.balanceUsd || 0}, ${spo.paymentTerms || ''}, ${spo.status || 'Open'},
        ${JSON.stringify(spo.items || [])}::jsonb
      ) ON CONFLICT (id) DO NOTHING;
    `;
  }

  // 6. Payments Received
  for (const pr of seedFinance.INITIAL_PAYMENTS_RECEIVED) {
    await sql`
      INSERT INTO payments_received (
        id, date, client_name, invoice_number, linked_po, amount_native, currency, exchange_rate,
        amount_usd, mode, reference, status, notes, account_id
      ) VALUES (
        ${pr.id}, ${pr.date || ''}, ${pr.clientName || ''}, ${pr.invoiceNumber || ''}, ${pr.linkedPo || ''},
        ${pr.amountNative || 0}, ${pr.currency || 'USD'}, ${pr.exchangeRate || 1.0}, ${pr.amountUsd || 0},
        ${pr.mode || ''}, ${pr.reference || ''}, ${pr.status || 'Settled'}, ${pr.notes || ''}, ${pr.accountId || ''}
      ) ON CONFLICT (id) DO NOTHING;
    `;
  }

  // 7. Payments Made
  for (const pm of seedFinance.INITIAL_PAYMENTS_MADE) {
    await sql`
      INSERT INTO payments_made (
        id, date, supplier_name, supplier_po_number, amount_native, currency, exchange_rate,
        amount_usd, mode, reference, status, notes, account_id
      ) VALUES (
        ${pm.id}, ${pm.date || ''}, ${pm.supplierName || ''}, ${pm.supplierPoNumber || ''},
        ${pm.amountNative || 0}, ${pm.currency || 'USD'}, ${pm.exchangeRate || 1.0}, ${pm.amountUsd || 0},
        ${pm.mode || ''}, ${pm.reference || ''}, ${pm.status || 'Paid'}, ${pm.notes || ''}, ${pm.accountId || ''}
      ) ON CONFLICT (id) DO NOTHING;
    `;
  }

  // 8. Cash Accounts
  for (const ca of seedFinance.INITIAL_CASH_ACCOUNTS) {
    await sql`
      INSERT INTO cash_accounts (
        id, account_name, account_type, account_number, bank_name, entity, currency, exchange_rate,
        opening_balance, current_balance, status, is_primary
      ) VALUES (
        ${ca.id}, ${ca.accountName}, ${ca.accountType || 'Bank Account'}, ${ca.accountNumber || ''}, ${ca.bankName || ''},
        ${ca.entity || ''}, ${ca.currency || 'USD'}, ${ca.exchangeRate || 1.0}, ${ca.openingBalance || 0},
        ${ca.currentBalance || 0}, ${ca.status || 'Active'}, ${Boolean(ca.isPrimary)}
      ) ON CONFLICT (id) DO NOTHING;
    `;
  }

  // 9. Cash Transactions
  for (const ct of seedFinance.INITIAL_CASH_TRANSACTIONS) {
    await sql`
      INSERT INTO cash_transactions (
        id, date, voucher_no, type, category, account_id, account_name,
        transfer_to_account_id, transfer_to_account_name, entity, counterparty, description,
        reference, linked_invoice, linked_po, payment_mode, currency, exchange_rate,
        amount_native, amount_usd, status, notes
      ) VALUES (
        ${ct.id}, ${ct.date || ''}, ${ct.voucherNo || ''}, ${ct.type || 'Inflow'}, ${ct.category || ''},
        ${ct.accountId || ''}, ${ct.accountName || ''}, ${ct.transferToAccountId || ''}, ${ct.transferToAccountName || ''},
        ${ct.entity || ''}, ${ct.counterparty || ''}, ${ct.description || ''}, ${ct.reference || ''},
        ${ct.linkedInvoice || ''}, ${ct.linkedPo || ''}, ${ct.paymentMode || ''}, ${ct.currency || 'USD'},
        ${ct.exchangeRate || 1.0}, ${ct.amountNative || 0}, ${ct.amountUsd || 0}, ${ct.status || 'Reconciled'},
        ${ct.notes || ''}
      ) ON CONFLICT (id) DO NOTHING;
    `;
  }

  // 10. Master Directory
  for (const md of seedFinance.INITIAL_MASTER_DIRECTORY) {
    await sql`
      INSERT INTO master_directory (
        id, name, category, classification, country, avatar_text, department, company_mail,
        tax_id, tax_description, contact_person, contact_email, contact_phone, contact,
        stakeholders, credit_terms, credit_limit, currency, exchange_rate, active_po_volume,
        active_po_count, compliance, docs_count, lifetime_billed, unbilled_cap, avg_dso,
        bank_details, attached_docs
      ) VALUES (
        ${md.id}, ${md.name}, ${md.category || 'Client'}, ${md.classification || 'International'},
        ${md.country || ''}, ${md.avatarText || ''}, ${md.department || ''}, ${md.companyMail || ''},
        ${md.taxId || ''}, ${md.taxDescription || ''}, ${md.contactPerson || ''}, ${md.contactEmail || ''},
        ${md.contactPhone || ''}, ${md.contact || ''}, ${JSON.stringify(md.stakeholders || [])}::jsonb,
        ${md.creditTerms || ''}, ${md.creditLimit || ''}, ${md.currency || 'USD'}, ${md.exchangeRate || 1.0},
        ${md.activePoVolume || ''}, ${md.activePoCount || 0}, ${md.compliance || ''}, ${md.docsCount || 0},
        ${md.lifetimeBilled || ''}, ${md.unbilledCap || ''}, ${md.avgDso || ''},
        ${JSON.stringify(md.bankDetails || {})}::jsonb, ${JSON.stringify(md.attachedDocs || [])}::jsonb
      ) ON CONFLICT (id) DO NOTHING;
    `;
  }

  // 11. Document Vault
  for (const doc of seedFinance.INITIAL_DOCUMENT_VAULT) {
    await sql`
      INSERT INTO document_vault (
        id, title, category, entity_name, file_type, size, updated_date, expiry_date,
        hash, tags, url, currency, exchange_rate
      ) VALUES (
        ${doc.id}, ${doc.title}, ${doc.category || 'General'}, ${doc.entityName || ''},
        ${doc.fileType || 'PDF'}, ${doc.size || ''}, ${doc.updatedDate || ''}, ${doc.expiryDate || ''},
        ${doc.hash || ''}, ${JSON.stringify(doc.tags || [])}::jsonb, ${doc.url || ''},
        ${doc.currency || 'USD'}, ${doc.exchangeRate || 1.0}
      ) ON CONFLICT (id) DO NOTHING;
    `;
  }
}

// Get All Finance Data
export async function getFinanceSuiteData() {
  await initDb();
  const [
    ratesRows,
    projectsRows,
    clientPosRows,
    invoicesRows,
    supplierPosRows,
    pmtRcvRows,
    pmtMadeRows,
    cashAccRows,
    cashTxnRows,
    masterDirRows,
    vaultRows,
    lockedPeriodsRows,
    supplierInvoicesRows
  ] = await Promise.all([
    sql`SELECT * FROM exchange_rates ORDER BY currency ASC`,
    sql`SELECT * FROM finance_projects ORDER BY created_at ASC`,
    sql`SELECT * FROM client_pos ORDER BY created_at ASC`,
    sql`SELECT * FROM invoices ORDER BY created_at ASC`,
    sql`SELECT * FROM supplier_pos ORDER BY created_at ASC`,
    sql`SELECT * FROM payments_received ORDER BY created_at ASC`,
    sql`SELECT * FROM payments_made ORDER BY created_at ASC`,
    sql`SELECT * FROM cash_accounts ORDER BY created_at ASC`,
    sql`SELECT * FROM cash_transactions ORDER BY created_at ASC`,
    sql`SELECT * FROM master_directory ORDER BY created_at ASC`,
    sql`SELECT * FROM document_vault ORDER BY created_at ASC`,
    sql`SELECT * FROM finance_locked_periods ORDER BY period DESC`,
    sql`SELECT * FROM supplier_invoices ORDER BY created_at ASC`
  ]);

  const exchangeRates = {};
  const exchangeRatesList = [];
  for (const r of ratesRows) {
    exchangeRates[r.currency] = Number(r.rate);
    exchangeRatesList.push({
      currency: r.currency,
      rate: Number(r.rate),
      effectiveDate: r.effective_date || '',
      updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : ''
    });
  }
  if (!exchangeRates.USD) exchangeRates.USD = 1.0;
  if (!exchangeRates.INR) exchangeRates.INR = 83.20;
  if (!exchangeRates.AED) exchangeRates.AED = 3.67;
  if (!exchangeRates.SAR) exchangeRates.SAR = 3.75;

  return {
    exchangeRates,
    exchangeRatesList,
    lockedPeriods: lockedPeriodsRows.map(toLockedPeriodDto),
    projects: projectsRows.map(toFinanceProjectDto),
    clientPos: clientPosRows.map(toClientPoDto),
    invoices: invoicesRows.map(toInvoiceDto),
    supplierPos: supplierPosRows.map(toSupplierPoDto),
    supplierInvoices: (supplierInvoicesRows || []).map(toSupplierInvoiceDto),
    paymentsReceived: pmtRcvRows.map(toPaymentReceivedDto),
    paymentsMade: pmtMadeRows.map(toPaymentMadeDto),
    cashAccounts: cashAccRows.map(toCashAccountDto),
    cashTransactions: cashTxnRows.map(toCashTransactionDto),
    masterDirectory: masterDirRows.map(toMasterDirectoryDto),
    vault: vaultRows.map(toDocumentVaultDto)
  };
}

// 1. EXCHANGE RATES
export async function getExchangeRates() {
  await initDb();
  const rows = await sql`SELECT * FROM exchange_rates ORDER BY currency ASC`;
  const rates = {};
  for (const r of rows) rates[r.currency] = Number(r.rate);
  return rates;
}

export async function getExchangeRatesList() {
  await initDb();
  const rows = await sql`SELECT * FROM exchange_rates ORDER BY currency ASC`;
  return rows.map(r => ({
    currency: r.currency,
    rate: Number(r.rate),
    effectiveDate: r.effective_date || '',
    updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : ''
  }));
}

export async function upsertExchangeRate(currency, rate, effectiveDate = '') {
  await initDb();
  const effDate = effectiveDate || new Date().toISOString().slice(0, 10);
  await sql`
    INSERT INTO exchange_rates (currency, rate, effective_date, updated_at)
    VALUES (${currency.toUpperCase()}, ${toNum(rate, 1.0)}, ${effDate}, NOW())
    ON CONFLICT (currency) DO UPDATE SET 
      rate = EXCLUDED.rate, 
      effective_date = EXCLUDED.effective_date,
      updated_at = NOW();
  `;
  return getExchangeRates();
}

// 2. FINANCE PROJECTS
export async function getFinanceProjects() {
  await initDb();
  const rows = await sql`SELECT * FROM finance_projects ORDER BY created_at ASC`;
  return rows.map(toFinanceProjectDto);
}

export async function createFinanceProject(data) {
  await initDb();
  const id = data.id || `PRJ-${Date.now().toString(36).toUpperCase()}`;
  await sql`
    INSERT INTO finance_projects (
      id, project_name, client_name, country, currency, exchange_rate,
      contract_value, contract_value_native, invoiced_amount, invoiced_percent,
      supplier_costs, labor_costs, gross_margin, gross_margin_percent,
      status, unit, po_number, created_at, updated_at
    ) VALUES (
      ${id}, ${data.projectName || 'Untitled Project'}, ${data.clientName || ''}, ${data.country || ''},
      ${data.currency || 'USD'}, ${toNum(data.exchangeRate, 1.0)}, ${toNum(data.contractValue)},
      ${toNum(data.contractValueNative)}, ${toNum(data.invoicedAmount)}, ${toNum(data.invoicedPercent)},
      ${toNum(data.supplierCosts)}, ${toNum(data.laborCosts)}, ${toNum(data.grossMargin)},
      ${toNum(data.grossMarginPercent)}, ${data.status || 'Healthy'}, ${data.unit || ''},
      ${data.poNumber || ''}, NOW(), NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      project_name = EXCLUDED.project_name,
      client_name = EXCLUDED.client_name,
      country = EXCLUDED.country,
      currency = EXCLUDED.currency,
      exchange_rate = EXCLUDED.exchange_rate,
      contract_value = EXCLUDED.contract_value,
      contract_value_native = EXCLUDED.contract_value_native,
      invoiced_amount = EXCLUDED.invoiced_amount,
      invoiced_percent = EXCLUDED.invoiced_percent,
      supplier_costs = EXCLUDED.supplier_costs,
      labor_costs = EXCLUDED.labor_costs,
      gross_margin = EXCLUDED.gross_margin,
      gross_margin_percent = EXCLUDED.gross_margin_percent,
      status = EXCLUDED.status,
      unit = EXCLUDED.unit,
      po_number = EXCLUDED.po_number,
      updated_at = NOW();
  `;
  const res = await sql`SELECT * FROM finance_projects WHERE id = ${id}`;
  return toFinanceProjectDto(res[0]);
}

export async function updateFinanceProject(id, updates) {
  await initDb();
  const existing = await sql`SELECT * FROM finance_projects WHERE id = ${id}`;
  if (existing.length === 0) return createFinanceProject({ id, ...updates });
  const cur = existing[0];
  const projectName = updates.projectName !== undefined ? updates.projectName : cur.project_name;
  const clientName = updates.clientName !== undefined ? updates.clientName : cur.client_name;
  const country = updates.country !== undefined ? updates.country : cur.country;
  const currency = updates.currency !== undefined ? updates.currency : cur.currency;
  const exchangeRate = updates.exchangeRate !== undefined ? toNum(updates.exchangeRate) : toNum(cur.exchange_rate, 1.0);
  const contractValue = updates.contractValue !== undefined ? toNum(updates.contractValue) : toNum(cur.contract_value);
  const contractValueNative = updates.contractValueNative !== undefined ? toNum(updates.contractValueNative) : toNum(cur.contract_value_native);
  const invoicedAmount = updates.invoicedAmount !== undefined ? toNum(updates.invoicedAmount) : toNum(cur.invoiced_amount);
  const invoicedPercent = updates.invoicedPercent !== undefined ? toNum(updates.invoicedPercent) : toNum(cur.invoiced_percent);
  const supplierCosts = updates.supplierCosts !== undefined ? toNum(updates.supplierCosts) : toNum(cur.supplier_costs);
  const laborCosts = updates.laborCosts !== undefined ? toNum(updates.laborCosts) : toNum(cur.labor_costs);
  const grossMargin = updates.grossMargin !== undefined ? toNum(updates.grossMargin) : toNum(cur.gross_margin);
  const grossMarginPercent = updates.grossMarginPercent !== undefined ? toNum(updates.grossMarginPercent) : toNum(cur.gross_margin_percent);
  const status = updates.status !== undefined ? updates.status : cur.status;
  const unit = updates.unit !== undefined ? updates.unit : cur.unit;
  const poNumber = updates.poNumber !== undefined ? updates.poNumber : cur.po_number;

  await sql`
    UPDATE finance_projects SET
      project_name = ${projectName},
      client_name = ${clientName},
      country = ${country},
      currency = ${currency},
      exchange_rate = ${exchangeRate},
      contract_value = ${contractValue},
      contract_value_native = ${contractValueNative},
      invoiced_amount = ${invoicedAmount},
      invoiced_percent = ${invoicedPercent},
      supplier_costs = ${supplierCosts},
      labor_costs = ${laborCosts},
      gross_margin = ${grossMargin},
      gross_margin_percent = ${grossMarginPercent},
      status = ${status},
      unit = ${unit},
      po_number = ${poNumber},
      updated_at = NOW()
    WHERE id = ${id}
  `;
  const res = await sql`SELECT * FROM finance_projects WHERE id = ${id}`;
  return toFinanceProjectDto(res[0]);
}

export async function deleteFinanceProject(id) {
  await initDb();
  await sql`DELETE FROM finance_projects WHERE id = ${id}`;
  return true;
}

// 3. CLIENT POS
export async function getClientPos() {
  await initDb();
  const rows = await sql`SELECT * FROM client_pos ORDER BY created_at ASC`;
  return rows.map(toClientPoDto);
}

export async function createClientPo(data) {
  await initDb();
  const id = data.id || `CPO-${Date.now().toString(36).toUpperCase()}`;
  const projectName = data.projectName ?? data.linkedProject ?? '';
  await sql`
    INSERT INTO client_pos (
      id, po_number, issue_date, client_name, flag, country, location,
      import_export, expected_completion, project_name, notes, scope,
      total_value_native, currency, exchange_rate, total_value_usd, invoiced_native,
      drawdown_percent, remaining_native, remaining_percent, terms, status, milestones,
      created_at, updated_at
    ) VALUES (
      ${id}, ${data.poNumber || ''}, ${data.issueDate || ''}, ${data.clientName || ''},
      ${data.flag || ''}, ${data.country || ''}, ${data.location || ''},
      ${data.importExport || 'Export'}, ${data.expectedCompletion || ''}, ${projectName}, ${data.notes || ''}, ${data.scope || ''},
      ${toNum(data.totalValueNative)}, ${data.currency || 'USD'}, ${toNum(data.exchangeRate, 1.0)},
      ${toNum(data.totalValueUsd)}, ${toNum(data.invoicedNative)}, ${toNum(data.drawdownPercent)},
      ${toNum(data.remainingNative)}, ${toNum(data.remainingPercent)}, ${data.terms || 'Net 30'},
      ${data.status || 'Active'}, ${JSON.stringify(data.milestones || [])}::jsonb,
      NOW(), NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      po_number = EXCLUDED.po_number,
      issue_date = EXCLUDED.issue_date,
      client_name = EXCLUDED.client_name,
      flag = EXCLUDED.flag,
      country = EXCLUDED.country,
      location = EXCLUDED.location,
      import_export = EXCLUDED.import_export,
      expected_completion = EXCLUDED.expected_completion,
      project_name = EXCLUDED.project_name,
      notes = EXCLUDED.notes,
      scope = EXCLUDED.scope,
      total_value_native = EXCLUDED.total_value_native,
      currency = EXCLUDED.currency,
      exchange_rate = EXCLUDED.exchange_rate,
      total_value_usd = EXCLUDED.total_value_usd,
      invoiced_native = EXCLUDED.invoiced_native,
      drawdown_percent = EXCLUDED.drawdown_percent,
      remaining_native = EXCLUDED.remaining_native,
      remaining_percent = EXCLUDED.remaining_percent,
      terms = EXCLUDED.terms,
      status = EXCLUDED.status,
      milestones = EXCLUDED.milestones,
      updated_at = NOW();
  `;
  const res = await sql`SELECT * FROM client_pos WHERE id = ${id}`;
  return toClientPoDto(res[0]);
}

export async function recalculateClientPoDrawdownInDb(poNumber) {
  if (!poNumber) return null;
  await initDb();
  const poRes = await sql`SELECT * FROM client_pos WHERE po_number = ${poNumber}`;
  if (poRes.length === 0) return null;
  const po = poRes[0];

  const activeInvoices = await sql`
    SELECT * FROM invoices 
    WHERE linked_po = ${poNumber} AND status != 'Void'
  `;

  const totalInvoicedNative = activeInvoices.reduce((sum, inv) => sum + toNum(inv.amount_native), 0);
  const totalVal = toNum(po.total_value_native) || 1;
  const pct = Math.min(100, Math.round((totalInvoicedNative / totalVal) * 100));
  const remainingNative = Math.max(0, toNum(po.total_value_native) - totalInvoicedNative);
  const remainingPercent = 100 - pct;
  const newStatus = po.status === 'Void' ? 'Void' : (pct >= 100 ? 'Fully Invoiced' : (pct > 0 ? 'Partially Invoiced' : 'Active'));

  await sql`
    UPDATE client_pos SET
      invoiced_native = ${totalInvoicedNative},
      drawdown_percent = ${pct},
      remaining_native = ${remainingNative},
      remaining_percent = ${remainingPercent},
      status = ${newStatus},
      updated_at = NOW()
    WHERE id = ${po.id}
  `;

  const updated = await sql`SELECT * FROM client_pos WHERE id = ${po.id}`;
  return toClientPoDto(updated[0]);
}

export async function updateClientPo(id, updates, user = null) {
  await initDb();
  const existing = await sql`SELECT * FROM client_pos WHERE id = ${id}`;
  if (existing.length === 0) return createClientPo({ id, ...updates });
  const cur = existing[0];
  const poNumber = updates.poNumber !== undefined ? updates.poNumber : cur.po_number;
  const issueDate = updates.issueDate !== undefined ? updates.issueDate : cur.issue_date;
  const clientName = updates.clientName !== undefined ? updates.clientName : cur.client_name;
  const flag = updates.flag !== undefined ? updates.flag : cur.flag;
  const country = updates.country !== undefined ? updates.country : cur.country;
  const location = updates.location !== undefined ? updates.location : (cur.location || '');
  const importExport = updates.importExport !== undefined ? updates.importExport : (cur.import_export || 'Export');
  const expectedCompletion = updates.expectedCompletion !== undefined ? updates.expectedCompletion : (cur.expected_completion || '');
  const projectName = updates.projectName !== undefined
    ? updates.projectName
    : (updates.linkedProject !== undefined ? updates.linkedProject : (cur.project_name || ''));
  const notes = updates.notes !== undefined ? updates.notes : (cur.notes || '');
  const scope = updates.scope !== undefined ? updates.scope : cur.scope;
  const totalValueNative = updates.totalValueNative !== undefined ? toNum(updates.totalValueNative) : toNum(cur.total_value_native);
  const currency = updates.currency !== undefined ? updates.currency : cur.currency;
  const exchangeRate = updates.exchangeRate !== undefined ? toNum(updates.exchangeRate) : toNum(cur.exchange_rate, 1.0);
  const totalValueUsd = updates.totalValueUsd !== undefined ? toNum(updates.totalValueUsd) : toNum(cur.total_value_usd);
  const invoicedNative = updates.invoicedNative !== undefined ? toNum(updates.invoicedNative) : toNum(cur.invoiced_native);
  const drawdownPercent = updates.drawdownPercent !== undefined ? toNum(updates.drawdownPercent) : toNum(cur.drawdown_percent);
  const remainingNative = updates.remainingNative !== undefined ? toNum(updates.remainingNative) : toNum(cur.remaining_native);
  const remainingPercent = updates.remainingPercent !== undefined ? toNum(updates.remainingPercent) : toNum(cur.remaining_percent);
  const terms = updates.terms !== undefined ? updates.terms : cur.terms;
  const status = updates.status !== undefined ? updates.status : cur.status;
  const milestones = updates.milestones !== undefined ? updates.milestones : safeJson(cur.milestones, []);

  await sql`
    UPDATE client_pos SET
      po_number = ${poNumber},
      issue_date = ${issueDate},
      client_name = ${clientName},
      flag = ${flag},
      country = ${country},
      location = ${location},
      import_export = ${importExport},
      expected_completion = ${expectedCompletion},
      project_name = ${projectName},
      notes = ${notes},
      scope = ${scope},
      total_value_native = ${totalValueNative},
      currency = ${currency},
      exchange_rate = ${exchangeRate},
      total_value_usd = ${totalValueUsd},
      invoiced_native = ${invoicedNative},
      drawdown_percent = ${drawdownPercent},
      remaining_native = ${remainingNative},
      remaining_percent = ${remainingPercent},
      terms = ${terms},
      status = ${status},
      milestones = ${JSON.stringify(milestones)}::jsonb,
      updated_at = NOW()
    WHERE id = ${id}
  `;
  // Recalculate drawdown based on active invoices
  await recalculateClientPoDrawdownInDb(poNumber);
  const res = await sql`SELECT * FROM client_pos WHERE id = ${id}`;
  const dto = toClientPoDto(res[0]);

  if (user) {
    await recordFinanceAuditLog({
      userEmail: user.email,
      userName: user.fullName || user.email,
      action: 'EDIT',
      entityType: 'Client PO',
      entityId: id,
      oldValues: toClientPoDto(cur),
      newValues: dto
    });
  }

  return dto;
}

export async function voidClientPo(id, reason, user = null) {
  await initDb();
  if (!reason || !reason.trim()) {
    throw new Error('A reason is required to void a Client PO.');
  }
  const existing = await sql`SELECT * FROM client_pos WHERE id = ${id}`;
  if (existing.length === 0) throw new Error('Client PO not found');
  const po = existing[0];

  await sql`
    UPDATE client_pos SET
      status = 'Void',
      void_reason = ${reason.trim()},
      voided_at = NOW(),
      voided_by = ${user?.email || 'Admin'},
      updated_at = NOW()
    WHERE id = ${id}
  `;

  const updated = await sql`SELECT * FROM client_pos WHERE id = ${id}`;
  const dto = toClientPoDto(updated[0]);

  if (user) {
    await recordFinanceAuditLog({
      userEmail: user.email,
      userName: user.fullName || user.email,
      action: 'VOID',
      entityType: 'Client PO',
      entityId: id,
      oldValues: toClientPoDto(po),
      newValues: dto,
      reason: reason.trim()
    });
  }

  return dto;
}

export async function deleteClientPo(id, user = null) {
  await initDb();
  const existing = await sql`SELECT * FROM client_pos WHERE id = ${id}`;
  if (existing.length === 0) return false;
  const po = existing[0];

  await sql`DELETE FROM client_pos WHERE id = ${id}`;

  if (user) {
    await recordFinanceAuditLog({
      userEmail: user.email,
      userName: user.fullName || user.email,
      action: 'DELETE',
      entityType: 'Client PO',
      entityId: id,
      oldValues: toClientPoDto(po),
      newValues: null
    });
  }

  return true;
}

// 4. INVOICES
export async function getInvoices() {
  await initDb();
  const rows = await sql`SELECT * FROM invoices ORDER BY created_at ASC`;
  return rows.map(toInvoiceDto);
}

export async function createInvoice(data, user = null) {
  await initDb();
  const id = data.id || `INV-${Date.now().toString(36).toUpperCase()}`;
  await sql`
    INSERT INTO invoices (
      id, invoice_number, linked_po, client_name, country, issue_date, due_date,
      amount_native, currency, exchange_rate, amount_usd, received_usd, balance_usd,
      status, milestone, tax_percent, created_at, updated_at
    ) VALUES (
      ${id}, ${data.invoiceNumber || ''}, ${data.linkedPo || ''}, ${data.clientName || ''},
      ${data.country || ''}, ${data.issueDate || ''}, ${data.dueDate || ''},
      ${toNum(data.amountNative)}, ${data.currency || 'USD'}, ${toNum(data.exchangeRate, 1.0)},
      ${toNum(data.amountUsd)}, ${toNum(data.receivedUsd)}, ${toNum(data.balanceUsd)},
      ${data.status || 'Pending'}, ${data.milestone || ''}, ${toNum(data.taxPercent)},
      NOW(), NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      invoice_number = EXCLUDED.invoice_number,
      linked_po = EXCLUDED.linked_po,
      client_name = EXCLUDED.client_name,
      country = EXCLUDED.country,
      issue_date = EXCLUDED.issue_date,
      due_date = EXCLUDED.due_date,
      amount_native = EXCLUDED.amount_native,
      currency = EXCLUDED.currency,
      exchange_rate = EXCLUDED.exchange_rate,
      amount_usd = EXCLUDED.amount_usd,
      received_usd = EXCLUDED.received_usd,
      balance_usd = EXCLUDED.balance_usd,
      status = EXCLUDED.status,
      milestone = EXCLUDED.milestone,
      tax_percent = EXCLUDED.tax_percent,
      updated_at = NOW();
  `;
  if (data.linkedPo) {
    await recalculateClientPoDrawdownInDb(data.linkedPo);
  }
  const res = await sql`SELECT * FROM invoices WHERE id = ${id}`;
  const dto = toInvoiceDto(res[0]);

  if (user) {
    await recordFinanceAuditLog({
      userEmail: user.email,
      userName: user.fullName || user.email,
      action: 'CREATE',
      entityType: 'Invoice',
      entityId: id,
      oldValues: null,
      newValues: dto
    });
  }

  return dto;
}

export async function updateInvoice(id, updates, user = null) {
  await initDb();
  const existing = await sql`SELECT * FROM invoices WHERE id = ${id}`;
  if (existing.length === 0) return createInvoice({ id, ...updates }, user);
  const cur = existing[0];
  const invoiceNumber = updates.invoiceNumber !== undefined ? updates.invoiceNumber : cur.invoice_number;
  const linkedPo = updates.linkedPo !== undefined ? updates.linkedPo : cur.linked_po;
  const clientName = updates.clientName !== undefined ? updates.clientName : cur.client_name;
  const country = updates.country !== undefined ? updates.country : cur.country;
  const issueDate = updates.issueDate !== undefined ? updates.issueDate : cur.issue_date;
  const dueDate = updates.dueDate !== undefined ? updates.dueDate : cur.due_date;
  const amountNative = updates.amountNative !== undefined ? toNum(updates.amountNative) : toNum(cur.amount_native);
  const currency = updates.currency !== undefined ? updates.currency : cur.currency;
  const exchangeRate = updates.exchangeRate !== undefined ? toNum(updates.exchangeRate) : toNum(cur.exchange_rate, 1.0);
  const amountUsd = updates.amountUsd !== undefined ? toNum(updates.amountUsd) : toNum(cur.amount_usd);
  const receivedUsd = updates.receivedUsd !== undefined ? toNum(updates.receivedUsd) : toNum(cur.received_usd);
  const balanceUsd = updates.balanceUsd !== undefined ? toNum(updates.balanceUsd) : toNum(cur.balance_usd);
  const status = updates.status !== undefined ? updates.status : cur.status;
  const milestone = updates.milestone !== undefined ? updates.milestone : cur.milestone;
  const taxPercent = updates.taxPercent !== undefined ? toNum(updates.taxPercent) : toNum(cur.tax_percent);

  await sql`
    UPDATE invoices SET
      invoice_number = ${invoiceNumber},
      linked_po = ${linkedPo},
      client_name = ${clientName},
      country = ${country},
      issue_date = ${issueDate},
      due_date = ${dueDate},
      amount_native = ${amountNative},
      currency = ${currency},
      exchange_rate = ${exchangeRate},
      amount_usd = ${amountUsd},
      received_usd = ${receivedUsd},
      balance_usd = ${balanceUsd},
      status = ${status},
      milestone = ${milestone},
      tax_percent = ${taxPercent},
      updated_at = NOW()
    WHERE id = ${id}
  `;

  // Recalculate PO drawdown for both previous linked PO and new linked PO
  if (cur.linked_po) {
    await recalculateClientPoDrawdownInDb(cur.linked_po);
  }
  if (linkedPo && linkedPo !== cur.linked_po) {
    await recalculateClientPoDrawdownInDb(linkedPo);
  }

  const res = await sql`SELECT * FROM invoices WHERE id = ${id}`;
  const dto = toInvoiceDto(res[0]);

  if (user) {
    await recordFinanceAuditLog({
      userEmail: user.email,
      userName: user.fullName || user.email,
      action: 'EDIT',
      entityType: 'Invoice',
      entityId: id,
      oldValues: toInvoiceDto(cur),
      newValues: dto
    });
  }

  return dto;
}

export async function voidInvoice(id, reason, user = null) {
  await initDb();
  if (!reason || !reason.trim()) {
    throw new Error('A reason is required to void an invoice.');
  }
  const existing = await sql`SELECT * FROM invoices WHERE id = ${id}`;
  if (existing.length === 0) throw new Error('Invoice not found');
  const inv = existing[0];

  await sql`
    UPDATE invoices SET
      status = 'Void',
      void_reason = ${reason.trim()},
      voided_at = NOW(),
      voided_by = ${user?.email || 'Admin'},
      updated_at = NOW()
    WHERE id = ${id}
  `;

  if (inv.linked_po) {
    await recalculateClientPoDrawdownInDb(inv.linked_po);
  }

  const updated = await sql`SELECT * FROM invoices WHERE id = ${id}`;
  const dto = toInvoiceDto(updated[0]);

  if (user) {
    await recordFinanceAuditLog({
      userEmail: user.email,
      userName: user.fullName || user.email,
      action: 'VOID',
      entityType: 'Invoice',
      entityId: id,
      oldValues: toInvoiceDto(inv),
      newValues: dto,
      reason: reason.trim()
    });
  }

  return dto;
}

export async function deleteInvoice(id, user = null) {
  await initDb();
  const existing = await sql`SELECT * FROM invoices WHERE id = ${id}`;
  if (existing.length === 0) return false;
  const inv = existing[0];

  // Check if invoice has payments: Never hard-delete an invoice that has payments
  const payments = await sql`
    SELECT * FROM payments_received WHERE invoice_number = ${inv.invoice_number}
  `;
  if (payments.length > 0) {
    throw new Error(`Invoice ${inv.invoice_number} has ${payments.length} payment receipt(s) recorded. Invoices with payments cannot be hard-deleted; please void it instead with a reason.`);
  }

  await sql`DELETE FROM invoices WHERE id = ${id}`;
  if (inv.linked_po) {
    await recalculateClientPoDrawdownInDb(inv.linked_po);
  }

  if (user) {
    await recordFinanceAuditLog({
      userEmail: user.email,
      userName: user.fullName || user.email,
      action: 'DELETE',
      entityType: 'Invoice',
      entityId: id,
      oldValues: toInvoiceDto(inv),
      newValues: null
    });
  }

  return true;
}

// 5. SUPPLIER POS
export async function getSupplierPos() {
  await initDb();
  const rows = await sql`SELECT * FROM supplier_pos ORDER BY created_at ASC`;
  return rows.map(toSupplierPoDto);
}

export async function createSupplierPo(data) {
  await initDb();
  const id = data.id || `SPO-${Date.now().toString(36).toUpperCase()}`;
  await sql`
    INSERT INTO supplier_pos (
      id, po_number, entity, supplier_name, origin, tax_id, linked_project, linked_client_po,
      committed_usd, committed_native, currency, exchange_rate, billed_usd, billed_percent,
      paid_usd, balance_usd, payment_terms, status, items, created_at, updated_at
    ) VALUES (
      ${id}, ${data.poNumber || ''}, ${data.entity || ''}, ${data.supplierName || ''},
      ${data.origin || ''}, ${data.taxId || ''}, ${data.linkedProject || ''}, ${data.linkedClientPo || ''},
      ${toNum(data.committedUsd)}, ${toNum(data.committedNative)}, ${data.currency || 'USD'},
      ${toNum(data.exchangeRate, 1.0)}, ${toNum(data.billedUsd)}, ${toNum(data.billedPercent)},
      ${toNum(data.paidUsd)}, ${toNum(data.balanceUsd)}, ${data.paymentTerms || ''},
      ${data.status || 'Open'}, ${JSON.stringify(data.items || [])}::jsonb, NOW(), NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      po_number = EXCLUDED.po_number,
      entity = EXCLUDED.entity,
      supplier_name = EXCLUDED.supplier_name,
      origin = EXCLUDED.origin,
      tax_id = EXCLUDED.tax_id,
      linked_project = EXCLUDED.linked_project,
      linked_client_po = EXCLUDED.linked_client_po,
      committed_usd = EXCLUDED.committed_usd,
      committed_native = EXCLUDED.committed_native,
      currency = EXCLUDED.currency,
      exchange_rate = EXCLUDED.exchange_rate,
      billed_usd = EXCLUDED.billed_usd,
      billed_percent = EXCLUDED.billed_percent,
      paid_usd = EXCLUDED.paid_usd,
      balance_usd = EXCLUDED.balance_usd,
      payment_terms = EXCLUDED.payment_terms,
      status = EXCLUDED.status,
      items = EXCLUDED.items,
      updated_at = NOW();
  `;
  const res = await sql`SELECT * FROM supplier_pos WHERE id = ${id}`;
  return toSupplierPoDto(res[0]);
}

export async function updateSupplierPo(id, updates, user = null) {
  await initDb();
  const existing = await sql`SELECT * FROM supplier_pos WHERE id = ${id}`;
  if (existing.length === 0) return createSupplierPo({ id, ...updates });
  const cur = existing[0];
  const poNumber = updates.poNumber !== undefined ? updates.poNumber : cur.po_number;
  const entity = updates.entity !== undefined ? updates.entity : cur.entity;
  const supplierName = updates.supplierName !== undefined ? updates.supplierName : cur.supplier_name;
  const origin = updates.origin !== undefined ? updates.origin : cur.origin;
  const taxId = updates.taxId !== undefined ? updates.taxId : cur.tax_id;
  const linkedProject = updates.linkedProject !== undefined ? updates.linkedProject : cur.linked_project;
  const linkedClientPo = updates.linkedClientPo !== undefined ? updates.linkedClientPo : cur.linked_client_po;
  const committedUsd = updates.committedUsd !== undefined ? toNum(updates.committedUsd) : toNum(cur.committed_usd);
  const committedNative = updates.committedNative !== undefined ? toNum(updates.committedNative) : toNum(cur.committed_native);
  const currency = updates.currency !== undefined ? updates.currency : cur.currency;
  const exchangeRate = updates.exchangeRate !== undefined ? toNum(updates.exchangeRate) : toNum(cur.exchange_rate, 1.0);
  const billedUsd = updates.billedUsd !== undefined ? toNum(updates.billedUsd) : toNum(cur.billed_usd);
  const billedPercent = updates.billedPercent !== undefined ? toNum(updates.billedPercent) : toNum(cur.billed_percent);
  const paidUsd = updates.paidUsd !== undefined ? toNum(updates.paidUsd) : toNum(cur.paid_usd);
  const balanceUsd = updates.balanceUsd !== undefined ? toNum(updates.balanceUsd) : toNum(cur.balance_usd);
  const paymentTerms = updates.paymentTerms !== undefined ? updates.paymentTerms : cur.payment_terms;
  const status = updates.status !== undefined ? updates.status : cur.status;
  const items = updates.items !== undefined ? updates.items : safeJson(cur.items, []);

  await sql`
    UPDATE supplier_pos SET
      po_number = ${poNumber},
      entity = ${entity},
      supplier_name = ${supplierName},
      origin = ${origin},
      tax_id = ${taxId},
      linked_project = ${linkedProject},
      linked_client_po = ${linkedClientPo},
      committed_usd = ${committedUsd},
      committed_native = ${committedNative},
      currency = ${currency},
      exchange_rate = ${exchangeRate},
      billed_usd = ${billedUsd},
      billed_percent = ${billedPercent},
      paid_usd = ${paidUsd},
      balance_usd = ${balanceUsd},
      payment_terms = ${paymentTerms},
      status = ${status},
      items = ${JSON.stringify(items)}::jsonb,
      updated_at = NOW()
    WHERE id = ${id}
  `;
  const res = await sql`SELECT * FROM supplier_pos WHERE id = ${id}`;
  const dto = toSupplierPoDto(res[0]);

  if (user) {
    await recordFinanceAuditLog({
      userEmail: user.email,
      userName: user.fullName || user.email,
      action: 'EDIT',
      entityType: 'Supplier PO',
      entityId: id,
      oldValues: toSupplierPoDto(cur),
      newValues: dto
    });
  }

  return dto;
}

export async function voidSupplierPo(id, reason, user = null) {
  await initDb();
  if (!reason || !reason.trim()) {
    throw new Error('A reason is required to void a Supplier PO.');
  }
  const existing = await sql`SELECT * FROM supplier_pos WHERE id = ${id}`;
  if (existing.length === 0) throw new Error('Supplier PO not found');
  const po = existing[0];

  await sql`
    UPDATE supplier_pos SET
      status = 'Void',
      void_reason = ${reason.trim()},
      voided_at = NOW(),
      voided_by = ${user?.email || 'Admin'},
      updated_at = NOW()
    WHERE id = ${id}
  `;

  const updated = await sql`SELECT * FROM supplier_pos WHERE id = ${id}`;
  const dto = toSupplierPoDto(updated[0]);

  if (user) {
    await recordFinanceAuditLog({
      userEmail: user.email,
      userName: user.fullName || user.email,
      action: 'VOID',
      entityType: 'Supplier PO',
      entityId: id,
      oldValues: toSupplierPoDto(po),
      newValues: dto,
      reason: reason.trim()
    });
  }

  return dto;
}

export async function deleteSupplierPo(id, user = null) {
  await initDb();
  const existing = await sql`SELECT * FROM supplier_pos WHERE id = ${id}`;
  if (existing.length === 0) return false;
  const po = existing[0];

  await sql`DELETE FROM supplier_pos WHERE id = ${id}`;

  if (user) {
    await recordFinanceAuditLog({
      userEmail: user.email,
      userName: user.fullName || user.email,
      action: 'DELETE',
      entityType: 'Supplier PO',
      entityId: id,
      oldValues: toSupplierPoDto(po),
      newValues: null
    });
  }

  return true;
}

// 5B. SUPPLIER INVOICES (BILLS)
export async function getSupplierInvoices() {
  await initDb();
  const rows = await sql`SELECT * FROM supplier_invoices ORDER BY created_at ASC`;
  return rows.map(toSupplierInvoiceDto);
}

export async function createSupplierInvoice(data, user = null) {
  await initDb();
  const id = data.id || `SINV-${Date.now().toString(36).toUpperCase()}`;
  const invNumber = data.invoiceNumber || `BILL-${Date.now().toString().slice(-6)}`;
  const amtNative = toNum(data.amountNative);
  const curr = data.currency || 'USD';
  const exRate = toNum(data.exchangeRate, 1.0);
  const amtUsd = data.amountUsd !== undefined ? toNum(data.amountUsd) : (exRate > 0 ? amtNative / exRate : amtNative);
  const paidUsd = toNum(data.paidUsd, 0);
  const balUsd = data.balanceUsd !== undefined ? toNum(data.balanceUsd) : Math.max(0, amtUsd - paidUsd);
  const status = data.status || (paidUsd >= amtUsd && amtUsd > 0 ? 'Paid' : (paidUsd > 0 ? 'Partially Paid' : 'Unpaid'));

  await sql`
    INSERT INTO supplier_invoices (
      id, invoice_number, supplier_reference, supplier_po_id, supplier_po_number, supplier_name,
      issue_date, due_date, payment_terms, amount_native, currency, exchange_rate, amount_usd,
      tax_percent, paid_usd, balance_usd, status, match_status, milestone_or_item,
      line_items, attachment_url, notes, created_at, updated_at
    ) VALUES (
      ${id}, ${invNumber}, ${data.supplierReference || ''}, ${data.supplierPoId || ''}, ${data.supplierPoNumber || ''},
      ${data.supplierName || ''}, ${data.issueDate || ''}, ${data.dueDate || ''}, ${data.paymentTerms || 'Net 30'},
      ${amtNative}, ${curr}, ${exRate}, ${amtUsd},
      ${toNum(data.taxPercent)}, ${paidUsd}, ${balUsd},
      ${status}, ${data.matchStatus || 'Pending'}, ${data.milestoneOrItem || ''},
      ${JSON.stringify(data.lineItems || [])}::jsonb, ${data.attachmentUrl || ''},
      ${data.notes || ''}, NOW(), NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      invoice_number = EXCLUDED.invoice_number,
      supplier_reference = EXCLUDED.supplier_reference,
      supplier_po_id = EXCLUDED.supplier_po_id,
      supplier_po_number = EXCLUDED.supplier_po_number,
      supplier_name = EXCLUDED.supplier_name,
      issue_date = EXCLUDED.issue_date,
      due_date = EXCLUDED.due_date,
      payment_terms = EXCLUDED.payment_terms,
      amount_native = EXCLUDED.amount_native,
      currency = EXCLUDED.currency,
      exchange_rate = EXCLUDED.exchange_rate,
      amount_usd = EXCLUDED.amount_usd,
      tax_percent = EXCLUDED.tax_percent,
      paid_usd = EXCLUDED.paid_usd,
      balance_usd = EXCLUDED.balance_usd,
      status = EXCLUDED.status,
      match_status = EXCLUDED.match_status,
      milestone_or_item = EXCLUDED.milestone_or_item,
      line_items = EXCLUDED.line_items,
      attachment_url = EXCLUDED.attachment_url,
      notes = EXCLUDED.notes,
      updated_at = NOW();
  `;

  if (data.supplierPoNumber || data.supplierPoId) {
    try {
      const allBills = await sql`
        SELECT COALESCE(SUM(amount_usd), 0) as total_billed
        FROM supplier_invoices
        WHERE (supplier_po_number = ${data.supplierPoNumber} OR supplier_po_id = ${data.supplierPoId})
          AND status != 'Void'
      `;
      const totalBilled = toNum(allBills[0]?.total_billed);
      if (data.supplierPoId) {
        await sql`UPDATE supplier_pos SET billed_usd = ${totalBilled}, updated_at = NOW() WHERE id = ${data.supplierPoId};`;
      } else {
        await sql`UPDATE supplier_pos SET billed_usd = ${totalBilled}, updated_at = NOW() WHERE po_number = ${data.supplierPoNumber};`;
      }
    } catch {}
  }

  const res = await sql`SELECT * FROM supplier_invoices WHERE id = ${id}`;
  const dto = toSupplierInvoiceDto(res[0]);

  if (user) {
    await recordFinanceAuditLog({
      userEmail: user.email,
      userName: user.fullName || user.email,
      action: 'CREATE',
      entityType: 'Supplier Invoice',
      entityId: id,
      oldValues: null,
      newValues: dto
    });
  }

  return dto;
}

export async function updateSupplierInvoice(id, updates, user = null) {
  await initDb();
  const existing = await sql`SELECT * FROM supplier_invoices WHERE id = ${id}`;
  if (existing.length === 0) return createSupplierInvoice({ id, ...updates }, user);
  const cur = existing[0];

  const invoiceNumber = updates.invoiceNumber !== undefined ? updates.invoiceNumber : cur.invoice_number;
  const supplierReference = updates.supplierReference !== undefined ? updates.supplierReference : cur.supplier_reference;
  const supplierPoId = updates.supplierPoId !== undefined ? updates.supplierPoId : cur.supplier_po_id;
  const supplierPoNumber = updates.supplierPoNumber !== undefined ? updates.supplierPoNumber : cur.supplier_po_number;
  const supplierName = updates.supplierName !== undefined ? updates.supplierName : cur.supplier_name;
  const issueDate = updates.issueDate !== undefined ? updates.issueDate : cur.issue_date;
  const dueDate = updates.dueDate !== undefined ? updates.dueDate : cur.due_date;
  const paymentTerms = updates.paymentTerms !== undefined ? updates.paymentTerms : cur.payment_terms;
  const amountNative = updates.amountNative !== undefined ? toNum(updates.amountNative) : toNum(cur.amount_native);
  const currency = updates.currency !== undefined ? updates.currency : cur.currency;
  const exchangeRate = updates.exchangeRate !== undefined ? toNum(updates.exchangeRate) : toNum(cur.exchange_rate, 1.0);
  const amountUsd = updates.amountUsd !== undefined ? toNum(updates.amountUsd) : (exchangeRate > 0 ? amountNative / exchangeRate : amountNative);
  const taxPercent = updates.taxPercent !== undefined ? toNum(updates.taxPercent) : toNum(cur.tax_percent);
  const paidUsd = updates.paidUsd !== undefined ? toNum(updates.paidUsd) : toNum(cur.paid_usd);
  const balanceUsd = updates.balanceUsd !== undefined ? toNum(updates.balanceUsd) : Math.max(0, amountUsd - paidUsd);
  const status = updates.status !== undefined ? updates.status : cur.status;
  const matchStatus = updates.matchStatus !== undefined ? updates.matchStatus : cur.match_status;
  const milestoneOrItem = updates.milestoneOrItem !== undefined ? updates.milestoneOrItem : cur.milestone_or_item;
  const lineItems = updates.lineItems !== undefined ? JSON.stringify(updates.lineItems) : JSON.stringify(safeJson(cur.line_items, []));
  const attachmentUrl = updates.attachmentUrl !== undefined ? updates.attachmentUrl : cur.attachment_url;
  const notes = updates.notes !== undefined ? updates.notes : cur.notes;

  await sql`
    UPDATE supplier_invoices SET
      invoice_number = ${invoiceNumber},
      supplier_reference = ${supplierReference},
      supplier_po_id = ${supplierPoId},
      supplier_po_number = ${supplierPoNumber},
      supplier_name = ${supplierName},
      issue_date = ${issueDate},
      due_date = ${dueDate},
      payment_terms = ${paymentTerms},
      amount_native = ${amountNative},
      currency = ${currency},
      exchange_rate = ${exchangeRate},
      amount_usd = ${amountUsd},
      tax_percent = ${taxPercent},
      paid_usd = ${paidUsd},
      balance_usd = ${balanceUsd},
      status = ${status},
      match_status = ${matchStatus},
      milestone_or_item = ${milestoneOrItem},
      line_items = ${lineItems}::jsonb,
      attachment_url = ${attachmentUrl},
      notes = ${notes},
      updated_at = NOW()
    WHERE id = ${id}
  `;

  const res = await sql`SELECT * FROM supplier_invoices WHERE id = ${id}`;
  const dto = toSupplierInvoiceDto(res[0]);

  if (user) {
    await recordFinanceAuditLog({
      userEmail: user.email,
      userName: user.fullName || user.email,
      action: 'EDIT',
      entityType: 'Supplier Invoice',
      entityId: id,
      oldValues: toSupplierInvoiceDto(cur),
      newValues: dto
    });
  }

  return dto;
}

export async function rejectSupplierInvoice(id, reason, user = null) {
  await initDb();
  if (!reason || !reason.trim()) {
    throw new Error('A rejection reason is required to reject a Supplier Invoice.');
  }
  const existing = await sql`SELECT * FROM supplier_invoices WHERE id = ${id}`;
  if (existing.length === 0) throw new Error('Supplier Invoice not found');
  const cur = existing[0];

  await sql`
    UPDATE supplier_invoices SET
      status = 'Rejected',
      match_status = 'Rejected',
      rejection_reason = ${reason.trim()},
      rejected_at = NOW(),
      rejected_by = ${user?.email || 'Admin'},
      updated_at = NOW()
    WHERE id = ${id}
  `;

  const updated = await sql`SELECT * FROM supplier_invoices WHERE id = ${id}`;
  const dto = toSupplierInvoiceDto(updated[0]);

  if (user) {
    await recordFinanceAuditLog({
      userEmail: user.email,
      userName: user.fullName || user.email,
      action: 'REJECT',
      entityType: 'Supplier Invoice',
      entityId: id,
      oldValues: toSupplierInvoiceDto(cur),
      newValues: dto,
      reason: reason.trim()
    });
  }

  return dto;
}

export async function voidSupplierInvoice(id, reason, user = null) {
  await initDb();
  if (!reason || !reason.trim()) {
    throw new Error('A reason is required to void a Supplier Invoice.');
  }
  const existing = await sql`SELECT * FROM supplier_invoices WHERE id = ${id}`;
  if (existing.length === 0) throw new Error('Supplier Invoice not found');
  const inv = existing[0];

  await sql`
    UPDATE supplier_invoices SET
      status = 'Void',
      void_reason = ${reason.trim()},
      voided_at = NOW(),
      voided_by = ${user?.email || 'Admin'},
      updated_at = NOW()
    WHERE id = ${id}
  `;

  const updated = await sql`SELECT * FROM supplier_invoices WHERE id = ${id}`;
  const dto = toSupplierInvoiceDto(updated[0]);

  if (user) {
    await recordFinanceAuditLog({
      userEmail: user.email,
      userName: user.fullName || user.email,
      action: 'VOID',
      entityType: 'Supplier Invoice',
      entityId: id,
      oldValues: toSupplierInvoiceDto(inv),
      newValues: dto,
      reason: reason.trim()
    });
  }

  return dto;
}

export async function deleteSupplierInvoice(id, user = null) {
  await initDb();
  const existing = await sql`SELECT * FROM supplier_invoices WHERE id = ${id}`;
  if (existing.length === 0) return false;
  const inv = existing[0];

  await sql`DELETE FROM supplier_invoices WHERE id = ${id}`;

  if (user) {
    await recordFinanceAuditLog({
      userEmail: user.email,
      userName: user.fullName || user.email,
      action: 'DELETE',
      entityType: 'Supplier Invoice',
      entityId: id,
      oldValues: toSupplierInvoiceDto(inv),
      newValues: null
    });
  }

  return true;
}

// 6. PAYMENTS RECEIVED
export async function getPaymentsReceived() {
  await initDb();
  const rows = await sql`SELECT * FROM payments_received ORDER BY created_at ASC`;
  return rows.map(toPaymentReceivedDto);
}

export async function createPaymentReceived(data) {
  await initDb();
  const id = data.id || `PMT-RCV-${Date.now().toString(36).toUpperCase()}`;
  await sql`
    INSERT INTO payments_received (
      id, date, client_name, invoice_number, linked_po, amount_native, currency, exchange_rate,
      amount_usd, mode, reference, status, notes, account_id, created_at, updated_at
    ) VALUES (
      ${id}, ${data.date || ''}, ${data.clientName || ''}, ${data.invoiceNumber || ''},
      ${data.linkedPo || ''}, ${toNum(data.amountNative)}, ${data.currency || 'USD'},
      ${toNum(data.exchangeRate, 1.0)}, ${toNum(data.amountUsd)}, ${data.mode || ''},
      ${data.reference || ''}, ${data.status || 'Settled'}, ${data.notes || ''},
      ${data.accountId || ''}, NOW(), NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      date = EXCLUDED.date,
      client_name = EXCLUDED.client_name,
      invoice_number = EXCLUDED.invoice_number,
      linked_po = EXCLUDED.linked_po,
      amount_native = EXCLUDED.amount_native,
      currency = EXCLUDED.currency,
      exchange_rate = EXCLUDED.exchange_rate,
      amount_usd = EXCLUDED.amount_usd,
      mode = EXCLUDED.mode,
      reference = EXCLUDED.reference,
      status = EXCLUDED.status,
      notes = EXCLUDED.notes,
      account_id = EXCLUDED.account_id,
      updated_at = NOW();
  `;
  const res = await sql`SELECT * FROM payments_received WHERE id = ${id}`;
  return toPaymentReceivedDto(res[0]);
}

export async function updatePaymentReceived(id, updates) {
  await initDb();
  const existing = await sql`SELECT * FROM payments_received WHERE id = ${id}`;
  if (existing.length === 0) return createPaymentReceived({ id, ...updates });
  const cur = existing[0];
  const date = updates.date !== undefined ? updates.date : cur.date;
  const clientName = updates.clientName !== undefined ? updates.clientName : cur.client_name;
  const invoiceNumber = updates.invoiceNumber !== undefined ? updates.invoiceNumber : cur.invoice_number;
  const linkedPo = updates.linkedPo !== undefined ? updates.linkedPo : cur.linked_po;
  const amountNative = updates.amountNative !== undefined ? toNum(updates.amountNative) : toNum(cur.amount_native);
  const currency = updates.currency !== undefined ? updates.currency : cur.currency;
  const exchangeRate = updates.exchangeRate !== undefined ? toNum(updates.exchangeRate) : toNum(cur.exchange_rate, 1.0);
  const amountUsd = updates.amountUsd !== undefined ? toNum(updates.amountUsd) : toNum(cur.amount_usd);
  const mode = updates.mode !== undefined ? updates.mode : cur.mode;
  const reference = updates.reference !== undefined ? updates.reference : cur.reference;
  const status = updates.status !== undefined ? updates.status : cur.status;
  const notes = updates.notes !== undefined ? updates.notes : cur.notes;
  const accountId = updates.accountId !== undefined ? updates.accountId : cur.account_id;

  await sql`
    UPDATE payments_received SET
      date = ${date},
      client_name = ${clientName},
      invoice_number = ${invoiceNumber},
      linked_po = ${linkedPo},
      amount_native = ${amountNative},
      currency = ${currency},
      exchange_rate = ${exchangeRate},
      amount_usd = ${amountUsd},
      mode = ${mode},
      reference = ${reference},
      status = ${status},
      notes = ${notes},
      account_id = ${accountId},
      updated_at = NOW()
    WHERE id = ${id}
  `;
  const res = await sql`SELECT * FROM payments_received WHERE id = ${id}`;
  return toPaymentReceivedDto(res[0]);
}

export async function deletePaymentReceived(id) {
  await initDb();
  const existing = await sql`SELECT * FROM payments_received WHERE id = ${id}`;
  if (existing.length === 0) return false;
  const pmt = existing[0];

  const queries = [];

  // 1. Find and reverse any linked cash transaction
  const linkedTxns = await sql`
    SELECT * FROM cash_transactions 
    WHERE linked_payment_id = ${id} 
       OR (account_id = ${pmt.account_id} AND reference = ${pmt.reference} AND reference != '' AND type = 'Inflow')
  `;

  for (const txn of linkedTxns) {
    if (txn.account_id) {
      const accRes = await sql`SELECT * FROM cash_accounts WHERE id = ${txn.account_id}`;
      if (accRes.length > 0) {
        const acc = accRes[0];
        const newBal = toNum(acc.current_balance) - toNum(txn.amount_native);
        queries.push(sql`
          UPDATE cash_accounts SET
            current_balance = ${newBal},
            updated_at = NOW()
          WHERE id = ${acc.id};
        `);
      }
    }
    queries.push(sql`DELETE FROM cash_transactions WHERE id = ${txn.id};`);
  }

  // 2. Recalculate invoice balance for all allocated invoices
  const allocRows = await sql`SELECT * FROM receipt_allocations WHERE receipt_id = ${id}`;
  if (allocRows.length > 0) {
    for (const alloc of allocRows) {
      const invRes = await sql`SELECT * FROM invoices WHERE invoice_number = ${alloc.invoice_number}`;
      if (invRes.length > 0) {
        const inv = invRes[0];
        const allocUsd = toNum(alloc.allocated_amount_usd);
        const newRcvUsd = Math.max(0, toNum(inv.received_usd) - allocUsd);
        const newBalUsd = Math.max(0, toNum(inv.amount_usd) - newRcvUsd);
        const newStatus = newRcvUsd <= 0.01 ? 'Unpaid' : (newBalUsd <= 0.01 ? 'Paid' : 'Partially Paid');
        queries.push(sql`
          UPDATE invoices SET
            received_usd = ${newRcvUsd},
            balance_usd = ${newBalUsd},
            status = ${newStatus},
            updated_at = NOW()
          WHERE id = ${inv.id};
        `);
      }
    }
    queries.push(sql`DELETE FROM receipt_allocations WHERE receipt_id = ${id};`);
  } else {
    // Legacy fallback: single invoice
    const invNum = pmt.invoice_number;
    if (invNum) {
      const invRes = await sql`SELECT * FROM invoices WHERE invoice_number = ${invNum}`;
      if (invRes.length > 0) {
        const inv = invRes[0];
        const otherPmts = await sql`
          SELECT * FROM payments_received WHERE invoice_number = ${invNum} AND id != ${id}
        `;
        const newRcvUsd = otherPmts.reduce((sum, p) => sum + toNum(p.amount_usd), 0);
        const newBalUsd = Math.max(0, toNum(inv.amount_usd) - newRcvUsd);
        const newStatus = newRcvUsd <= 0 ? 'Unpaid' : (newBalUsd <= 0 ? 'Paid' : 'Partially Paid');
        queries.push(sql`
          UPDATE invoices SET
            received_usd = ${newRcvUsd},
            balance_usd = ${newBalUsd},
            status = ${newStatus},
            updated_at = NOW()
          WHERE id = ${inv.id};
        `);
      }
    }
  }

  // 3. Delete the payment record
  queries.push(sql`DELETE FROM payments_received WHERE id = ${id};`);

  if (queries.length > 0) {
    await sql.transaction(queries);
  }
  return true;
}

// 7. PAYMENTS MADE
export async function getPaymentsMade() {
  await initDb();
  const rows = await sql`SELECT * FROM payments_made ORDER BY created_at ASC`;
  return rows.map(toPaymentMadeDto);
}

export async function createPaymentMade(data) {
  await initDb();
  const id = data.id || `PMT-SUP-${Date.now().toString(36).toUpperCase()}`;
  await sql`
    INSERT INTO payments_made (
      id, date, supplier_name, supplier_po_number, amount_native, currency, exchange_rate,
      amount_usd, mode, reference, status, notes, account_id, created_at, updated_at
    ) VALUES (
      ${id}, ${data.date || ''}, ${data.supplierName || ''}, ${data.supplierPoNumber || ''},
      ${toNum(data.amountNative)}, ${data.currency || 'USD'}, ${toNum(data.exchangeRate, 1.0)},
      ${toNum(data.amountUsd)}, ${data.mode || ''}, ${data.reference || ''},
      ${data.status || 'Paid'}, ${data.notes || ''}, ${data.accountId || ''},
      NOW(), NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      date = EXCLUDED.date,
      supplier_name = EXCLUDED.supplier_name,
      supplier_po_number = EXCLUDED.supplier_po_number,
      amount_native = EXCLUDED.amount_native,
      currency = EXCLUDED.currency,
      exchange_rate = EXCLUDED.exchange_rate,
      amount_usd = EXCLUDED.amount_usd,
      mode = EXCLUDED.mode,
      reference = EXCLUDED.reference,
      status = EXCLUDED.status,
      notes = EXCLUDED.notes,
      account_id = EXCLUDED.account_id,
      updated_at = NOW();
  `;
  const res = await sql`SELECT * FROM payments_made WHERE id = ${id}`;
  return toPaymentMadeDto(res[0]);
}

export async function updatePaymentMade(id, updates) {
  await initDb();
  const existing = await sql`SELECT * FROM payments_made WHERE id = ${id}`;
  if (existing.length === 0) return createPaymentMade({ id, ...updates });
  const cur = existing[0];
  const date = updates.date !== undefined ? updates.date : cur.date;
  const supplierName = updates.supplierName !== undefined ? updates.supplierName : cur.supplier_name;
  const supplierPoNumber = updates.supplierPoNumber !== undefined ? updates.supplierPoNumber : cur.supplier_po_number;
  const amountNative = updates.amountNative !== undefined ? toNum(updates.amountNative) : toNum(cur.amount_native);
  const currency = updates.currency !== undefined ? updates.currency : cur.currency;
  const exchangeRate = updates.exchangeRate !== undefined ? toNum(updates.exchangeRate) : toNum(cur.exchange_rate, 1.0);
  const amountUsd = updates.amountUsd !== undefined ? toNum(updates.amountUsd) : toNum(cur.amount_usd);
  const mode = updates.mode !== undefined ? updates.mode : cur.mode;
  const reference = updates.reference !== undefined ? updates.reference : cur.reference;
  const status = updates.status !== undefined ? updates.status : cur.status;
  const notes = updates.notes !== undefined ? updates.notes : cur.notes;
  const accountId = updates.accountId !== undefined ? updates.accountId : cur.account_id;

  await sql`
    UPDATE payments_made SET
      date = ${date},
      supplier_name = ${supplierName},
      supplier_po_number = ${supplierPoNumber},
      amount_native = ${amountNative},
      currency = ${currency},
      exchange_rate = ${exchangeRate},
      amount_usd = ${amountUsd},
      mode = ${mode},
      reference = ${reference},
      status = ${status},
      notes = ${notes},
      account_id = ${accountId},
      updated_at = NOW()
    WHERE id = ${id}
  `;
  const res = await sql`SELECT * FROM payments_made WHERE id = ${id}`;
  return toPaymentMadeDto(res[0]);
}

export async function deletePaymentMade(id) {
  await initDb();
  const existing = await sql`SELECT * FROM payments_made WHERE id = ${id}`;
  if (existing.length === 0) return false;
  const pmt = existing[0];

  const queries = [];

  // 1. Find and reverse any linked cash transaction
  const linkedTxns = await sql`
    SELECT * FROM cash_transactions 
    WHERE linked_payment_id = ${id} 
       OR (account_id = ${pmt.account_id} AND reference = ${pmt.reference} AND reference != '' AND type = 'Outflow')
  `;

  for (const txn of linkedTxns) {
    if (txn.account_id) {
      const accRes = await sql`SELECT * FROM cash_accounts WHERE id = ${txn.account_id}`;
      if (accRes.length > 0) {
        const acc = accRes[0];
        const newBal = toNum(acc.current_balance) + toNum(txn.amount_native);
        queries.push(sql`
          UPDATE cash_accounts SET
            current_balance = ${newBal},
            updated_at = NOW()
          WHERE id = ${acc.id};
        `);
      }
    }
    queries.push(sql`DELETE FROM cash_transactions WHERE id = ${txn.id};`);
  }

  // 2. Recalculate supplier PO balance if linked
  const spoNum = pmt.supplier_po_number;
  if (spoNum) {
    const spoRes = await sql`SELECT * FROM supplier_pos WHERE po_number = ${spoNum}`;
    if (spoRes.length > 0) {
      const spo = spoRes[0];
      const otherPmts = await sql`
        SELECT * FROM payments_made WHERE supplier_po_number = ${spoNum} AND id != ${id}
      `;
      const newPaidUsd = otherPmts.reduce((sum, p) => sum + toNum(p.amount_usd), 0);
      const newBalUsd = Math.max(0, toNum(spo.committed_usd) - newPaidUsd);
      const newStatus = newBalUsd <= 0 ? 'Fulfilled' : 'Active';
      queries.push(sql`
        UPDATE supplier_pos SET
          paid_usd = ${newPaidUsd},
          balance_usd = ${newBalUsd},
          status = ${newStatus},
          updated_at = NOW()
        WHERE id = ${spo.id};
      `);
    }
  }

  // 2b. Recalculate supplier invoice balance if linked
  const sinvNum = pmt.supplier_invoice_number;
  const sinvId = pmt.supplier_invoice_id;
  if (sinvId || sinvNum) {
    const sinvRes = sinvId
      ? await sql`SELECT * FROM supplier_invoices WHERE id = ${sinvId}`
      : await sql`SELECT * FROM supplier_invoices WHERE invoice_number = ${sinvNum}`;
    if (sinvRes.length > 0) {
      const sinv = sinvRes[0];
      const otherPmts = await sql`
        SELECT * FROM payments_made 
        WHERE (supplier_invoice_id = ${sinv.id} OR supplier_invoice_number = ${sinv.invoice_number})
          AND id != ${id}
      `;
      const newPaidUsd = otherPmts.reduce((sum, p) => sum + toNum(p.amount_usd), 0);
      const newBalUsd = Math.max(0, toNum(sinv.amount_usd) - newPaidUsd);
      const newStatus = newBalUsd <= 0 ? 'Paid' : (newPaidUsd > 0 ? 'Partially Paid' : 'Unpaid');
      queries.push(sql`
        UPDATE supplier_invoices SET
          paid_usd = ${newPaidUsd},
          balance_usd = ${newBalUsd},
          status = ${newStatus},
          updated_at = NOW()
        WHERE id = ${sinv.id};
      `);
    }
  }

  // 3. Delete the payment record
  queries.push(sql`DELETE FROM payments_made WHERE id = ${id};`);

  if (queries.length > 0) {
    await sql.transaction(queries);
  }
  return true;
}

// 8. CASH ACCOUNTS
export async function getCashAccounts() {
  await initDb();
  const rows = await sql`SELECT * FROM cash_accounts ORDER BY created_at ASC`;
  return rows.map(toCashAccountDto);
}

export async function createCashAccount(data) {
  await initDb();
  const id = data.id || `ACC-${Date.now().toString(36).toUpperCase()}`;
  await sql`
    INSERT INTO cash_accounts (
      id, account_name, account_type, account_number, bank_name, entity, currency, exchange_rate,
      opening_balance, current_balance, status, is_primary, created_at, updated_at
    ) VALUES (
      ${id}, ${data.accountName || 'Bank Account'}, ${data.accountType || 'Bank Account'},
      ${data.accountNumber || ''}, ${data.bankName || ''}, ${data.entity || ''},
      ${data.currency || 'USD'}, ${toNum(data.exchangeRate, 1.0)}, ${toNum(data.openingBalance)},
      ${toNum(data.currentBalance)}, ${data.status || 'Active'}, ${Boolean(data.isPrimary)},
      NOW(), NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      account_name = EXCLUDED.account_name,
      account_type = EXCLUDED.account_type,
      account_number = EXCLUDED.account_number,
      bank_name = EXCLUDED.bank_name,
      entity = EXCLUDED.entity,
      currency = EXCLUDED.currency,
      exchange_rate = EXCLUDED.exchange_rate,
      opening_balance = EXCLUDED.opening_balance,
      current_balance = EXCLUDED.current_balance,
      status = EXCLUDED.status,
      is_primary = EXCLUDED.is_primary,
      updated_at = NOW();
  `;
  const res = await sql`SELECT * FROM cash_accounts WHERE id = ${id}`;
  return toCashAccountDto(res[0]);
}

export async function updateCashAccount(id, updates) {
  await initDb();
  const existing = await sql`SELECT * FROM cash_accounts WHERE id = ${id}`;
  if (existing.length === 0) return createCashAccount({ id, ...updates });
  const cur = existing[0];
  const accountName = updates.accountName !== undefined ? updates.accountName : cur.account_name;
  const accountType = updates.accountType !== undefined ? updates.accountType : cur.account_type;
  const accountNumber = updates.accountNumber !== undefined ? updates.accountNumber : cur.account_number;
  const bankName = updates.bankName !== undefined ? updates.bankName : cur.bank_name;
  const entity = updates.entity !== undefined ? updates.entity : cur.entity;
  const currency = updates.currency !== undefined ? updates.currency : cur.currency;
  const exchangeRate = updates.exchangeRate !== undefined ? toNum(updates.exchangeRate) : toNum(cur.exchange_rate, 1.0);
  const openingBalance = updates.openingBalance !== undefined ? toNum(updates.openingBalance) : toNum(cur.opening_balance);
  const currentBalance = updates.currentBalance !== undefined ? toNum(updates.currentBalance) : toNum(cur.current_balance);
  const status = updates.status !== undefined ? updates.status : cur.status;
  const isPrimary = updates.isPrimary !== undefined ? Boolean(updates.isPrimary) : Boolean(cur.is_primary);

  await sql`
    UPDATE cash_accounts SET
      account_name = ${accountName},
      account_type = ${accountType},
      account_number = ${accountNumber},
      bank_name = ${bankName},
      entity = ${entity},
      currency = ${currency},
      exchange_rate = ${exchangeRate},
      opening_balance = ${openingBalance},
      current_balance = ${currentBalance},
      status = ${status},
      is_primary = ${isPrimary},
      updated_at = NOW()
    WHERE id = ${id}
  `;
  const res = await sql`SELECT * FROM cash_accounts WHERE id = ${id}`;
  return toCashAccountDto(res[0]);
}

export async function deleteCashAccount(id) {
  await initDb();
  await sql`DELETE FROM cash_accounts WHERE id = ${id}`;
  return true;
}

// 9. CASH TRANSACTIONS
export async function getCashTransactions() {
  await initDb();
  const rows = await sql`SELECT * FROM cash_transactions ORDER BY created_at ASC`;
  return rows.map(toCashTransactionDto);
}

export async function createCashTransaction(data) {
  await initDb();
  const id = data.id || `CB-TXN-${Date.now().toString(36).toUpperCase()}`;
  await sql`
    INSERT INTO cash_transactions (
      id, date, voucher_no, type, category, account_id, account_name,
      transfer_to_account_id, transfer_to_account_name, entity, counterparty, description,
      reference, linked_invoice, linked_po, payment_mode, currency, exchange_rate,
      amount_native, amount_usd, status, notes, created_at, updated_at
    ) VALUES (
      ${id}, ${data.date || ''}, ${data.voucherNo || ''}, ${data.type || 'Inflow'},
      ${data.category || ''}, ${data.accountId || ''}, ${data.accountName || ''},
      ${data.transferToAccountId || ''}, ${data.transferToAccountName || ''},
      ${data.entity || ''}, ${data.counterparty || ''}, ${data.description || ''},
      ${data.reference || ''}, ${data.linkedInvoice || ''}, ${data.linkedPo || ''},
      ${data.paymentMode || ''}, ${data.currency || 'USD'}, ${toNum(data.exchangeRate, 1.0)},
      ${toNum(data.amountNative)}, ${toNum(data.amountUsd)}, ${data.status || 'Reconciled'},
      ${data.notes || ''}, NOW(), NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      date = EXCLUDED.date,
      voucher_no = EXCLUDED.voucher_no,
      type = EXCLUDED.type,
      category = EXCLUDED.category,
      account_id = EXCLUDED.account_id,
      account_name = EXCLUDED.account_name,
      transfer_to_account_id = EXCLUDED.transfer_to_account_id,
      transfer_to_account_name = EXCLUDED.transfer_to_account_name,
      entity = EXCLUDED.entity,
      counterparty = EXCLUDED.counterparty,
      description = EXCLUDED.description,
      reference = EXCLUDED.reference,
      linked_invoice = EXCLUDED.linked_invoice,
      linked_po = EXCLUDED.linked_po,
      payment_mode = EXCLUDED.payment_mode,
      currency = EXCLUDED.currency,
      exchange_rate = EXCLUDED.exchange_rate,
      amount_native = EXCLUDED.amount_native,
      amount_usd = EXCLUDED.amount_usd,
      status = EXCLUDED.status,
      notes = EXCLUDED.notes,
      updated_at = NOW();
  `;
  const res = await sql`SELECT * FROM cash_transactions WHERE id = ${id}`;
  return toCashTransactionDto(res[0]);
}

export async function updateCashTransaction(id, updates) {
  await initDb();
  const existing = await sql`SELECT * FROM cash_transactions WHERE id = ${id}`;
  if (existing.length === 0) return createCashTransaction({ id, ...updates });
  const cur = existing[0];
  const date = updates.date !== undefined ? updates.date : cur.date;
  const voucherNo = updates.voucherNo !== undefined ? updates.voucherNo : cur.voucher_no;
  const type = updates.type !== undefined ? updates.type : cur.type;
  const category = updates.category !== undefined ? updates.category : cur.category;
  const accountId = updates.accountId !== undefined ? updates.accountId : cur.account_id;
  const accountName = updates.accountName !== undefined ? updates.accountName : cur.account_name;
  const transferToAccountId = updates.transferToAccountId !== undefined ? updates.transferToAccountId : cur.transfer_to_account_id;
  const transferToAccountName = updates.transferToAccountName !== undefined ? updates.transferToAccountName : cur.transfer_to_account_name;
  const entity = updates.entity !== undefined ? updates.entity : cur.entity;
  const counterparty = updates.counterparty !== undefined ? updates.counterparty : cur.counterparty;
  const description = updates.description !== undefined ? updates.description : cur.description;
  const reference = updates.reference !== undefined ? updates.reference : cur.reference;
  const linkedInvoice = updates.linkedInvoice !== undefined ? updates.linkedInvoice : cur.linked_invoice;
  const linkedPo = updates.linkedPo !== undefined ? updates.linkedPo : cur.linked_po;
  const paymentMode = updates.paymentMode !== undefined ? updates.paymentMode : cur.payment_mode;
  const currency = updates.currency !== undefined ? updates.currency : cur.currency;
  const exchangeRate = updates.exchangeRate !== undefined ? toNum(updates.exchangeRate) : toNum(cur.exchange_rate, 1.0);
  const amountNative = updates.amountNative !== undefined ? toNum(updates.amountNative) : toNum(cur.amount_native);
  const amountUsd = updates.amountUsd !== undefined ? toNum(updates.amountUsd) : toNum(cur.amount_usd);
  const status = updates.status !== undefined ? updates.status : cur.status;
  const notes = updates.notes !== undefined ? updates.notes : cur.notes;

  await sql`
    UPDATE cash_transactions SET
      date = ${date},
      voucher_no = ${voucherNo},
      type = ${type},
      category = ${category},
      account_id = ${accountId},
      account_name = ${accountName},
      transfer_to_account_id = ${transferToAccountId},
      transfer_to_account_name = ${transferToAccountName},
      entity = ${entity},
      counterparty = ${counterparty},
      description = ${description},
      reference = ${reference},
      linked_invoice = ${linkedInvoice},
      linked_po = ${linkedPo},
      payment_mode = ${paymentMode},
      currency = ${currency},
      exchange_rate = ${exchangeRate},
      amount_native = ${amountNative},
      amount_usd = ${amountUsd},
      status = ${status},
      notes = ${notes},
      updated_at = NOW()
    WHERE id = ${id}
  `;
  const res = await sql`SELECT * FROM cash_transactions WHERE id = ${id}`;
  return toCashTransactionDto(res[0]);
}

export async function deleteCashTransaction(id) {
  await initDb();
  await sql`DELETE FROM cash_transactions WHERE id = ${id}`;
  return true;
}

// 10. MASTER DIRECTORY
export async function getMasterDirectory() {
  await initDb();
  const rows = await sql`SELECT * FROM master_directory ORDER BY created_at ASC`;
  return rows.map(toMasterDirectoryDto);
}

export async function createMasterDirectoryEntry(data) {
  await initDb();
  const id = data.id || `ENT-${Date.now().toString(36).toUpperCase()}`;
  await sql`
    INSERT INTO master_directory (
      id, name, category, classification, country, avatar_text, department, company_mail,
      tax_id, tax_description, contact_person, contact_email, contact_phone, contact,
      stakeholders, credit_terms, credit_limit, currency, exchange_rate, active_po_volume,
      active_po_count, compliance, docs_count, lifetime_billed, unbilled_cap, avg_dso,
      bank_details, attached_docs, created_at, updated_at
    ) VALUES (
      ${id}, ${data.name || ''}, ${data.category || 'Client'}, ${data.classification || 'International'},
      ${data.country || ''}, ${data.avatarText || ''}, ${data.department || ''}, ${data.companyMail || ''},
      ${data.taxId || ''}, ${data.taxDescription || ''}, ${data.contactPerson || ''}, ${data.contactEmail || ''},
      ${data.contactPhone || ''}, ${data.contact || ''}, ${JSON.stringify(data.stakeholders || [])}::jsonb,
      ${data.creditTerms || ''}, ${data.creditLimit || ''}, ${data.currency || 'USD'}, ${toNum(data.exchangeRate, 1.0)},
      ${data.activePoVolume || ''}, ${toNum(data.activePoCount)}, ${data.compliance || ''}, ${toNum(data.docsCount)},
      ${data.lifetimeBilled || ''}, ${data.unbilledCap || ''}, ${data.avgDso || ''},
      ${JSON.stringify(data.bankDetails || {})}::jsonb, ${JSON.stringify(data.attachedDocs || [])}::jsonb,
      NOW(), NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      category = EXCLUDED.category,
      classification = EXCLUDED.classification,
      country = EXCLUDED.country,
      avatar_text = EXCLUDED.avatar_text,
      department = EXCLUDED.department,
      company_mail = EXCLUDED.company_mail,
      tax_id = EXCLUDED.tax_id,
      tax_description = EXCLUDED.tax_description,
      contact_person = EXCLUDED.contact_person,
      contact_email = EXCLUDED.contact_email,
      contact_phone = EXCLUDED.contact_phone,
      contact = EXCLUDED.contact,
      stakeholders = EXCLUDED.stakeholders,
      credit_terms = EXCLUDED.credit_terms,
      credit_limit = EXCLUDED.credit_limit,
      currency = EXCLUDED.currency,
      exchange_rate = EXCLUDED.exchange_rate,
      active_po_volume = EXCLUDED.active_po_volume,
      active_po_count = EXCLUDED.active_po_count,
      compliance = EXCLUDED.compliance,
      docs_count = EXCLUDED.docs_count,
      lifetime_billed = EXCLUDED.lifetime_billed,
      unbilled_cap = EXCLUDED.unbilled_cap,
      avg_dso = EXCLUDED.avg_dso,
      bank_details = EXCLUDED.bank_details,
      attached_docs = EXCLUDED.attached_docs,
      updated_at = NOW();
  `;
  const res = await sql`SELECT * FROM master_directory WHERE id = ${id}`;
  return toMasterDirectoryDto(res[0]);
}

export async function updateMasterDirectoryEntry(id, updates) {
  await initDb();
  const existing = await sql`SELECT * FROM master_directory WHERE id = ${id}`;
  if (existing.length === 0) return createMasterDirectoryEntry({ id, ...updates });
  const cur = existing[0];
  const name = updates.name !== undefined ? updates.name : cur.name;
  const category = updates.category !== undefined ? updates.category : cur.category;
  const classification = updates.classification !== undefined ? updates.classification : cur.classification;
  const country = updates.country !== undefined ? updates.country : cur.country;
  const avatarText = updates.avatarText !== undefined ? updates.avatarText : cur.avatar_text;
  const department = updates.department !== undefined ? updates.department : cur.department;
  const companyMail = updates.companyMail !== undefined ? updates.companyMail : cur.company_mail;
  const taxId = updates.taxId !== undefined ? updates.taxId : cur.tax_id;
  const taxDescription = updates.taxDescription !== undefined ? updates.taxDescription : cur.tax_description;
  const contactPerson = updates.contactPerson !== undefined ? updates.contactPerson : cur.contact_person;
  const contactEmail = updates.contactEmail !== undefined ? updates.contactEmail : cur.contact_email;
  const contactPhone = updates.contactPhone !== undefined ? updates.contactPhone : cur.contact_phone;
  const contact = updates.contact !== undefined ? updates.contact : cur.contact;
  const stakeholders = updates.stakeholders !== undefined ? updates.stakeholders : safeJson(cur.stakeholders, []);
  const creditTerms = updates.creditTerms !== undefined ? updates.creditTerms : cur.credit_terms;
  const creditLimit = updates.creditLimit !== undefined ? updates.creditLimit : cur.credit_limit;
  const currency = updates.currency !== undefined ? updates.currency : cur.currency;
  const exchangeRate = updates.exchangeRate !== undefined ? toNum(updates.exchangeRate) : toNum(cur.exchange_rate, 1.0);
  const activePoVolume = updates.activePoVolume !== undefined ? updates.activePoVolume : cur.active_po_volume;
  const activePoCount = updates.activePoCount !== undefined ? toNum(updates.activePoCount) : toNum(cur.active_po_count);
  const compliance = updates.compliance !== undefined ? updates.compliance : cur.compliance;
  const docsCount = updates.docsCount !== undefined ? toNum(updates.docsCount) : toNum(cur.docs_count);
  const lifetimeBilled = updates.lifetimeBilled !== undefined ? updates.lifetimeBilled : cur.lifetime_billed;
  const unbilledCap = updates.unbilledCap !== undefined ? updates.unbilledCap : cur.unbilled_cap;
  const avgDso = updates.avgDso !== undefined ? updates.avgDso : cur.avg_dso;
  const bankDetails = updates.bankDetails !== undefined ? updates.bankDetails : safeJson(cur.bank_details, {});
  const attachedDocs = updates.attachedDocs !== undefined ? updates.attachedDocs : safeJson(cur.attached_docs, []);

  await sql`
    UPDATE master_directory SET
      name = ${name},
      category = ${category},
      classification = ${classification},
      country = ${country},
      avatar_text = ${avatarText},
      department = ${department},
      company_mail = ${companyMail},
      tax_id = ${taxId},
      tax_description = ${taxDescription},
      contact_person = ${contactPerson},
      contact_email = ${contactEmail},
      contact_phone = ${contactPhone},
      contact = ${contact},
      stakeholders = ${JSON.stringify(stakeholders)}::jsonb,
      credit_terms = ${creditTerms},
      credit_limit = ${creditLimit},
      currency = ${currency},
      exchange_rate = ${exchangeRate},
      active_po_volume = ${activePoVolume},
      active_po_count = ${activePoCount},
      compliance = ${compliance},
      docs_count = ${docsCount},
      lifetime_billed = ${lifetimeBilled},
      unbilled_cap = ${unbilledCap},
      avg_dso = ${avgDso},
      bank_details = ${JSON.stringify(bankDetails)}::jsonb,
      attached_docs = ${JSON.stringify(attachedDocs)}::jsonb,
      updated_at = NOW()
    WHERE id = ${id}
  `;
  const res = await sql`SELECT * FROM master_directory WHERE id = ${id}`;
  return toMasterDirectoryDto(res[0]);
}

export async function deleteMasterDirectoryEntry(id) {
  await initDb();
  await sql`DELETE FROM master_directory WHERE id = ${id}`;
  return true;
}

// 11. DOCUMENT VAULT
export async function getDocumentVault() {
  await initDb();
  const rows = await sql`SELECT * FROM document_vault ORDER BY created_at ASC`;
  return rows.map(toDocumentVaultDto);
}

export async function createDocumentVaultEntry(data) {
  await initDb();
  const id = data.id || `DOC-V-${Date.now().toString(36).toUpperCase()}`;
  await sql`
    INSERT INTO document_vault (
      id, title, category, entity_name, file_type, size, updated_date, expiry_date,
      hash, tags, url, currency, exchange_rate, created_at, updated_at
    ) VALUES (
      ${id}, ${data.title || ''}, ${data.category || 'General'}, ${data.entityName || ''},
      ${data.fileType || 'PDF'}, ${data.size || ''}, ${data.updatedDate || ''}, ${data.expiryDate || ''},
      ${data.hash || ''}, ${JSON.stringify(data.tags || [])}::jsonb, ${data.url || ''},
      ${data.currency || 'USD'}, ${toNum(data.exchangeRate, 1.0)},
      NOW(), NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      title = EXCLUDED.title,
      category = EXCLUDED.category,
      entity_name = EXCLUDED.entity_name,
      file_type = EXCLUDED.file_type,
      size = EXCLUDED.size,
      updated_date = EXCLUDED.updated_date,
      expiry_date = EXCLUDED.expiry_date,
      hash = EXCLUDED.hash,
      tags = EXCLUDED.tags,
      url = EXCLUDED.url,
      currency = EXCLUDED.currency,
      exchange_rate = EXCLUDED.exchange_rate,
      updated_at = NOW();
  `;
  const res = await sql`SELECT * FROM document_vault WHERE id = ${id}`;
  return toDocumentVaultDto(res[0]);
}

export async function updateDocumentVaultEntry(id, updates) {
  await initDb();
  const existing = await sql`SELECT * FROM document_vault WHERE id = ${id}`;
  if (existing.length === 0) return createDocumentVaultEntry({ id, ...updates });
  const cur = existing[0];
  const title = updates.title !== undefined ? updates.title : cur.title;
  const category = updates.category !== undefined ? updates.category : cur.category;
  const entityName = updates.entityName !== undefined ? updates.entityName : cur.entity_name;
  const fileType = updates.fileType !== undefined ? updates.fileType : cur.file_type;
  const size = updates.size !== undefined ? updates.size : cur.size;
  const updatedDate = updates.updatedDate !== undefined ? updates.updatedDate : cur.updated_date;
  const expiryDate = updates.expiryDate !== undefined ? updates.expiryDate : cur.expiry_date;
  const hash = updates.hash !== undefined ? updates.hash : cur.hash;
  const tags = updates.tags !== undefined ? updates.tags : safeJson(cur.tags, []);
  const url = updates.url !== undefined ? updates.url : cur.url;
  const currency = updates.currency !== undefined ? updates.currency : cur.currency;
  const exchangeRate = updates.exchangeRate !== undefined ? toNum(updates.exchangeRate) : toNum(cur.exchange_rate, 1.0);

  await sql`
    UPDATE document_vault SET
      title = ${title},
      category = ${category},
      entity_name = ${entityName},
      file_type = ${fileType},
      size = ${size},
      updated_date = ${updatedDate},
      expiry_date = ${expiryDate},
      hash = ${hash},
      tags = ${JSON.stringify(tags)}::jsonb,
      url = ${url},
      currency = ${currency},
      exchange_rate = ${exchangeRate},
      updated_at = NOW()
    WHERE id = ${id}
  `;
  const res = await sql`SELECT * FROM document_vault WHERE id = ${id}`;
  return toDocumentVaultDto(res[0]);
}

export async function deleteDocumentVaultEntry(id) {
  await initDb();
  await sql`DELETE FROM document_vault WHERE id = ${id}`;
  return true;
}

// ==========================================
// MULTI-STEP DATABASE TRANSACTIONS (Task 6)
// ==========================================

// 1. Invoice creation + Client PO drawdown in a single database transaction
export async function createInvoiceTx(payload) {
  await initDb();
  const inv = payload.invoice || payload;
  const id = inv.id || `INV-${Date.now().toString(36).toUpperCase()}`;
  const invNum = inv.invoiceNumber || `INV-${Date.now().toString().slice(-4)}`;
  const linkedPo = inv.linkedPo || payload.linkedPo || '';
  const clientPoId = payload.clientPoId || null;
  const milestoneName = payload.milestoneName || inv.milestone || '';

  const amtNative = toNum(inv.amountNative);
  const curr = inv.currency || 'USD';
  const exRate = toNum(inv.exchangeRate, 1.0);
  const amtUsd = toNum(inv.amountUsd) || (amtNative / (exRate || 1.0));
  const recUsd = toNum(inv.receivedUsd, 0);
  const balUsd = toNum(inv.balanceUsd) || (amtUsd - recUsd);

  const poQuery = clientPoId 
    ? await sql`SELECT * FROM client_pos WHERE id = ${clientPoId}`
    : linkedPo ? await sql`SELECT * FROM client_pos WHERE po_number = ${linkedPo} OR id = ${linkedPo}` : [];

  const queries = [
    sql`
      INSERT INTO invoices (
        id, invoice_number, linked_po, client_name, country, issue_date, due_date,
        amount_native, currency, exchange_rate, amount_usd, received_usd, balance_usd,
        status, milestone, tax_percent, created_at, updated_at
      ) VALUES (
        ${id}, ${invNum}, ${linkedPo}, ${inv.clientName || ''}, ${inv.country || ''},
        ${inv.issueDate || new Date().toISOString().slice(0, 10)}, ${inv.dueDate || ''},
        ${amtNative}, ${curr}, ${exRate}, ${amtUsd}, ${recUsd}, ${balUsd},
        ${inv.status || 'Pending'}, ${milestoneName}, ${toNum(inv.taxPercent, 0)}, NOW(), NOW()
      )
      ON CONFLICT (id) DO UPDATE SET
        invoice_number = EXCLUDED.invoice_number,
        linked_po = EXCLUDED.linked_po,
        amount_native = EXCLUDED.amount_native,
        amount_usd = EXCLUDED.amount_usd,
        updated_at = NOW();
    `
  ];

  if (poQuery.length > 0) {
    const po = poQuery[0];
    const newInvoicedNative = toNum(po.invoiced_native) + amtNative;
    const totalNative = toNum(po.total_value_native);
    const newDrawdown = totalNative > 0 ? (newInvoicedNative / totalNative) * 100 : 0;
    const newRemaining = Math.max(0, totalNative - newInvoicedNative);
    const newRemPercent = totalNative > 0 ? (newRemaining / totalNative) * 100 : 0;
    const newStatus = newRemaining <= 0 ? 'Fully Invoiced' : 'Partially Invoiced';

    const milestones = safeJson(po.milestones, []);
    if (milestoneName) {
      const idx = milestones.findIndex(m => m.name === milestoneName || m.milestone === milestoneName);
      if (idx !== -1) {
        milestones[idx] = { ...milestones[idx], status: 'Billed', invNum };
      }
    }

    queries.push(sql`
      UPDATE client_pos SET
        invoiced_native = ${newInvoicedNative},
        drawdown_percent = ${newDrawdown},
        remaining_native = ${newRemaining},
        remaining_percent = ${newRemPercent},
        status = ${newStatus},
        milestones = ${JSON.stringify(milestones)}::jsonb,
        updated_at = NOW()
      WHERE id = ${po.id};
    `);
  }

  await sql.transaction(queries);
  const created = await sql`SELECT * FROM invoices WHERE id = ${id}`;
  return toInvoiceDto(created[0]);
}

// 2. Client Payment Received + Invoice Balance + Cash Inflow Transaction
export async function recordClientPaymentTx(payload) {
  await initDb();
  const pmt = payload.payment || payload;
  const id = pmt.id || `RCPT-${Date.now().toString(36).toUpperCase()}`;
  const rcptNum = pmt.receiptNumber || id;
  const cashAccId = payload.cashAccountId || pmt.accountId || '';

  const amtNative = toNum(pmt.amountNative);
  const curr = pmt.currency || 'USD';
  const exRate = toNum(pmt.exchangeRate, 1.0);
  const amtUsd = toNum(pmt.amountUsd) || (amtNative / (exRate || 1.0));

  // Determine allocations
  let allocations = Array.isArray(payload.allocations)
    ? payload.allocations
    : (Array.isArray(pmt.allocations) ? pmt.allocations : []);

  const legacyInvNum = pmt.invoiceNumber || payload.invoiceNumber || '';
  const legacyInvId = payload.invoiceId || pmt.invoiceId || '';

  // If no explicit allocations array but legacy invoiceNumber provided:
  if (allocations.length === 0 && (legacyInvNum || legacyInvId)) {
    allocations = [{
      id: `ALC-${id}-1`,
      receiptId: id,
      invoiceNumber: legacyInvNum,
      invoiceId: legacyInvId,
      allocatedAmountNative: amtNative,
      allocatedAmountUsd: amtUsd,
      currency: curr,
      exchangeRate: exRate,
      allocationDate: pmt.date || new Date().toISOString().slice(0, 10),
      notes: pmt.notes || ''
    }];
  }

  // Filter out any zero or invalid allocations
  const activeAllocations = allocations.filter(a => a.invoiceNumber && toNum(a.allocatedAmountNative || a.amountNative) > 0);

  const totalAllocNative = activeAllocations.reduce((s, a) => s + toNum(a.allocatedAmountNative || a.amountNative), 0);
  const totalAllocUsd = activeAllocations.reduce((s, a) => s + toNum(a.allocatedAmountUsd || a.amountUsd || (toNum(a.allocatedAmountNative || a.amountNative) / exRate)), 0);
  const unallocNative = Math.max(0, amtNative - totalAllocNative);
  const unallocUsd = Math.max(0, amtUsd - totalAllocUsd);

  const receiptStatus = unallocNative <= 0.01 && amtNative > 0
    ? 'Allocated'
    : totalAllocNative <= 0.01
    ? 'Unallocated'
    : 'Partially Allocated';

  const allInvNums = activeAllocations.map(a => a.invoiceNumber).filter(Boolean).join(', ') || legacyInvNum;

  const queries = [
    sql`
      INSERT INTO payments_received (
        id, receipt_number, date, client_name, client_id, invoice_number, linked_po,
        amount_native, currency, exchange_rate, amount_usd,
        allocated_amount_native, allocated_amount_usd,
        unallocated_amount_native, unallocated_amount_usd,
        allocations, mode, reference, status, notes, account_id, created_at, updated_at
      ) VALUES (
        ${id}, ${rcptNum}, ${pmt.date || new Date().toISOString().slice(0, 10)}, ${pmt.clientName || ''},
        ${pmt.clientId || ''}, ${allInvNums}, ${pmt.linkedPo || ''},
        ${amtNative}, ${curr}, ${exRate}, ${amtUsd},
        ${totalAllocNative}, ${totalAllocUsd},
        ${unallocNative}, ${unallocUsd},
        ${JSON.stringify(activeAllocations)}::jsonb,
        ${pmt.mode || 'Bank Wire'}, ${pmt.reference || ''}, ${receiptStatus},
        ${pmt.notes || ''}, ${cashAccId}, NOW(), NOW()
      );
    `
  ];

  // Insert individual allocation records and update invoice balances
  for (let i = 0; i < activeAllocations.length; i++) {
    const alloc = activeAllocations[i];
    const allocNative = toNum(alloc.allocatedAmountNative || alloc.amountNative);
    const allocUsd = toNum(alloc.allocatedAmountUsd || alloc.amountUsd || (allocNative / exRate));
    const allocId = alloc.id || `ALC-${id}-${i + 1}`;

    queries.push(sql`
      INSERT INTO receipt_allocations (
        id, receipt_id, invoice_id, invoice_number, client_name,
        allocated_amount_native, currency, exchange_rate, allocated_amount_usd,
        allocation_date, notes, created_at, updated_at
      ) VALUES (
        ${allocId}, ${id}, ${alloc.invoiceId || ''}, ${alloc.invoiceNumber},
        ${pmt.clientName || ''}, ${allocNative}, ${curr}, ${exRate},
        ${allocUsd}, ${pmt.date || new Date().toISOString().slice(0, 10)},
        ${alloc.notes || pmt.notes || ''}, NOW(), NOW()
      ) ON CONFLICT (id) DO NOTHING;
    `);

    // Recalculate invoice balance
    const invRes = await sql`SELECT * FROM invoices WHERE invoice_number = ${alloc.invoiceNumber}`;
    if (invRes.length > 0) {
      const inv = invRes[0];
      const newRcvUsd = toNum(inv.received_usd) + allocUsd;
      const newBalUsd = Math.max(0, toNum(inv.amount_usd) - newRcvUsd);
      const newStatus = newBalUsd <= 0.01 ? 'Paid' : 'Partially Paid';
      queries.push(sql`
        UPDATE invoices SET
          received_usd = ${newRcvUsd},
          balance_usd = ${newBalUsd},
          status = ${newStatus},
          updated_at = NOW()
        WHERE id = ${inv.id};
      `);
    }
  }

  // Update Treasury Cash Account and record cash transaction
  if (cashAccId) {
    const accRes = await sql`SELECT * FROM cash_accounts WHERE id = ${cashAccId}`;
    if (accRes.length > 0) {
      const acc = accRes[0];
      const newBal = toNum(acc.current_balance) + amtNative;
      const txnId = `CB-TXN-${Date.now().toString(36).toUpperCase()}`;
      const voucherNo = payload.voucherNo || pmt.reference || rcptNum || `VR-${Date.now().toString().slice(-4)}`;
      const desc = allInvNums
        ? `Client Collection from ${pmt.clientName || 'Client'} for ${allInvNums}`
        : `Client Advance / Unallocated Receipt from ${pmt.clientName || 'Client'}`;

      queries.push(sql`
        INSERT INTO cash_transactions (
          id, date, voucher_no, type, category, account_id, account_name,
          transfer_to_account_id, transfer_to_account_name, entity, counterparty,
          description, reference, linked_invoice, linked_po, linked_payment_id, payment_mode,
          currency, exchange_rate, amount_native, amount_usd, status, notes, created_at, updated_at
        ) VALUES (
          ${txnId}, ${pmt.date || new Date().toISOString().slice(0, 10)}, ${voucherNo},
          'Inflow', 'Client Collection', ${acc.id}, ${acc.account_name},
          '', '', ${acc.entity || ''}, ${pmt.clientName || ''},
          ${desc}, ${pmt.reference || ''},
          ${allInvNums}, ${pmt.linkedPo || ''}, ${id}, ${pmt.mode || 'Wire'}, ${curr}, ${exRate},
          ${amtNative}, ${amtUsd}, 'Reconciled', ${pmt.notes || ''}, NOW(), NOW()
        );
      `);
      queries.push(sql`
        UPDATE cash_accounts SET
          current_balance = ${newBal},
          updated_at = NOW()
        WHERE id = ${acc.id};
      `);
    }
  }

  await sql.transaction(queries);
  const created = await sql`SELECT * FROM payments_received WHERE id = ${id}`;
  return toPaymentReceivedDto(created[0]);
}

// Allocate unallocated receipt funds to invoices
export async function allocateReceiptTx(id, newAllocations = [], _user = {}) {
  await initDb();
  const existing = await sql`SELECT * FROM payments_received WHERE id = ${id}`;
  if (existing.length === 0) throw new Error('Receipt not found');
  const pmt = existing[0];
  if (pmt.status === 'Void') throw new Error('Cannot allocate a void receipt');

  const curr = pmt.currency || 'USD';
  const exRate = toNum(pmt.exchange_rate, 1.0);
  const curUnallocNative = toNum(pmt.unallocated_amount_native);

  let rawExistingAlloc = pmt.allocations;
  let existingAllocs = [];
  if (Array.isArray(rawExistingAlloc)) existingAllocs = rawExistingAlloc;
  else if (typeof rawExistingAlloc === 'string' && rawExistingAlloc) {
    try { existingAllocs = JSON.parse(rawExistingAlloc); } catch { existingAllocs = []; }
  }

  const validNewAllocations = newAllocations.filter(a => a.invoiceNumber && toNum(a.allocatedAmountNative || a.amountNative) > 0);
  const newAllocNative = validNewAllocations.reduce((s, a) => s + toNum(a.allocatedAmountNative || a.amountNative), 0);
  if (newAllocNative > curUnallocNative + 0.01) {
    throw new Error(`Allocated amount (${newAllocNative}) exceeds available unallocated receipt balance (${curUnallocNative})`);
  }

  const queries = [];
  const addedAllocs = [];

  for (let i = 0; i < validNewAllocations.length; i++) {
    const na = validNewAllocations[i];
    const allocNative = toNum(na.allocatedAmountNative || na.amountNative);
    const allocUsd = toNum(na.allocatedAmountUsd || na.amountUsd || (allocNative / exRate));
    const allocId = `ALC-${id}-${Date.now().toString(36)}-${i + 1}`;

    const allocObj = {
      id: allocId,
      receiptId: id,
      invoiceNumber: na.invoiceNumber,
      invoiceId: na.invoiceId || '',
      allocatedAmountNative: allocNative,
      allocatedAmountUsd: allocUsd,
      currency: curr,
      exchangeRate: exRate,
      allocationDate: na.date || new Date().toISOString().slice(0, 10),
      notes: na.notes || ''
    };
    addedAllocs.push(allocObj);

    queries.push(sql`
      INSERT INTO receipt_allocations (
        id, receipt_id, invoice_id, invoice_number, client_name,
        allocated_amount_native, currency, exchange_rate, allocated_amount_usd,
        allocation_date, notes, created_at, updated_at
      ) VALUES (
        ${allocId}, ${id}, ${na.invoiceId || ''}, ${na.invoiceNumber},
        ${pmt.client_name || ''}, ${allocNative}, ${curr}, ${exRate},
        ${allocUsd}, ${allocObj.allocationDate}, ${allocObj.notes}, NOW(), NOW()
      );
    `);

    // Recalculate invoice balance
    const invRes = await sql`SELECT * FROM invoices WHERE invoice_number = ${na.invoiceNumber}`;
    if (invRes.length > 0) {
      const inv = invRes[0];
      const newRcvUsd = toNum(inv.received_usd) + allocUsd;
      const newBalUsd = Math.max(0, toNum(inv.amount_usd) - newRcvUsd);
      const newStatus = newBalUsd <= 0.01 ? 'Paid' : 'Partially Paid';
      queries.push(sql`
        UPDATE invoices SET
          received_usd = ${newRcvUsd},
          balance_usd = ${newBalUsd},
          status = ${newStatus},
          updated_at = NOW()
        WHERE id = ${inv.id};
      `);
    }
  }

  const combinedAllocs = [...existingAllocs, ...addedAllocs];
  const newTotalAllocNative = combinedAllocs.reduce((s, a) => s + toNum(a.allocatedAmountNative || a.amountNative), 0);
  const newTotalAllocUsd = combinedAllocs.reduce((s, a) => s + toNum(a.allocatedAmountUsd || a.amountUsd), 0);
  const finalUnallocNative = Math.max(0, toNum(pmt.amount_native) - newTotalAllocNative);
  const finalUnallocUsd = Math.max(0, toNum(pmt.amount_usd) - newTotalAllocUsd);
  const finalStatus = finalUnallocNative <= 0.01 ? 'Allocated' : 'Partially Allocated';
  const allInvNums = combinedAllocs.map(a => a.invoiceNumber).filter(Boolean).join(', ');

  queries.push(sql`
    UPDATE payments_received SET
      invoice_number = ${allInvNums},
      allocated_amount_native = ${newTotalAllocNative},
      allocated_amount_usd = ${newTotalAllocUsd},
      unallocated_amount_native = ${finalUnallocNative},
      unallocated_amount_usd = ${finalUnallocUsd},
      allocations = ${JSON.stringify(combinedAllocs)}::jsonb,
      status = ${finalStatus},
      updated_at = NOW()
    WHERE id = ${id};
  `);

  if (queries.length > 0) {
    await sql.transaction(queries);
  }
  const updated = await sql`SELECT * FROM payments_received WHERE id = ${id}`;
  return toPaymentReceivedDto(updated[0]);
}

// Void receipt with audit reason and restore invoice balances
export async function voidClientPaymentTx(id, reason = '', user = {}) {
  await initDb();
  const existing = await sql`SELECT * FROM payments_received WHERE id = ${id}`;
  if (existing.length === 0) throw new Error('Receipt not found');
  const pmt = existing[0];
  if (pmt.status === 'Void') return toPaymentReceivedDto(pmt);

  const queries = [];

  // 1. Mark receipt as void
  queries.push(sql`
    UPDATE payments_received SET
      status = 'Void',
      void_reason = ${reason || 'Voided by user'},
      voided_at = NOW(),
      voided_by = ${user.name || user.email || 'Admin'},
      updated_at = NOW()
    WHERE id = ${id};
  `);

  // 2. Find all allocations in receipt_allocations or allocations jsonb
  const allocRows = await sql`SELECT * FROM receipt_allocations WHERE receipt_id = ${id}`;
  for (const alloc of allocRows) {
    const invRes = await sql`SELECT * FROM invoices WHERE invoice_number = ${alloc.invoice_number}`;
    if (invRes.length > 0) {
      const inv = invRes[0];
      const allocUsd = toNum(alloc.allocated_amount_usd);
      const newRcvUsd = Math.max(0, toNum(inv.received_usd) - allocUsd);
      const newBalUsd = Math.max(0, toNum(inv.amount_usd) - newRcvUsd);
      const newStatus = newRcvUsd <= 0.01 ? 'Unpaid' : (newBalUsd <= 0.01 ? 'Paid' : 'Partially Paid');
      queries.push(sql`
        UPDATE invoices SET
          received_usd = ${newRcvUsd},
          balance_usd = ${newBalUsd},
          status = ${newStatus},
          updated_at = NOW()
        WHERE id = ${inv.id};
      `);
    }
  }

  // 3. Reverse cash transaction
  const linkedTxns = await sql`
    SELECT * FROM cash_transactions 
    WHERE linked_payment_id = ${id} 
       OR (account_id = ${pmt.account_id} AND reference = ${pmt.reference} AND reference != '' AND type = 'Inflow')
  `;
  for (const txn of linkedTxns) {
    if (txn.account_id) {
      const accRes = await sql`SELECT * FROM cash_accounts WHERE id = ${txn.account_id}`;
      if (accRes.length > 0) {
        const acc = accRes[0];
        const newBal = toNum(acc.current_balance) - toNum(txn.amount_native);
        queries.push(sql`
          UPDATE cash_accounts SET
            current_balance = ${newBal},
            updated_at = NOW()
          WHERE id = ${acc.id};
        `);
      }
    }
    queries.push(sql`
      UPDATE cash_transactions SET
        status = 'Void',
        description = ${txn.description + ' (VOIDED)'},
        updated_at = NOW()
      WHERE id = ${txn.id};
    `);
  }

  await sql.transaction(queries);
  const updated = await sql`SELECT * FROM payments_received WHERE id = ${id}`;
  return toPaymentReceivedDto(updated[0]);
}

// 3. Supplier Payment Made + Multi-Bill Allocation + Supplier PO Balance + Supplier Bill Balance + Cash Outflow Transaction
export async function recordSupplierPaymentTx(payload, user = null) {
  await initDb();
  const pmt = payload.payment || payload;
  const id = pmt.id || `PMT-SUP-${Date.now().toString(36).toUpperCase()}`;
  const spoId = payload.supplierPoId || pmt.supplierPoId || '';
  const spoNum = pmt.supplierPoNumber || '';
  const sinvId = payload.supplierInvoiceId || pmt.supplierInvoiceId || '';
  const sinvNum = payload.supplierInvoiceNumber || pmt.supplierInvoiceNumber || '';
  const cashAccId = payload.cashAccountId || pmt.accountId || '';

  const amtNative = toNum(pmt.amountNative);
  const curr = pmt.currency || 'USD';
  const exRate = toNum(pmt.exchangeRate, 1.0);
  const amtUsd = toNum(pmt.amountUsd) || (exRate > 0 ? amtNative / exRate : amtNative);

  // Approval status & payment status
  const approvalStatus = pmt.approvalStatus || (pmt.status === 'Pending Approval' ? 'Pending Approval' : (pmt.status === 'Scheduled' ? 'Scheduled' : 'Approved'));
  const paymentStatus = pmt.status || (approvalStatus === 'Approved' ? 'Paid' : (approvalStatus === 'Scheduled' ? 'Scheduled' : 'Pending Approval'));

  // Allocations across bills
  const rawAllocations = Array.isArray(pmt.allocations) ? pmt.allocations : (Array.isArray(payload.allocations) ? payload.allocations : []);
  let totalAllocatedNative = 0;
  let totalAllocatedUsd = 0;
  const normalizedAllocations = [];

  for (const alloc of rawAllocations) {
    const aNat = toNum(alloc.allocatedAmountNative || alloc.amountNative || alloc.amount);
    if (aNat <= 0) continue;
    const aRate = toNum(alloc.exchangeRate, exRate);
    const aUsd = toNum(alloc.allocatedAmountUsd || alloc.amountUsd) || (aRate > 0 ? aNat / aRate : aNat);
    totalAllocatedNative += aNat;
    totalAllocatedUsd += aUsd;
    normalizedAllocations.push({
      invoiceNumber: alloc.invoiceNumber || alloc.billNumber || '',
      invoiceId: alloc.invoiceId || '',
      allocatedAmountNative: aNat,
      allocatedAmountUsd: aUsd,
      currency: alloc.currency || curr,
      exchangeRate: aRate
    });
  }

  // If single sinvNum provided and no explicit allocations array
  if (normalizedAllocations.length === 0 && sinvNum) {
    normalizedAllocations.push({
      invoiceNumber: sinvNum,
      invoiceId: sinvId,
      allocatedAmountNative: amtNative,
      allocatedAmountUsd: amtUsd,
      currency: curr,
      exchangeRate: exRate
    });
    totalAllocatedNative = amtNative;
    totalAllocatedUsd = amtUsd;
  }

  const unallocatedNative = Math.max(0, amtNative - totalAllocatedNative);
  const unallocatedUsd = Math.max(0, amtUsd - totalAllocatedUsd);

  const queries = [
    sql`
      INSERT INTO payments_made (
        id, date, supplier_name, supplier_po_number, supplier_invoice_number, supplier_invoice_id,
        amount_native, currency, exchange_rate, amount_usd, mode, reference, status, notes, account_id,
        approval_status, scheduled_date, allocated_amount_native, allocated_amount_usd,
        unallocated_amount_native, unallocated_amount_usd, allocations, created_at, updated_at
      ) VALUES (
        ${id}, ${pmt.date || new Date().toISOString().slice(0, 10)}, ${pmt.supplierName || ''},
        ${spoNum}, ${sinvNum}, ${sinvId}, ${amtNative}, ${curr}, ${exRate}, ${amtUsd},
        ${pmt.mode || 'Bank Wire'}, ${pmt.reference || ''}, ${paymentStatus},
        ${pmt.notes || ''}, ${cashAccId}, ${approvalStatus}, ${pmt.scheduledDate || ''},
        ${totalAllocatedNative}, ${totalAllocatedUsd}, ${unallocatedNative}, ${unallocatedUsd},
        ${JSON.stringify(normalizedAllocations)}::jsonb, NOW(), NOW()
      );
    `
  ];

  // Update PO if linked and payment is active/paid
  if ((spoId || spoNum) && paymentStatus === 'Paid') {
    const spoRes = spoId
      ? await sql`SELECT * FROM supplier_pos WHERE id = ${spoId}`
      : await sql`SELECT * FROM supplier_pos WHERE po_number = ${spoNum}`;
    if (spoRes.length > 0) {
      const spo = spoRes[0];
      const newPaidUsd = toNum(spo.paid_usd) + amtUsd;
      const newBalUsd = Math.max(0, toNum(spo.committed_usd) - newPaidUsd);
      const newStatus = newBalUsd <= 0 ? 'Fulfilled' : 'Active';
      queries.push(sql`
        UPDATE supplier_pos SET
          paid_usd = ${newPaidUsd},
          balance_usd = ${newBalUsd},
          status = ${newStatus},
          updated_at = NOW()
        WHERE id = ${spo.id};
      `);
    }
  }

  // Update supplier bills for each allocation if payment is Paid
  if (paymentStatus === 'Paid') {
    for (const alloc of normalizedAllocations) {
      if (!alloc.invoiceNumber) continue;
      const sinvRes = await sql`SELECT * FROM supplier_invoices WHERE invoice_number = ${alloc.invoiceNumber}`;
      if (sinvRes.length > 0) {
        const sinv = sinvRes[0];
        const newPaidUsd = toNum(sinv.paid_usd) + alloc.allocatedAmountUsd;
        const newBalUsd = Math.max(0, toNum(sinv.amount_usd) - newPaidUsd);
        const newStatus = newBalUsd <= 0 ? 'Paid' : 'Partially Paid';
        queries.push(sql`
          UPDATE supplier_invoices SET
            paid_usd = ${newPaidUsd},
            balance_usd = ${newBalUsd},
            status = ${newStatus},
            updated_at = NOW()
          WHERE id = ${sinv.id};
        `);
      }
    }
  }

  // Cashbook transaction if paid and cash account selected
  if (cashAccId && paymentStatus === 'Paid') {
    const accRes = await sql`SELECT * FROM cash_accounts WHERE id = ${cashAccId}`;
    if (accRes.length > 0) {
      const acc = accRes[0];
      const newBal = toNum(acc.current_balance) - amtNative;
      const txnId = `CB-TXN-${Date.now().toString(36).toUpperCase()}`;
      const voucherNo = payload.voucherNo || pmt.reference || `VR-${Date.now().toString().slice(-4)}`;
      queries.push(sql`
        INSERT INTO cash_transactions (
          id, date, voucher_no, type, category, account_id, account_name,
          transfer_to_account_id, transfer_to_account_name, entity, counterparty,
          description, reference, linked_invoice, linked_po, linked_payment_id, payment_mode,
          currency, exchange_rate, amount_native, amount_usd, status, notes, created_at, updated_at
        ) VALUES (
          ${txnId}, ${pmt.date || new Date().toISOString().slice(0, 10)}, ${voucherNo},
          'Outflow', 'Vendor Payment', ${acc.id}, ${acc.account_name},
          '', '', ${acc.entity || ''}, ${pmt.supplierName || ''},
          ${pmt.notes || `Disbursement for supplier ${sinvNum ? `Bill ${sinvNum}` : `PO ${spoNum}`}`}, ${pmt.reference || ''},
          ${sinvNum}, ${spoNum}, ${id}, ${pmt.mode || 'Wire'}, ${curr}, ${exRate},
          ${amtNative}, ${amtUsd}, 'Reconciled', ${pmt.notes || ''}, NOW(), NOW()
        );
      `);
      queries.push(sql`
        UPDATE cash_accounts SET
          current_balance = ${newBal},
          updated_at = NOW()
        WHERE id = ${acc.id};
      `);
    }
  }

  await sql.transaction(queries);
  const created = await sql`SELECT * FROM payments_made WHERE id = ${id}`;
  return toPaymentMadeDto(created[0]);
}

export async function approveSupplierPayment(id, user = null) {
  await initDb();
  const existing = await sql`SELECT * FROM payments_made WHERE id = ${id}`;
  if (existing.length === 0) throw new Error('Payment not found');
  const cur = existing[0];

  const queries = [
    sql`
      UPDATE payments_made SET
        approval_status = 'Approved',
        status = 'Paid',
        approved_at = NOW(),
        approved_by = ${user?.email || 'Finance Manager'},
        updated_at = NOW()
      WHERE id = ${id};
    `
  ];

  // Reconcile allocated bills now that payment is approved
  const allocations = safeJson(cur.allocations, []);
  for (const alloc of allocations) {
    if (!alloc.invoiceNumber) continue;
    const sinvRes = await sql`SELECT * FROM supplier_invoices WHERE invoice_number = ${alloc.invoiceNumber}`;
    if (sinvRes.length > 0) {
      const sinv = sinvRes[0];
      const allocUsd = toNum(alloc.allocatedAmountUsd) || (toNum(alloc.allocatedAmountNative) / (toNum(alloc.exchangeRate) || 1.0));
      const newPaidUsd = toNum(sinv.paid_usd) + allocUsd;
      const newBalUsd = Math.max(0, toNum(sinv.amount_usd) - newPaidUsd);
      const newStatus = newBalUsd <= 0 ? 'Paid' : 'Partially Paid';
      queries.push(sql`
        UPDATE supplier_invoices SET
          paid_usd = ${newPaidUsd},
          balance_usd = ${newBalUsd},
          status = ${newStatus},
          updated_at = NOW()
        WHERE id = ${sinv.id};
      `);
    }
  }

  // Deduct from cash account
  if (cur.account_id) {
    const accRes = await sql`SELECT * FROM cash_accounts WHERE id = ${cur.account_id}`;
    if (accRes.length > 0) {
      const acc = accRes[0];
      const amtNative = toNum(cur.amount_native);
      const newBal = toNum(acc.current_balance) - amtNative;
      const txnId = `CB-TXN-${Date.now().toString(36).toUpperCase()}`;
      queries.push(sql`
        INSERT INTO cash_transactions (
          id, date, voucher_no, type, category, account_id, account_name,
          transfer_to_account_id, transfer_to_account_name, entity, counterparty,
          description, reference, linked_invoice, linked_po, linked_payment_id, payment_mode,
          currency, exchange_rate, amount_native, amount_usd, status, notes, created_at, updated_at
        ) VALUES (
          ${txnId}, ${cur.date || new Date().toISOString().slice(0, 10)}, ${cur.reference || 'VR-APPR'},
          'Outflow', 'Vendor Payment', ${acc.id}, ${acc.account_name},
          '', '', ${acc.entity || ''}, ${cur.supplier_name || ''},
          ${cur.notes || `Disbursement approved for ${cur.supplier_name}`}, ${cur.reference || ''},
          ${cur.supplier_invoice_number || ''}, ${cur.supplier_po_number || ''}, ${id}, ${cur.mode || 'Wire'},
          ${cur.currency || 'USD'}, ${toNum(cur.exchange_rate, 1.0)}, ${amtNative}, ${toNum(cur.amount_usd)},
          'Reconciled', ${cur.notes || ''}, NOW(), NOW()
        );
      `);
      queries.push(sql`
        UPDATE cash_accounts SET
          current_balance = ${newBal},
          updated_at = NOW()
        WHERE id = ${acc.id};
      `);
    }
  }

  await sql.transaction(queries);
  const updated = await sql`SELECT * FROM payments_made WHERE id = ${id}`;
  return toPaymentMadeDto(updated[0]);
}

export async function rejectSupplierPayment(id, reason, user = null) {
  await initDb();
  if (!reason || !reason.trim()) {
    throw new Error('A rejection reason is mandatory.');
  }
  const existing = await sql`SELECT * FROM payments_made WHERE id = ${id}`;
  if (existing.length === 0) throw new Error('Payment not found');

  await sql`
    UPDATE payments_made SET
      approval_status = 'Rejected',
      status = 'Rejected',
      rejection_reason = ${reason.trim()},
      rejected_at = NOW(),
      rejected_by = ${user?.email || 'Finance Manager'},
      updated_at = NOW()
    WHERE id = ${id};
  `;

  const updated = await sql`SELECT * FROM payments_made WHERE id = ${id}`;
  return toPaymentMadeDto(updated[0]);
}

export async function voidSupplierPayment(id, reason, user = null) {
  await initDb();
  if (!reason || !reason.trim()) {
    throw new Error('A reason is required to void a payment.');
  }
  const existing = await sql`SELECT * FROM payments_made WHERE id = ${id}`;
  if (existing.length === 0) throw new Error('Payment not found');
  const cur = existing[0];

  const queries = [
    sql`
      UPDATE payments_made SET
        status = 'Reversed',
        void_reason = ${reason.trim()},
        voided_at = NOW(),
        voided_by = ${user?.email || 'Admin'},
        updated_at = NOW()
      WHERE id = ${id};
    `
  ];

  // If it was settled, restore bill balances and reverse cashbook
  if (cur.status === 'Paid') {
    const allocations = safeJson(cur.allocations, []);
    for (const alloc of allocations) {
      if (!alloc.invoiceNumber) continue;
      const sinvRes = await sql`SELECT * FROM supplier_invoices WHERE invoice_number = ${alloc.invoiceNumber}`;
      if (sinvRes.length > 0) {
        const sinv = sinvRes[0];
        const allocUsd = toNum(alloc.allocatedAmountUsd) || (toNum(alloc.allocatedAmountNative) / (toNum(alloc.exchangeRate) || 1.0));
        const newPaidUsd = Math.max(0, toNum(sinv.paid_usd) - allocUsd);
        const newBalUsd = Math.min(toNum(sinv.amount_usd), toNum(sinv.balance_usd) + allocUsd);
        const newStatus = newPaidUsd <= 0 ? 'Unpaid' : 'Partially Paid';
        queries.push(sql`
          UPDATE supplier_invoices SET
            paid_usd = ${newPaidUsd},
            balance_usd = ${newBalUsd},
            status = ${newStatus},
            updated_at = NOW()
          WHERE id = ${sinv.id};
        `);
      }
    }

    if (cur.account_id) {
      const accRes = await sql`SELECT * FROM cash_accounts WHERE id = ${cur.account_id}`;
      if (accRes.length > 0) {
        const acc = accRes[0];
        const amtNative = toNum(cur.amount_native);
        const newBal = toNum(acc.current_balance) + amtNative;
        queries.push(sql`
          UPDATE cash_accounts SET
            current_balance = ${newBal},
            updated_at = NOW()
          WHERE id = ${acc.id};
        `);
      }
    }

    queries.push(sql`
      UPDATE cash_transactions SET
        status = 'Void',
        description = ${`Vendor Payment Reversed: ${reason.trim()}`},
        updated_at = NOW()
      WHERE linked_payment_id = ${id};
    `);
  }

  await sql.transaction(queries);
  const updated = await sql`SELECT * FROM payments_made WHERE id = ${id}`;
  return toPaymentMadeDto(updated[0]);
}

// 4. Batch Import from Browser localStorage (Task 5 & 6)
export async function batchImportFinanceTx(suiteData) {
  await initDb();
  if (!suiteData || typeof suiteData !== 'object') {
    throw new Error('Invalid finance suite data provided for import.');
  }

  const queries = [];

  // Rates
  if (suiteData.exchangeRates && typeof suiteData.exchangeRates === 'object') {
    for (const [curr, rate] of Object.entries(suiteData.exchangeRates)) {
      queries.push(sql`
        INSERT INTO exchange_rates (currency, rate, updated_at)
        VALUES (${curr}, ${toNum(rate, 1.0)}, NOW())
        ON CONFLICT (currency) DO UPDATE SET rate = EXCLUDED.rate, updated_at = NOW();
      `);
    }
  }

  // Projects
  if (Array.isArray(suiteData.projects)) {
    for (const p of suiteData.projects) {
      if (!p.id) continue;
      queries.push(sql`
        INSERT INTO finance_projects (
          id, project_name, client_name, country, currency, exchange_rate,
          contract_value, contract_value_native, invoiced_amount, invoiced_percent,
          supplier_costs, labor_costs, gross_margin, gross_margin_percent,
          status, unit, po_number, updated_at
        ) VALUES (
          ${p.id}, ${p.projectName || 'Untitled Project'}, ${p.clientName || ''}, ${p.country || ''},
          ${p.currency || 'USD'}, ${toNum(p.exchangeRate, 1.0)}, ${toNum(p.contractValue)},
          ${toNum(p.contractValueNative)}, ${toNum(p.invoicedAmount)}, ${toNum(p.invoicedPercent)},
          ${toNum(p.supplierCosts)}, ${toNum(p.laborCosts)}, ${toNum(p.grossMargin)},
          ${toNum(p.grossMarginPercent)}, ${p.status || 'Healthy'}, ${p.unit || ''}, ${p.poNumber || ''}, NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
          project_name = EXCLUDED.project_name,
          client_name = EXCLUDED.client_name,
          country = EXCLUDED.country,
          currency = EXCLUDED.currency,
          exchange_rate = EXCLUDED.exchange_rate,
          contract_value = EXCLUDED.contract_value,
          contract_value_native = EXCLUDED.contract_value_native,
          invoiced_amount = EXCLUDED.invoiced_amount,
          invoiced_percent = EXCLUDED.invoiced_percent,
          supplier_costs = EXCLUDED.supplier_costs,
          labor_costs = EXCLUDED.labor_costs,
          gross_margin = EXCLUDED.gross_margin,
          gross_margin_percent = EXCLUDED.gross_margin_percent,
          status = EXCLUDED.status,
          unit = EXCLUDED.unit,
          po_number = EXCLUDED.po_number,
          updated_at = NOW();
      `);
    }
  }

  // Client POs
  if (Array.isArray(suiteData.clientPos)) {
    for (const po of suiteData.clientPos) {
      if (!po.id) continue;
      queries.push(sql`
        INSERT INTO client_pos (
          id, po_number, issue_date, client_name, flag, country, scope,
          total_value_native, currency, exchange_rate, total_value_usd, invoiced_native,
          drawdown_percent, remaining_native, remaining_percent, terms, status, milestones, updated_at
        ) VALUES (
          ${po.id}, ${po.poNumber || ''}, ${po.issueDate || ''}, ${po.clientName || ''},
          ${po.flag || ''}, ${po.country || ''}, ${po.scope || ''},
          ${toNum(po.totalValueNative)}, ${po.currency || 'USD'}, ${toNum(po.exchangeRate, 1.0)},
          ${toNum(po.totalValueUsd)}, ${toNum(po.invoicedNative)}, ${toNum(po.drawdownPercent)},
          ${toNum(po.remainingNative)}, ${toNum(po.remainingPercent)}, ${po.terms || 'Net 30'},
          ${po.status || 'Active'}, ${JSON.stringify(po.milestones || [])}::jsonb, NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
          po_number = EXCLUDED.po_number,
          issue_date = EXCLUDED.issue_date,
          client_name = EXCLUDED.client_name,
          flag = EXCLUDED.flag,
          country = EXCLUDED.country,
          scope = EXCLUDED.scope,
          total_value_native = EXCLUDED.total_value_native,
          currency = EXCLUDED.currency,
          exchange_rate = EXCLUDED.exchange_rate,
          total_value_usd = EXCLUDED.total_value_usd,
          invoiced_native = EXCLUDED.invoiced_native,
          drawdown_percent = EXCLUDED.drawdown_percent,
          remaining_native = EXCLUDED.remaining_native,
          remaining_percent = EXCLUDED.remaining_percent,
          terms = EXCLUDED.terms,
          status = EXCLUDED.status,
          milestones = EXCLUDED.milestones,
          updated_at = NOW();
      `);
    }
  }

  // Invoices
  if (Array.isArray(suiteData.invoices)) {
    for (const inv of suiteData.invoices) {
      if (!inv.id) continue;
      queries.push(sql`
        INSERT INTO invoices (
          id, invoice_number, linked_po, client_name, country, issue_date, due_date,
          amount_native, currency, exchange_rate, amount_usd, received_usd, balance_usd,
          status, milestone, tax_percent, updated_at
        ) VALUES (
          ${inv.id}, ${inv.invoiceNumber || ''}, ${inv.linkedPo || ''}, ${inv.clientName || ''},
          ${inv.country || ''}, ${inv.issueDate || ''}, ${inv.dueDate || ''},
          ${toNum(inv.amountNative)}, ${inv.currency || 'USD'}, ${toNum(inv.exchangeRate, 1.0)},
          ${toNum(inv.amountUsd)}, ${toNum(inv.receivedUsd)}, ${toNum(inv.balanceUsd)},
          ${inv.status || 'Pending'}, ${inv.milestone || ''}, ${toNum(inv.taxPercent)}, NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
          invoice_number = EXCLUDED.invoice_number,
          linked_po = EXCLUDED.linked_po,
          client_name = EXCLUDED.client_name,
          country = EXCLUDED.country,
          issue_date = EXCLUDED.issue_date,
          due_date = EXCLUDED.due_date,
          amount_native = EXCLUDED.amount_native,
          currency = EXCLUDED.currency,
          exchange_rate = EXCLUDED.exchange_rate,
          amount_usd = EXCLUDED.amount_usd,
          received_usd = EXCLUDED.received_usd,
          balance_usd = EXCLUDED.balance_usd,
          status = EXCLUDED.status,
          milestone = EXCLUDED.milestone,
          tax_percent = EXCLUDED.tax_percent,
          updated_at = NOW();
      `);
    }
  }

  // Supplier POs
  if (Array.isArray(suiteData.supplierPos)) {
    for (const spo of suiteData.supplierPos) {
      if (!spo.id) continue;
      queries.push(sql`
        INSERT INTO supplier_pos (
          id, po_number, entity, supplier_name, origin, tax_id, linked_project, linked_client_po,
          committed_usd, committed_native, currency, exchange_rate, billed_usd, billed_percent,
          paid_usd, balance_usd, payment_terms, status, items, updated_at
        ) VALUES (
          ${spo.id}, ${spo.poNumber || ''}, ${spo.entity || ''}, ${spo.supplierName || ''},
          ${spo.origin || ''}, ${spo.taxId || ''}, ${spo.linkedProject || ''}, ${spo.linkedClientPo || ''},
          ${toNum(spo.committedUsd)}, ${toNum(spo.committedNative)}, ${spo.currency || 'USD'},
          ${toNum(spo.exchangeRate, 1.0)}, ${toNum(spo.billedUsd)}, ${toNum(spo.billedPercent)},
          ${toNum(spo.paidUsd)}, ${toNum(spo.balanceUsd)}, ${spo.paymentTerms || ''},
          ${spo.status || 'Open'}, ${JSON.stringify(spo.items || [])}::jsonb, NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
          po_number = EXCLUDED.po_number,
          entity = EXCLUDED.entity,
          supplier_name = EXCLUDED.supplier_name,
          origin = EXCLUDED.origin,
          tax_id = EXCLUDED.tax_id,
          linked_project = EXCLUDED.linked_project,
          linked_client_po = EXCLUDED.linked_client_po,
          committed_usd = EXCLUDED.committed_usd,
          committed_native = EXCLUDED.committed_native,
          currency = EXCLUDED.currency,
          exchange_rate = EXCLUDED.exchange_rate,
          billed_usd = EXCLUDED.billed_usd,
          billed_percent = EXCLUDED.billed_percent,
          paid_usd = EXCLUDED.paid_usd,
          balance_usd = EXCLUDED.balance_usd,
          payment_terms = EXCLUDED.payment_terms,
          status = EXCLUDED.status,
          items = EXCLUDED.items,
          updated_at = NOW();
      `);
    }
  }

  // Payments Received
  if (Array.isArray(suiteData.paymentsReceived)) {
    for (const pr of suiteData.paymentsReceived) {
      if (!pr.id) continue;
      queries.push(sql`
        INSERT INTO payments_received (
          id, date, client_name, invoice_number, linked_po, amount_native, currency, exchange_rate,
          amount_usd, mode, reference, status, notes, account_id, updated_at
        ) VALUES (
          ${pr.id}, ${pr.date || ''}, ${pr.clientName || ''}, ${pr.invoiceNumber || ''},
          ${pr.linkedPo || ''}, ${toNum(pr.amountNative)}, ${pr.currency || 'USD'},
          ${toNum(pr.exchangeRate, 1.0)}, ${toNum(pr.amountUsd)}, ${pr.mode || ''},
          ${pr.reference || ''}, ${pr.status || 'Settled'}, ${pr.notes || ''}, ${pr.accountId || ''}, NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
          date = EXCLUDED.date,
          client_name = EXCLUDED.client_name,
          invoice_number = EXCLUDED.invoice_number,
          linked_po = EXCLUDED.linked_po,
          amount_native = EXCLUDED.amount_native,
          currency = EXCLUDED.currency,
          exchange_rate = EXCLUDED.exchange_rate,
          amount_usd = EXCLUDED.amount_usd,
          mode = EXCLUDED.mode,
          reference = EXCLUDED.reference,
          status = EXCLUDED.status,
          notes = EXCLUDED.notes,
          account_id = EXCLUDED.account_id,
          updated_at = NOW();
      `);
    }
  }

  // Supplier Invoices
  if (Array.isArray(suiteData.supplierInvoices)) {
    for (const sinv of suiteData.supplierInvoices) {
      if (!sinv.id) continue;
      queries.push(sql`
        INSERT INTO supplier_invoices (
          id, invoice_number, supplier_po_id, supplier_po_number, supplier_name,
          issue_date, due_date, amount_native, currency, exchange_rate, amount_usd,
          tax_percent, paid_usd, balance_usd, status, match_status, milestone_or_item,
          notes, updated_at
        ) VALUES (
          ${sinv.id}, ${sinv.invoiceNumber || ''}, ${sinv.supplierPoId || ''}, ${sinv.supplierPoNumber || ''},
          ${sinv.supplierName || ''}, ${sinv.issueDate || ''}, ${sinv.dueDate || ''},
          ${toNum(sinv.amountNative)}, ${sinv.currency || 'USD'}, ${toNum(sinv.exchangeRate, 1.0)},
          ${toNum(sinv.amountUsd)}, ${toNum(sinv.taxPercent)}, ${toNum(sinv.paidUsd)},
          ${toNum(sinv.balanceUsd)}, ${sinv.status || 'Unpaid'}, ${sinv.matchStatus || 'Pending'},
          ${sinv.milestoneOrItem || ''}, ${sinv.notes || ''}, NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
          invoice_number = EXCLUDED.invoice_number,
          supplier_po_id = EXCLUDED.supplier_po_id,
          supplier_po_number = EXCLUDED.supplier_po_number,
          supplier_name = EXCLUDED.supplier_name,
          issue_date = EXCLUDED.issue_date,
          due_date = EXCLUDED.due_date,
          amount_native = EXCLUDED.amount_native,
          currency = EXCLUDED.currency,
          exchange_rate = EXCLUDED.exchange_rate,
          amount_usd = EXCLUDED.amount_usd,
          tax_percent = EXCLUDED.tax_percent,
          paid_usd = EXCLUDED.paid_usd,
          balance_usd = EXCLUDED.balance_usd,
          status = EXCLUDED.status,
          match_status = EXCLUDED.match_status,
          milestone_or_item = EXCLUDED.milestone_or_item,
          notes = EXCLUDED.notes,
          updated_at = NOW();
      `);
    }
  }

  // Payments Made
  if (Array.isArray(suiteData.paymentsMade)) {
    for (const pm of suiteData.paymentsMade) {
      if (!pm.id) continue;
      queries.push(sql`
        INSERT INTO payments_made (
          id, date, supplier_name, supplier_po_number, supplier_invoice_number, supplier_invoice_id,
          amount_native, currency, exchange_rate,
          amount_usd, mode, reference, status, notes, account_id, updated_at
        ) VALUES (
          ${pm.id}, ${pm.date || ''}, ${pm.supplierName || ''}, ${pm.supplierPoNumber || ''},
          ${pm.supplierInvoiceNumber || ''}, ${pm.supplierInvoiceId || ''},
          ${toNum(pm.amountNative)}, ${pm.currency || 'USD'}, ${toNum(pm.exchangeRate, 1.0)},
          ${toNum(pm.amountUsd)}, ${pm.mode || ''}, ${pm.reference || ''}, ${pm.status || 'Paid'},
          ${pm.notes || ''}, ${pm.accountId || ''}, NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
          date = EXCLUDED.date,
          supplier_name = EXCLUDED.supplier_name,
          supplier_po_number = EXCLUDED.supplier_po_number,
          supplier_invoice_number = EXCLUDED.supplier_invoice_number,
          supplier_invoice_id = EXCLUDED.supplier_invoice_id,
          amount_native = EXCLUDED.amount_native,
          currency = EXCLUDED.currency,
          exchange_rate = EXCLUDED.exchange_rate,
          amount_usd = EXCLUDED.amount_usd,
          mode = EXCLUDED.mode,
          reference = EXCLUDED.reference,
          status = EXCLUDED.status,
          notes = EXCLUDED.notes,
          account_id = EXCLUDED.account_id,
          updated_at = NOW();
      `);
    }
  }

  // Cash Accounts
  if (Array.isArray(suiteData.cashAccounts)) {
    for (const ca of suiteData.cashAccounts) {
      if (!ca.id) continue;
      queries.push(sql`
        INSERT INTO cash_accounts (
          id, account_name, account_type, account_number, bank_name, entity, currency, exchange_rate,
          opening_balance, current_balance, status, is_primary, updated_at
        ) VALUES (
          ${ca.id}, ${ca.accountName || ''}, ${ca.accountType || 'Bank Account'},
          ${ca.accountNumber || ''}, ${ca.bankName || ''}, ${ca.entity || ''},
          ${ca.currency || 'USD'}, ${toNum(ca.exchangeRate, 1.0)}, ${toNum(ca.openingBalance)},
          ${toNum(ca.currentBalance)}, ${ca.status || 'Active'}, ${Boolean(ca.isPrimary)}, NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
          account_name = EXCLUDED.account_name,
          account_type = EXCLUDED.account_type,
          account_number = EXCLUDED.account_number,
          bank_name = EXCLUDED.bank_name,
          entity = EXCLUDED.entity,
          currency = EXCLUDED.currency,
          exchange_rate = EXCLUDED.exchange_rate,
          opening_balance = EXCLUDED.opening_balance,
          current_balance = EXCLUDED.current_balance,
          status = EXCLUDED.status,
          is_primary = EXCLUDED.is_primary,
          updated_at = NOW();
      `);
    }
  }

  // Cash Transactions
  if (Array.isArray(suiteData.cashTransactions)) {
    for (const ct of suiteData.cashTransactions) {
      if (!ct.id) continue;
      queries.push(sql`
        INSERT INTO cash_transactions (
          id, date, voucher_no, type, category, account_id, account_name,
          transfer_to_account_id, transfer_to_account_name, entity, counterparty, description,
          reference, linked_invoice, linked_po, linked_payment_id, payment_mode, currency, exchange_rate,
          amount_native, amount_usd, status, notes, updated_at
        ) VALUES (
          ${ct.id}, ${ct.date || ''}, ${ct.voucherNo || ''}, ${ct.type || 'Inflow'},
          ${ct.category || ''}, ${ct.accountId || ''}, ${ct.accountName || ''},
          ${ct.transferToAccountId || ''}, ${ct.transferToAccountName || ''},
          ${ct.entity || ''}, ${ct.counterparty || ''}, ${ct.description || ''},
          ${ct.reference || ''}, ${ct.linkedInvoice || ''}, ${ct.linkedPo || ''},
          ${ct.linkedPaymentId || ''},
          ${ct.paymentMode || ''}, ${ct.currency || 'USD'}, ${toNum(ct.exchangeRate, 1.0)},
          ${toNum(ct.amountNative)}, ${toNum(ct.amountUsd)}, ${ct.status || 'Reconciled'},
          ${ct.notes || ''}, NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
          date = EXCLUDED.date,
          voucher_no = EXCLUDED.voucher_no,
          type = EXCLUDED.type,
          category = EXCLUDED.category,
          account_id = EXCLUDED.account_id,
          account_name = EXCLUDED.account_name,
          transfer_to_account_id = EXCLUDED.transfer_to_account_id,
          transfer_to_account_name = EXCLUDED.transfer_to_account_name,
          entity = EXCLUDED.entity,
          counterparty = EXCLUDED.counterparty,
          description = EXCLUDED.description,
          reference = EXCLUDED.reference,
          linked_invoice = EXCLUDED.linked_invoice,
          linked_po = EXCLUDED.linked_po,
          linked_payment_id = EXCLUDED.linked_payment_id,
          payment_mode = EXCLUDED.payment_mode,
          currency = EXCLUDED.currency,
          exchange_rate = EXCLUDED.exchange_rate,
          amount_native = EXCLUDED.amount_native,
          amount_usd = EXCLUDED.amount_usd,
          status = EXCLUDED.status,
          notes = EXCLUDED.notes,
          updated_at = NOW();
      `);
    }
  }

  // Master Directory
  if (Array.isArray(suiteData.masterDirectory)) {
    for (const md of suiteData.masterDirectory) {
      if (!md.id) continue;
      queries.push(sql`
        INSERT INTO master_directory (
          id, name, category, classification, country, avatar_text, department, company_mail,
          tax_id, tax_description, contact_person, contact_email, contact_phone, contact,
          stakeholders, credit_terms, credit_limit, currency, exchange_rate, active_po_volume,
          active_po_count, compliance, docs_count, lifetime_billed, unbilled_cap, avg_dso,
          bank_details, attached_docs, updated_at
        ) VALUES (
          ${md.id}, ${md.name || ''}, ${md.category || 'Client'}, ${md.classification || 'International'},
          ${md.country || ''}, ${md.avatarText || ''}, ${md.department || ''}, ${md.companyMail || ''},
          ${md.taxId || ''}, ${md.taxDescription || ''}, ${md.contactPerson || ''}, ${md.contactEmail || ''},
          ${md.contactPhone || ''}, ${md.contact || ''}, ${JSON.stringify(md.stakeholders || [])}::jsonb,
          ${md.creditTerms || ''}, ${md.creditLimit || ''}, ${md.currency || 'USD'}, ${toNum(md.exchangeRate, 1.0)},
          ${md.activePoVolume || ''}, ${toNum(md.activePoCount)}, ${md.compliance || ''}, ${toNum(md.docsCount)},
          ${md.lifetimeBilled || ''}, ${md.unbilledCap || ''}, ${md.avgDso || ''},
          ${JSON.stringify(md.bankDetails || {})}::jsonb, ${JSON.stringify(md.attachedDocs || [])}::jsonb, NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          category = EXCLUDED.category,
          classification = EXCLUDED.classification,
          country = EXCLUDED.country,
          avatar_text = EXCLUDED.avatar_text,
          department = EXCLUDED.department,
          company_mail = EXCLUDED.company_mail,
          tax_id = EXCLUDED.tax_id,
          tax_description = EXCLUDED.tax_description,
          contact_person = EXCLUDED.contact_person,
          contact_email = EXCLUDED.contact_email,
          contact_phone = EXCLUDED.contact_phone,
          contact = EXCLUDED.contact,
          stakeholders = EXCLUDED.stakeholders,
          credit_terms = EXCLUDED.credit_terms,
          credit_limit = EXCLUDED.credit_limit,
          currency = EXCLUDED.currency,
          exchange_rate = EXCLUDED.exchange_rate,
          active_po_volume = EXCLUDED.active_po_volume,
          active_po_count = EXCLUDED.active_po_count,
          compliance = EXCLUDED.compliance,
          docs_count = EXCLUDED.docs_count,
          lifetime_billed = EXCLUDED.lifetime_billed,
          unbilled_cap = EXCLUDED.unbilled_cap,
          avg_dso = EXCLUDED.avg_dso,
          bank_details = EXCLUDED.bank_details,
          attached_docs = EXCLUDED.attached_docs,
          updated_at = NOW();
      `);
    }
  }

  // Vault
  if (Array.isArray(suiteData.vault)) {
    for (const doc of suiteData.vault) {
      if (!doc.id) continue;
      queries.push(sql`
        INSERT INTO document_vault (
          id, title, category, entity_name, file_type, size, updated_date, expiry_date,
          hash, tags, url, currency, exchange_rate, updated_at
        ) VALUES (
          ${doc.id}, ${doc.title || ''}, ${doc.category || 'General'}, ${doc.entityName || ''},
          ${doc.fileType || 'PDF'}, ${doc.size || ''}, ${doc.updatedDate || ''}, ${doc.expiryDate || ''},
          ${doc.hash || ''}, ${JSON.stringify(doc.tags || [])}::jsonb, ${doc.url || ''},
          ${doc.currency || 'USD'}, ${toNum(doc.exchangeRate, 1.0)}, NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
          title = EXCLUDED.title,
          category = EXCLUDED.category,
          entity_name = EXCLUDED.entity_name,
          file_type = EXCLUDED.file_type,
          size = EXCLUDED.size,
          updated_date = EXCLUDED.updated_date,
          expiry_date = EXCLUDED.expiry_date,
          hash = EXCLUDED.hash,
          tags = EXCLUDED.tags,
          url = EXCLUDED.url,
          currency = EXCLUDED.currency,
          exchange_rate = EXCLUDED.exchange_rate,
          updated_at = NOW();
      `);
    }
  }

  if (queries.length > 0) {
    await sql.transaction(queries);
  }

  return await getFinanceSuiteData();
}

// ==========================================
// AUDIT LOGGING & PERIOD LOCKING (Task 2 & 4)
// ==========================================

export async function recordFinanceAuditLog({
  userEmail,
  userName = '',
  action,
  entityType,
  entityId,
  oldValues = null,
  newValues = null,
  reason = ''
}) {
  try {
    await initDb();
    const id = `AUD-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    await sql`
      INSERT INTO finance_audit_logs (
        id, user_email, user_name, action, entity_type, entity_id, old_values, new_values, reason, timestamp
      ) VALUES (
        ${id}, ${userEmail || 'unknown@volvitech.com'}, ${userName || ''}, ${action}, ${entityType},
        ${String(entityId)}, ${JSON.stringify(oldValues || {})}::jsonb,
        ${JSON.stringify(newValues || {})}::jsonb, ${reason || ''}, NOW()
      );
    `;
    return id;
  } catch (err) {
    console.error('[Audit Log] Failed to write audit record:', err);
    return null;
  }
}

export async function getFinanceAuditLogs({
  user = '',
  action = '',
  entityType = '',
  startDate = '',
  endDate = '',
  search = '',
  limit = 200
} = {}) {
  await initDb();
  const maxRows = Math.min(500, Number(limit) || 200);
  const rows = await sql`
    SELECT * FROM finance_audit_logs 
    ORDER BY timestamp DESC 
    LIMIT ${maxRows}
  `;

  let list = rows.map(toAuditLogDto);

  if (user) {
    const q = user.toLowerCase();
    list = list.filter(l => l.userEmail.toLowerCase().includes(q) || l.userName.toLowerCase().includes(q));
  }
  if (action && action !== 'ALL') {
    list = list.filter(l => l.action.toLowerCase() === action.toLowerCase());
  }
  if (entityType && entityType !== 'ALL') {
    list = list.filter(l => l.entityType.toLowerCase() === entityType.toLowerCase());
  }
  if (startDate) {
    list = list.filter(l => l.timestamp >= startDate);
  }
  if (endDate) {
    list = list.filter(l => l.timestamp <= endDate + 'T23:59:59.999Z');
  }
  if (search) {
    const s = search.toLowerCase();
    list = list.filter(l =>
      l.entityId.toLowerCase().includes(s) ||
      l.userEmail.toLowerCase().includes(s) ||
      l.userName.toLowerCase().includes(s) ||
      l.reason.toLowerCase().includes(s) ||
      JSON.stringify(l.newValues).toLowerCase().includes(s) ||
      JSON.stringify(l.oldValues).toLowerCase().includes(s)
    );
  }

  return list;
}

export async function getLockedPeriods() {
  await initDb();
  const rows = await sql`SELECT * FROM finance_locked_periods ORDER BY period DESC`;
  return rows.map(toLockedPeriodDto);
}

export async function lockPeriod(period, lockedBy = 'Admin', reason = '') {
  await initDb();
  const cleanPeriod = String(period || '').trim().slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(cleanPeriod)) {
    throw new Error('Invalid period format. Expected YYYY-MM');
  }
  await sql`
    INSERT INTO finance_locked_periods (period, locked_at, locked_by, reason)
    VALUES (${cleanPeriod}, NOW(), ${lockedBy || 'Admin'}, ${reason || ''})
    ON CONFLICT (period) DO UPDATE SET
      locked_at = NOW(),
      locked_by = EXCLUDED.locked_by,
      reason = EXCLUDED.reason;
  `;
  return await getLockedPeriods();
}

export async function unlockPeriod(period) {
  await initDb();
  const cleanPeriod = String(period || '').trim().slice(0, 7);
  await sql`DELETE FROM finance_locked_periods WHERE period = ${cleanPeriod}`;
  return await getLockedPeriods();
}

export async function isPeriodLocked(dateStr) {
  if (!dateStr) return false;
  const period = String(dateStr).slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(period)) return false;
  await initDb();
  const rows = await sql`SELECT period FROM finance_locked_periods WHERE period = ${period}`;
  return rows.length > 0;
}

// ==========================================
// PROJECT PLAN OPERATIONS (Sprint Plan & Stage Gates)
// ==========================================

export async function recordPlanAuditLog({
  projectId,
  entityType,
  entityId = '',
  action,
  field = '',
  oldValue = '',
  newValue = '',
  actorId = '',
  actorEmail = ''
}) {
  try {
    await initDb();
    const id = 'pal_' + Date.now() + Math.random().toString(36).substring(2, 7);
    await sql`
      INSERT INTO project_plan_audit_logs (
        id, project_id, entity_type, entity_id, action, field, old_value, new_value, actor_id, actor_email, created_at
      ) VALUES (
        ${id}, ${projectId}, ${entityType}, ${entityId || null}, ${action},
        ${String(field || '')}, ${String(oldValue || '')}, ${String(newValue || '')},
        ${actorId || ''}, ${actorEmail || ''}, NOW()
      );
    `;
    return id;
  } catch (err) {
    console.error('[Plan Audit Log] Error:', err);
    return null;
  }
}

export const DEFAULT_STAGE_GATES = [
  {
    code: 'SG-00',
    name: 'Project Initiation Gate',
    phase: 'Prepare',
    approvers: 'Sponsor + Program Director',
    requiredEvidence: 'Signed charter; agreed scope/exclusions/success criteria; governance/RACI; detailed project plan; named workstream and integration/testing leads; SAP environment access and escalation path.',
    exitCriteria: 'Project initiation formally approved and decision recorded.',
    sortOrder: 0
  },
  {
    code: 'SG-01',
    name: 'Business Blueprint Approval Gate',
    phase: 'Explore',
    approvers: 'Project Manager + Business Owners',
    requiredEvidence: 'Approved blueprint for all modules; FSD/RTM; WRICEF baseline reconciled to proposal; INT-01 to INT-07 register; employee/equipment mapping; portal integration matrix; FI/CO and PS/CO scenarios; open assumptions documented.',
    exitCriteria: 'Business owners accept requirements and scope; no unresolved critical scope decisions.',
    sortOrder: 1
  },
  {
    code: 'SG-02',
    name: 'Solution Design Approval Gate',
    phase: 'Realize – Build',
    approvers: 'IT Head + Project Manager',
    requiredEvidence: 'Solution architecture; technical/security design; interface design and mappings; master-data extract layout; platform baseline/demo; error handling, monitoring and deployment approach.',
    exitCriteria: 'Designs approved; critical dependencies/risks have owners and treatment plans.',
    sortOrder: 2
  },
  {
    code: 'SG-03',
    name: 'SIT Completion Gate',
    phase: 'Realize – Test & Train',
    approvers: 'Testing Lead + IT Head + Project Manager',
    requiredEvidence: 'SIT plan/results; traceability; end-to-end evidence; regression, performance and security test evidence; defect register; migration readiness.',
    exitCriteria: 'SIT pass rate >=98%; zero open critical defects; failed/blocked tests dispositioned.',
    sortOrder: 3
  },
  {
    code: 'SG-04',
    name: 'UAT & Go-Live Readiness Gate',
    phase: 'Realize – Test & Train',
    approvers: 'Steering Committee',
    requiredEvidence: 'Signed UAT by all Business Owners; training attendance/assessment; operations manual/runbook; support roster; security and performance results; migration rehearsal; cutover/rollback plan.',
    exitCriteria: 'Business acceptance; operational support ready; no unacceptable defects; readiness decision recorded.',
    sortOrder: 4
  },
  {
    code: 'SG-05',
    name: 'Go-Live Approval Gate',
    phase: 'Deploy',
    approvers: 'Steering Committee + Sponsor',
    requiredEvidence: 'Go-live checklist; production infrastructure; successful migration/reconciliation; access/security approvals; monitoring and incident response; rollback plan; support coverage.',
    exitCriteria: 'Formal Go/No-Go approval; accountable business and IT owners accept production risk.',
    sortOrder: 5
  },
  {
    code: 'SG-06',
    name: 'Hypercare Exit',
    phase: 'Run',
    approvers: 'Confirm named Expertise Service Owner + Volvitech PMO',
    requiredEvidence: 'Stability/SLA reports; unresolved defect list and accepted workarounds; first-month SAP posting reconciliation; knowledge transfer; operations runbooks; AMS transition evidence.',
    exitCriteria: 'Exit criteria met; support ownership accepted; open items have owners/dates; formal exit approval recorded.',
    sortOrder: 6
  }
];

export async function autoSeedDefaultGates(projectId) {
  for (const g of DEFAULT_STAGE_GATES) {
    const id = 'gate_' + Date.now() + Math.random().toString(36).substring(2, 7);
    await sql`
      INSERT INTO project_gates (
        id, project_id, code, name, phase, approvers, required_evidence, exit_criteria,
        percent_complete, actual_approval_date, approved_by, decision_notes, notes_risk, sort_order, created_at, updated_at
      ) VALUES (
        ${id}, ${projectId}, ${g.code}, ${g.name}, ${g.phase}, ${g.approvers}, ${g.requiredEvidence}, ${g.exitCriteria},
        0, '', '', '', '', ${g.sortOrder}, NOW(), NOW()
      )
      ON CONFLICT (project_id, code) DO NOTHING;
    `;

    const pieces = g.requiredEvidence.split(';').map(s => s.trim()).filter(Boolean);
    for (let i = 0; i < pieces.length; i++) {
      const gciId = 'gci_' + Date.now() + Math.random().toString(36).substring(2, 7);
      await sql`
        INSERT INTO project_gate_checklist_items (id, gate_id, project_id, label, is_done, sort_order)
        SELECT ${gciId}, id, ${projectId}, ${pieces[i]}, false, ${i}
        FROM project_gates
        WHERE project_id = ${projectId} AND code = ${g.code}
        ON CONFLICT DO NOTHING;
      `;
    }
  }
}

export async function getProjectPlanData(projectId) {
  await initDb();
  let gates = await sql`SELECT * FROM project_gates WHERE project_id = ${projectId} ORDER BY sort_order ASC, code ASC`;

  // Auto-seed default stage gates if none exist for this project
  if (!gates || gates.length === 0) {
    await autoSeedDefaultGates(projectId);
    gates = await sql`SELECT * FROM project_gates WHERE project_id = ${projectId} ORDER BY sort_order ASC, code ASC`;
  }

  const [sprints, tasks, checklistItems] = await Promise.all([
    sql`SELECT * FROM project_sprints WHERE project_id = ${projectId} ORDER BY sort_order ASC, code ASC`,
    sql`SELECT * FROM project_sprint_tasks WHERE project_id = ${projectId} ORDER BY sort_order ASC, task_code ASC`,
    sql`SELECT * FROM project_gate_checklist_items WHERE project_id = ${projectId} ORDER BY sort_order ASC, id ASC`
  ]);

  return {
    sprints: sortDbSprintsByPhaseHierarchy(sprints.map(toSprintDto)),
    gates: gates.map(toGateDto),
    tasks: tasks.map(toSprintTaskDto),
    checklistItems: checklistItems.map(toChecklistItemDto)
  };
}

// Sprints
export async function createSprintRecord(projectId, data, actor = {}) {
  await initDb();
  const id = data.id || ('spr_' + Date.now() + Math.random().toString(36).substring(2, 7));
  const code = (data.code || '').trim();
  const name = (data.name || '').trim();
  const phase = (data.phase || '').trim();
  const startDate = data.startDate || '';
  const endDate = data.endDate || '';
  const goal = data.goal || '';
  const sortOrder = Number.isFinite(Number(data.sortOrder)) ? Number(data.sortOrder) : 0;

  await sql`
    INSERT INTO project_sprints (
      id, project_id, code, name, phase, start_date, end_date, goal, sort_order, created_at, updated_at
    ) VALUES (
      ${id}, ${projectId}, ${code}, ${name}, ${phase}, ${startDate}, ${endDate}, ${goal}, ${sortOrder}, NOW(), NOW()
    )
    ON CONFLICT (project_id, code) DO UPDATE SET
      name = EXCLUDED.name,
      phase = EXCLUDED.phase,
      start_date = EXCLUDED.start_date,
      end_date = EXCLUDED.end_date,
      goal = EXCLUDED.goal,
      sort_order = EXCLUDED.sort_order,
      updated_at = NOW();
  `;

  await recordPlanAuditLog({
    projectId,
    entityType: 'sprint',
    entityId: id,
    action: 'create',
    newValue: JSON.stringify({ code, name, phase }),
    actorId: actor.id,
    actorEmail: actor.email
  });

  const row = await sql`SELECT * FROM project_sprints WHERE id = ${id} OR (project_id = ${projectId} AND code = ${code})`;
  return toSprintDto(row[0]);
}

export async function updateSprintRecord(projectId, sprintId, updates, actor = {}) {
  await initDb();
  const existing = await sql`SELECT * FROM project_sprints WHERE id = ${sprintId} AND project_id = ${projectId}`;
  if (!existing || existing.length === 0) return null;
  const current = existing[0];

  const code = updates.code !== undefined ? updates.code : current.code;
  const name = updates.name !== undefined ? updates.name : current.name;
  const phase = updates.phase !== undefined ? updates.phase : current.phase;
  const startDate = updates.startDate !== undefined ? updates.startDate : current.start_date;
  const endDate = updates.endDate !== undefined ? updates.endDate : current.end_date;
  const goal = updates.goal !== undefined ? updates.goal : current.goal;
  const sortOrder = updates.sortOrder !== undefined ? Number(updates.sortOrder) : current.sort_order;

  await sql`
    UPDATE project_sprints SET
      code = ${code},
      name = ${name},
      phase = ${phase},
      start_date = ${startDate},
      end_date = ${endDate},
      goal = ${goal},
      sort_order = ${sortOrder},
      updated_at = NOW()
    WHERE id = ${sprintId} AND project_id = ${projectId};
  `;

  await recordPlanAuditLog({
    projectId,
    entityType: 'sprint',
    entityId: sprintId,
    action: 'update',
    oldValue: JSON.stringify({ code: current.code, name: current.name }),
    newValue: JSON.stringify({ code, name }),
    actorId: actor.id,
    actorEmail: actor.email
  });

  const row = await sql`SELECT * FROM project_sprints WHERE id = ${sprintId}`;
  return toSprintDto(row[0]);
}

export async function deleteSprintRecord(projectId, sprintId, actor = {}) {
  await initDb();
  const existing = await sql`SELECT * FROM project_sprints WHERE id = ${sprintId} AND project_id = ${projectId}`;
  if (!existing || existing.length === 0) return null;

  await sql`DELETE FROM project_sprints WHERE id = ${sprintId} AND project_id = ${projectId}`;

  await recordPlanAuditLog({
    projectId,
    entityType: 'sprint',
    entityId: sprintId,
    action: 'delete',
    oldValue: JSON.stringify({ code: existing[0].code, name: existing[0].name }),
    actorId: actor.id,
    actorEmail: actor.email
  });

  return { success: true };
}

// Sprint Tasks
export async function createSprintTaskRecord(projectId, data, actor = {}) {
  await initDb();
  const id = data.id || ('stk_' + Date.now() + Math.random().toString(36).substring(2, 7));
  const sprintId = String(data.sprintId);
  const gateId = data.gateId ? String(data.gateId) : null;
  const taskCode = (data.taskCode || '').trim();
  const workstream = (data.workstream || '').trim();
  const title = (data.title || '').trim();
  const plannedStart = data.plannedStart || '';
  const plannedFinish = data.plannedFinish || '';
  const owner = data.owner || '';
  const dependency = data.dependency || '';
  const weight = Math.max(0, Number(data.weight ?? 1));
  const percentComplete = Math.min(100, Math.max(0, Number(data.percentComplete ?? 0)));
  const actualCompletionDate = data.actualCompletionDate || '';
  const planningBasis = data.planningBasis || '';
  const sortOrder = Number.isFinite(Number(data.sortOrder)) ? Number(data.sortOrder) : 0;
  const createdBy = actor.id || '';

  await sql`
    INSERT INTO project_sprint_tasks (
      id, project_id, sprint_id, gate_id, task_code, workstream, title,
      planned_start, planned_finish, owner, dependency, weight, percent_complete,
      actual_completion_date, planning_basis, sort_order, created_by, created_at, updated_at
    ) VALUES (
      ${id}, ${projectId}, ${sprintId}, ${gateId}, ${taskCode}, ${workstream}, ${title},
      ${plannedStart}, ${plannedFinish}, ${owner}, ${dependency}, ${weight}, ${percentComplete},
      ${actualCompletionDate}, ${planningBasis}, ${sortOrder}, ${createdBy}, NOW(), NOW()
    )
    ON CONFLICT (project_id, task_code) DO UPDATE SET
      sprint_id = EXCLUDED.sprint_id,
      gate_id = EXCLUDED.gate_id,
      workstream = EXCLUDED.workstream,
      title = EXCLUDED.title,
      planned_start = EXCLUDED.planned_start,
      planned_finish = EXCLUDED.planned_finish,
      owner = EXCLUDED.owner,
      dependency = EXCLUDED.dependency,
      weight = EXCLUDED.weight,
      percent_complete = EXCLUDED.percent_complete,
      actual_completion_date = EXCLUDED.actual_completion_date,
      planning_basis = EXCLUDED.planning_basis,
      sort_order = EXCLUDED.sort_order,
      updated_at = NOW();
  `;

  await recordPlanAuditLog({
    projectId,
    entityType: 'sprint_task',
    entityId: id,
    action: 'create',
    newValue: JSON.stringify({ taskCode, title, percentComplete }),
    actorId: actor.id,
    actorEmail: actor.email
  });

  const row = await sql`SELECT * FROM project_sprint_tasks WHERE id = ${id} OR (project_id = ${projectId} AND task_code = ${taskCode})`;
  return toSprintTaskDto(row[0]);
}

export async function updateSprintTaskRecord(projectId, taskId, updates, actor = {}) {
  await initDb();
  const rawId = String(taskId);
  const pstId1 = 'stk_' + rawId;
  const pstId2 = 'stk_' + rawId.replace(/-/g, '_');
  const existing = await sql`
    SELECT * FROM project_sprint_tasks 
    WHERE project_id = ${projectId} AND (id = ${rawId} OR id = ${pstId1} OR id = ${pstId2})
  `;
  if (!existing || existing.length === 0) return null;
  const current = existing[0];
  const realId = current.id;

  const sprintId = updates.sprintId !== undefined ? String(updates.sprintId) : current.sprint_id;
  const gateId = updates.gateId !== undefined ? (updates.gateId ? String(updates.gateId) : null) : current.gate_id;
  const taskCode = updates.taskCode !== undefined ? updates.taskCode : current.task_code;
  const workstream = updates.workstream !== undefined ? updates.workstream : current.workstream;
  const title = updates.title !== undefined ? updates.title : current.title;
  const plannedStart = updates.plannedStart !== undefined ? updates.plannedStart : current.planned_start;
  const plannedFinish = updates.plannedFinish !== undefined ? updates.plannedFinish : current.planned_finish;
  const owner = updates.owner !== undefined ? updates.owner : current.owner;
  const dependency = updates.dependency !== undefined ? updates.dependency : current.dependency;
  const weight = updates.weight !== undefined ? Math.max(0, Number(updates.weight)) : Number(current.weight);
  const percentComplete = updates.percentComplete !== undefined ? Math.min(100, Math.max(0, Number(updates.percentComplete))) : Number(current.percent_complete);
  const actualCompletionDate = updates.actualCompletionDate !== undefined ? updates.actualCompletionDate : current.actual_completion_date;
  const planningBasis = updates.planningBasis !== undefined ? updates.planningBasis : current.planning_basis;
  const sortOrder = updates.sortOrder !== undefined ? Number(updates.sortOrder) : current.sort_order;

  await sql`
    UPDATE project_sprint_tasks SET
      sprint_id = ${sprintId},
      gate_id = ${gateId},
      task_code = ${taskCode},
      workstream = ${workstream},
      title = ${title},
      planned_start = ${plannedStart},
      planned_finish = ${plannedFinish},
      owner = ${owner},
      dependency = ${dependency},
      weight = ${weight},
      percent_complete = ${percentComplete},
      actual_completion_date = ${actualCompletionDate},
      planning_basis = ${planningBasis},
      sort_order = ${sortOrder},
      updated_at = NOW()
    WHERE id = ${realId} AND project_id = ${projectId};
  `;

  // Keep tasks table in sync
  try {
    const isDone = percentComplete >= 100;
    const cleanId = rawId.replace(/^stk_/, '').replace(/_/g, '-');
    await sql`
      UPDATE tasks SET
        status = ${isDone ? 'Done' : (percentComplete > 0 ? 'In progress' : 'Not started')},
        completed_date = ${isDone ? (actualCompletionDate || new Date().toISOString().slice(0, 10)) : ''}
      WHERE project_id = ${projectId} AND (id = ${rawId} OR id = ${cleanId} OR name = ${title});
    `;
  } catch (e) {
    console.error('[DB] Error syncing tasks in updateSprintTaskRecord:', e);
  }

  await recordPlanAuditLog({
    projectId,
    entityType: 'sprint_task',
    entityId: realId,
    action: 'update',
    oldValue: JSON.stringify({ percentComplete: current.percent_complete, actualCompletionDate: current.actual_completion_date }),
    newValue: JSON.stringify({ percentComplete, actualCompletionDate }),
    actorId: actor.id,
    actorEmail: actor.email
  });

  const row = await sql`SELECT * FROM project_sprint_tasks WHERE id = ${realId}`;
  return toSprintTaskDto(row[0]);
}

export async function deleteSprintTaskRecord(projectId, taskId, actor = {}) {
  await initDb();
  const rawId = String(taskId);
  const pstId1 = 'stk_' + rawId;
  const pstId2 = 'stk_' + rawId.replace(/-/g, '_');
  const existing = await sql`
    SELECT * FROM project_sprint_tasks 
    WHERE project_id = ${projectId} AND (id = ${rawId} OR id = ${pstId1} OR id = ${pstId2})
  `;
  if (!existing || existing.length === 0) return null;
  const realId = existing[0].id;

  await sql`DELETE FROM project_sprint_tasks WHERE id = ${realId} AND project_id = ${projectId}`;

  await recordPlanAuditLog({
    projectId,
    entityType: 'sprint_task',
    entityId: realId,
    action: 'delete',
    oldValue: JSON.stringify({ taskCode: existing[0].task_code, title: existing[0].title }),
    actorId: actor.id,
    actorEmail: actor.email
  });

  return { success: true };
}

// Gates
export async function createGateRecord(projectId, data, actor = {}) {
  await initDb();
  const id = data.id || ('gate_' + Date.now() + Math.random().toString(36).substring(2, 7));
  const code = (data.code || '').trim();
  const name = (data.name || '').trim();
  const phase = (data.phase || '').trim();
  const targetDate = data.targetDate || '';
  const approvers = data.approvers || '';
  const requiredEvidence = data.requiredEvidence || '';
  const exitCriteria = data.exitCriteria || '';
  const percentComplete = Math.min(100, Math.max(0, Number(data.percentComplete ?? 0)));
  const actualApprovalDate = data.actualApprovalDate || '';
  const approvedBy = data.approvedBy || '';
  const decisionNotes = data.decisionNotes || '';
  const notesRisk = data.notesRisk || '';
  const sortOrder = Number.isFinite(Number(data.sortOrder)) ? Number(data.sortOrder) : 0;

  await sql`
    INSERT INTO project_gates (
      id, project_id, code, name, phase, target_date, approvers, required_evidence, exit_criteria,
      percent_complete, actual_approval_date, approved_by, decision_notes, notes_risk, sort_order, created_at, updated_at
    ) VALUES (
      ${id}, ${projectId}, ${code}, ${name}, ${phase}, ${targetDate}, ${approvers}, ${requiredEvidence}, ${exitCriteria},
      ${percentComplete}, ${actualApprovalDate}, ${approvedBy}, ${decisionNotes}, ${notesRisk}, ${sortOrder}, NOW(), NOW()
    )
    ON CONFLICT (project_id, code) DO UPDATE SET
      name = EXCLUDED.name,
      phase = CASE WHEN EXCLUDED.phase != '' THEN EXCLUDED.phase ELSE project_gates.phase END,
      target_date = EXCLUDED.target_date,
      approvers = EXCLUDED.approvers,
      required_evidence = EXCLUDED.required_evidence,
      exit_criteria = EXCLUDED.exit_criteria,
      percent_complete = EXCLUDED.percent_complete,
      actual_approval_date = EXCLUDED.actual_approval_date,
      approved_by = EXCLUDED.approved_by,
      decision_notes = EXCLUDED.decision_notes,
      notes_risk = EXCLUDED.notes_risk,
      sort_order = EXCLUDED.sort_order,
      updated_at = NOW();
  `;

  // Insert evidence items into checklist if provided
  if (data.checklistItems && Array.isArray(data.checklistItems)) {
    for (let i = 0; i < data.checklistItems.length; i++) {
      const item = data.checklistItems[i];
      const gciId = 'gci_' + Date.now() + Math.random().toString(36).substring(2, 7);
      await sql`
        INSERT INTO project_gate_checklist_items (id, gate_id, project_id, label, is_done, sort_order)
        VALUES (${gciId}, ${id}, ${projectId}, ${String(item.label || item)}, ${Boolean(item.isDone)}, ${i});
      `;
    }
  } else if (requiredEvidence) {
    const pieces = requiredEvidence.split(';').map(s => s.trim()).filter(Boolean);
    for (let i = 0; i < pieces.length; i++) {
      const gciId = 'gci_' + Date.now() + Math.random().toString(36).substring(2, 7);
      await sql`
        INSERT INTO project_gate_checklist_items (id, gate_id, project_id, label, is_done, sort_order)
        VALUES (${gciId}, ${id}, ${projectId}, ${pieces[i]}, false, ${i});
      `;
    }
  }

  await recordPlanAuditLog({
    projectId,
    entityType: 'gate',
    entityId: id,
    action: 'create',
    newValue: JSON.stringify({ code, name, targetDate }),
    actorId: actor.id,
    actorEmail: actor.email
  });

  const row = await sql`SELECT * FROM project_gates WHERE id = ${id} OR (project_id = ${projectId} AND code = ${code})`;
  return toGateDto(row[0]);
}

export async function updateGateRecord(projectId, gateId, updates, actor = {}) {
  await initDb();
  const existing = await sql`SELECT * FROM project_gates WHERE id = ${gateId} AND project_id = ${projectId}`;
  if (!existing || existing.length === 0) return null;
  const current = existing[0];

  const code = updates.code !== undefined ? updates.code : current.code;
  const name = updates.name !== undefined ? updates.name : current.name;
  const phase = updates.phase !== undefined ? updates.phase : (current.phase || '');
  const targetDate = updates.targetDate !== undefined ? updates.targetDate : current.target_date;
  const approvers = updates.approvers !== undefined ? updates.approvers : current.approvers;
  const requiredEvidence = updates.requiredEvidence !== undefined ? updates.requiredEvidence : current.required_evidence;
  const exitCriteria = updates.exitCriteria !== undefined ? updates.exitCriteria : current.exit_criteria;
  const percentComplete = updates.percentComplete !== undefined ? Math.min(100, Math.max(0, Number(updates.percentComplete))) : Number(current.percent_complete);
  const actualApprovalDate = updates.actualApprovalDate !== undefined ? updates.actualApprovalDate : current.actual_approval_date;
  const approvedBy = updates.approvedBy !== undefined ? updates.approvedBy : current.approved_by;
  const decisionNotes = updates.decisionNotes !== undefined ? updates.decisionNotes : current.decision_notes;
  const notesRisk = updates.notesRisk !== undefined ? updates.notesRisk : current.notes_risk;
  const sortOrder = updates.sortOrder !== undefined ? Number(updates.sortOrder) : current.sort_order;

  await sql`
    UPDATE project_gates SET
      code = ${code},
      name = ${name},
      phase = ${phase},
      target_date = ${targetDate},
      approvers = ${approvers},
      required_evidence = ${requiredEvidence},
      exit_criteria = ${exitCriteria},
      percent_complete = ${percentComplete},
      actual_approval_date = ${actualApprovalDate},
      approved_by = ${approvedBy},
      decision_notes = ${decisionNotes},
      notes_risk = ${notesRisk},
      sort_order = ${sortOrder},
      updated_at = NOW()
    WHERE id = ${gateId} AND project_id = ${projectId};
  `;

  await recordPlanAuditLog({
    projectId,
    entityType: 'gate',
    entityId: gateId,
    action: 'update',
    oldValue: JSON.stringify({ code: current.code, name: current.name }),
    newValue: JSON.stringify({ code, name }),
    actorId: actor.id,
    actorEmail: actor.email
  });

  const row = await sql`SELECT * FROM project_gates WHERE id = ${gateId}`;
  return toGateDto(row[0]);
}

export async function deleteGateRecord(projectId, gateId, actor = {}) {
  await initDb();
  const existing = await sql`SELECT * FROM project_gates WHERE id = ${gateId} AND project_id = ${projectId}`;
  if (!existing || existing.length === 0) return null;

  await sql`DELETE FROM project_gate_checklist_items WHERE gate_id = ${gateId} AND project_id = ${projectId}`;
  await sql`UPDATE project_sprint_tasks SET gate_id = NULL WHERE gate_id = ${gateId} AND project_id = ${projectId}`;
  await sql`DELETE FROM project_gates WHERE id = ${gateId} AND project_id = ${projectId}`;

  await recordPlanAuditLog({
    projectId,
    entityType: 'gate',
    entityId: gateId,
    action: 'delete',
    oldValue: JSON.stringify({ code: existing[0].code, name: existing[0].name }),
    actorId: actor.id,
    actorEmail: actor.email
  });

  return { success: true };
}

export async function approveGateRecord(projectId, gateId, { approvalDate, approvedBy, notes = '' }, actor = {}) {
  await initDb();
  const existing = await sql`SELECT * FROM project_gates WHERE id = ${gateId} AND project_id = ${projectId}`;
  if (!existing || existing.length === 0) return null;

  const appDate = approvalDate || new Date().toISOString().slice(0, 10);
  const appBy = approvedBy || actor.fullName || actor.email || 'Admin';

  await sql`
    UPDATE project_gates SET
      actual_approval_date = ${appDate},
      approved_by = ${appBy},
      decision_notes = ${notes || ''},
      updated_at = NOW()
    WHERE id = ${gateId} AND project_id = ${projectId};
  `;

  await recordPlanAuditLog({
    projectId,
    entityType: 'gate',
    entityId: gateId,
    action: 'approve',
    oldValue: existing[0].actual_approval_date || '',
    newValue: JSON.stringify({ approvalDate: appDate, approvedBy: appBy, notes }),
    actorId: actor.id,
    actorEmail: actor.email
  });

  const row = await sql`SELECT * FROM project_gates WHERE id = ${gateId}`;
  return toGateDto(row[0]);
}

export async function revokeGateRecord(projectId, gateId, { reason }, actor = {}) {
  await initDb();
  const existing = await sql`SELECT * FROM project_gates WHERE id = ${gateId} AND project_id = ${projectId}`;
  if (!existing || existing.length === 0) return null;

  const current = existing[0];
  const oldApprovalDate = current.actual_approval_date;
  const updatedNotes = current.decision_notes
    ? `${current.decision_notes} | Revoked (${new Date().toISOString().slice(0, 10)}): ${reason}`
    : `Revoked (${new Date().toISOString().slice(0, 10)}): ${reason}`;

  await sql`
    UPDATE project_gates SET
      actual_approval_date = '',
      approved_by = '',
      decision_notes = ${updatedNotes},
      updated_at = NOW()
    WHERE id = ${gateId} AND project_id = ${projectId};
  `;

  await recordPlanAuditLog({
    projectId,
    entityType: 'gate',
    entityId: gateId,
    action: 'revoke',
    oldValue: oldApprovalDate,
    newValue: reason,
    actorId: actor.id,
    actorEmail: actor.email
  });

  const row = await sql`SELECT * FROM project_gates WHERE id = ${gateId}`;
  return toGateDto(row[0]);
}

export async function toggleGateChecklistItemRecord(projectId, gateId, itemId, isDone, actor = {}) {
  await initDb();
  const existing = await sql`
    SELECT * FROM project_gate_checklist_items
    WHERE id = ${itemId} AND gate_id = ${gateId} AND project_id = ${projectId}
  `;
  if (!existing || existing.length === 0) return null;

  const doneVal = Boolean(isDone);
  const doneBy = doneVal ? (actor.email || actor.fullName || 'User') : '';
  const doneAt = doneVal ? new Date() : null;

  await sql`
    UPDATE project_gate_checklist_items SET
      is_done = ${doneVal},
      done_by = ${doneBy},
      done_at = ${doneAt}
    WHERE id = ${itemId} AND gate_id = ${gateId} AND project_id = ${projectId};
  `;

  // Recompute the gate's percent_complete = done/total*100
  const counts = await sql`
    SELECT
      COUNT(*)::int as total,
      COUNT(CASE WHEN is_done = true THEN 1 END)::int as done
    FROM project_gate_checklist_items
    WHERE gate_id = ${gateId} AND project_id = ${projectId};
  `;
  const total = counts[0]?.total || 0;
  const done = counts[0]?.done || 0;
  const gatePct = total > 0 ? Math.round((done / total) * 100) : 0;

  await sql`
    UPDATE project_gates SET
      percent_complete = ${gatePct},
      updated_at = NOW()
    WHERE id = ${gateId} AND project_id = ${projectId};
  `;

  await recordPlanAuditLog({
    projectId,
    entityType: 'checklist',
    entityId: itemId,
    action: 'update',
    field: 'is_done',
    oldValue: String(existing[0].is_done),
    newValue: String(doneVal),
    actorId: actor.id,
    actorEmail: actor.email
  });

  const updatedItem = await sql`SELECT * FROM project_gate_checklist_items WHERE id = ${itemId}`;
  const updatedGate = await sql`SELECT * FROM project_gates WHERE id = ${gateId}`;

  return {
    item: toChecklistItemDto(updatedItem[0]),
    gate: toGateDto(updatedGate[0])
  };
}

// Plan Import (Idempotent upsert in one transaction)
export async function importProjectPlanTx(projectId, { mode = 'merge', sprints = [], tasks = [], gates = [] }, actor = {}) {
  await initDb();

  const queries = [];
  const errors = [];
  let createdCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  // Fetch current state for mapping and merge logic
  const existingPlan = await getProjectPlanData(projectId);
  const existingSprintMap = new Map(existingPlan.sprints.map(s => [s.code.toLowerCase(), s.id]));
  const existingGateMap = new Map(existingPlan.gates.map(g => [g.code.toLowerCase(), g.id]));
  const existingTaskMap = new Map(existingPlan.tasks.map(t => [t.taskCode.toLowerCase(), t.id]));

  if (mode === 'replace') {
    queries.push(sql`DELETE FROM project_gate_checklist_items WHERE project_id = ${projectId};`);
    queries.push(sql`DELETE FROM project_sprint_tasks WHERE project_id = ${projectId};`);
    queries.push(sql`DELETE FROM project_gates WHERE project_id = ${projectId};`);
    queries.push(sql`DELETE FROM project_sprints WHERE project_id = ${projectId};`);
    existingSprintMap.clear();
    existingGateMap.clear();
    existingTaskMap.clear();
  }

  // 1. Sprints
  const sprintIdByCode = new Map();
  for (let i = 0; i < sprints.length; i++) {
    const s = sprints[i];
    const code = (s.code || '').trim();
    if (!code) {
      errors.push({ sheet: 'Sprint Plan', row: i + 1, message: 'Sprint code is required' });
      skippedCount++;
      continue;
    }

    const key = code.toLowerCase();
    const existingId = existingSprintMap.get(key);
    const id = existingId || ('spr_' + Date.now() + Math.random().toString(36).substring(2, 7));
    sprintIdByCode.set(key, id);

    if (existingId) {
      updatedCount++;
    } else {
      createdCount++;
    }

    queries.push(sql`
      INSERT INTO project_sprints (
        id, project_id, code, name, phase, start_date, end_date, goal, sort_order, created_at, updated_at
      ) VALUES (
        ${id}, ${projectId}, ${code}, ${s.name || ''}, ${s.phase || ''},
        ${s.startDate || ''}, ${s.endDate || ''}, ${s.goal || ''},
        ${s.sortOrder !== undefined ? Number(s.sortOrder) : i}, NOW(), NOW()
      )
      ON CONFLICT (project_id, code) DO UPDATE SET
        name = EXCLUDED.name,
        phase = EXCLUDED.phase,
        start_date = EXCLUDED.start_date,
        end_date = EXCLUDED.end_date,
        goal = EXCLUDED.goal,
        sort_order = EXCLUDED.sort_order,
        updated_at = NOW();
    `);
  }

  // 2. Gates & Evidence Checklist Items
  const gateIdByCode = new Map();
  for (let i = 0; i < gates.length; i++) {
    const g = gates[i];
    const code = (g.code || '').trim();
    const name = (g.name || '').trim();
    if (!code || !name) {
      errors.push({ sheet: 'Stage Gates', row: i + 1, message: 'Gate code and name are required' });
      skippedCount++;
      continue;
    }

    const key = code.toLowerCase();
    const existingId = existingGateMap.get(key);
    const id = existingId || ('gate_' + Date.now() + Math.random().toString(36).substring(2, 7));
    gateIdByCode.set(key, id);

    if (existingId) {
      updatedCount++;
    } else {
      createdCount++;
    }

    const pct = Math.min(100, Math.max(0, Number(g.percentComplete ?? 0)));
    const phase = (g.phase || '').trim();
    const targetDate = g.targetDate || '';
    const approvers = g.approvers || '';
    const requiredEvidence = g.requiredEvidence || '';
    const exitCriteria = g.exitCriteria || '';
    const actualApprovalDate = g.actualApprovalDate || '';
    const approvedBy = g.approvedBy || '';
    const decisionNotes = g.decisionNotes || '';
    const notesRisk = g.notesRisk || '';

    queries.push(sql`
      INSERT INTO project_gates (
        id, project_id, code, name, phase, target_date, approvers, required_evidence, exit_criteria,
        percent_complete, actual_approval_date, approved_by, decision_notes, notes_risk, sort_order, created_at, updated_at
      ) VALUES (
        ${id}, ${projectId}, ${code}, ${name}, ${phase}, ${targetDate}, ${approvers}, ${requiredEvidence}, ${exitCriteria},
        ${pct}, ${actualApprovalDate}, ${approvedBy}, ${decisionNotes}, ${notesRisk},
        ${g.sortOrder !== undefined ? Number(g.sortOrder) : i}, NOW(), NOW()
      )
      ON CONFLICT (project_id, code) DO UPDATE SET
        name = EXCLUDED.name,
        phase = CASE WHEN EXCLUDED.phase != '' THEN EXCLUDED.phase ELSE project_gates.phase END,
        target_date = EXCLUDED.target_date,
        approvers = EXCLUDED.approvers,
        required_evidence = EXCLUDED.required_evidence,
        exit_criteria = EXCLUDED.exit_criteria,
        percent_complete = EXCLUDED.percent_complete,
        actual_approval_date = EXCLUDED.actual_approval_date,
        approved_by = EXCLUDED.approved_by,
        decision_notes = EXCLUDED.decision_notes,
        notes_risk = EXCLUDED.notes_risk,
        sort_order = EXCLUDED.sort_order,
        updated_at = NOW();
    `);

    // Parse checklist items
    const evidenceList = Array.isArray(g.checklistItems) && g.checklistItems.length > 0
      ? g.checklistItems
      : (requiredEvidence ? requiredEvidence.split(';').map(s => s.trim()).filter(Boolean) : []);

    for (let ci = 0; ci < evidenceList.length; ci++) {
      const itemLabel = typeof evidenceList[ci] === 'string' ? evidenceList[ci] : (evidenceList[ci].label || '');
      if (!itemLabel) continue;
      const gciId = 'gci_' + Date.now() + Math.random().toString(36).substring(2, 7);
      queries.push(sql`
        INSERT INTO project_gate_checklist_items (id, gate_id, project_id, label, is_done, sort_order)
        VALUES (${gciId}, ${id}, ${projectId}, ${itemLabel}, false, ${ci});
      `);
    }
  }

  // 3. Sprint Tasks
  for (let i = 0; i < tasks.length; i++) {
    const t = tasks[i];
    const taskCode = (t.taskCode || t.task_code || '').trim();
    const title = (t.title || t.name || '').trim();
    if (!taskCode || !title) {
      errors.push({ sheet: 'Sprint Tasks', row: i + 1, message: 'Task ID and Title are required' });
      skippedCount++;
      continue;
    }

    const sprintKey = (t.sprintCode || t.sprint || '').trim().toLowerCase();
    const sprintId = sprintIdByCode.get(sprintKey) || t.sprintId;
    if (!sprintId) {
      errors.push({ sheet: 'Sprint Tasks', row: i + 1, message: `Unknown sprint "${t.sprintCode}" for task ${taskCode}` });
      skippedCount++;
      continue;
    }

    let gateId = null;
    let dependencyText = (t.dependency || '').trim();
    const relatedGateRaw = (t.relatedGate || t.related_gate || '').trim();

    if (relatedGateRaw) {
      const gateMatch = relatedGateRaw.match(/^SG-\d+/i);
      if (gateMatch) {
        const foundGateId = gateIdByCode.get(gateMatch[0].toLowerCase());
        if (foundGateId) {
          gateId = foundGateId;
        }
      } else {
        // Non-gate value like "Dependency" -> append to dependency text
        dependencyText = dependencyText ? `${dependencyText}; ${relatedGateRaw}` : relatedGateRaw;
      }
    }

    const key = taskCode.toLowerCase();
    const existingId = existingTaskMap.get(key);
    const id = existingId || ('stk_' + Date.now() + Math.random().toString(36).substring(2, 7));

    if (existingId) {
      updatedCount++;
    } else {
      createdCount++;
    }

    const weight = Math.max(0, Number(t.weight ?? 1));
    const percentComplete = Math.min(100, Math.max(0, Number(t.percentComplete ?? t.percent_complete ?? 0)));
    const plannedStart = t.plannedStart || t.planned_start || '';
    const plannedFinish = t.plannedFinish || t.planned_finish || '';
    const actualCompletionDate = t.actualCompletionDate || t.actual_completion_date || '';
    const owner = t.owner || '';
    const workstream = t.workstream || '';
    const planningBasis = t.planningBasis || t.planning_basis || '';

    queries.push(sql`
      INSERT INTO project_sprint_tasks (
        id, project_id, sprint_id, gate_id, task_code, workstream, title,
        planned_start, planned_finish, owner, dependency, weight, percent_complete,
        actual_completion_date, planning_basis, sort_order, created_by, created_at, updated_at
      ) VALUES (
        ${id}, ${projectId}, ${sprintId}, ${gateId}, ${taskCode}, ${workstream}, ${title},
        ${plannedStart}, ${plannedFinish}, ${owner}, ${dependencyText}, ${weight}, ${percentComplete},
        ${actualCompletionDate}, ${planningBasis}, ${t.sortOrder !== undefined ? Number(t.sortOrder) : i},
        ${actor.id || ''}, NOW(), NOW()
      )
      ON CONFLICT (project_id, task_code) DO UPDATE SET
        sprint_id = EXCLUDED.sprint_id,
        gate_id = EXCLUDED.gate_id,
        workstream = EXCLUDED.workstream,
        title = EXCLUDED.title,
        planned_start = EXCLUDED.planned_start,
        planned_finish = EXCLUDED.planned_finish,
        owner = EXCLUDED.owner,
        dependency = EXCLUDED.dependency,
        weight = EXCLUDED.weight,
        percent_complete = EXCLUDED.percent_complete,
        actual_completion_date = EXCLUDED.actual_completion_date,
        planning_basis = EXCLUDED.planning_basis,
        sort_order = EXCLUDED.sort_order,
        updated_at = NOW();
    `);
  }

  if (queries.length > 0) {
    await sql.transaction(queries);
  }

  await recordPlanAuditLog({
    projectId,
    entityType: 'import',
    action: 'import',
    newValue: JSON.stringify({ mode, created: createdCount, updated: updatedCount, skipped: skippedCount }),
    actorId: actor.id,
    actorEmail: actor.email
  });

  return {
    success: true,
    created: createdCount,
    updated: updatedCount,
    skipped: skippedCount,
    errors
  };
}

// =============================================================================
// Dynamic RBAC Engine & Caching Layer
// =============================================================================

// In-memory RBAC Cache with 30s TTL
const rbacCache = new Map();
const RBAC_CACHE_TTL_MS = 30 * 1000; // 30 seconds

export function invalidateRbacCache(userId = null) {
  if (userId) {
    rbacCache.delete(String(userId));
  } else {
    rbacCache.clear();
  }
}

// Roles CRUD
export async function getAllRoles() {
  await initDb();
  const rows = await sql`
    SELECT
      r.id,
      r.name,
      r.description,
      r.is_system as "isSystem",
      r.is_active as "isActive",
      r.created_at as "createdAt",
      r.updated_at as "updatedAt",
      COUNT(DISTINCT rp.permission_id)::int as "permissionCount",
      COUNT(DISTINCT ura.user_id)::int as "userCount"
    FROM roles r
    LEFT JOIN role_permissions rp ON r.id = rp.role_id
    LEFT JOIN user_role_assignments ura ON r.id = ura.role_id
    GROUP BY r.id
    ORDER BY r.is_system DESC, r.name ASC;
  `;
  return rows;
}

export async function getRoleById(id) {
  await initDb();
  const roles = await sql`
    SELECT
      id,
      name,
      description,
      is_system as "isSystem",
      is_active as "isActive",
      created_at as "createdAt",
      updated_at as "updatedAt"
    FROM roles
    WHERE id = ${id};
  `;
  if (!roles[0]) return null;

  const perms = await sql`
    SELECT
      p.id,
      p.action,
      p.subject,
      (p.subject || '.' || p.action) as key,
      p.description,
      p.module_id as "moduleId"
    FROM role_permissions rp
    JOIN permissions p ON rp.permission_id = p.id
    WHERE rp.role_id = ${id} AND p.is_active = true
    ORDER BY p.subject ASC, p.action ASC;
  `;

  return {
    ...roles[0],
    permissions: perms,
    permissionKeys: perms.map(p => p.key)
  };
}

export async function createRole({ name, description = '', isSystem = false, isActive = true }) {
  await initDb();
  const cleanName = (name || '').trim();
  if (!cleanName) throw new Error('Role name is required.');

  const roleId = 'role_' + cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_') + '_' + Date.now().toString(36);
  const rows = await sql`
    INSERT INTO roles (id, name, description, is_system, is_active, created_at, updated_at)
    VALUES (${roleId}, ${cleanName}, ${description}, ${Boolean(isSystem)}, ${Boolean(isActive)}, NOW(), NOW())
    RETURNING id, name, description, is_system as "isSystem", is_active as "isActive", created_at as "createdAt";
  `;
  invalidateRbacCache();
  return rows[0];
}

export async function updateRole(id, { name, description, isActive }) {
  await initDb();
  const existing = await sql`SELECT * FROM roles WHERE id = ${id};`;
  if (!existing[0]) throw new Error(`Role with id ${id} not found.`);

  const cleanName = name !== undefined ? name.trim() : existing[0].name;
  const cleanDesc = description !== undefined ? description : existing[0].description;
  const activeVal = isActive !== undefined ? Boolean(isActive) : existing[0].is_active;

  const rows = await sql`
    UPDATE roles
    SET
      name = ${cleanName},
      description = ${cleanDesc},
      is_active = ${activeVal},
      updated_at = NOW()
    WHERE id = ${id}
    RETURNING id, name, description, is_system as "isSystem", is_active as "isActive", updated_at as "updatedAt";
  `;
  invalidateRbacCache();
  return rows[0];
}

export async function deleteRole(id) {
  await initDb();
  const existing = await sql`SELECT * FROM roles WHERE id = ${id};`;
  if (!existing[0]) throw new Error(`Role with id ${id} not found.`);
  if (existing[0].is_system) {
    throw new Error('Built-in system roles cannot be deleted.');
  }

  await sql`DELETE FROM roles WHERE id = ${id};`;
  invalidateRbacCache();
  return { success: true, deletedId: id };
}

// Permissions Catalog
export async function getAllPermissions() {
  await initDb();
  const rows = await sql`
    SELECT
      p.id,
      p.action,
      p.subject,
      (p.subject || '.' || p.action) as key,
      p.description,
      p.module_id as "moduleId",
      p.is_active as "isActive",
      m.name as "moduleName",
      m.code as "moduleCode",
      m.icon as "moduleIcon",
      m.order_index as "moduleOrder"
    FROM permissions p
    LEFT JOIN modules m ON p.module_id = m.id
    WHERE p.is_active = true
    ORDER BY COALESCE(m.order_index, 99) ASC, p.subject ASC, p.action ASC;
  `;
  return rows;
}

export async function getRolePermissions(roleId) {
  await initDb();
  const rows = await sql`
    SELECT
      p.id,
      p.action,
      p.subject,
      (p.subject || '.' || p.action) as key,
      p.description,
      p.module_id as "moduleId"
    FROM role_permissions rp
    JOIN permissions p ON rp.permission_id = p.id
    WHERE rp.role_id = ${roleId} AND p.is_active = true
    ORDER BY p.subject ASC, p.action ASC;
  `;
  return rows;
}

export async function updateRolePermissions(roleId, permissionIds = []) {
  await initDb();
  const roleCheck = await sql`SELECT id, is_system, name FROM roles WHERE id = ${roleId};`;
  if (!roleCheck[0]) throw new Error(`Role with id ${roleId} not found.`);

  // Delete existing role permissions
  await sql`DELETE FROM role_permissions WHERE role_id = ${roleId};`;

  if (Array.isArray(permissionIds) && permissionIds.length > 0) {
    // Deduplicate IDs
    const uniqueIds = Array.from(new Set(permissionIds.filter(Boolean)));
    for (const pid of uniqueIds) {
      await sql`
        INSERT INTO role_permissions (role_id, permission_id, created_at)
        VALUES (${roleId}, ${pid}, NOW())
        ON CONFLICT (role_id, permission_id) DO NOTHING;
      `;
    }
  }

  invalidateRbacCache();
  return { success: true, roleId, updatedPermissionCount: permissionIds.length };
}

// User Roles & Server-Authoritative Permissions Resolution (with 30s TTL cache)
export async function getUserRolesAndPermissions(userId) {
  if (!userId) {
    return {
      roles: [],
      permissions: [],
      mustChangePassword: false,
      isActive: false,
      activationStatus: 'PENDING_ACTIVATION',
      isAdmin: false
    };
  }

  const sUserId = String(userId);
  const cached = rbacCache.get(sUserId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  await initDb();

  // 1. Fetch user account status & employee flags
  const userRows = await sql`
    SELECT
      e.id,
      e.full_name as "fullName",
      e.email,
      e.is_admin as "isAdmin",
      e.role as "legacyRole",
      COALESCE(uas.is_active, true) as "isActive",
      COALESCE(uas.must_change_password, false) as "mustChangePassword",
      COALESCE(uas.activation_status, 'ACTIVE') as "activationStatus"
    FROM employees e
    LEFT JOIN user_account_status uas ON e.id = uas.user_id
    WHERE e.id = ${sUserId};
  `;

  if (!userRows[0]) {
    return {
      roles: [],
      permissions: [],
      mustChangePassword: false,
      isActive: false,
      activationStatus: 'PENDING_ACTIVATION',
      isAdmin: false
    };
  }

  const user = userRows[0];
  const isSuperAdmin = Boolean(
    user.isAdmin || (user.legacyRole || '').toLowerCase() === 'admin'
  );

  // 2. Fetch assigned active roles
  const rolesRows = await sql`
    SELECT r.id, r.name
    FROM user_role_assignments ura
    JOIN roles r ON ura.role_id = r.id
    WHERE ura.user_id = ${sUserId} AND r.is_active = true;
  `;

  let roles = rolesRows.map(r => r.name);

  // If user is designated as admin in employees table, guarantee Admin role is attached
  if (isSuperAdmin && !roles.some(r => r.toLowerCase() === 'admin')) {
    roles.unshift('Admin');
  }
  if (roles.length === 0) {
    roles = [user.legacyRole || 'Member'];
  }

  // 3. Fetch all assigned permissions
  const permsRows = await sql`
    SELECT DISTINCT (p.subject || '.' || p.action) as key
    FROM user_role_assignments ura
    JOIN roles r ON ura.role_id = r.id
    JOIN role_permissions rp ON r.id = rp.role_id
    JOIN permissions p ON rp.permission_id = p.id
    WHERE ura.user_id = ${sUserId} AND r.is_active = true AND p.is_active = true;
  `;

  let permissions = permsRows.map(p => p.key);

  // Super-admin always holds admin.manage and all permissions
  if (isSuperAdmin || roles.some(r => r.toLowerCase() === 'admin')) {
    if (!permissions.includes('admin.manage')) {
      permissions.unshift('admin.manage');
    }
  }

  const result = {
    roles,
    permissions,
    mustChangePassword: Boolean(user.mustChangePassword),
    isActive: Boolean(user.isActive),
    activationStatus: user.activationStatus || 'ACTIVE',
    isAdmin: isSuperAdmin
  };

  rbacCache.set(sUserId, {
    data: result,
    expiresAt: Date.now() + RBAC_CACHE_TTL_MS
  });

  return result;
}

// User Role Assignments
export async function getUserRoleAssignments(userId) {
  await initDb();
  const rows = await sql`
    SELECT
      r.id,
      r.name,
      r.description,
      r.is_system as "isSystem",
      r.is_active as "isActive",
      ura.assigned_at as "assignedAt"
    FROM user_role_assignments ura
    JOIN roles r ON ura.role_id = r.id
    WHERE ura.user_id = ${String(userId)} AND r.is_active = true
    ORDER BY r.is_system DESC, r.name ASC;
  `;
  return rows;
}

export async function assignUserRoles(userId, roleIds = []) {
  await initDb();
  const sUserId = String(userId);

  const emp = await sql`SELECT id, full_name, email, role, is_admin FROM employees WHERE id = ${sUserId};`;
  if (!emp[0]) throw new Error(`User with id ${sUserId} not found.`);

  // Delete existing role assignments
  await sql`DELETE FROM user_role_assignments WHERE user_id = ${sUserId};`;

  if (Array.isArray(roleIds) && roleIds.length > 0) {
    const uniqueRoleIds = Array.from(new Set(roleIds.filter(Boolean)));
    for (const rid of uniqueRoleIds) {
      await sql`
        INSERT INTO user_role_assignments (user_id, role_id, assigned_at)
        VALUES (${sUserId}, ${rid}, NOW())
        ON CONFLICT (user_id, role_id) DO NOTHING;
      `;
    }
  }

  // Update legacy role string on employee record for backward compatibility
  const assigned = await sql`
    SELECT r.name, r.is_system
    FROM user_role_assignments ura
    JOIN roles r ON ura.role_id = r.id
    WHERE ura.user_id = ${sUserId}
    ORDER BY r.is_system DESC, r.name ASC;
  `;

  const primaryRole = assigned[0]?.name || 'Member';
  const hasAdmin = assigned.some(r => r.name.toLowerCase() === 'admin');

  await sql`
    UPDATE employees
    SET
      role = ${primaryRole},
      is_admin = ${hasAdmin}
    WHERE id = ${sUserId};
  `;

  invalidateRbacCache(sUserId);
  return { success: true, userId: sUserId, assignedRoles: assigned };
}

// User Account Status (Activation & forced password changes)
export async function getUserAccountStatus(userId) {
  await initDb();
  const rows = await sql`
    SELECT
      user_id as "userId",
      is_active as "isActive",
      must_change_password as "mustChangePassword",
      activation_status as "activationStatus",
      last_login_at as "lastLoginAt",
      failed_login_count as "failedLoginCount",
      updated_at as "updatedAt"
    FROM user_account_status
    WHERE user_id = ${String(userId)};
  `;
  return rows[0] || {
    userId: String(userId),
    isActive: true,
    mustChangePassword: false,
    activationStatus: 'ACTIVE',
    lastLoginAt: null,
    failedLoginCount: 0
  };
}

export async function updateUserAccountStatus(userId, { isActive, mustChangePassword, activationStatus }) {
  await initDb();
  const sUserId = String(userId);

  const existing = await getUserAccountStatus(sUserId);
  const activeVal = isActive !== undefined ? Boolean(isActive) : existing.isActive;
  const changePassVal = mustChangePassword !== undefined ? Boolean(mustChangePassword) : existing.mustChangePassword;
  const statusVal = activationStatus !== undefined ? String(activationStatus).toUpperCase() : existing.activationStatus;

  await sql`
    INSERT INTO user_account_status (user_id, is_active, must_change_password, activation_status, updated_at)
    VALUES (${sUserId}, ${activeVal}, ${changePassVal}, ${statusVal}, NOW())
    ON CONFLICT (user_id) DO UPDATE SET
      is_active = ${activeVal},
      must_change_password = ${changePassVal},
      activation_status = ${statusVal},
      updated_at = NOW();
  `;

  invalidateRbacCache(sUserId);
  return {
    userId: sUserId,
    isActive: activeVal,
    mustChangePassword: changePassVal,
    activationStatus: statusVal
  };
}

export async function recordUserLoginSuccess(userId) {
  await initDb();
  await sql`
    UPDATE user_account_status
    SET
      last_login_at = NOW(),
      failed_login_count = 0,
      activation_status = 'ACTIVE'
    WHERE user_id = ${String(userId)};
  `;
  invalidateRbacCache(String(userId));
}

export async function recordUserLoginFailure(userId) {
  await initDb();
  await sql`
    UPDATE user_account_status
    SET
      failed_login_count = COALESCE(failed_login_count, 0) + 1
    WHERE user_id = ${String(userId)};
  `;
  invalidateRbacCache(String(userId));
}

// User Management Aggregated View for Admin UI
export async function getAllUsersWithRbac() {
  await initDb();
  const rows = await sql`
    SELECT
      e.id,
      e.full_name as "fullName",
      e.email,
      e.role as "primaryRole",
      e.avatar,
      e.is_admin as "isAdmin",
      e.created_at as "createdAt",
      COALESCE(uas.is_active, true) as "isActive",
      COALESCE(uas.must_change_password, false) as "mustChangePassword",
      COALESCE(uas.activation_status, 'ACTIVE') as "activationStatus",
      uas.last_login_at as "lastLoginAt",
      COALESCE(
        json_agg(
          json_build_object(
            'id', r.id,
            'name', r.name,
            'isSystem', r.is_system,
            'isActive', r.is_active
          )
        ) FILTER (WHERE r.id IS NOT NULL),
        '[]'::json
      ) as roles
    FROM employees e
    LEFT JOIN user_account_status uas ON e.id = uas.user_id
    LEFT JOIN user_role_assignments ura ON e.id = ura.user_id
    LEFT JOIN roles r ON ura.role_id = r.id AND r.is_active = true
    GROUP BY e.id, uas.is_active, uas.must_change_password, uas.activation_status, uas.last_login_at
    ORDER BY e.full_name ASC;
  `;
  return rows;
}

// Security Audit Events
export async function recordSecurityAuditEvent({ kind, actorId, actorEmail, route, method = 'GET', requiredCheck = {}, details = '' }) {
  await initDb();
  const eventId = 'sec_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  const rows = await sql`
    INSERT INTO security_audit_events (id, kind, actor_id, actor_email, route, method, required_check, details, created_at)
    VALUES (
      ${eventId},
      ${kind || 'auth'},
      ${actorId || null},
      ${actorEmail || null},
      ${route || ''},
      ${method || 'GET'},
      ${JSON.stringify(requiredCheck || {})}::jsonb,
      ${details || ''},
      NOW()
    )
    RETURNING *;
  `;
  return rows[0];
}

export async function getSecurityAuditEvents(limit = 100) {
  await initDb();
  const rows = await sql`
    SELECT
      id,
      kind,
      actor_id as "actorId",
      actor_email as "actorEmail",
      route,
      method,
      required_check as "requiredCheck",
      details,
      created_at as "createdAt"
    FROM security_audit_events
    ORDER BY created_at DESC
    LIMIT ${Number(limit) || 100};
  `;
  return rows;
}
