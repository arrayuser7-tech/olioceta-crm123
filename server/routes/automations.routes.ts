import { Router } from 'express';
import { db } from '../db';
import { requireAnyAuth } from '../middleware/auth';

const router = Router();

// List automations
router.get('/automations', requireAnyAuth(['automations:read', 'automations:report']), async (_req, res) => {
  try {
    const automations = await db.getAutomations();
    return res.json(automations);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch automations', message: err.message });
  }
});

// Record an execution from Make.com, Zapier, n8n, or script
router.post('/automations/:id/executions', requireAnyAuth(['automations:report']), async (req, res) => {
  const { id } = req.params;
  const { status, relatedCustomer, message } = req.body;

  if (!status || !message) {
    return res.status(400).json({ error: 'Validation Error', message: 'status ("success"|"failed") and message are required.' });
  }

  try {
    await db.recordAutomationExecution(id, {
      status,
      relatedCustomer,
      message,
    });

    return res.status(201).json({
      success: true,
      message: `Execution recorded for automation ${id}.`,
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to record execution', message: err.message });
  }
});

export default router;
