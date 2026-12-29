import { Router } from 'express';
import crypto from 'crypto';
import { db, getSupabase } from '../db';
import { requireSessionAuth, type AuthenticatedRequest } from '../middleware/auth';
import { generateInvoicePdfBuffer } from '../services/invoicePdf';
import type {
  Invoice,
  InvoiceBillingType,
  InvoiceCustomerSnapshot,
  InvoiceIssuerSnapshot,
  InvoiceItem,
  InvoiceRecurringInterval,
  InvoiceStatus,
} from '../../src/types';
import {
  addDaysToIsoDate,
  computeInvoiceTotals,
  getBusinessDateString,
  getBusinessYear,
  isValidIsoDate,
  roundMoney,
} from '../../src/utils/invoiceUtils';

const router = Router();

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_STATUSES = new Set<InvoiceStatus>(['draft', 'issued', 'paid', 'overdue', 'cancelled']);
const VALID_INTERVALS = new Set<InvoiceRecurringInterval>(['weekly', 'monthly', 'quarterly', 'yearly']);
const STORAGE_BUCKET = 'invoices';

// In-memory store fallback when live Supabase is unavailable (used in isolated tests)
const memoryInvoices: Invoice[] = [];

function mapInvoiceRow(row: any, itemRows: any[] = []): Invoice {
  const items: InvoiceItem[] = [...itemRows]
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .map((it, idx) => ({
      id: it.id,
      invoiceId: it.invoice_id,
      position: Number(it.position ?? idx),
      description: String(it.description || ''),
      quantity: Number(it.quantity ?? 1),
      unitPrice: Number(it.unit_price ?? 0),
      total: Number(it.total ?? 0),
      createdAt: it.created_at || undefined,
    }));

  return {
    id: row.id,
    leadId: row.lead_id || null,
    dealId: row.deal_id || null,
    replacesInvoiceId: row.replaces_invoice_id || null,
    invoiceNumber: row.invoice_number || null,
    issueIdempotencyKey: row.issue_idempotency_key || null,
    status: row.status as InvoiceStatus,
    currency: row.currency || 'USD',
    subtotal: Number(row.subtotal ?? 0),
    taxRate: Number(row.tax_rate ?? 0),
    taxAmount: Number(row.tax_amount ?? 0),
    discountAmount: Number(row.discount_amount ?? 0),
    totalAmount: Number(row.total_amount ?? 0),
    billingType: (row.billing_type as InvoiceBillingType) || 'one_time',
    recurringInterval: (row.recurring_interval as InvoiceRecurringInterval) || null,
    issueDate: row.issue_date,
    dueDate: row.due_date,
    paymentTerms: row.payment_terms || null,
    customerSnapshot: (row.customer_snapshot || { name: 'Client' }) as InvoiceCustomerSnapshot,
    issuerSnapshot: (row.issuer_snapshot || { businessName: 'Business' }) as InvoiceIssuerSnapshot,
    notes: row.notes || null,
    cancellationReason: row.cancellation_reason || null,
    pdfStoragePath: row.pdf_storage_path || null,
    issuedAt: row.issued_at || null,
    paidAt: row.paid_at || null,
    cancelledAt: row.cancelled_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items,
  };
}

/**
 * Backend-driven overdue sync.
 * Paid and cancelled invoices are structurally untouched.
 */
async function syncOverdueInvoices(timezone?: string): Promise<void> {
  const businessToday = getBusinessDateString(timezone);
  const nowIso = new Date().toISOString();

  if (getSupabase()) {
    await getSupabase()!
      .from('invoices')
      .update({ status: 'overdue', updated_at: nowIso })
      .eq('status', 'issued')
      .lt('due_date', businessToday);
    return;
  }

  for (const inv of memoryInvoices) {
    if (inv.status === 'issued' && inv.dueDate < businessToday) {
      inv.status = 'overdue';
      inv.updatedAt = nowIso;
    }
  }
}

async function fetchInvoiceById(id: string): Promise<Invoice | null> {
  if (getSupabase()) {
    const { data: row, error } = await getSupabase()!
      .from('invoices')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    if (!row) return null;

    const { data: itemRows, error: itemsErr } = await getSupabase()!
      .from('invoice_items')
      .select('*')
      .eq('invoice_id', id)
      .order('position', { ascending: true });
    if (itemsErr) throw itemsErr;

    return mapInvoiceRow(row, itemRows || []);
  }

  const found = memoryInvoices.find(inv => inv.id === id);
  return found ? { ...found, items: found.items.map(i => ({ ...i })) } : null;
}

function buildIssuerSnapshot(settings: any, override?: Partial<InvoiceIssuerSnapshot>): InvoiceIssuerSnapshot {
  return {
    businessName: String(override?.businessName || settings.businessName || 'Business').trim(),
    logoUrl: override?.logoUrl ?? settings.logoUrl ?? undefined,
    phone: String(override?.phone ?? settings.phone ?? '').trim() || undefined,
    email: String(override?.email ?? settings.email ?? '').trim() || undefined,
    address: String(override?.address ?? settings.address ?? '').trim() || undefined,
    taxId: String(override?.taxId ?? settings.taxId ?? '').trim() || undefined,
  };
}

