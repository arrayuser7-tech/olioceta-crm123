import { Router } from 'express';
import { db } from '../db';
import { requireAnyAuth } from '../middleware/auth';
import type { CostEntry } from '../../src/types';

const router = Router();

// List costs
router.get('/costs', requireAnyAuth(['costs:read', 'costs:ingest']), async (_req, res) => {
  try {
    const costs = await db.getCosts();
    return res.json(costs);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch costs', message: err.message });
  }
});

// Ingest cost from automation/provider
router.post('/costs', requireAnyAuth(['costs:ingest']), async (req, res) => {
  const body = req.body;
  if (!body.category || !body.provider || body.amount === undefined) {
    return res.status(400).json({ error: 'Validation Error', message: 'category, provider, and amount are required.' });
  }

  try {
    const entry: CostEntry = {
      id: body.id || `cost-${Date.now()}`,
      category: body.category,
      provider: body.provider,
      amount: Number(body.amount),
      currency: body.currency || 'USD',
      date: body.date || new Date().toISOString().split('T')[0],
      description: body.description || `${body.provider} usage charge`,
      usageQuantity: body.usageQuantity ? Number(body.usageQuantity) : undefined,
      usageUnit: body.usageUnit,
      modelName: body.modelName,
      recordType: body.recordType || 'actual',
    };

    const saved = await db.insertCost(entry);
    return res.status(201).json(saved);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to ingest cost', message: err.message });
  }
});

export default router;
