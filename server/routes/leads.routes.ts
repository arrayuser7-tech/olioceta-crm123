import { Router } from 'express';
import { db } from '../db';
import { requireAnyAuth, type AuthenticatedRequest } from '../middleware/auth';
import { buildOutboxEvent, outboxDispatcher } from '../services/outbox.service';
import type { Lead, ActivityEvent, PipelineStage } from '../../src/types';
import { normalizeExplicitLeadStatus } from '../../src/utils/leadStatus';

const router = Router();

// Allowed fields for lead creation/update to prevent mass assignment
const ALLOWED_UPDATE_FIELDS = [
  'name', 'email', 'phone', 'source', 'status', 'temperature',
  'pipelineStage', 'stageHistory', 'nextAction', 'aiSummary',
  'aiQualification', 'customerIntent', 'urgency', 'notes',
  'firstTouchSource', 'lastTouchSource',
];

// List leads with filtering & search (automatically excludes soft-deleted rows)
router.get('/leads', requireAnyAuth(['leads:read', 'leads:write']), async (req, res) => {
  try {
    const includeDeleted = req.query.includeDeleted === 'true';
    let leads = await db.syncAllLeadLifecycleStatuses(includeDeleted);
    const { status, source, temperature, stage, search, filter } = req.query;

    if (search && typeof search === 'string') {
      const q = search.toLowerCase();
      leads = leads.filter(l =>
        (l.name || '').toLowerCase().includes(q) ||
        (l.email && l.email.toLowerCase().includes(q)) ||
        (l.phone || '').includes(q)
      );
    }

    if (status && typeof status === 'string' && status !== 'all') {
      leads = leads.filter(l => l.status === status);
    }
    if (source && typeof source === 'string' && source !== 'all') {
      leads = leads.filter(l => l.source === source);
    }
    if (temperature && typeof temperature === 'string' && temperature !== 'all') {
      leads = leads.filter(l => l.temperature === temperature);
    }
    if (stage && typeof stage === 'string' && stage !== 'all') {
      leads = leads.filter(l => l.pipelineStage === stage);
    }
    if (filter === 'recent24h') {
      const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
      leads = leads.filter(l => new Date(l.dateReceived).getTime() >= oneDayAgo);
    }

    return res.json(leads);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch leads', message: err.message });
  }
});