function buildCustomerSnapshot(input?: Partial<InvoiceCustomerSnapshot>): InvoiceCustomerSnapshot {
  return {
    name: String(input?.name || '').trim() || 'Client',
    phone: String(input?.phone || '').trim() || undefined,
    email: String(input?.email || '').trim() || undefined,
    companyName: String(input?.companyName || '').trim() || undefined,
    billingAddress: String(input?.billingAddress || '').trim() || undefined,
  };
}

function sanitizeFilename(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'invoice';
}

function validateLineItems(rawItems: any, allowEmpty: boolean): { error?: string; items: Array<{ position: number; description: string; quantity: number; unitPrice: number }> } {
  if (rawItems === undefined || rawItems === null) {
    return allowEmpty ? { items: [] } : { error: 'At least one line item is required.' };
  }
  if (!Array.isArray(rawItems)) {
    return { error: 'items must be an array.' };
  }
  if (!allowEmpty && rawItems.length === 0) {
    return { error: 'At least one line item is required.' };
  }

  const normalized: Array<{ position: number; description: string; quantity: number; unitPrice: number }> = [];
  for (let i = 0; i < rawItems.length; i++) {
    const raw = rawItems[i];
    const description = String(raw?.description || '').trim();
    const quantity = Number(raw?.quantity ?? 1);
    const unitPrice = Number(raw?.unitPrice ?? 0);

    if (!allowEmpty && !description) {
      return { error: `Line item ${i + 1} requires a description.` };
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return { error: `Line item ${i + 1} quantity must be greater than 0.` };
    }
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      return { error: `Line item ${i + 1} unit price must be 0 or greater.` };
    }
    normalized.push({
      position: i,
      description: description || 'Service item',
      quantity: roundMoney(quantity),
      unitPrice: roundMoney(unitPrice),
    });
  }

  return { items: normalized };
}

function validateBillingTerms(billingTypeRaw: any, intervalRaw: any): {
  error?: string;
  billingType: InvoiceBillingType;
  recurringInterval: InvoiceRecurringInterval | null;
} {
  const billingType: InvoiceBillingType = billingTypeRaw === 'recurring' ? 'recurring' : 'one_time';
  if (billingType === 'one_time') {
    return { billingType: 'one_time', recurringInterval: null };
  }
  const interval = String(intervalRaw || '').trim().toLowerCase() as InvoiceRecurringInterval;
  if (!VALID_INTERVALS.has(interval)) {
    return {
      error: 'recurringInterval must be one of: weekly, monthly, quarterly, yearly.',
      billingType,
      recurringInterval: null,
    };
  }
  return { billingType: 'recurring', recurringInterval: interval };
}

function sanitizeStoragePath(invoice: Invoice): string {
  const year = (invoice.issueDate || '2026').slice(0, 4);
  const safeNum = sanitizeFilename(invoice.invoiceNumber || invoice.id);
  return `${year}/${safeNum}.pdf`;
}

// ─── GET /api/invoices ───
router.get('/', requireSessionAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const settings = await db.getSettings();
    await syncOverdueInvoices(settings.timezone);

    const statusParam = String(req.query.status || '').trim().toLowerCase();
    const leadIdParam = String(req.query.leadId || '').trim();
    const dealIdParam = String(req.query.dealId || '').trim();
    const searchParam = String(req.query.search || '').trim().toLowerCase();

    let invoices: Invoice[] = [];

    if (getSupabase()) {
      let query = getSupabase()!
        .from('invoices')
        .select('*')
        .order('created_at', { ascending: false });

      if (statusParam && statusParam !== 'all' && VALID_STATUSES.has(statusParam as InvoiceStatus)) {
        query = query.eq('status', statusParam);
      }
      if (leadIdParam) query = query.eq('lead_id', leadIdParam);
      if (dealIdParam) query = query.eq('deal_id', dealIdParam);

      const { data: rows, error } = await query;
      if (error) throw error;

      const invoiceIds = (rows || []).map(r => r.id);
      let itemsByInvoice: Record<string, any[]> = {};
      if (invoiceIds.length > 0) {
        const { data: itemRows, error: itemsErr } = await getSupabase()!
          .from('invoice_items')
          .select('*')
          .in('invoice_id', invoiceIds)
          .order('position', { ascending: true });
        if (itemsErr) throw itemsErr;
        for (const it of itemRows || []) {
          if (!itemsByInvoice[it.invoice_id]) itemsByInvoice[it.invoice_id] = [];
          itemsByInvoice[it.invoice_id].push(it);
        }
      }

      invoices = (rows || []).map(row => mapInvoiceRow(row, itemsByInvoice[row.id] || []));
    } else {
      invoices = memoryInvoices.filter(inv => {
        if (statusParam && statusParam !== 'all' && inv.status !== statusParam) return false;
        if (leadIdParam && inv.leadId !== leadIdParam) return false;
        if (dealIdParam && inv.dealId !== dealIdParam) return false;
        return true;
      });
    }

    if (searchParam) {
      invoices = invoices.filter(inv => {
        const hay = [
          inv.invoiceNumber || '',
          inv.customerSnapshot?.name || '',
          inv.customerSnapshot?.email || '',
          inv.customerSnapshot?.phone || '',
          inv.customerSnapshot?.companyName || '',
          inv.notes || '',
          ...inv.items.map(i => i.description),
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(searchParam);
      });
    }

    return res.json(invoices);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch invoices', message: err.message });
  }
});

