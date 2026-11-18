import { Router } from 'express';
import { db } from '../db';
import { requireAnyAuth } from '../middleware/auth';

const router = Router();

// List campaigns
router.get('/campaigns', requireAnyAuth(['all']), async (_req, res) => {
  try {
    const campaigns = await db.getCampaigns();
    return res.json(campaigns);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch campaigns', message: err.message });
  }
});

export default router;
