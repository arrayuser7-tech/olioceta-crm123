import { Router } from 'express';
import { db } from '../db';
import { requireAnyAuth } from '../middleware/auth';
import {
  normalizeCostCategory,
  type Call,
  type Lead,
  type ActivityEvent,
  type Appointment,
  type CostEntry,
} from '../../src/types';
import { getTimeBasedLeadStatus, resolveLeadStatus } from '../../src/utils/leadStatus';
import { findMatchingLead } from '../../src/utils/entityMatching';

const router = Router();

function formatProviderName(raw?: string): string {
  const clean = (raw || 'vapi').trim();
  const lower = clean.toLowerCase();
  if (lower === 'vapi') return 'Vapi';
  if (lower === 'telnyx') return 'Telnyx';
  if (lower === 'openai') return 'OpenAI';
  if (lower === 'gemini' || lower === 'google-gemini' || lower === 'google gemini') return 'Google Gemini';
  if (lower === 'groq') return 'Groq';
  if (lower === 'meta-whatsapp' || lower === 'whatsapp' || lower === 'meta whatsapp') return 'Meta WhatsApp';
  if (lower === 'make' || lower === 'make.com') return 'Make.com';
  if (lower === 'retell') return 'Retell AI';
  if (lower === 'bland' || lower === 'bland-ai') return 'Bland AI';
  return clean;
}

function inferLlmProvider(modelName?: string, fallbackProvider = 'OpenAI'): string {
  const m = (modelName || '').toLowerCase();
  if (m.includes('gpt') || m.includes('o1') || m.includes('o3') || m.includes('o4')) return 'OpenAI';
  if (m.includes('gemini')) return 'Google Gemini';
  if (m.includes('llama') || m.includes('mixtral') || m.includes('groq')) return 'Groq';
  if (m.includes('claude')) return 'Anthropic';
  return fallbackProvider;
}

function isNonNegativeNumber(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0;
}