// ─── GET /api/invoices/:id ───
router.get('/:id', requireSessionAuth, async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    return res.status(400).json({ error: 'Invalid invoice ID' });
  }
  try {
    const settings = await db.getSettings();
    await syncOverdueInvoices(settings.timezone);

    const invoice = await fetchInvoiceById(id);
    if (!invoice) {
      return res.status(404).json({ error: 'Not Found', message: 'Invoice not found.' });
    }
    return res.json(invoice);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch invoice', message: err.message });
  }
});

// ─── POST /api/invoices/draft ───
// Creates an unnumbered draft. If issueDate/dueDate are omitted, fills temporary dates
// in the business timezone so auto-save works before the date step is answered.
router.post('/draft', requireSessionAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const settings = await db.getSettings();
    const body = req.body || {};

    const tempToday = getBusinessDateString(settings.timezone);
    const issueDate = isValidIsoDate(body.issueDate) ? body.issueDate.trim() : tempToday;
    const dueDate = isValidIsoDate(body.dueDate)
      ? body.dueDate.trim()
      : addDaysToIsoDate(issueDate, 14);

    if (dueDate < issueDate) {
      return res.status(400).json({
        error: 'Validation Error',
        message: 'Due date cannot be earlier than issue date.',
      });
    }

    const billing = validateBillingTerms(body.billingType, body.recurringInterval);
    if (billing.error) {
      return res.status(400).json({ error: 'Validation Error', message: billing.error });
    }

    const itemsRes = validateLineItems(body.items, true);
    if (itemsRes.error) {
      return res.status(400).json({ error: 'Validation Error', message: itemsRes.error });
    }

    // Recompute totals strictly server-side (ignore any frontend-sent totals)
    const totals = computeInvoiceTotals(
      itemsRes.items,
      Number(body.discountAmount ?? 0),
      Number(body.taxRate ?? 0),
    );

    const leadId = body.leadId ? String(body.leadId).trim() : null;
    const dealId = body.dealId ? String(body.dealId).trim() : null;
    const replacesInvoiceId = body.replacesInvoiceId && UUID_RE.test(String(body.replacesInvoiceId))
      ? String(body.replacesInvoiceId)
      : null;

    const customerSnapshot = buildCustomerSnapshot(body.customerSnapshot);
    const issuerSnapshot = buildIssuerSnapshot(settings, body.issuerSnapshot);
    const currency = String(body.currency || settings.currency || 'USD').trim().toUpperCase().slice(0, 10);
    const paymentTerms = body.paymentTerms ? String(body.paymentTerms).trim() : 'Net 14';
    const notes = body.notes ? String(body.notes) : null;

    if (getSupabase()) {
      const { data: inserted, error: insertErr } = await getSupabase()!
        .from('invoices')
        .insert({
          lead_id: leadId,
          deal_id: dealId,
          replaces_invoice_id: replacesInvoiceId,
          invoice_number: null, // Strictly unassigned until issued
          status: 'draft',
          currency,
          subtotal: totals.subtotal,
          tax_rate: totals.taxRate,
          tax_amount: totals.taxAmount,
          discount_amount: totals.discountAmount,
          total_amount: totals.totalAmount,
          billing_type: billing.billingType,
          recurring_interval: billing.recurringInterval,
          issue_date: issueDate,
          due_date: dueDate,
          payment_terms: paymentTerms,
          customer_snapshot: customerSnapshot,
          issuer_snapshot: issuerSnapshot,
          notes,
        })
        .select('*')
        .single();

      if (insertErr) throw insertErr;

      let itemRows: any[] = [];
      if (totals.items.length > 0) {
        const { data: insertedItems, error: itemsErr } = await getSupabase()!
          .from('invoice_items')
          .insert(
            totals.items.map((it, idx) => ({
              invoice_id: inserted.id,
              position: idx,
              description: it.description,
              quantity: it.quantity,
              unit_price: it.unitPrice,
              total: it.total,
            })),
          )
          .select('*');
        if (itemsErr) throw itemsErr;
        itemRows = insertedItems || [];
      }

      return res.status(201).json(mapInvoiceRow(inserted, itemRows));
    }

    const nowIso = new Date().toISOString();
    const id = crypto.randomUUID();
    const draft: Invoice = {
      id,
      leadId,
      dealId,
      replacesInvoiceId,
      invoiceNumber: null,
      issueIdempotencyKey: null,
      status: 'draft',
      currency,
      subtotal: totals.subtotal,
      taxRate: totals.taxRate,
      taxAmount: totals.taxAmount,
      discountAmount: totals.discountAmount,
      totalAmount: totals.totalAmount,
      billingType: billing.billingType,
      recurringInterval: billing.recurringInterval,
      issueDate,
      dueDate,
      paymentTerms,
      customerSnapshot,
      issuerSnapshot,
      notes,
      cancellationReason: null,
      pdfStoragePath: null,
      issuedAt: null,
      paidAt: null,
      cancelledAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      items: totals.items.map((it, idx) => ({
        ...it,
        id: crypto.randomUUID(),
        invoiceId: id,
        position: idx,
      })),
    };
    memoryInvoices.unshift(draft);
    return res.status(201).json(draft);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to create draft invoice', message: err.message });
  }
});