// Real CSV Export
router.get('/leads/export', requireAnyAuth(['leads:read']), async (_req, res) => {
  try {
    const leads = await db.syncAllLeadLifecycleStatuses(false);
    const headers = ['ID', 'Name', 'Email', 'Phone', 'Source', 'Status', 'Temperature', 'Pipeline Stage', 'Date Received', 'Last Activity', 'Next Action'];
    const rows = leads.map(l => [
      `"${l.id}"`,
      `"${(l.name || '').replace(/"/g, '""')}"`,
      `"${(l.email || '').replace(/"/g, '""')}"`,
      `"${(l.phone || '').replace(/"/g, '""')}"`,
      `"${l.source}"`,
      `"${l.status}"`,
      `"${l.temperature}"`,
      `"${l.pipelineStage}"`,
      `"${l.dateReceived}"`,
      `"${l.lastActivity}"`,
      `"${(l.nextAction || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="leads-export.csv"');
    return res.send(csvContent);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to export leads', message: err.message });
  }
});

// Create Lead (Manual Owner Action -> Outbox Event; Make.com Action -> DB Only)
router.post('/leads', requireAnyAuth(['leads:write']), async (req: AuthenticatedRequest, res) => {
  const body = req.body;
  if (!body.name || !body.phone) {
    return res.status(400).json({ error: 'Validation Error', message: 'Lead name and phone number are required.' });
  }

  try {
    const now = new Date().toISOString();
    const stage = (body.pipelineStage || 'leads') as PipelineStage;
    const stageHistory = body.stageHistory && Array.isArray(body.stageHistory) && body.stageHistory.length > 0
      ? body.stageHistory
      : [stage];

    const dateReceived = body.dateReceived || now;
    const newLead: Lead = {
      id: body.id || `lead-${Date.now()}`,
      name: body.name.trim(),
      email: body.email || '',
      phone: body.phone.trim(),
      source: body.source || 'manual',
      status: normalizeExplicitLeadStatus(body.status, dateReceived),
      temperature: body.temperature || 'warm',
      pipelineStage: stage,
      stageHistory,
      dateReceived,
      lastActivity: now,
      nextAction: body.nextAction || 'Initial outreach pending',
      aiSummary: body.aiSummary || 'Lead received.',
      aiQualification: body.aiQualification || undefined,
      customerIntent: body.customerIntent || undefined,
      urgency: body.urgency || 'medium',
      notes: Array.isArray(body.notes) ? body.notes : (body.notes ? [body.notes] : []),
      firstTouchSource: body.firstTouchSource || body.source || 'manual',
      lastTouchSource: body.lastTouchSource || body.source || 'manual',
      isDeleted: false,
    };

    // Only manual owner actions generate outgoing webhooks to Make.com
    const isManual = Boolean(req.isManualOwnerAction);
    const outboxEvent = isManual ? buildOutboxEvent({
      eventName: 'lead.created',
      recordType: 'lead',
      recordId: newLead.id,
      completeRecord: newLead,
      metadata: { source: newLead.source, createdBy: req.user?.role || 'owner' },
    }) : undefined;

    const saved = await db.saveLeadWithOutbox(newLead, outboxEvent);

    // Create activity audit row
    const act: ActivityEvent = {
      id: `act-${Date.now()}`,
      leadId: saved.id,
      type: 'form_submission',
      description: `New lead created from ${saved.source}: ${saved.name}`,
      date: now,
      metadata: { source: saved.source, channel: req.apiKey ? req.apiKey.name : 'dashboard' },
    };
    await db.insertActivity(act);

    if (isManual) {
      outboxDispatcher.triggerNow().catch(() => {});
    }

    return res.status(201).json(saved);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to create lead', message: err.message });
  }
});

// Update Lead (Sanitized Input, Emits exactly 1 event with complete record on multi-field save)
router.patch('/leads/:id', requireAnyAuth(['leads:write']), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  try {
    const leads = await db.getLeads(true);
    const existing = leads.find(l => l.id === id);
    if (!existing || existing.isDeleted) {
      return res.status(404).json({ error: 'Not Found', message: `Lead ${id} not found.` });
    }

    // Whitelist input to prevent mass assignment
    const patch: Record<string, any> = {};
    const changedFields: string[] = [];
    for (const key of ALLOWED_UPDATE_FIELDS) {
      if (req.body[key] !== undefined) {
        const nextVal = key === 'status'
          ? normalizeExplicitLeadStatus(req.body[key], existing.dateReceived)
          : req.body[key];
        patch[key] = nextVal;
        if (nextVal !== (existing as any)[key]) {
          changedFields.push(key);
        }
      }
    }

    const now = new Date().toISOString();
    const updatedLead: Lead = {
      ...existing,
      ...patch,
      lastActivity: now,
    };

    // Exactly one event generated for the save, containing complete updated record
    const isManual = Boolean(req.isManualOwnerAction);
    const outboxEvent = (isManual && changedFields.length > 0) ? buildOutboxEvent({
      eventName: 'lead.updated',
      recordType: 'lead',
      recordId: id,
      completeRecord: updatedLead,
      metadata: { changedFields, updatedBy: req.user?.role || 'owner' },
    }) : undefined;

    const saved = await db.saveLeadWithOutbox(updatedLead, outboxEvent);

    if (isManual && outboxEvent) {
      outboxDispatcher.triggerNow().catch(() => {});
    }

    return res.json(saved);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update lead', message: err.message });
  }
});

// Pipeline Stage Transition (Emits lead.stage_changed; no hardcoded second-engine deal creation)
router.post('/leads/:id/stage', requireAnyAuth(['leads:write']), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const { stage } = req.body as { stage: PipelineStage };

  if (!stage) {
    return res.status(400).json({ error: 'Stage Required', message: 'stage property is required.' });
  }

  try {
    const leads = await db.getLeads(true);
    const lead = leads.find(l => l.id === id);
    if (!lead || lead.isDeleted) {
      return res.status(404).json({ error: 'Not Found', message: `Lead ${id} not found.` });
    }

    const history = lead.stageHistory || [lead.pipelineStage];
    const newHistory = history.includes(stage) ? history : [...history, stage];
    const now = new Date().toISOString();

    const updatedLead: Lead = {
      ...lead,
      pipelineStage: stage,
      stageHistory: newHistory,
      lastActivity: now,
    };

    const isManual = Boolean(req.isManualOwnerAction);
    const outboxEvent = isManual ? buildOutboxEvent({
      eventName: 'lead.stage_changed',
      recordType: 'lead',
      recordId: id,
      completeRecord: updatedLead,
      metadata: { previousStage: lead.pipelineStage, newStage: stage },
    }) : undefined;

    const saved = await db.saveLeadWithOutbox(updatedLead, outboxEvent);

    const act: ActivityEvent = {
      id: `act-${Date.now()}`,
      leadId: id,
      type: 'status_change',
      description: `${lead.name} moved to ${stage.replace(/_/g, ' ')} stage`,
      date: now,
      metadata: { previousStage: lead.pipelineStage, newStage: stage },
    };
    await db.insertActivity(act);

    if (isManual) {
      outboxDispatcher.triggerNow().catch(() => {});
    }

    return res.json({
      success: true,
      lead: saved,
      activity: act,
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update pipeline stage', message: err.message });
  }
});

// Soft Delete Lead
router.delete('/leads/:id', requireAnyAuth(['leads:write']), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  try {
    const leads = await db.getLeads(true);
    const lead = leads.find(l => l.id === id);
    if (!lead || lead.isDeleted) {
      return res.status(404).json({ error: 'Not Found', message: `Lead ${id} not found.` });
    }

    const now = new Date().toISOString();
    const deletedLeadRecord = { ...lead, isDeleted: true, deletedAt: now };

    const isManual = Boolean(req.isManualOwnerAction);
    const outboxEvent = isManual ? buildOutboxEvent({
      eventName: 'lead.deleted',
      recordType: 'lead',
      recordId: id,
      completeRecord: deletedLeadRecord,
      metadata: { deletedAt: now, deletedBy: req.user?.role || 'owner' },
    }) : undefined;

    await db.softDeleteWithOutbox('leads', id, outboxEvent);

    if (isManual) {
      outboxDispatcher.triggerNow().catch(() => {});
    }

    return res.json({ success: true, message: `Lead ${id} soft-deleted.`, deletedAt: now });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to delete lead', message: err.message });
  }
});

export default router;
