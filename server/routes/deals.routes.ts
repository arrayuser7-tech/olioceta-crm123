import { Router } from 'express';
import { db } from '../db';
import { requireAnyAuth, type AuthenticatedRequest } from '../middleware/auth';
import { buildOutboxEvent, outboxDispatcher } from '../services/outbox.service';
import type { Deal, ActivityEvent, DealStatus, Lead } from '../../src/types';
import { resolveLeadStatus } from '../../src/utils/leadStatus';
import { findMatchingLead, doesDealBelongToLead, phonesMatch } from '../../src/utils/entityMatching';

const router = Router();

const ALLOWED_DEAL_FIELDS = [
  'leadId', 'appointmentId', 'customerName', 'customerPhone', 'contractValue',
  'potentialValue', 'status', 'lossReason', 'aiSummary',
  'createdDate', 'closedDate', 'followUpDate',
];

// List deals (excludes soft-deleted rows by default)
router.get('/deals', requireAnyAuth(['deals:read', 'deals:write']), async (req, res) => {
  try {
    const includeDeleted = req.query.includeDeleted === 'true';
    const deals = await db.getDeals(includeDeleted);
    return res.json(deals);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch deals', message: err.message });
  }
});

// Create deal / job
router.post('/deals', requireAnyAuth(['deals:write']), async (req: AuthenticatedRequest, res) => {
  const body = req.body;
  if (!body.customerName || !String(body.customerName).trim()) {
    return res.status(400).json({ error: 'Validation Error', message: 'customerName is required.' });
  }

  try {
    const now = new Date().toISOString();
    const today = now.split('T')[0];
    const isWon = body.status === 'won';
    const name = String(body.customerName).trim();
    const phone = String(body.customerPhone || body.phone || '').trim();

    const [allLeads, allAppointments] = await Promise.all([
      db.getLeads(true),
      db.getAppointments(false),
    ]);

    const linkedApt = body.appointmentId
      ? allAppointments.find(a => a.id === body.appointmentId && !a.isDeleted)
      : undefined;

    let matchedLead: Lead | undefined;
    let resolvedLeadId = body.leadId || '';

    if (resolvedLeadId) {
      const explicitLead = allLeads.find(l => l.id === resolvedLeadId && !l.isDeleted);
      if (explicitLead) {
        if (phone && explicitLead.phone && !phonesMatch(phone, explicitLead.phone)) {
          matchedLead = findMatchingLead(allLeads, { name, phone });
          if (!matchedLead) {
            return res.status(400).json({
              error: 'Lead Mismatch',
              message: `Lead "${resolvedLeadId}" phone does not match "${phone}".`,
            });
          }
          resolvedLeadId = matchedLead.id;
        } else {
          matchedLead = explicitLead;
          resolvedLeadId = explicitLead.id;
        }
      } else if (linkedApt) {
        matchedLead = findMatchingLead(allLeads, {
          leadId: linkedApt.leadId,
          name: linkedApt.customerName,
          phone: linkedApt.customerPhone || phone,
        });
        resolvedLeadId = matchedLead?.id || linkedApt.leadId || '';
      } else {
        matchedLead = findMatchingLead(allLeads, { name, phone });
        if (matchedLead) {
          resolvedLeadId = matchedLead.id;
        } else {
          return res.status(400).json({
            error: 'Invalid leadId',
            message: `Lead "${resolvedLeadId}" does not exist. Provide a valid leadId or Name + Phone.`,
          });
        }
      }
    } else if (linkedApt) {
      matchedLead = findMatchingLead(allLeads, {
        leadId: linkedApt.leadId,
        name: linkedApt.customerName,
        phone: linkedApt.customerPhone || phone,
      });
      resolvedLeadId = matchedLead?.id || linkedApt.leadId || '';
    } else {
      matchedLead = findMatchingLead(allLeads, { name, phone });
      if (matchedLead) {
        resolvedLeadId = matchedLead.id;
      } else if (phone) {
        // Auto-create a lead when a valid Name + Phone is supplied for a brand-new customer deal
        const dealStatus = (body.status || 'pending') as DealStatus;
        const newLead: Lead = {
          id: `lead-${Date.now()}`,
          name,
          phone,
          email: body.customerEmail || '',
          source: 'manual',
          status: dealStatus === 'won' ? 'won' : dealStatus === 'lost' ? 'lost' : 'dealed',
          temperature: dealStatus === 'won' ? 'hot' : 'warm',
          pipelineStage: dealStatus === 'won' ? 'deal_won' : 'follow_up',
          stageHistory: dealStatus === 'won' ? ['leads', 'deal_won'] : ['leads', 'follow_up'],
          dateReceived: now,
          lastActivity: now,
          aiSummary: `Auto-created lead from deal creation.`,
          notes: [],
          firstTouchSource: 'manual',
          lastTouchSource: 'manual',
          isDeleted: false,
        };
        matchedLead = await db.insertLead(newLead);
        resolvedLeadId = matchedLead.id;
      } else {
        return res.status(400).json({
          error: 'Validation Error',
          message: 'Customer phone number or linked lead/appointment is required so deals never connect by name alone.',
        });
      }
    }

    const resolvedPhone = phone || matchedLead?.phone || linkedApt?.customerPhone || undefined;

    const newDeal: Deal = {
      id: body.id || `deal-${Date.now()}`,
      leadId: resolvedLeadId,
      appointmentId: linkedApt?.id || body.appointmentId || undefined,
      customerName: name,
      customerPhone: resolvedPhone,
      contractValue: Number(body.contractValue || 0),
      potentialValue: Number(body.potentialValue || body.contractValue || 0),
      status: (body.status || 'pending') as DealStatus,
      lossReason: body.lossReason || undefined,
      aiSummary: body.aiSummary || `Deal created for ${name}`,
      createdDate: body.createdDate || today,
      closedDate: isWon ? (body.closedDate || today) : undefined,
      followUpDate: body.followUpDate || undefined,
      isDeleted: false,
    };

    const isManual = Boolean(req.isManualOwnerAction);
    const outboxEvent = isManual ? buildOutboxEvent({
      eventName: 'deal.created',
      recordType: 'deal',
      recordId: newDeal.id,
      completeRecord: newDeal,
      metadata: { createdBy: req.user?.role || 'owner' },
    }) : undefined;

    const saved = await db.saveDealWithOutbox(newDeal, outboxEvent);

    const [freshLeads, freshApts, freshDeals] = await Promise.all([
      db.getLeads(true),
      db.getAppointments(false),
      db.getDeals(false),
    ]);
    const affectedLeads = freshLeads.filter(l =>
      !l.isDeleted && (l.id === saved.leadId || doesDealBelongToLead(saved, l, freshApts))
    );

    for (const lead of affectedLeads) {
      const nextStatus = resolveLeadStatus(lead, freshApts, freshDeals, { forceFromEntities: true });
      const history = lead.stageHistory || [lead.pipelineStage];
      const newHistory = isWon && !history.includes('deal_won')
        ? [...history, 'deal_won' as const]
        : history;
      await db.updateLead(lead.id, {
        status: nextStatus,
        ...(isWon ? { pipelineStage: 'deal_won', stageHistory: newHistory } : {}),
        lastActivity: now,
      });
    }

    if (saved.leadId || affectedLeads[0]) {
      const act: ActivityEvent = {
        id: `act-${Date.now()}`,
        leadId: saved.leadId || affectedLeads[0].id,
        type: 'deal',
        description: isWon
          ? `Deal finalized as WON for ${newDeal.customerName} ($${newDeal.contractValue.toLocaleString()})`
          : `Deal created for ${newDeal.customerName} (${newDeal.status})`,
        date: now,
        metadata: {
          dealId: saved.id,
          value: newDeal.contractValue,
          customerName: saved.customerName,
          customerPhone: saved.customerPhone,
        },
      };
      await db.insertActivity(act);
    }

    if (isManual) {
      outboxDispatcher.triggerNow().catch(() => {});
    }

    return res.status(201).json(saved);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to create deal', message: err.message });
  }
});