// ─── PATCH /api/invoices/:id/draft ───
// Updates/auto-saves a DRAFT ONLY. Issued invoices are immutable.
router.patch('/:id/draft', requireSessionAuth, async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    return res.status(400).json({ error: 'Invalid invoice ID' });
  }
  try {
    const existing = await fetchInvoiceById(id);
    if (!existing) {
      return res.status(404).json({ error: 'Not Found', message: 'Invoice not found.' });
    }
    if (existing.status !== 'draft' || existing.issuedAt) {
      return res.status(409).json({
        error: 'Immutable Invoice',
        message: 'Issued invoices cannot be edited. Cancel and create a replacement invoice instead.',
      });
    }

    const settings = await db.getSettings();
    const body = req.body || {};

    const issueDate = body.issueDate !== undefined && isValidIsoDate(body.issueDate)
      ? body.issueDate.trim()
      : existing.issueDate;
    const dueDate = body.dueDate !== undefined && isValidIsoDate(body.dueDate)
      ? body.dueDate.trim()
      : existing.dueDate;

    if (dueDate < issueDate) {
      return res.status(400).json({
        error: 'Validation Error',
        message: 'Due date cannot be earlier than issue date.',
      });
    }

    const billing = validateBillingTerms(
      body.billingType ?? existing.billingType,
      body.recurringInterval !== undefined ? body.recurringInterval : existing.recurringInterval,
    );
    if (billing.error) {
      return res.status(400).json({ error: 'Validation Error', message: billing.error });
    }

    const rawItems = body.items !== undefined ? body.items : existing.items;
    const itemsRes = validateLineItems(rawItems, true);
    if (itemsRes.error) {
      return res.status(400).json({ error: 'Validation Error', message: itemsRes.error });
    }

    const discountInput = body.discountAmount !== undefined ? Number(body.discountAmount) : existing.discountAmount;
    const taxRateInput = body.taxRate !== undefined ? Number(body.taxRate) : existing.taxRate;

    if (!Number.isFinite(discountInput) || discountInput < 0) {
      return res.status(400).json({ error: 'Validation Error', message: 'Discount must be 0 or greater.' });
    }
    if (!Number.isFinite(taxRateInput) || taxRateInput < 0 || taxRateInput > 100) {
      return res.status(400).json({ error: 'Validation Error', message: 'Tax rate must be between 0 and 100.' });
    }

    // Recompute totals strictly server-side
    const totals = computeInvoiceTotals(itemsRes.items, discountInput, taxRateInput);
    const customerSnapshot = body.customerSnapshot
      ? buildCustomerSnapshot({ ...existing.customerSnapshot, ...body.customerSnapshot })
      : existing.customerSnapshot;
    const issuerSnapshot = body.issuerSnapshot
      ? buildIssuerSnapshot(settings, { ...existing.issuerSnapshot, ...body.issuerSnapshot })
      : existing.issuerSnapshot;
    const currency = body.currency
      ? String(body.currency).trim().toUpperCase().slice(0, 10)
      : existing.currency;
    const paymentTerms = body.paymentTerms !== undefined
      ? (String(body.paymentTerms || '').trim() || null)
      : existing.paymentTerms;
    const notes = body.notes !== undefined
      ? (String(body.notes || '') || null)
      : existing.notes;

    if (getSupabase()) {
      const { data: updated, error: updErr } = await getSupabase()!
        .from('invoices')
        .update({
          currency,
          subtotal: totals.subtotal,
          tax_rate: totals.taxRate,
          tax_amount: totals.taxAmount,
          discount_amount: totals.discountAmount,
          total_amount: totals.totalAmount,
          billing_type: billing.billingType,
          recurring_interval: billing.recurringInterval,
          issue_date: issueDate,
          due_date: dueDate,
          payment_terms: paymentTerms,
          customer_snapshot: customerSnapshot,
          issuer_snapshot: issuerSnapshot,
          notes,
        })
        .eq('id', id)
        .eq('status', 'draft')
        .select('*')
        .single();

      if (updErr) throw updErr;

      if (body.items !== undefined) {
        const { error: delErr } = await getSupabase()!
          .from('invoice_items')
          .delete()
          .eq('invoice_id', id);
        if (delErr) throw delErr;

        if (totals.items.length > 0) {
          const { error: insErr } = await getSupabase()!
            .from('invoice_items')
            .insert(
              totals.items.map((it, idx) => ({
                invoice_id: id,
                position: idx,
                description: it.description,
                quantity: it.quantity,
                unit_price: it.unitPrice,
                total: it.total,
              })),
            );
          if (insErr) throw insErr;
        }
      }

      const fresh = await fetchInvoiceById(id);
      return res.json(fresh || mapInvoiceRow(updated, []));
    }

    const idx = memoryInvoices.findIndex(inv => inv.id === id);
    const updatedLocal: Invoice = {
      ...existing,
      currency,
      subtotal: totals.subtotal,
      taxRate: totals.taxRate,
      taxAmount: totals.taxAmount,
      discountAmount: totals.discountAmount,
      totalAmount: totals.totalAmount,
      billingType: billing.billingType,
      recurringInterval: billing.recurringInterval,
      issueDate,
      dueDate,
      paymentTerms,
      customerSnapshot,
      issuerSnapshot,
      notes,
      updatedAt: new Date().toISOString(),
      items: body.items !== undefined
        ? totals.items.map((it, i) => ({
            ...it,
            id: crypto.randomUUID(),
            invoiceId: id,
            position: i,
          }))
        : existing.items,
    };
    memoryInvoices[idx] = updatedLocal;
    return res.json(updatedLocal);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update draft invoice', message: err.message });
  }
});

