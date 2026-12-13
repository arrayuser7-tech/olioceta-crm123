import { Router } from 'express';
import { db } from '../db';
import { requireAnyAuth } from '../middleware/auth';
import type { ActivityEvent, Message, MessageChannel } from '../../src/types';
import { findMatchingLead } from '../../src/utils/entityMatching';

const router = Router();

// 1. Ingest WhatsApp or SMS message from Make.com (Requires API Key)
router.post('/messages', requireAnyAuth(['messages:ingest', 'messages:write', 'all']), async (req, res) => {
  const body = req.body;
  const content = body.content || body.text || body.message;
  const phone = (body.customerPhone || body.phoneNumber || body.phone || body.from || body.to || '').trim();
  const rawCustomerName = (body.customerName || body.name || '').trim();

  if (!content) {
    return res.status(400).json({ error: 'Validation Error', message: 'content is required.' });
  }

  try {
    const now = new Date().toISOString();
    const leads = await db.getLeads(false);
    const matchedLead = findMatchingLead(leads, {
      leadId: body.leadId,
      name: rawCustomerName || undefined,
      phone: phone || undefined,
      allowPhoneOnlyWhenNameGeneric: true,
    });

    const leadId = matchedLead?.id || '';
    const resolvedName = rawCustomerName || matchedLead?.name || 'WhatsApp Contact';
    const resolvedPhone = phone || matchedLead?.phone || undefined;

    const message: Message = {
      id: body.id || `msg-${Date.now()}`,
      leadId,
      customerName: resolvedName,
      customerPhone: resolvedPhone,
      channel: (body.channel || 'whatsapp') as MessageChannel,
      direction: body.direction || 'inbound',
      content: content.trim(),
      date: body.date || now,
      status: body.status || 'received',
    };

    const saved = await db.insertMessage(message, body.conversationId);

    if (matchedLead) {
      await db.updateLead(matchedLead.id, { lastActivity: message.date });
      const act: ActivityEvent = {
        id: `act-${Date.now()}`,
        leadId: matchedLead.id,
        type: 'message',
        description: `${message.direction === 'outbound' ? 'Outbound' : 'Inbound'} ${message.channel.toUpperCase()} message ${message.direction === 'outbound' ? 'to' : 'from'} ${resolvedName}`,
        date: message.date,
        metadata: {
          messageId: saved.id,
          channel: message.channel,
          customerName: resolvedName,
          customerPhone: resolvedPhone,
        },
      };
      await db.insertActivity(act);
    }

    return res.status(201).json({
      success: true,
      message: saved,
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to ingest message', message: err.message });
  }
});

// 2. Update message delivery status from Make.com / Meta webhook
router.patch('/messages/:id/status', requireAnyAuth(['messages:ingest', 'messages:write', 'all']), async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  if (!status) return res.status(400).json({ error: 'Validation Error', message: 'status is required.' });

  try {
    await db.updateMessageStatus(id, status);
    return res.json({ success: true, message: `Message status updated to ${status}.` });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update message status', message: err.message });
  }
});

// 3. Retrieve conversations for CRM UI display
router.get('/conversations', requireAnyAuth(['all']), async (_req, res) => {
  try {
    const convs = await db.getConversations();
    return res.json(convs);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch conversations', message: err.message });
  }
});

// 4. Retrieve messages for a conversation or lead
router.get('/messages', requireAnyAuth(['all']), async (req, res) => {
  const { conversationId, leadId } = req.query;
  try {
    const msgs = await db.getMessages(
      typeof conversationId === 'string' ? conversationId : undefined,
      typeof leadId === 'string' ? leadId : undefined
    );
    return res.json(msgs);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch messages', message: err.message });
  }
});

export default router;
