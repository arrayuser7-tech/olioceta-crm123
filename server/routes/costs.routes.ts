import { Router } from 'express';
import { db } from '../db';
import { requireAnyAuth } from '../middleware/auth';
import { normalizeCostCategory, type CostEntry } from '../../src/types';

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
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'Validation Error', message: 'Request body must be a JSON object.' });
  }
  if (typeof body.category !== 'string' || !body.category.trim()) {
    return res.status(400).json({ error: 'Validation Error', message: 'category is required and must be a non-empty string.' });
  }
  if (typeof body.provider !== 'string' || !body.provider.trim()) {
    return res.status(400).json({ error: 'Validation Error', message: 'provider is required and must be a non-empty string.' });
  }
  if (typeof body.amount !== 'number' || !Number.isFinite(body.amount) || body.amount < 0) {
    return res.status(400).json({ error: 'Validation Error', message: 'amount is required and must be a non-negative number in USD.' });
  }
  if (
    body.usageQuantity !== undefined &&
    body.usageQuantity !== null &&
    (typeof body.usageQuantity !== 'number' || !Number.isFinite(body.usageQuantity) || body.usageQuantity < 0)
  ) {
    return res.status(400).json({ error: 'Validation Error', message: 'usageQuantity must be a non-negative number.' });
  }
  if (body.date !== undefined && (typeof body.date !== 'string' || Number.isNaN(Date.parse(body.date)))) {
    return res.status(400).json({ error: 'Validation Error', message: 'date must be a valid ISO date string (YYYY-MM-DD).' });
  }

  try {
    const category = normalizeCostCategory(body.category);
    const amountUSD = Number(body.amount.toFixed(4));
    const usageQuantity = body.usageQuantity !== undefined && body.usageQuantity !== null
      ? Number(body.usageQuantity)
      : undefined;
    const usageUnit = typeof body.usageUnit === 'string' ? body.usageUnit.trim() : undefined;

    // Sanity check: flag voice entries where cost per minute exceeds $1.00/min
    let needsReview = Boolean(body.needsReview);
    let reviewReason: string | undefined = typeof body.reviewReason === 'string' ? body.reviewReason : undefined;

    if (category === 'Voice & Telephony' || category === 'AI Voice Agent') {
      let durationMinutes = 0;
      const unitLower = (usageUnit || '').toLowerCase();
      if (usageQuantity !== undefined && usageQuantity > 0) {
        if (unitLower === 'seconds' || unitLower === 'sec' || unitLower === 's') {
          durationMinutes = usageQuantity / 60;
        } else if (unitLower === 'minutes' || unitLower === 'min' || unitLower === 'mins') {
          durationMinutes = usageQuantity;
        }
      }
      if (durationMinutes > 0) {
        const ratePerMin = amountUSD / durationMinutes;
        if (ratePerMin > 1.0) {
          needsReview = true;
          reviewReason = `High voice rate: $${ratePerMin.toFixed(2)}/min (exceeds $1.00/min threshold)`;
        }
      }
    }

    const entry: CostEntry = {
      id: typeof body.id === 'string' && body.id.trim() ? body.id.trim() : `cost-${Date.now()}`,
      category,
      provider: body.provider.trim(),
      amount: amountUSD,
      currency: 'USD',
      date: body.date ? body.date.slice(0, 10) : new Date().toISOString().slice(0, 10),
      description: typeof body.description === 'string' && body.description.trim()
        ? body.description.trim()
        : `${body.provider.trim()} usage charge`,
      usageQuantity,
      usageUnit,
      modelName: typeof body.modelName === 'string' ? body.modelName.trim() : undefined,
      recordType: body.recordType || 'actual',
      needsReview,
      reviewReason,
    };

    const saved = await db.insertCost(entry);
    return res.status(201).json(saved);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to ingest cost', message: err.message });
  }
});

export default router;
