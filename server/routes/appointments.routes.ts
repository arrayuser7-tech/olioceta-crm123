import { Router } from 'express';
import { db } from '../db';
import { requireAnyAuth, type AuthenticatedRequest } from '../middleware/auth';
import { buildOutboxEvent, outboxDispatcher } from '../services/outbox.service';
import type { Appointment, ActivityEvent, AppointmentStatus, Lead } from '../../src/types';
import { resolveLeadStatus } from '../../src/utils/leadStatus';

const router = Router();

const ALLOWED_APPT_FIELDS = [
  'leadId', 'customerName', 'customerPhone', 'customerEmail',
  'type', 'date', 'time', 'duration', 'assignedTo',
  'assignedTechnician', 'location', 'address', 'status',
  'notes', 'outcome', 'dealId', 'reminders',
];

// List appointments (excludes soft-deleted rows by default)
router.get('/appointments', requireAnyAuth(['appointments:read', 'appointments:write']), async (req, res) => {
  try {
    const includeDeleted = req.query.includeDeleted === 'true';
    let appointments = await db.getAppointments(includeDeleted);
    const { status, date } = req.query;

    if (status && typeof status === 'string' && status !== 'all') {
      appointments = appointments.filter(a => a.status === status);
    }
    if (date && typeof date === 'string') {
      appointments = appointments.filter(a => a.date === date);
    }

    return res.json(appointments);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch appointments', message: err.message });
  }
});

// Create appointment
router.post('/appointments', requireAnyAuth(['appointments:write']), async (req: AuthenticatedRequest, res) => {
  const body = req.body;
  if (!body.customerName || !body.date || !body.time) {
    return res.status(400).json({ error: 'Validation Error', message: 'customerName, date, and time are required.' });
  }

  try {
    const now = new Date().toISOString();

    // ─── Resolve or create lead ───
    let resolvedLeadId = body.leadId || '';
    if (resolvedLeadId) {
      // Caller supplied a leadId — verify it actually exists
      const leads = await db.getLeads(true);
      const existingLead = leads.find(l => l.id === resolvedLeadId);
      if (!existingLead) {
        // Try matching by phone number as a fallback
        const phoneMatch = body.customerPhone || body.phone;
        const byPhone = phoneMatch ? leads.find(l => l.phone === phoneMatch) : null;
        if (byPhone) {
          resolvedLeadId = byPhone.id;
        } else {
          return res.status(400).json({
            error: 'Invalid leadId',
            message: `Lead "${resolvedLeadId}" does not exist. Remove leadId to auto-create a lead, or provide a valid one.`,
          });
        }
      }
    } else {
      // No leadId supplied — try to find by phone, then by name+email, else create a new lead
      const phone = body.customerPhone || body.phone || '';
      const email = body.customerEmail || body.email || '';
      const name = body.customerName.trim();

      const leads = await db.getLeads(true);
      let matched = phone ? leads.find(l => l.phone === phone) : null;
      if (!matched && email) {
        matched = leads.find(l => l.email && l.email.toLowerCase() === email.toLowerCase());
      }

      if (matched) {
        resolvedLeadId = matched.id;
      } else {
        // Auto-create a new lead
        const desiredAptStatus = (body.status || 'upcoming') as AppointmentStatus;
        const newLead: Lead = {
          id: `lead-${Date.now()}`,
          name,
          phone,
          email: email || `${name.toLowerCase().replace(/\s+/g, '.')}@placeholder.com`,
          source: 'api',
          status: desiredAptStatus === 'cancelled' ? 'cancelled' : 'booked',
          temperature: 'warm',
          pipelineStage: 'meeting_booked',
          stageHistory: ['leads', 'meeting_booked'],
          dateReceived: now,
          lastActivity: now,
          customerIntent: body.type || 'General Consultation',
          aiSummary: `Auto-created lead from appointment booking.`,
          notes: [],
          firstTouchSource: 'api',
          lastTouchSource: 'api',
        };
        await db.insertLead(newLead);
        resolvedLeadId = newLead.id;
      }
    }

    const newAppointment: Appointment = {
      id: body.id || `apt-${Date.now()}`,
      leadId: resolvedLeadId,
      customerName: body.customerName.trim(),
      customerPhone: body.customerPhone || body.phone,
      customerEmail: body.customerEmail || body.email,
      type: body.type || 'General Consultation',
      date: body.date,
      time: body.time,
      duration: Number(body.duration || 30),
      assignedTo: body.assignedTo || 'Dr. Emily Vance',
      assignedTechnician: body.assignedTechnician,
      location: body.location || 'Sunshine Dental Care, Suite 200',
      address: body.address || body.location || '1240 Oak Avenue, Suite 200, Austin, TX 78701',
      status: (body.status || 'upcoming') as AppointmentStatus,
      notes: body.notes || '',
      outcome: body.outcome,
      dealId: body.dealId,
      reminders: body.reminders || [
        { date: body.date, method: 'SMS', status: 'scheduled' },
        { date: body.date, method: 'Email', status: 'scheduled' },
      ],
      isDeleted: false,
    };

    const isManual = Boolean(req.isManualOwnerAction);
    const outboxEvent = isManual ? buildOutboxEvent({
      eventName: 'appointment.created',
      recordType: 'appointment',
      recordId: newAppointment.id,
      completeRecord: newAppointment,
      metadata: { createdBy: req.user?.role || 'owner' },
    }) : undefined;

    const saved = await db.saveAppointmentWithOutbox(newAppointment, outboxEvent);

    if (saved.leadId) {
      const [allLeads, allApts, allDeals] = await Promise.all([
        db.getLeads(true),
        db.getAppointments(false),
        db.getDeals(false),
      ]);
      const lead = allLeads.find(l => l.id === saved.leadId);
      if (lead) {
        const history = lead.stageHistory || [lead.pipelineStage];
        const newHistory = history.includes('meeting_booked') ? history : [...history, 'meeting_booked' as const];
        const nextStatus = resolveLeadStatus(lead, allApts, allDeals, { forceFromEntities: true });
        await db.updateLead(saved.leadId, {
          status: nextStatus,
          pipelineStage: 'meeting_booked',
          stageHistory: newHistory,
          lastActivity: now,
          nextAction: `${saved.type} on ${saved.date} at ${saved.time}`,
        });
      }
    }

    // Activity timeline entry
    const act: ActivityEvent = {
      id: `act-${Date.now()}`,
      leadId: saved.leadId || saved.id,
      type: 'appointment',
      description: `Appointment scheduled: ${saved.type} on ${saved.date} at ${saved.time}`,
      date: now,
      metadata: { appointmentId: saved.id, assignedTo: saved.assignedTo },
    };
    await db.insertActivity(act);

    if (isManual) {
      outboxDispatcher.triggerNow().catch(() => {});
    }

    return res.status(201).json(saved);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to create appointment', message: err.message });
  }
});

