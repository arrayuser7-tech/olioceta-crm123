import { Router } from 'express';
import { db } from '../db';
import { requireAnyAuth } from '../middleware/auth';

const router = Router();

// Get activities
router.get('/activities', requireAnyAuth(['all']), async (req, res) => {
  try {
    const { leadId } = req.query;
    const activities = await db.getActivities(typeof leadId === 'string' ? leadId : undefined);
    return res.json(activities);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch activities', message: err.message });
  }
});

export default router;