// ─── DELETE /api/invoices/:id/draft ───
router.delete('/:id/draft', requireSessionAuth, async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    return res.status(400).json({ error: 'Invalid invoice ID' });
  }
  try {
    const existing = await fetchInvoiceById(id);
    if (!existing) {
      return res.status(404).json({ error: 'Not Found', message: 'Invoice not found.' });
    }
    if (existing.status !== 'draft' || existing.issuedAt) {
      return res.status(409).json({
        error: 'Immutable Invoice',
        message: 'Issued invoices cannot be deleted. Cancel the invoice instead.',
      });
    }

    if (getSupabase()) {
      const { error } = await getSupabase()!
        .from('invoices')
        .delete()
        .eq('id', id)
        .eq('status', 'draft');
      if (error) throw error;
    } else {
      const idx = memoryInvoices.findIndex(inv => inv.id === id);
      if (idx !== -1) memoryInvoices.splice(idx, 1);
    }

    return res.json({ success: true, message: 'Draft deleted.' });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to delete draft', message: err.message });
  }
});

// ─── POST /api/invoices/:id/issue ───
// Atomic, idempotent issuance: requires confirmed dates, passes business-timezone year & issue date,
// allocates invoice number ONLY here, generates PDF with pdf-lib, and uploads to private Storage bucket.
router.post('/:id/issue', requireSessionAuth, async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    return res.status(400).json({ error: 'Invalid invoice ID' });
  }

  try {
    const existing = await fetchInvoiceById(id);
    if (!existing) {
      return res.status(404).json({ error: 'Not Found', message: 'Invoice not found.' });
    }

    const settings = await db.getSettings();
    const body = req.body || {};

    // Idempotent shortcut if already issued/paid/overdue (ensure PDF exists if previously failed upload)
    if (existing.status === 'issued' || existing.status === 'paid' || existing.status === 'overdue') {
      if (getSupabase() && !existing.pdfStoragePath) {
        try {
          const pdfBuf = await generateInvoicePdfBuffer(existing, {
            logoUrl: settings.logoUrl,
            industry: settings.industry,
          });
          const storagePath = sanitizeStoragePath(existing);
          const { error: upErr } = await getSupabase()!.storage
            .from(STORAGE_BUCKET)
            .upload(storagePath, pdfBuf, { contentType: 'application/pdf', upsert: true });
          if (!upErr) {
            await getSupabase()!
              .from('invoices')
              .update({ pdf_storage_path: storagePath })
              .eq('id', id)
              .is('pdf_storage_path', null);
            existing.pdfStoragePath = storagePath;
          }
        } catch {
          // Best-effort PDF backfill; invoice itself stays validly issued
        }
      }
      return res.json(existing);
    }

    if (existing.status === 'cancelled') {
      return res.status(409).json({
        error: 'Validation Error',
        message: 'Cannot issue a cancelled invoice.',
      });
    }

    if (body.confirmDates !== true) {
      return res.status(400).json({
        error: 'Dates Not Confirmed',
        message: 'Please confirm the issue date and due date before issuing this invoice.',
      });
    }

    const issueDate = isValidIsoDate(body.issueDate) ? body.issueDate.trim() : existing.issueDate;
    const dueDate = isValidIsoDate(body.dueDate) ? body.dueDate.trim() : existing.dueDate;

    if (!isValidIsoDate(issueDate) || !isValidIsoDate(dueDate)) {
      return res.status(400).json({
        error: 'Validation Error',
        message: 'Valid issueDate and dueDate (YYYY-MM-DD) are required.',
      });
    }
    if (dueDate < issueDate) {
      return res.status(400).json({
        error: 'Validation Error',
        message: 'Due date cannot be earlier than issue date.',
      });
    }

    if (!existing.items || existing.items.length === 0) {
      return res.status(400).json({
        error: 'Validation Error',
        message: 'Add at least one line item before issuing this invoice.',
      });
    }

    const totalsCheck = computeInvoiceTotals(
      existing.items,
      existing.discountAmount,
      existing.taxRate,
    );
    if (totalsCheck.discountAmount > totalsCheck.subtotal) {
      return res.status(400).json({
        error: 'Validation Error',
        message: 'Discount amount cannot exceed subtotal.',
      });
    }

    const idempotencyKey =
      String(body.idempotencyKey || req.header('Idempotency-Key') || '').trim() ||
      `issue-${id}`;

    // Use business-timezone year derived from the confirmed issue date (or business today)
    const businessYear = Number(issueDate.slice(0, 4)) || getBusinessYear(settings.timezone);

    let issuedInvoice: Invoice;

    if (getSupabase()) {
      // Persist confirmed due date on the draft right before atomic issue RPC
      if (dueDate !== existing.dueDate || issueDate !== existing.issueDate) {
        const { error: dateErr } = await getSupabase()!
          .from('invoices')
          .update({ issue_date: issueDate, due_date: dueDate })
          .eq('id', id)
          .eq('status', 'draft');
        if (dateErr) throw dateErr;
      }

      const { error: rpcErr } = await getSupabase()!.rpc('rpc_issue_invoice', {
        p_invoice_id: id,
        p_issue_idempotency_key: idempotencyKey,
        p_prefix: 'INV',
        p_year: businessYear,
        p_issue_date: issueDate,
      });
      if (rpcErr) {
        return res.status(400).json({
          error: 'Issue Failed',
          message: rpcErr.message || 'Unable to issue invoice.',
        });
      }

      const fresh = await fetchInvoiceById(id);
      if (!fresh) throw new Error('Issued invoice could not be reloaded.');
      issuedInvoice = fresh;

      // Generate PDF & upload to private Supabase Storage bucket
      if (!issuedInvoice.pdfStoragePath) {
        const pdfBuf = await generateInvoicePdfBuffer(issuedInvoice, {
          logoUrl: settings.logoUrl,
          industry: settings.industry,
        });
        const storagePath = sanitizeStoragePath(issuedInvoice);
        const { error: upErr } = await getSupabase()!.storage
          .from(STORAGE_BUCKET)
          .upload(storagePath, pdfBuf, {
            contentType: 'application/pdf',
            upsert: true,
          });
        if (upErr) {
          console.error('[Invoices] PDF upload failed:', upErr);
        } else {
          await getSupabase()!
            .from('invoices')
            .update({ pdf_storage_path: storagePath })
            .eq('id', id)
            .is('pdf_storage_path', null);
          issuedInvoice.pdfStoragePath = storagePath;
        }
      }
    } else {
      // In-memory fallback for isolated tests
      const sameYearCount = memoryInvoices.filter(
        inv => inv.invoiceNumber?.startsWith(`INV-${businessYear}-`),
      ).length;
      const number = `INV-${businessYear}-${String(sameYearCount + 1).padStart(4, '0')}`;
      const nowIso = new Date().toISOString();
      const idx = memoryInvoices.findIndex(inv => inv.id === id);
      issuedInvoice = {
        ...existing,
        invoiceNumber: number,
        issueIdempotencyKey: idempotencyKey,
        issueDate,
        dueDate,
        subtotal: totalsCheck.subtotal,
        taxAmount: totalsCheck.taxAmount,
        totalAmount: totalsCheck.totalAmount,
        status: 'issued',
        issuedAt: nowIso,
        updatedAt: nowIso,
        items: totalsCheck.items,
      };
      memoryInvoices[idx] = issuedInvoice;
      if (issuedInvoice.dealId) {
        await db.setDealInvoiceDecision(issuedInvoice.dealId, 'generated');
      }
    }

    if (issuedInvoice.leadId) {
      await db.insertActivity({
        id: `act-${Date.now()}-inv`,
        leadId: issuedInvoice.leadId,
        type: 'deal',
        description: `Invoice issued: ${issuedInvoice.invoiceNumber} (${issuedInvoice.currency} ${issuedInvoice.totalAmount.toFixed(2)})`,
        date: new Date().toISOString(),
        metadata: { invoiceId: issuedInvoice.id, invoiceNumber: issuedInvoice.invoiceNumber },
      });
    }

    return res.json(issuedInvoice);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to issue invoice', message: err.message });
  }
});