// Update or Cancel appointment (Status cancellation != soft deletion)
router.patch('/appointments/:id', requireAnyAuth(['appointments:write']), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  try {
    const apts = await db.getAppointments(true);
    const existing = apts.find(a => a.id === id);
    if (!existing || existing.isDeleted) {
      return res.status(404).json({ error: 'Not Found', message: `Appointment ${id} not found.` });
    }

    // Whitelist fields
    const patch: Record<string, any> = {};
    const changedFields: string[] = [];
    for (const key of ALLOWED_APPT_FIELDS) {
      if (req.body[key] !== undefined) {
        patch[key] = req.body[key];
        if (req.body[key] !== (existing as any)[key]) {
          changedFields.push(key);
        }
      }
    }

    const updatedAppointment: Appointment = {
      ...existing,
      ...patch,
    };

    const isCancelled = patch.status === 'cancelled' && existing.status !== 'cancelled';
    const eventName = isCancelled ? 'appointment.cancelled' : 'appointment.updated';

    const isManual = Boolean(req.isManualOwnerAction);
    const outboxEvent = (isManual && changedFields.length > 0) ? buildOutboxEvent({
      eventName,
      recordType: 'appointment',
      recordId: id,
      completeRecord: updatedAppointment,
      metadata: { isCancelled, changedFields, updatedBy: req.user?.role || 'owner' },
    }) : undefined;

    const saved = await db.saveAppointmentWithOutbox(updatedAppointment, outboxEvent);

    if (saved.leadId) {
      const [allLeads, allApts, allDeals] = await Promise.all([
        db.getLeads(true),
        db.getAppointments(false),
        db.getDeals(false),
      ]);
      const lead = allLeads.find(l => l.id === saved.leadId);
      if (lead && !lead.isDeleted) {
        const nextStatus = resolveLeadStatus(lead, allApts, allDeals, { forceFromEntities: true });
        const isRescheduledOrActive = saved.status === 'upcoming';
        const history = lead.stageHistory || [lead.pipelineStage];
        const newHistory = isRescheduledOrActive && !history.includes('meeting_booked')
          ? [...history, 'meeting_booked' as const]
          : history;
        await db.updateLead(saved.leadId, {
          status: nextStatus,
          ...(isRescheduledOrActive && lead.pipelineStage !== 'deal_won'
            ? {
                pipelineStage: 'meeting_booked',
                stageHistory: newHistory,
                nextAction: `${saved.type} on ${saved.date} at ${saved.time}`,
              }
            : {}),
        });
      }
    }

    if (isManual && outboxEvent) {
      outboxDispatcher.triggerNow().catch(() => {});
    }

    return res.json(saved);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update appointment', message: err.message });
  }
});

// Soft Delete Appointment (Reserved strictly for explicit deletion requests)
router.delete('/appointments/:id', requireAnyAuth(['appointments:write']), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  try {
    const apts = await db.getAppointments(true);
    const existing = apts.find(a => a.id === id);
    if (!existing || existing.isDeleted) {
      return res.status(404).json({ error: 'Not Found', message: `Appointment ${id} not found.` });
    }

    const now = new Date().toISOString();
    const deletedRecord = { ...existing, isDeleted: true, deletedAt: now };

    const isManual = Boolean(req.isManualOwnerAction);
    const outboxEvent = isManual ? buildOutboxEvent({
      eventName: 'appointment.deleted',
      recordType: 'appointment',
      recordId: id,
      completeRecord: deletedRecord,
      metadata: { deletedAt: now, deletedBy: req.user?.role || 'owner' },
    }) : undefined;

    await db.softDeleteWithOutbox('appointments', id, outboxEvent);

    if (existing.leadId) {
      await db.syncLeadLifecycleStatus(existing.leadId, { forceFromEntities: true });
    }

    if (isManual) {
      outboxDispatcher.triggerNow().catch(() => {});
    }

    return res.json({ success: true, message: `Appointment ${id} soft-deleted.`, deletedAt: now });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to delete appointment', message: err.message });
  }
});

export default router;