// Update deal / job
router.patch('/deals/:id', requireAnyAuth(['deals:write']), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  try {
    const deals = await db.getDeals(true);
    const existing = deals.find(d => d.id === id);
    if (!existing || existing.isDeleted) {
      return res.status(404).json({ error: 'Not Found', message: `Deal ${id} not found.` });
    }

    const patch: Record<string, any> = {};
    const changedFields: string[] = [];
    for (const key of ALLOWED_DEAL_FIELDS) {
      if (req.body[key] !== undefined) {
        patch[key] = req.body[key];
        if (req.body[key] !== (existing as any)[key]) {
          changedFields.push(key);
        }
      }
    }

    const updatedDeal: Deal = {
      ...existing,
      ...patch,
    };

    const isManual = Boolean(req.isManualOwnerAction);
    const outboxEvent = (isManual && changedFields.length > 0) ? buildOutboxEvent({
      eventName: 'deal.updated',
      recordType: 'deal',
      recordId: id,
      completeRecord: updatedDeal,
      metadata: { changedFields, updatedBy: req.user?.role || 'owner' },
    }) : undefined;

    const saved = await db.saveDealWithOutbox(updatedDeal, outboxEvent);

    const now = new Date().toISOString();
    const [allLeads, allApts, allDeals] = await Promise.all([
      db.getLeads(true),
      db.getAppointments(false),
      db.getDeals(false),
    ]);
    const affectedLeads = allLeads.filter(l =>
      !l.isDeleted && (l.id === saved.leadId || doesDealBelongToLead(saved, l, allApts))
    );
    for (const lead of affectedLeads) {
      const nextStatus = resolveLeadStatus(lead, allApts, allDeals, { forceFromEntities: true });
      const history = lead.stageHistory || [lead.pipelineStage];
      if (saved.status === 'won') {
        const newHistory = history.includes('deal_won') ? history : [...history, 'deal_won' as const];
        await db.updateLead(lead.id, {
          status: nextStatus,
          pipelineStage: 'deal_won',
          stageHistory: newHistory,
          lastActivity: now,
        });
      } else if (lead.pipelineStage === 'deal_won') {
        const prevStage = history.filter(s => s !== 'deal_won').slice(-1)[0] || 'meeting_booked';
        await db.updateLead(lead.id, {
          status: nextStatus,
          pipelineStage: prevStage as any,
          lastActivity: now,
        });
      } else if (lead.status !== nextStatus) {
        await db.updateLead(lead.id, {
          status: nextStatus,
          lastActivity: now,
        });
      }
    }

    if (isManual && outboxEvent) {
      outboxDispatcher.triggerNow().catch(() => {});
    }

    return res.json(saved);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update deal', message: err.message });
  }
});

