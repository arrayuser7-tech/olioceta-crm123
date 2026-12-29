import { Router } from 'express';
import { db } from '../db';
import { requireAnyAuth, type AuthenticatedRequest } from '../middleware/auth';
import { buildOutboxEvent, outboxDispatcher } from '../services/outbox.service';
import type { Appointment, ActivityEvent, AppointmentStatus, Lead } from '../../src/types';
import { resolveLeadStatus } from '../../src/utils/leadStatus';
import { findMatchingLead, phonesMatch, doesAppointmentBelongToLead } from '../../src/utils/entityMatching';
import {
  computeNextLeadPipelineState,
  getEffectiveAppointmentStatus,
} from '../../src/utils/appointmentLifecycle';

const router = Router();

const ALLOWED_APPT_FIELDS = [
  'leadId', 'customerName', 'customerPhone', 'customerEmail',
  'type', 'date', 'time', 'duration', 'assignedTo',
  'assignedTechnician', 'location', 'address', 'status',
  'notes', 'outcome', 'dealId', 'reminders',
];

const VALID_APPOINTMENT_STATUSES = new Set<string>(['upcoming', 'in_progress', 'completed', 'cancelled', 'no_show']);

function isValidIsoDateStr(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const [y, m, d] = trimmed.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function buildAppointmentActivity(
  saved: Appointment,
  action: 'booked' | 'rescheduled' | 'cancelled' | 'completed' | 'no_show' | 'updated' | 'deleted',
  now: string,
  previous?: { date?: string; time?: string },
): ActivityEvent {
  let description = `Appointment updated: ${saved.type} on ${saved.date} at ${saved.time}`;
  if (action === 'booked') {
    description = `Appointment scheduled: ${saved.type} on ${saved.date} at ${saved.time}`;
  } else if (action === 'rescheduled') {
    const prevPart = previous?.date && previous?.time
      ? ` from ${previous.date} ${previous.time}`
      : '';
    description = `Appointment rescheduled: ${saved.type} moved${prevPart} to ${saved.date} at ${saved.time}`;
  } else if (action === 'cancelled') {
    description = `Appointment cancelled: ${saved.type} (was ${saved.date} at ${saved.time})`;
  } else if (action === 'completed') {
    description = `Appointment completed: ${saved.type} (${saved.date} at ${saved.time})`;
  } else if (action === 'no_show') {
    description = `Appointment marked no-show: ${saved.type} (${saved.date} at ${saved.time})`;
  } else if (action === 'deleted') {
    description = `Appointment removed: ${saved.type} (${saved.date} at ${saved.time})`;
  }

  return {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    leadId: saved.leadId || saved.id,
    type: 'appointment',
    description,
    date: now,
    metadata: {
      appointmentId: saved.id,
      action,
      status: saved.status,
      date: saved.date,
      time: saved.time,
      previousDate: previous?.date,
      previousTime: previous?.time,
      assignedTo: saved.assignedTo,
      customerName: saved.customerName,
      customerPhone: saved.customerPhone,
    },
  };
}

// List appointments (excludes soft-deleted rows by default)
router.get('/appointments', requireAnyAuth(['appointments:read', 'appointments:write']), async (req, res) => {
  try {
    const includeDeleted = req.query.includeDeleted === 'true';
    const nowMs = Date.now();
    let appointments = (await db.getAppointments(includeDeleted)).map(a => ({
      ...a,
      status: getEffectiveAppointmentStatus(a, nowMs),
    }));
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
  if (!isValidIsoDateStr(body.date)) {
    return res.status(400).json({ error: 'Validation Error', message: 'date must be a valid YYYY-MM-DD calendar date.' });
  }
  if (typeof body.time !== 'string' || !body.time.trim()) {
    return res.status(400).json({ error: 'Validation Error', message: 'time must be a non-empty string.' });
  }
  if (body.status !== undefined && !VALID_APPOINTMENT_STATUSES.has(String(body.status))) {
    return res.status(400).json({
      error: 'Validation Error',
      message: 'status must be one of: upcoming, in_progress, completed, cancelled, no_show.',
    });
  }
  if (body.duration !== undefined && (!Number.isFinite(Number(body.duration)) || Number(body.duration) <= 0)) {
    return res.status(400).json({ error: 'Validation Error', message: 'duration must be a positive number.' });
  }

  try {
    const nowMs = Date.now();
    const now = new Date(nowMs).toISOString();
    const phone = (body.customerPhone || body.phone || '').trim();
    const email = (body.customerEmail || body.email || '').trim();
    const name = body.customerName.trim();
    const rawDesiredStatus = (body.status || 'upcoming') as AppointmentStatus;
    const desiredAptStatus = getEffectiveAppointmentStatus(
      { date: String(body.date).trim(), time: String(body.time).trim(), status: rawDesiredStatus },
      nowMs,
    );

    // If caller passed an existing non-deleted appointment ID (e.g. API retry / upsert), apply update semantics
    if (typeof body.id === 'string' && body.id.trim()) {
      const existingApts = await db.getAppointments(true);
      const existingApt = existingApts.find(a => a.id === body.id.trim() && !a.isDeleted);
      if (existingApt) {
        const nextDate = String(body.date).trim();
        const nextTime = String(body.time).trim();
        const existingEffectiveStatus = getEffectiveAppointmentStatus(existingApt, nowMs);
        const dateChanged = existingApt.date !== nextDate;
        const timeChanged = existingApt.time !== nextTime;
        const isCancelled = desiredAptStatus === 'cancelled' && existingEffectiveStatus !== 'cancelled';
        const isCompleted = desiredAptStatus === 'completed' && existingEffectiveStatus !== 'completed';
        const isNoShow = desiredAptStatus === 'no_show' && existingEffectiveStatus !== 'no_show';
        const isReactivated =
          (existingEffectiveStatus === 'cancelled' || existingEffectiveStatus === 'no_show') &&
          (desiredAptStatus === 'upcoming' || desiredAptStatus === 'in_progress');
        const isRescheduled =
          (desiredAptStatus === 'upcoming' || desiredAptStatus === 'in_progress') &&
          !isCancelled &&
          !isCompleted &&
          !isNoShow &&
          (dateChanged || timeChanged || isReactivated);

        let nextNotes = body.notes !== undefined ? String(body.notes) : existingApt.notes;
        if (isRescheduled && !nextNotes.includes(`[Rescheduled`)) {
          const marker = `[Rescheduled from ${existingApt.date} ${existingApt.time} to ${nextDate} at ${nextTime}]`;
          nextNotes = `${nextNotes || ''}\n${marker}`.trim();
        }

        const updatedApt: Appointment = {
          ...existingApt,
          type: body.type || existingApt.type,
          date: nextDate,
          time: nextTime,
          duration: body.duration !== undefined ? Number(body.duration) : existingApt.duration,
          assignedTo: body.assignedTo ?? existingApt.assignedTo,
          location: body.location ?? existingApt.location,
          address: body.address ?? existingApt.address,
          status: desiredAptStatus,
          notes: nextNotes,
          outcome: body.outcome ?? existingApt.outcome,
          updatedAt: now,
        };

        const hasChanges = isCancelled || isCompleted || isNoShow || isRescheduled ||
          updatedApt.type !== existingApt.type || updatedApt.notes !== existingApt.notes;

        if (!hasChanges) {
          return res.status(200).json(existingApt);
        }

        const isManual = Boolean(req.isManualOwnerAction);
        const outboxEvent = isManual ? buildOutboxEvent({
          eventName: isCancelled ? 'appointment.cancelled' : 'appointment.updated',
          recordType: 'appointment',
          recordId: existingApt.id,
          completeRecord: updatedApt,
          metadata: { isCancelled, isRescheduled, upsertViaPost: true },
        }) : undefined;

        let saved = await db.saveAppointmentWithOutbox(updatedApt, outboxEvent);
        if (isCompleted) {
          const { deal: linkedDeal, created } = await db.ensurePendingDealForCompletedAppointment(saved);
          saved = { ...saved, dealId: linkedDeal.id };
          if (created && saved.leadId) {
            await db.insertActivity({
              id: `act-${Date.now()}-deal`,
              leadId: saved.leadId,
              type: 'deal',
              description: `Pending deal created from completed appointment: ${saved.type} (${saved.date})`,
              date: now,
              metadata: { dealId: linkedDeal.id, appointmentId: saved.id },
            });
          }
        }
        const [allLeads, allApts, allDeals, allActivities] = await Promise.all([
          db.getLeads(true),
          db.getAppointments(false),
          db.getDeals(false),
          db.getActivities(),
        ]);

        const matchingLeads = allLeads.filter(l => !l.isDeleted && (l.id === saved.leadId || doesAppointmentBelongToLead(saved, l)));
        for (const lead of matchingLeads) {
          const nextStatus = resolveLeadStatus(lead, allApts, allDeals, { forceFromEntities: true });
          const nextPipeline = computeNextLeadPipelineState(lead, allApts, {
            activities: allActivities,
            justUpdatedApt: saved,
            isRescheduled,
          });
          await db.updateLead(lead.id, {
            status: nextStatus,
            pipelineStage: nextPipeline.pipelineStage,
            stageHistory: nextPipeline.stageHistory,
            nextAction: nextPipeline.nextAction,
            lastActivity: now,
          });
        }

        const actionKind = isCancelled ? 'cancelled' : isNoShow ? 'no_show' : isCompleted ? 'completed' : isRescheduled ? 'rescheduled' : 'updated';
        await db.insertActivity(buildAppointmentActivity(saved, actionKind, now, { date: existingApt.date, time: existingApt.time }));

        if (isManual) outboxDispatcher.triggerNow().catch(() => {});
        return res.status(200).json(saved);
      }
    }

    // ─── Resolve or create lead strictly via verified leadId or Name + Phone ───
    const leads = await db.getLeads(true);
    let matchedLead: Lead | undefined;
    let resolvedLeadId = body.leadId || '';

    if (resolvedLeadId) {
      const explicitLead = leads.find(l => l.id === resolvedLeadId && !l.isDeleted);
      if (explicitLead) {
        // Guard against phone mismatch if caller also passed explicit phone
        if (phone && explicitLead.phone && !phonesMatch(phone, explicitLead.phone)) {
          matchedLead = findMatchingLead(leads, { name, phone });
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
      } else {
        // Fallback ONLY via strict Name + Phone match (never name-only or phone-only with different name)
        matchedLead = findMatchingLead(leads, { name, phone });
        if (matchedLead) {
          resolvedLeadId = matchedLead.id;
        } else {
          return res.status(400).json({
            error: 'Invalid leadId',
            message: `Lead "${resolvedLeadId}" does not exist. Remove leadId to auto-create a lead, or provide a valid one.`,
          });
        }
      }
    } else {
      // Require BOTH Name + Phone to match existing Lead (never match by name alone)
      matchedLead = findMatchingLead(leads, { name, phone });
      if (matchedLead) {
        resolvedLeadId = matchedLead.id;
      } else {
        // Auto-create a new lead
        const autoSource = req.isManualOwnerAction ? 'manual' : 'api';
        const isActiveBooking =
          desiredAptStatus === 'upcoming' ||
          desiredAptStatus === 'in_progress' ||
          desiredAptStatus === 'completed';
        const newLead: Lead = {
          id: `lead-${Date.now()}`,
          name,
          phone,
          email: email || `${name.toLowerCase().replace(/\s+/g, '.')}@placeholder.com`,
          source: autoSource,
          status: desiredAptStatus === 'cancelled' ? 'cancelled' : isActiveBooking ? 'booked' : 'regular',
          temperature: 'warm',
          pipelineStage: isActiveBooking ? 'meeting_booked' : 'follow_up',
          stageHistory: isActiveBooking ? ['leads', 'meeting_booked'] : ['leads', 'follow_up'],
          dateReceived: now,
          lastActivity: now,
          customerIntent: body.type || 'General Consultation',
          aiSummary: `Auto-created lead from appointment ${desiredAptStatus === 'cancelled' ? 'cancellation' : 'booking'}.`,
          notes: [],
          firstTouchSource: autoSource,
          lastTouchSource: autoSource,
        };
        matchedLead = await db.insertLead(newLead);
        resolvedLeadId = matchedLead.id;
      }
    }

    const resolvedPhone = phone || matchedLead?.phone || '';
    const resolvedEmail = email || matchedLead?.email || '';

    const newAppointment: Appointment = {
      id: body.id || `apt-${Date.now()}`,
      leadId: resolvedLeadId,
      customerName: name,
      customerPhone: resolvedPhone,
      customerEmail: resolvedEmail,
      type: body.type || 'General Consultation',
      date: String(body.date).trim(),
      time: String(body.time).trim(),
      duration: Number(body.duration || 30),
      assignedTo: body.assignedTo || 'Dr. Emily Vance',
      assignedTechnician: body.assignedTechnician,
      location: body.location || 'Sunshine Dental Care, Suite 200',
      address: body.address || body.location || '1240 Oak Avenue, Suite 200, Austin, TX 78701',
      status: desiredAptStatus,
      notes: body.notes || '',
      outcome: body.outcome,
      dealId: body.dealId,
      reminders: body.reminders || [
        { date: body.date, method: 'SMS', status: 'scheduled' },
        { date: body.date, method: 'Email', status: 'scheduled' },
      ],
      createdAt: now,
      updatedAt: now,
      isDeleted: false,
    };

    const isManual = Boolean(req.isManualOwnerAction);
    const outboxEvent = isManual ? buildOutboxEvent({
      eventName: desiredAptStatus === 'cancelled' ? 'appointment.cancelled' : 'appointment.created',
      recordType: 'appointment',
      recordId: newAppointment.id,
      completeRecord: newAppointment,
      metadata: { createdBy: req.user?.role || 'owner' },
    }) : undefined;

    let saved = await db.saveAppointmentWithOutbox(newAppointment, outboxEvent);
    if (saved.status === 'completed') {
      const { deal: linkedDeal, created } = await db.ensurePendingDealForCompletedAppointment(saved);
      saved = { ...saved, dealId: linkedDeal.id };
      if (created && saved.leadId) {
        await db.insertActivity({
          id: `act-${Date.now()}-deal`,
          leadId: saved.leadId,
          type: 'deal',
          description: `Pending deal created from completed appointment: ${saved.type} (${saved.date})`,
          date: now,
          metadata: { dealId: linkedDeal.id, appointmentId: saved.id },
        });
      }
    }

    const [allLeads, allApts, allDeals, allActivities] = await Promise.all([
      db.getLeads(true),
      db.getAppointments(false),
      db.getDeals(false),
      db.getActivities(),
    ]);
    const targetLead = allLeads.find(l => !l.isDeleted && (l.id === saved.leadId || doesAppointmentBelongToLead(saved, l)));
    if (targetLead) {
      const nextStatus = resolveLeadStatus(targetLead, allApts, allDeals, { forceFromEntities: true });
      const nextPipeline = computeNextLeadPipelineState(targetLead, allApts, {
        activities: allActivities,
        justUpdatedApt: saved,
        isRescheduled: false,
      });
      await db.updateLead(targetLead.id, {
        status: nextStatus,
        pipelineStage: nextPipeline.pipelineStage,
        stageHistory: nextPipeline.stageHistory,
        lastActivity: now,
        nextAction: nextPipeline.nextAction,
      });
    }

    const initialAction =
      saved.status === 'cancelled'
        ? 'cancelled'
        : saved.status === 'no_show'
        ? 'no_show'
        : saved.status === 'completed'
        ? 'completed'
        : 'booked';

    await db.insertActivity(buildAppointmentActivity(saved, initialAction, now));

    if (isManual) {
      outboxDispatcher.triggerNow().catch(() => {});
    }

    return res.status(201).json(saved);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to create appointment', message: err.message });
  }
});

// Update, Reschedule, or Cancel appointment (Status cancellation != soft deletion)
router.patch('/appointments/:id', requireAnyAuth(['appointments:write']), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;

  if (req.body.status !== undefined && !VALID_APPOINTMENT_STATUSES.has(String(req.body.status))) {
    return res.status(400).json({
      error: 'Validation Error',
      message: 'status must be one of: upcoming, in_progress, completed, cancelled, no_show.',
    });
  }
  if (req.body.date !== undefined && !isValidIsoDateStr(req.body.date)) {
    return res.status(400).json({
      error: 'Validation Error',
      message: 'date must be a valid YYYY-MM-DD calendar date.',
    });
  }
  if (req.body.time !== undefined && (typeof req.body.time !== 'string' || !req.body.time.trim())) {
    return res.status(400).json({
      error: 'Validation Error',
      message: 'time must be a non-empty string.',
    });
  }
  if (req.body.duration !== undefined && (!Number.isFinite(Number(req.body.duration)) || Number(req.body.duration) <= 0)) {
    return res.status(400).json({
      error: 'Validation Error',
      message: 'duration must be a positive number.',
    });
  }
  if (req.body.customerName !== undefined && (typeof req.body.customerName !== 'string' || !req.body.customerName.trim())) {
    return res.status(400).json({
      error: 'Validation Error',
      message: 'customerName must be a non-empty string.',
    });
  }

  try {
    const [apts, allLeadsBefore] = await Promise.all([
      db.getAppointments(true),
      db.getLeads(true),
    ]);
    const existing = apts.find(a => a.id === id);
    if (!existing || existing.isDeleted) {
      return res.status(404).json({ error: 'Not Found', message: `Appointment ${id} not found.` });
    }

    // Validate leadId if caller attempts to reassign leadId
    if (req.body.leadId !== undefined && req.body.leadId !== existing.leadId) {
      const requestedLeadId = String(req.body.leadId || '').trim();
      if (requestedLeadId) {
        const targetLead = allLeadsBefore.find(l => l.id === requestedLeadId && !l.isDeleted);
        if (!targetLead) {
          return res.status(400).json({
            error: 'Invalid leadId',
            message: `Lead "${requestedLeadId}" does not exist.`,
          });
        }
        const incomingPhone = (req.body.customerPhone ?? existing.customerPhone ?? '').trim();
        if (incomingPhone && targetLead.phone && !phonesMatch(incomingPhone, targetLead.phone)) {
          return res.status(400).json({
            error: 'Lead Mismatch',
            message: `Lead "${requestedLeadId}" phone does not match "${incomingPhone}".`,
          });
        }
      }
    }

    // Whitelist fields
    const patch: Record<string, any> = {};
    const changedFields: string[] = [];
    for (const key of ALLOWED_APPT_FIELDS) {
      if (req.body[key] !== undefined) {
        const nextVal = key === 'date' || key === 'time' || key === 'customerName' || key === 'customerPhone'
          ? String(req.body[key]).trim()
          : req.body[key];
        patch[key] = nextVal;
        if (nextVal !== (existing as any)[key]) {
          changedFields.push(key);
        }
      }
    }

    const nowMs = Date.now();
    const now = new Date(nowMs).toISOString();
    const existingEffectiveStatus = getEffectiveAppointmentStatus(existing, nowMs);
    const nextDate = patch.date ?? existing.date;
    const nextTime = patch.time ?? existing.time;
    const dateChanged = nextDate !== existing.date;
    const timeChanged = nextTime !== existing.time;

    // If appointment was cancelled/no_show/in_progress and API caller updated date or time without explicitly passing status,
    // treat that as a reschedule and resolve time-effective status ('upcoming' for future, 'in_progress' if still past).
    if (
      req.body.status === undefined &&
      (existingEffectiveStatus === 'cancelled' ||
        existingEffectiveStatus === 'no_show' ||
        existingEffectiveStatus === 'in_progress') &&
      (dateChanged || timeChanged)
    ) {
      patch.status = getEffectiveAppointmentStatus(
        { date: nextDate, time: nextTime, status: 'upcoming' },
        nowMs,
      );
      if (!changedFields.includes('status')) changedFields.push('status');
    } else if (patch.status === 'upcoming' || patch.status === 'in_progress') {
      patch.status = getEffectiveAppointmentStatus(
        { date: nextDate, time: nextTime, status: patch.status },
        nowMs,
      );
    }

    const rawCandidateStatus = (patch.status ?? existing.status) as AppointmentStatus;
    const candidateStatus = getEffectiveAppointmentStatus(
      { date: nextDate, time: nextTime, status: rawCandidateStatus },
      nowMs,
    );
    patch.status = candidateStatus;

    const isCancelled = candidateStatus === 'cancelled' && existingEffectiveStatus !== 'cancelled';
    const isCompleted = candidateStatus === 'completed' && existingEffectiveStatus !== 'completed';
    const isNoShow = candidateStatus === 'no_show' && existingEffectiveStatus !== 'no_show';
    const isReactivated =
      (existingEffectiveStatus === 'cancelled' || existingEffectiveStatus === 'no_show') &&
      (candidateStatus === 'upcoming' || candidateStatus === 'in_progress');
    const isRescheduled =
      (candidateStatus === 'upcoming' || candidateStatus === 'in_progress') &&
      !isCancelled &&
      !isCompleted &&
      !isNoShow &&
      (dateChanged || timeChanged || isReactivated);

    // Ensure API-initiated reschedules also carry a clear note marker (without duplicating existing markers)
    if (isRescheduled) {
      const nextDate = patch.date ?? existing.date;
      const nextTime = patch.time ?? existing.time;
      const baseNotes = typeof (patch.notes ?? existing.notes) === 'string' ? (patch.notes ?? existing.notes) : '';
      if (!baseNotes.includes(`[Rescheduled to ${nextDate} at ${nextTime}]`)) {
        const marker = `[Rescheduled from ${existing.date} ${existing.time} to ${nextDate} at ${nextTime}]`;
        if (!baseNotes.includes(marker)) {
          patch.notes = `${baseNotes}\n${marker}`.trim();
          if (!changedFields.includes('notes')) changedFields.push('notes');
        }
      }
    }

    const updatedAppointment: Appointment = {
      ...existing,
      ...patch,
      updatedAt: now,
    };

    const eventName = isCancelled ? 'appointment.cancelled' : 'appointment.updated';

    const isManual = Boolean(req.isManualOwnerAction);
    const outboxEvent = (isManual && changedFields.length > 0) ? buildOutboxEvent({
      eventName,
      recordType: 'appointment',
      recordId: id,
      completeRecord: updatedAppointment,
      metadata: {
        isCancelled,
        isRescheduled,
        isCompleted,
        isNoShow,
        previousDate: existing.date,
        previousTime: existing.time,
        changedFields,
        updatedBy: req.user?.role || 'owner',
      },
    }) : undefined;

    let saved = await db.saveAppointmentWithOutbox(updatedAppointment, outboxEvent);
    if (isCompleted) {
      const { deal: linkedDeal, created } = await db.ensurePendingDealForCompletedAppointment(saved);
      saved = { ...saved, dealId: linkedDeal.id };
      if (created && saved.leadId) {
        await db.insertActivity({
          id: `act-${Date.now()}-deal`,
          leadId: saved.leadId,
          type: 'deal',
          description: `Pending deal created from completed appointment: ${saved.type} (${saved.date})`,
          date: now,
          metadata: { dealId: linkedDeal.id, appointmentId: saved.id },
        });
      }
    }

    const [allLeads, allApts, allDeals, allActivities] = await Promise.all([
      db.getLeads(true),
      db.getAppointments(false),
      db.getDeals(false),
      db.getActivities(),
    ]);

    const matchingLeads = allLeads.filter(l => !l.isDeleted && (l.id === saved.leadId || doesAppointmentBelongToLead(saved, l)));
    for (const lead of matchingLeads) {
      const nextStatus = resolveLeadStatus(lead, allApts, allDeals, { forceFromEntities: true });
      const nextPipeline = computeNextLeadPipelineState(lead, allApts, {
        activities: allActivities,
        justUpdatedApt: saved,
        isRescheduled,
      });

      await db.updateLead(lead.id, {
        status: nextStatus,
        pipelineStage: nextPipeline.pipelineStage,
        stageHistory: nextPipeline.stageHistory,
        nextAction: nextPipeline.nextAction,
        lastActivity: now,
      });
    }

    // Record accurate activity event for Notifications & Lead timeline whenever meaningful fields changed
    if (changedFields.length > 0) {
      const actionKind = isCancelled
        ? 'cancelled'
        : isNoShow
        ? 'no_show'
        : isCompleted
        ? 'completed'
        : isRescheduled
        ? 'rescheduled'
        : 'updated';

      if (actionKind !== 'updated' || changedFields.some(f => f !== 'reminders')) {
        await db.insertActivity(
          buildAppointmentActivity(saved, actionKind, now, {
            date: existing.date,
            time: existing.time,
          }),
        );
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

    const [allLeads, remainingApts, allDeals, allActivities] = await Promise.all([
      db.getLeads(true),
      db.getAppointments(false),
      db.getDeals(false),
      db.getActivities(),
    ]);
    const matchedLeads = allLeads.filter(l => !l.isDeleted && (l.id === existing.leadId || doesAppointmentBelongToLead(existing, l)));
    for (const lead of matchedLeads) {
      const nextStatus = resolveLeadStatus(lead, remainingApts, allDeals, { forceFromEntities: true });
      const nextPipeline = computeNextLeadPipelineState(lead, remainingApts, {
        activities: allActivities,
        justUpdatedApt: existing,
      });
      await db.updateLead(lead.id, {
        status: nextStatus,
        pipelineStage: nextPipeline.pipelineStage,
        stageHistory: nextPipeline.stageHistory,
        nextAction: nextPipeline.nextAction,
        lastActivity: now,
      });
    }

    await db.insertActivity(buildAppointmentActivity(existing, 'deleted', now));

    if (isManual) {
      outboxDispatcher.triggerNow().catch(() => {});
    }

    return res.json({ success: true, message: `Appointment ${id} soft-deleted.`, deletedAt: now });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to delete appointment', message: err.message });
  }
});

export default router;