// ─── POST /api/invoices/:id/mark-paid ───
// Requires explicit confirmation flag; paid status is permanent and cannot be undone.
router.post('/:id/mark-paid', requireSessionAuth, async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    return res.status(400).json({ error: 'Invalid invoice ID' });
  }
  if (req.body?.confirmPermanent !== true) {
    return res.status(400).json({
      error: 'Confirmation Required',
      message: 'Please confirm that marking this invoice as Paid cannot be undone.',
    });
  }

  try {
    const existing = await fetchInvoiceById(id);
    if (!existing) {
      return res.status(404).json({ error: 'Not Found', message: 'Invoice not found.' });
    }
    if (existing.status === 'paid') {
      return res.json(existing);
    }
    if (existing.status !== 'issued' && existing.status !== 'overdue') {
      return res.status(409).json({
        error: 'Invalid Transition',
        message: `Only issued or overdue invoices can be marked as paid (current status: ${existing.status}).`,
      });
    }

    const nowIso = new Date().toISOString();
    if (getSupabase()) {
      const { error } = await getSupabase()!
        .from('invoices')
        .update({ status: 'paid', paid_at: nowIso })
        .eq('id', id)
        .in('status', ['issued', 'overdue']);
      if (error) throw error;
      const fresh = await fetchInvoiceById(id);
      if (fresh?.leadId) {
        await db.insertActivity({
          id: `act-${Date.now()}-paid`,
          leadId: fresh.leadId,
          type: 'status_change',
          description: `Invoice marked Paid: ${fresh.invoiceNumber}`,
          date: nowIso,
          metadata: { invoiceId: fresh.id, invoiceNumber: fresh.invoiceNumber },
        });
      }
      return res.json(fresh);
    }

    const idx = memoryInvoices.findIndex(inv => inv.id === id);
    memoryInvoices[idx] = { ...existing, status: 'paid', paidAt: nowIso, updatedAt: nowIso };
    return res.json(memoryInvoices[idx]);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to mark invoice as paid', message: err.message });
  }
});