// List calls
router.get('/calls', requireAnyAuth(['calls:read', 'calls:ingest']), async (req, res) => {
  try {
    let calls = await db.getCalls();
    const { direction, outcome, search } = req.query;

    if (search && typeof search === 'string') {
      const q = search.toLowerCase();
      calls = calls.filter(c =>
        (c.customerName || '').toLowerCase().includes(q) ||
        (c.phoneNumber || '').includes(q) ||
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

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'Validation Error', message: 'Request body must be a JSON object.' });
  }

  const rawPhone = body.phoneNumber ?? body.phone ?? body.from ?? body.to;
  if (typeof rawPhone !== 'string' || !rawPhone.trim()) {
    return res.status(400).json({ error: 'Validation Error', message: 'phoneNumber is required and must be a non-empty string.' });
  }
  const phone = rawPhone.trim();

  if (body.duration === undefined || body.duration === null || !isNonNegativeNumber(body.duration)) {
    return res.status(400).json({
      error: 'Validation Error',
      message: 'duration is required and must be a non-negative number (in seconds).',
    });
  }

  if (body.cost !== undefined && body.cost !== null && !isNonNegativeNumber(body.cost)) {
    return res.status(400).json({
      error: 'Validation Error',
      message: 'cost must be a non-negative number in USD.',
    });
  }

  if (body.callId !== undefined && (typeof body.callId !== 'string' || !body.callId.trim())) {
    return res.status(400).json({
      error: 'Validation Error',
      message: 'callId must be a non-empty string when provided.',
    });
  }

  if (body.startedAt !== undefined && (typeof body.startedAt !== 'string' || Number.isNaN(Date.parse(body.startedAt)))) {
    return res.status(400).json({
      error: 'Validation Error',
      message: 'startedAt must be a valid ISO date-time string.',
    });
  }

  if (body.date !== undefined && (typeof body.date !== 'string' || Number.isNaN(Date.parse(body.date)))) {
    return res.status(400).json({
      error: 'Validation Error',
      message: 'date must be a valid ISO date-time string.',
    });
  }

  if (body.provider !== undefined && (typeof body.provider !== 'string' || !body.provider.trim())) {
    return res.status(400).json({
      error: 'Validation Error',
      message: 'provider must be a non-empty string when provided.',
    });
  }

  if (body.direction !== undefined && body.direction !== 'inbound' && body.direction !== 'outbound') {
    return res.status(400).json({
      error: 'Validation Error',
      message: 'direction must be either "inbound" or "outbound".',
    });
  }

  if (body.costBreakdown !== undefined) {
    if (!body.costBreakdown || typeof body.costBreakdown !== 'object' || Array.isArray(body.costBreakdown)) {
      return res.status(400).json({
        error: 'Validation Error',
        message: 'costBreakdown must be an object with numeric USD fields (telephony, aiVoice, llm, other).',
      });
    }
    for (const key of ['telephony', 'aiVoice', 'llm', 'other'] as const) {
      if (body.costBreakdown[key] !== undefined && !isNonNegativeNumber(body.costBreakdown[key])) {
        return res.status(400).json({
          error: 'Validation Error',
          message: `costBreakdown.${key} must be a non-negative number in USD.`,
        });
      }
    }
  }

  if (body.tokens !== undefined) {
    if (!body.tokens || typeof body.tokens !== 'object' || Array.isArray(body.tokens)) {
      return res.status(400).json({
        error: 'Validation Error',
        message: 'tokens must be an object containing model, promptTokens, and completionTokens.',
      });
    }
    if (body.tokens.model !== undefined && typeof body.tokens.model !== 'string') {
      return res.status(400).json({ error: 'Validation Error', message: 'tokens.model must be a string.' });
    }
    if (body.tokens.promptTokens !== undefined && !isNonNegativeNumber(body.tokens.promptTokens)) {
      return res.status(400).json({ error: 'Validation Error', message: 'tokens.promptTokens must be a non-negative number.' });
    }
    if (body.tokens.completionTokens !== undefined && !isNonNegativeNumber(body.tokens.completionTokens)) {
      return res.status(400).json({ error: 'Validation Error', message: 'tokens.completionTokens must be a non-negative number.' });
    }
  }

  if (body.whatsappMessages !== undefined && !isNonNegativeNumber(body.whatsappMessages)) {
    return res.status(400).json({
      error: 'Validation Error',
      message: 'whatsappMessages must be a non-negative number.',
    });
  }

  if (body.automationOps !== undefined && !isNonNegativeNumber(body.automationOps)) {
    return res.status(400).json({
      error: 'Validation Error',
      message: 'automationOps must be a non-negative number.',
    });
  }

  if (
    body.questionsAndObjections !== undefined &&
    (!Array.isArray(body.questionsAndObjections) || body.questionsAndObjections.some((q: unknown) => typeof q !== 'string'))
  ) {
    return res.status(400).json({
      error: 'Validation Error',
      message: 'questionsAndObjections must be an array of strings.',
    });
  }

  const rawRecordingUrl = body.recordingUrl ?? body.recording_url ?? body.audioUrl ?? body.audio_url;
  let validatedRecordingUrl: string | undefined = undefined;
  if (rawRecordingUrl !== undefined && rawRecordingUrl !== null && rawRecordingUrl !== '') {
    if (typeof rawRecordingUrl !== 'string') {
      return res.status(400).json({
        error: 'Validation Error',
        message: 'recordingUrl (or audioUrl) must be a valid http:// or https:// URL string.',
      });
    }
    const trimmedUrl = rawRecordingUrl.trim();
    if (trimmedUrl) {
      try {
        const parsed = new URL(trimmedUrl);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          return res.status(400).json({
            error: 'Validation Error',
            message: 'recordingUrl (or audioUrl) must use http:// or https://.',
          });
        }
        validatedRecordingUrl = parsed.toString();
      } catch {
        return res.status(400).json({
          error: 'Validation Error',
          message: 'recordingUrl (or audioUrl) must be a valid http:// or https:// URL.',
        });
      }
    }
  }

  const customerName = (typeof body.customerName === 'string' && body.customerName.trim())
    ? body.customerName.trim()
    : (typeof body.name === 'string' && body.name.trim() ? body.name.trim() : 'Caller');
  const externalCallId = typeof body.callId === 'string'
    ? body.callId.trim()
    : (typeof body.externalCallId === 'string' && body.externalCallId.trim() ? body.externalCallId.trim() : undefined);

  try {
    // 0. Idempotency check: prevent duplicate records for the same callId
    if (externalCallId) {
      const existingCall = await db.findCallByExternalId(externalCallId);
      if (existingCall) {
        const existingCosts = await db.getCostsByExternalCallId(externalCallId);
        return res.status(200).json({
          success: true,
          duplicate: true,
          message: `Call ${externalCallId} already ingested; skipped duplicate creation.`,
          call: existingCall,
          costEntries: existingCosts,
        });
      }
    }

    const now = new Date().toISOString();
    const callDateIso = body.startedAt
      ? new Date(body.startedAt).toISOString()
      : (body.date ? new Date(body.date).toISOString() : now);
    const costDate = callDateIso.slice(0, 10);
    const durationSeconds = Math.round(body.duration);
    const rawProvider = typeof body.provider === 'string' ? body.provider.trim() : 'vapi';
    const providerLabel = formatProviderName(rawProvider);

    // 1. Find or create matching Lead using strict Name + Phone (or phone-only ONLY if caller name is generic placeholder)
    const leads = await db.getLeads();
    let lead = findMatchingLead(leads, {
      leadId: typeof body.leadId === 'string' ? body.leadId : undefined,
      name: customerName,
      phone,
      allowPhoneOnlyWhenNameGeneric: true,
    });

    if (!lead) {
      const newLead: Lead = {
        id: `lead-${Date.now()}`,
        name: customerName,
        phone,
        source: 'direct_call',
        status: body.bookedAppointment ? 'booked' : getTimeBasedLeadStatus(callDateIso),
        temperature: body.customerIntent?.toLowerCase().includes('emergency') || body.customerIntent?.toLowerCase().includes('book') ? 'hot' : 'warm',
        pipelineStage: 'contacted',
        stageHistory: ['leads', 'contacted'],
        dateReceived: callDateIso,
        lastActivity: callDateIso,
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
      const updated = await db.updateLead(lead.id, {
        lastActivity: callDateIso,
        nextAction: body.nextAction || lead.nextAction,
        aiSummary: body.aiSummary || lead.aiSummary,
      });
      if (updated) lead = updated;
    }

    // 2. Handle linked appointment booking if specified in call payload
    let linkedAppointmentId: string | undefined = undefined;
    if (body.bookedAppointment) {
      const apt = body.bookedAppointment;
      const newApt: Appointment = {
        id: `apt-${Date.now()}`,
        leadId: lead.id,
        customerName: lead.name,
        customerPhone: lead.phone || phone,
        customerEmail: lead.email || undefined,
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
        isDeleted: false,
      };
      const savedApt = await db.insertAppointment(newApt);
      linkedAppointmentId = savedApt.id;

      // Advance lead to meeting_booked and persist lifecycle status ('booked' unless deal exists)
      const [allApts, allDeals] = await Promise.all([
        db.getAppointments(false),
        db.getDeals(false),
      ]);
      const nextStatus = resolveLeadStatus(lead, allApts, allDeals, { forceFromEntities: true });
      const history = lead.stageHistory || [lead.pipelineStage];
      const newHistory = history.includes('meeting_booked') ? history : [...history, 'meeting_booked' as const];
      const bookedLead = await db.updateLead(lead.id, {
        status: nextStatus,
        pipelineStage: lead.pipelineStage === 'deal_won' ? 'deal_won' : 'meeting_booked',
        stageHistory: newHistory,
        lastActivity: callDateIso,
        nextAction: `${newApt.type} on ${newApt.date} at ${newApt.time}`,
      });
      if (bookedLead) lead = bookedLead;
    }

    // 3. Calculate total call cost in USD from costBreakdown or fallback cost
    const hasBreakdown = Boolean(body.costBreakdown);
    const telephonyAmt = hasBreakdown ? Number((body.costBreakdown.telephony ?? 0).toFixed(4)) : 0;
    const aiVoiceAmt = hasBreakdown ? Number((body.costBreakdown.aiVoice ?? 0).toFixed(4)) : 0;
    const llmAmt = hasBreakdown ? Number((body.costBreakdown.llm ?? 0).toFixed(4)) : 0;
    const otherAmt = hasBreakdown ? Number((body.costBreakdown.other ?? 0).toFixed(4)) : 0;
    const breakdownSum = Number((telephonyAmt + aiVoiceAmt + llmAmt + otherAmt).toFixed(4));

    const totalCostUSD = hasBreakdown && breakdownSum > 0
      ? breakdownSum
      : Number((body.cost !== undefined && body.cost !== null ? body.cost : 0.04).toFixed(4));

    // 4. Create Call Record
    const callRecord: Call = {
      id: typeof body.id === 'string' && body.id.trim() ? body.id.trim() : `call-${Date.now()}`,
      leadId: lead.id,
      customerName: lead.name,
      direction: body.direction || 'inbound',
      aiAgent: body.aiAgent || 'Sara - Front Desk AI',
      phoneNumber: phone,
      provider: rawProvider.toLowerCase(),
      externalCallId,
      date: callDateIso,
      duration: durationSeconds,
      cost: totalCostUSD,
      outcome: body.outcome || 'answered',
      transcript: body.transcript || '',
      aiSummary: body.aiSummary || '',
      customerIntent: body.customerIntent || '',
      questionsAndObjections: Array.isArray(body.questionsAndObjections) ? body.questionsAndObjections : [],
      nextAction: body.nextAction || '',
      linkedAppointmentId,
      recordingUrl: validatedRecordingUrl,
    };

    const savedCall = await db.insertCall(callRecord);

    // 5. Generate matching billing line items (cost_entries) in USD
    const durationMinutes = durationSeconds / 60;
    const voiceTotalUSD = hasBreakdown && breakdownSum > 0 ? (telephonyAmt + aiVoiceAmt) : totalCostUSD;
    const voiceRatePerMin = durationMinutes > 0
      ? voiceTotalUSD / durationMinutes
      : (voiceTotalUSD > 1.0 ? Infinity : 0);
    const voiceNeedsReview = voiceRatePerMin > 1.0;
    const voiceReviewReason = voiceNeedsReview
      ? (durationMinutes > 0
          ? `High voice rate: $${voiceRatePerMin.toFixed(2)}/min (exceeds $1.00/min threshold)`
          : `Voice charge of $${voiceTotalUSD.toFixed(2)} recorded for 0s call duration`)
      : undefined;

    const promptTokens = Number(body.tokens?.promptTokens || 0);
    const completionTokens = Number(body.tokens?.completionTokens || 0);
    const totalTokens = promptTokens + completionTokens;
    const modelName = typeof body.tokens?.model === 'string' && body.tokens.model.trim()
      ? body.tokens.model.trim()
      : undefined;

    const baseId = Date.now();
    let seq = 1;
    const nextCostId = () => `cost-${baseId}-${seq++}`;
    const createdCostEntries: CostEntry[] = [];

    if (hasBreakdown && breakdownSum > 0) {
      if (telephonyAmt > 0) {
        createdCostEntries.push(await db.insertCost({
          id: nextCostId(),
          category: normalizeCostCategory('Voice & Telephony'),
          provider: providerLabel === 'Vapi' ? 'Telnyx' : providerLabel,
          amount: telephonyAmt,
          currency: 'USD',
          date: costDate,
          description: `Carrier telephony — ${callRecord.direction} call with ${callRecord.customerName} (${durationMinutes.toFixed(1)} min)`,
          usageQuantity: durationSeconds,
          usageUnit: 'seconds',
          recordType: 'actual',
          callId: savedCall.id,
          externalCallId,
          needsReview: voiceNeedsReview,
          reviewReason: voiceReviewReason,
          durationSeconds,
        }));
      }

      if (aiVoiceAmt > 0) {
        createdCostEntries.push(await db.insertCost({
          id: nextCostId(),
          category: normalizeCostCategory('AI Voice Agent'),
          provider: providerLabel,
          amount: aiVoiceAmt,
          currency: 'USD',
          date: costDate,
          description: `${callRecord.aiAgent} — ${callRecord.direction} call with ${callRecord.customerName} (${durationMinutes.toFixed(1)} min)`,
          usageQuantity: durationSeconds,
          usageUnit: 'seconds',
          recordType: 'actual',
          callId: savedCall.id,
          externalCallId,
          needsReview: voiceNeedsReview,
          reviewReason: voiceReviewReason,
          durationSeconds,
        }));
      }

      if (llmAmt > 0 || totalTokens > 0) {
        createdCostEntries.push(await db.insertCost({
          id: nextCostId(),
          category: normalizeCostCategory('LLM APIs'),
          provider: inferLlmProvider(modelName, providerLabel === 'Vapi' ? 'OpenAI' : providerLabel),
          amount: llmAmt,
          currency: 'USD',
          date: costDate,
          description: `LLM inference${modelName ? ` (${modelName})` : ''} for ${callRecord.customerName}`,
          usageQuantity: totalTokens > 0 ? totalTokens : undefined,
          usageUnit: totalTokens > 0 ? 'tokens' : undefined,
          modelName,
          recordType: 'actual',
          callId: savedCall.id,
          externalCallId,
          promptTokens: promptTokens > 0 ? promptTokens : undefined,
          completionTokens: completionTokens > 0 ? completionTokens : undefined,
        }));
      }

      if (otherAmt > 0) {
        createdCostEntries.push(await db.insertCost({
          id: nextCostId(),
          category: normalizeCostCategory('Software & Hosting'),
          provider: providerLabel,
          amount: otherAmt,
          currency: 'USD',
          date: costDate,
          description: `Additional call infrastructure charge — ${callRecord.customerName}`,
          usageQuantity: 1,
          usageUnit: 'call',
          recordType: 'actual',
          callId: savedCall.id,
          externalCallId,
        }));
      }
    } else {
      // Fallback: if costBreakdown is missing, place full cost under AI Voice Agent
      createdCostEntries.push(await db.insertCost({
        id: nextCostId(),
        category: normalizeCostCategory('AI Voice Agent'),
        provider: providerLabel,
        amount: totalCostUSD,
        currency: 'USD',
        date: costDate,
        description: `${callRecord.aiAgent} — ${callRecord.direction} call with ${callRecord.customerName} (${durationMinutes.toFixed(1)} min)`,
        usageQuantity: durationSeconds,
        usageUnit: 'seconds',
        recordType: 'actual',
        callId: savedCall.id,
        externalCallId,
        needsReview: voiceNeedsReview,
        reviewReason: voiceReviewReason,
        durationSeconds,
      }));

      if (totalTokens > 0) {
        createdCostEntries.push(await db.insertCost({
          id: nextCostId(),
          category: normalizeCostCategory('LLM APIs'),
          provider: inferLlmProvider(modelName, 'OpenAI'),
          amount: 0,
          currency: 'USD',
          date: costDate,
          description: `LLM inference${modelName ? ` (${modelName})` : ''} for ${callRecord.customerName}`,
          usageQuantity: totalTokens,
          usageUnit: 'tokens',
          modelName,
          recordType: 'actual',
          callId: savedCall.id,
          externalCallId,
          promptTokens: promptTokens > 0 ? promptTokens : undefined,
          completionTokens: completionTokens > 0 ? completionTokens : undefined,
        }));
      }
    }

    if (typeof body.whatsappMessages === 'number' && body.whatsappMessages > 0) {
      createdCostEntries.push(await db.insertCost({
        id: nextCostId(),
        category: normalizeCostCategory('WhatsApp'),
        provider: 'Meta WhatsApp',
        amount: 0,
        currency: 'USD',
        date: costDate,
        description: `WhatsApp follow-up messaging for ${callRecord.customerName}`,
        usageQuantity: body.whatsappMessages,
        usageUnit: 'messages',
        recordType: 'actual',
        callId: savedCall.id,
        externalCallId,
      }));
    }

    if (typeof body.automationOps === 'number' && body.automationOps > 0) {
      createdCostEntries.push(await db.insertCost({
        id: nextCostId(),
        category: normalizeCostCategory('Automation'),
        provider: 'Make.com',
        amount: 0,
        currency: 'USD',
        date: costDate,
        description: `Automation workflow operations for ${callRecord.customerName}`,
        usageQuantity: body.automationOps,
        usageUnit: 'operations',
        recordType: 'actual',
        callId: savedCall.id,
        externalCallId,
      }));
    }

    // 6. Log Activity Event
    const act: ActivityEvent = {
      id: `act-${Date.now()}`,
      leadId: lead.id,
      type: 'call',
      description: `AI ${callRecord.direction} call completed (${callRecord.duration}s, ${callRecord.outcome}) with ${callRecord.customerName}`,
      date: callDateIso,
      metadata: {
        callId: savedCall.id,
        externalCallId,
        aiAgent: callRecord.aiAgent,
        cost: callRecord.cost,
        customerName: callRecord.customerName,
        customerPhone: callRecord.phoneNumber,
      },
    };
    await db.insertActivity(act);

    return res.status(201).json({
      success: true,
      message: 'Call ingested successfully.',
      call: savedCall,
      lead,
      linkedAppointmentId,
      costEntries: createdCostEntries,
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to ingest call', message: err.message });
  }
});

export default router;
