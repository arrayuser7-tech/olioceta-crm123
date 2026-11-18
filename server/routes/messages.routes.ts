import { Router } from 'express';
import { db } from '../db';
import { requireAnyAuth, requireSessionAuth } from '../middleware/auth';
import type { Message, MessageChannel } from '../../src/types';

const router = Router();

// 1. Ingest WhatsApp or SMS message from Make.com (Requires API Key)
router.post('/messages', requireAnyAuth(['messages:ingest', 'messages:write', 'all']), async (req, res) => {
  const body = req.body;
  const content = body.content || body.text || body.message;
  const phone = body.phoneNumber || body.phone || body.from || body.to;
  const customerName = body.customerName || body.name || 'WhatsApp Contact';

  if (!content) {
    return res.status(400).json({ error: 'Validation Error', message: 'content is required.' });
  }

  try {
    const now = new Date().toISOString();
    let leadId = body.leadId;

    if (!leadId && phone) {
      const leads = await db.getLeads(false);
      const lead = leads.find(l => l.phone.replace(/\D/g, '') === phone.replace(/\D/g, ''));
      if (lead) leadId = lead.id;
    }

    const message: Message = {
      id: body.id || `msg-${Date.now()}`,
      leadId: leadId || '',
      customerName: customerName,
      channel: (body.channel || 'whatsapp') as MessageChannel,
      direction: body.direction || 'inbound',
      content: content.trim(),
      date: body.date || now,
      status: body.status || 'received',
    };

    const saved = await db.insertMessage(message, body.conversationId);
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