// ─── POST /api/invoices/:id/cancel ───
router.post('/:id/cancel', requireSessionAuth, async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    return res.status(400).json({ error: 'Invalid invoice ID' });
  }
  const reason = String(req.body?.reason || '').trim() || null;

  try {
    const existing = await fetchInvoiceById(id);
    if (!existing) {
      return res.status(404).json({ error: 'Not Found', message: 'Invoice not found.' });
    }
    if (existing.status === 'cancelled') {
      return res.json(existing);
    }
    if (existing.status === 'paid') {
      return res.status(409).json({
        error: 'Invalid Transition',
        message: 'Paid invoices cannot be cancelled.',
      });
    }

    const nowIso = new Date().toISOString();
    if (getSupabase()) {
      const { error } = await getSupabase()!
        .from('invoices')
        .update({
          status: 'cancelled',
          cancelled_at: nowIso,
          cancellation_reason: reason,
        })
        .eq('id', id)
        .in('status', ['draft', 'issued', 'overdue']);
      if (error) throw error;
      const fresh = await fetchInvoiceById(id);
      if (fresh?.leadId) {
        await db.insertActivity({
          id: `act-${Date.now()}-inv-cancel`,
          leadId: fresh.leadId,
          type: 'status_change',
          description: `Invoice cancelled: ${fresh.invoiceNumber || 'Draft'}${reason ? ` (${reason})` : ''}`,
          date: nowIso,
          metadata: { invoiceId: fresh.id },
        });
      }
      return res.json(fresh);
    }

    const idx = memoryInvoices.findIndex(inv => inv.id === id);
    memoryInvoices[idx] = {
      ...existing,
      status: 'cancelled',
      cancelledAt: nowIso,
      cancellationReason: reason,
      updatedAt: nowIso,
    };
    return res.json(memoryInvoices[idx]);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to cancel invoice', message: err.message });
  }
});

