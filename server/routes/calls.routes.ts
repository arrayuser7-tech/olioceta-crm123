import { Router } from 'express';
import { db } from '../db';
import { requireAnyAuth } from '../middleware/auth';
import type { Call, Lead, ActivityEvent, Appointment } from '../../src/types';

const router = Router();

// List calls
router.get('/calls', requireAnyAuth(['calls:read', 'calls:ingest']), async (req, res) => {
  try {
    let calls = await db.getCalls();
    const { direction, outcome, search } = req.query;

    if (search && typeof search === 'string') {
      const q = search.toLowerCase();
      calls = calls.filter(c =>
        c.customerName.toLowerCase().includes(q) ||
        c.phoneNumber.includes(q) ||
        (c.transcript && c.transcript.toLowerCase().includes(q))
      );
    }

    if (direction && typeof direction === 'string' && direction !== 'all') {
      calls = calls.filter(c => c.direction === direction);
    }
    if (outcome && typeof outcome === 'string' && outcome !== 'all') {
      calls = calls.filter(c => c.outcome === outcome);
    }

    return res.json(calls);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch calls', message: err.message });
  }
});

// Single call detail
router.get('/calls/:id', requireAnyAuth(['calls:read', 'calls:ingest']), async (req, res) => {
  const { id } = req.params;
  try {
    const calls = await db.getCalls();
    const call = calls.find(c => c.id === id);
    if (!call) return res.status(404).json({ error: 'Not Found', message: `Call ${id} not found.` });
    return res.json(call);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch call', message: err.message });
  }
});

// Update call outcome
router.patch('/calls/:id/outcome', requireAnyAuth(['calls:ingest', 'calls:write']), async (req, res) => {
  const { id } = req.params;
  const { outcome } = req.body;
  if (!outcome) return res.status(400).json({ error: 'Validation Error', message: 'outcome is required.' });

  try {
    const updated = await db.updateCall(id, { outcome });
    if (!updated) return res.status(404).json({ error: 'Not Found', message: `Call ${id} not found.` });
    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update call outcome', message: err.message });
  }
});

// Ingest Call from AI Voice Agents (Vapi, Telnyx, Retell, Bland AI)
router.post('/calls/ingest', requireAnyAuth(['calls:ingest']), async (req, res) => {
  const body = req.body;
  const phone = body.phoneNumber || body.phone || body.from || body.to;
  const customerName = body.customerName || body.name || 'Caller';

  if (!phone) {
    return res.status(400).json({ error: 'Validation Error', message: 'phoneNumber is required.' });
  }

  try {
    const now = new Date().toISOString();

    // 1. Find or create matching Lead by phone
    const leads = await db.getLeads();
    let lead = leads.find(l => l.phone.replace(/\D/g, '') === phone.replace(/\D/g, ''));

    if (!lead) {
      const newLead: Lead = {
        id: `lead-${Date.now()}`,
        name: customerName,
        phone,
        source: 'direct_call',
        status: body.outcome === 'answered' ? 'contacted' : 'new',
        temperature: body.customerIntent?.toLowerCase().includes('emergency') || body.customerIntent?.toLowerCase().includes('book') ? 'hot' : 'warm',
        pipelineStage: 'contacted',
        stageHistory: ['leads', 'contacted'],
        dateReceived: now,
        lastActivity: now,
        nextAction: body.nextAction || 'Review call transcript',
        aiSummary: body.aiSummary || 'Inbound call processed by AI Voice Assistant.',
        customerIntent: body.customerIntent,
        notes: body.transcript ? [`AI Transcript: ${body.transcript.substring(0, 300)}...`] : [],
        firstTouchSource: 'direct_call',
        lastTouchSource: 'direct_call',
      };
      lead = await db.insertLead(newLead);
    } else {
      // Update lead's last activity
      await db.updateLead(lead.id, {
        lastActivity: now,
        nextAction: body.nextAction || lead.nextAction,
        aiSummary: body.aiSummary || lead.aiSummary,
      });
    }

    // 2. Handle linked appointment booking if specified in call payload
    let linkedAppointmentId: string | undefined = undefined;
    if (body.bookedAppointment) {
      const apt = body.bookedAppointment;
      const newApt: Appointment = {
        id: `apt-${Date.now()}`,
        leadId: lead.id,
        customerName: lead.name,
        type: apt.type || 'Consultation',
        date: apt.date,
        time: apt.time,
        duration: apt.duration || 30,
        assignedTo: apt.assignedTo || 'Dr. Emily Vance',
        location: apt.location || 'Sunshine Dental Care',
        status: 'upcoming',
        notes: `Booked by AI Voice Agent (${body.aiAgent || 'Sara'}) during call.`,
        reminders: [
          { date: apt.date, method: 'SMS', status: 'scheduled' },
        ],
      };
      const savedApt = await db.insertAppointment(newApt);
      linkedAppointmentId = savedApt.id;

      // Advance lead to meeting_booked
      const history = lead.stageHistory || [lead.pipelineStage];
      const newHistory = history.includes('meeting_booked') ? history : [...history, 'meeting_booked' as const];
      await db.updateLead(lead.id, {
        pipelineStage: 'meeting_booked',
        stageHistory: newHistory,
        lastActivity: now,
        nextAction: `${newApt.type} on ${newApt.date} at ${newApt.time}`,
      });
    }

    // 3. Create Call Record
    const callRecord: Call = {
      id: body.id || `call-${Date.now()}`,
      leadId: lead.id,
      customerName: lead.name,
      direction: body.direction || 'inbound',
      aiAgent: body.aiAgent || 'Sara - Front Desk AI',
      phoneNumber: phone,
      date: body.date || now,
      duration: Number(body.duration || 0),
      cost: Number(body.cost || 0.04),
      outcome: body.outcome || 'answered',
      transcript: body.transcript || '',
      aiSummary: body.aiSummary || '',
      customerIntent: body.customerIntent || '',
      questionsAndObjections: Array.isArray(body.questionsAndObjections) ? body.questionsAndObjections : [],
      nextAction: body.nextAction || '',
      linkedAppointmentId,
      recordingUrl: body.recordingUrl || undefined,
    };

    const savedCall = await db.insertCall(callRecord);

    // 4. Log Activity Event
    const act: ActivityEvent = {
      id: `act-${Date.now()}`,
      leadId: lead.id,
      type: 'call',
      description: `AI ${callRecord.direction} call completed (${callRecord.duration}s, ${callRecord.outcome}) with ${callRecord.customerName}`,
      date: now,
      metadata: { callId: savedCall.id, aiAgent: callRecord.aiAgent, cost: callRecord.cost },
    };
    await db.insertActivity(act);

    return res.status(201).json({
      success: true,
      message: 'Call ingested successfully.',
      call: savedCall,
      lead,
      linkedAppointmentId,
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to ingest call', message: err.message });
  }
});

export default router;
