import { Router } from 'express';
import { db } from '../db';
import { requireAnyAuth, type AuthenticatedRequest } from '../middleware/auth';
import { buildOutboxEvent, outboxDispatcher } from '../services/outbox.service';
import type { Deal, ActivityEvent, DealStatus } from '../../src/types';
import { resolveLeadStatus } from '../../src/utils/leadStatus';

const router = Router();

const ALLOWED_DEAL_FIELDS = [
  'leadId', 'appointmentId', 'customerName', 'contractValue',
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
  if (!body.customerName) {
    return res.status(400).json({ error: 'Validation Error', message: 'customerName is required.' });
  }

  try {
    const now = new Date().toISOString();
    const today = now.split('T')[0];
    const isWon = body.status === 'won';

    const newDeal: Deal = {
      id: body.id || `deal-${Date.now()}`,
      leadId: body.leadId || '',
      appointmentId: body.appointmentId || undefined,
      customerName: body.customerName.trim(),
      contractValue: Number(body.contractValue || 0),
      potentialValue: Number(body.potentialValue || body.contractValue || 0),
      status: (body.status || 'pending') as DealStatus,
      lossReason: body.lossReason || undefined,
      aiSummary: body.aiSummary || `Deal created for ${body.customerName}`,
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

    if (saved.leadId) {
      const [allLeads, allApts, allDeals] = await Promise.all([
        db.getLeads(true),
        db.getAppointments(false),
        db.getDeals(false),
      ]);
      const lead = allLeads.find(l => l.id === saved.leadId);
      if (lead && !lead.isDeleted) {
        const nextStatus = resolveLeadStatus(lead, allApts, allDeals, { forceFromEntities: true });
        const history = lead.stageHistory || [lead.pipelineStage];
        const newHistory = isWon && !history.includes('deal_won')
          ? [...history, 'deal_won' as const]
          : history;
        await db.updateLead(saved.leadId, {
          status: nextStatus,
          ...(isWon ? { pipelineStage: 'deal_won', stageHistory: newHistory } : {}),
          lastActivity: now,
        });
      }

      const act: ActivityEvent = {
        id: `act-${Date.now()}`,
        leadId: saved.leadId,
        type: 'deal',
        description: isWon
          ? `Deal finalized as WON for ${newDeal.customerName} ($${newDeal.contractValue.toLocaleString()})`
          : `Deal created for ${newDeal.customerName} (${newDeal.status})`,
        date: now,
        metadata: { dealId: saved.id, value: newDeal.contractValue },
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

    if (saved.leadId) {
      const now = new Date().toISOString();
      const [allLeads, allApts, allDeals] = await Promise.all([
        db.getLeads(true),
        db.getAppointments(false),
        db.getDeals(false),
      ]);
      const lead = allLeads.find(l => l.id === saved.leadId);
      if (lead && !lead.isDeleted) {
        const nextStatus = resolveLeadStatus(lead, allApts, allDeals, { forceFromEntities: true });
        const history = lead.stageHistory || [lead.pipelineStage];
        if (saved.status === 'won') {
          const newHistory = history.includes('deal_won') ? history : [...history, 'deal_won' as const];
          await db.updateLead(saved.leadId, {
            status: nextStatus,
            pipelineStage: 'deal_won',
            stageHistory: newHistory,
            lastActivity: now,
          });
        } else if (lead.pipelineStage === 'deal_won') {
          const prevStage = history.filter(s => s !== 'deal_won').slice(-1)[0] || 'meeting_booked';
          await db.updateLead(saved.leadId, {
            status: nextStatus,
            pipelineStage: prevStage as any,
            lastActivity: now,
          });
        } else if (lead.status !== nextStatus) {
          await db.updateLead(saved.leadId, {
            status: nextStatus,
            lastActivity: now,
          });
        }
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

    if (existing.leadId) {
      await db.syncLeadLifecycleStatus(existing.leadId, { forceFromEntities: true });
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