// ─── POST /api/invoices/:id/replace ───
// Cancel & replace correction workflow: cancels original (if still active) and creates
// a new unnumbered draft linked via replaces_invoice_id with copied financial details.
router.post('/:id/replace', requireSessionAuth, async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    return res.status(400).json({ error: 'Invalid invoice ID' });
  }
  const reason = String(req.body?.reason || '').trim() || 'Replaced with corrected invoice';

  try {
    const original = await fetchInvoiceById(id);
    if (!original) {
      return res.status(404).json({ error: 'Not Found', message: 'Invoice not found.' });
    }
    if (original.status === 'paid') {
      return res.status(409).json({
        error: 'Invalid Transition',
        message: 'Paid invoices cannot be cancelled or replaced.',
      });
    }
    if (original.status === 'draft') {
      return res.status(409).json({
        error: 'Already Editable',
        message: 'Draft invoices can be edited directly without replacing.',
      });
    }

    const settings = await db.getSettings();
    const nowIso = new Date().toISOString();
    const tempToday = getBusinessDateString(settings.timezone);
    const tempDue = addDaysToIsoDate(tempToday, 14);

    if (original.status !== 'cancelled') {
      if (getSupabase()) {
        const { error: cancelErr } = await getSupabase()!
          .from('invoices')
          .update({
            status: 'cancelled',
            cancelled_at: nowIso,
            cancellation_reason: reason,
          })
          .eq('id', id)
          .in('status', ['issued', 'overdue']);
        if (cancelErr) throw cancelErr;
      } else {
        const idx = memoryInvoices.findIndex(inv => inv.id === id);
        memoryInvoices[idx] = {
          ...original,
          status: 'cancelled',
          cancelledAt: nowIso,
          cancellationReason: reason,
          updatedAt: nowIso,
        };
      }
    }

    // Recompute totals from copied items
    const totals = computeInvoiceTotals(
      original.items,
      original.discountAmount,
      original.taxRate,
    );

    if (getSupabase()) {
      const { data: inserted, error: insErr } = await getSupabase()!
        .from('invoices')
        .insert({
          lead_id: original.leadId,
          deal_id: original.dealId,
          replaces_invoice_id: original.id,
          invoice_number: null,
          status: 'draft',
          currency: original.currency,
          subtotal: totals.subtotal,
          tax_rate: totals.taxRate,
          tax_amount: totals.taxAmount,
          discount_amount: totals.discountAmount,
          total_amount: totals.totalAmount,
          billing_type: original.billingType,
          recurring_interval: original.recurringInterval,
          issue_date: tempToday,
          due_date: tempDue,
          payment_terms: original.paymentTerms,
          customer_snapshot: original.customerSnapshot,
          issuer_snapshot: buildIssuerSnapshot(settings),
          notes: original.notes,
        })
        .select('*')
        .single();
      if (insErr) throw insErr;

      if (totals.items.length > 0) {
        const { error: itemsErr } = await getSupabase()!
          .from('invoice_items')
          .insert(
            totals.items.map((it, idx) => ({
              invoice_id: inserted.id,
              position: idx,
              description: it.description,
              quantity: it.quantity,
              unit_price: it.unitPrice,
              total: it.total,
            })),
          );
        if (itemsErr) throw itemsErr;
      }

      const fresh = await fetchInvoiceById(inserted.id);
      return res.status(201).json(fresh);
    }

    const newId = crypto.randomUUID();
    const replacement: Invoice = {
      ...original,
      id: newId,
      replacesInvoiceId: original.id,
      invoiceNumber: null,
      issueIdempotencyKey: null,
      status: 'draft',
      issueDate: tempToday,
      dueDate: tempDue,
      cancellationReason: null,
      pdfStoragePath: null,
      issuedAt: null,
      paidAt: null,
      cancelledAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      items: totals.items.map((it, idx) => ({
        ...it,
        id: crypto.randomUUID(),
        invoiceId: newId,
        position: idx,
      })),
    };
    memoryInvoices.unshift(replacement);
    return res.status(201).json(replacement);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to replace invoice', message: err.message });
  }
});

// ─── GET /api/invoices/:id/pdf ───
// Authenticated PDF stream from private Supabase Storage bucket (or freshly generated for drafts/fallback).
router.get('/:id/pdf', requireSessionAuth, async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    return res.status(400).json({ error: 'Invalid invoice ID' });
  }

  try {
    const invoice = await fetchInvoiceById(id);
    if (!invoice) {
      return res.status(404).json({ error: 'Not Found', message: 'Invoice not found.' });
    }

    let pdfBuffer: Buffer | null = null;
    if (getSupabase() && invoice.pdfStoragePath) {
      const { data, error } = await getSupabase()!.storage
        .from(STORAGE_BUCKET)
        .download(invoice.pdfStoragePath);
      if (!error && data) {
        const arrayBuf = await data.arrayBuffer();
        pdfBuffer = Buffer.from(arrayBuf);
      }
    }

    if (!pdfBuffer) {
      const settings = await db.getSettings();
      pdfBuffer = await generateInvoicePdfBuffer(invoice, {
        logoUrl: settings.logoUrl,
        industry: settings.industry,
      });
    }

    const disposition = req.query.download === '1' ? 'attachment' : 'inline';
    const fileLabel = sanitizeFilename(invoice.invoiceNumber || `draft-${invoice.id.slice(0, 8)}`);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${disposition}; filename="${fileLabel}.pdf"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    return res.send(pdfBuffer);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to load invoice PDF', message: err.message });
  }
});

export default router;