// Record invoice decision for a won deal (pending | generated | ignored)
router.patch('/deals/:id/invoice-decision', requireAnyAuth(['deals:write']), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const decision = String(req.body?.invoiceDecision || '').trim();
  if (!['pending', 'generated', 'ignored'].includes(decision)) {
    return res.status(400).json({
      error: 'Validation Error',
      message: 'invoiceDecision must be one of: pending, generated, ignored.',
    });
  }
  try {
    const updated = await db.setDealInvoiceDecision(id, decision as any);
    if (!updated) {
      return res.status(404).json({ error: 'Not Found', message: `Deal ${id} not found.` });
    }
    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update invoice decision', message: err.message });
  }
});

// Soft Delete Deal / Job
router.delete('/deals/:id', requireAnyAuth(['deals:write']), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  try {
    const deals = await db.getDeals(true);
    const existing = deals.find(d => d.id === id);
    if (!existing || existing.isDeleted) {
      return res.status(404).json({ error: 'Not Found', message: `Deal ${id} not found.` });
    }

    const now = new Date().toISOString();
    const deletedRecord = { ...existing, isDeleted: true, deletedAt: now };

    const isManual = Boolean(req.isManualOwnerAction);
    const outboxEvent = isManual ? buildOutboxEvent({
      eventName: 'deal.deleted',
      recordType: 'deal',
      recordId: id,
      completeRecord: deletedRecord,
      metadata: { deletedAt: now, deletedBy: req.user?.role || 'owner' },
    }) : undefined;

    await db.softDeleteWithOutbox('deals', id, outboxEvent);

    const [allLeads, allApts] = await Promise.all([db.getLeads(true), db.getAppointments(false)]);
    const affectedLeads = allLeads.filter(l =>
      !l.isDeleted && (l.id === existing.leadId || doesDealBelongToLead(existing, l, allApts))
    );
    for (const lead of affectedLeads) {
      await db.syncLeadLifecycleStatus(lead.id, { forceFromEntities: true });
    }

    if (isManual) {
      outboxDispatcher.triggerNow().catch(() => {});
    }

    return res.json({ success: true, message: `Deal ${id} soft-deleted.`, deletedAt: now });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to delete deal', message: err.message });
  }
});

export default router;
