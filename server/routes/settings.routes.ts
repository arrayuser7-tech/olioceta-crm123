import { Router } from 'express';
import { db } from '../db';
import { requireSessionAuth } from '../middleware/auth';

const router = Router();

// Get business settings
router.get('/', requireSessionAuth, async (_req, res) => {
  try {
    const settings = await db.getSettings();
    return res.json(settings);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch settings', message: err.message });
  }
});

// Update business settings
router.patch('/', requireSessionAuth, async (req, res) => {
  try {
    const patch = req.body;
    delete patch.pin;
    delete patch.pinHash;

    const updated = await db.updateSettings(patch);
    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update settings', message: err.message });
  }
});

export default router;
