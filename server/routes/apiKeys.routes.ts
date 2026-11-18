import { Router } from 'express';
import crypto from 'crypto';
import { db, hashKey, type ApiKeyRecord } from '../db';
import { requireSessionAuth } from '../middleware/auth';

const router = Router();

// List all API keys
router.get('/', requireSessionAuth, async (_req, res) => {
  try {
    const keys = await db.getApiKeys();
    const sanitized = keys.map(k => ({
      id: k.id,
      name: k.name,
      keyPrefix: k.keyPrefix,
      scopes: k.scopes,
      isActive: k.isActive,
      lastUsedAt: k.lastUsedAt || null,
      createdAt: k.createdAt,
    }));
    return res.json(sanitized);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to list API keys', message: err.message });
  }
});

// Create a new API key
router.post('/', requireSessionAuth, async (req, res) => {
  const { name, scopes = ['all'], prefix = 'oli_live_' } = req.body;

  if (!name || typeof name !== 'string') {
    return res.status(400).json({ error: 'Name Required', message: 'Please provide a name for this API key (e.g., "Vapi Voice Agent").' });
  }

  try {
    const randomBytes = crypto.randomBytes(16).toString('hex');
    const safePrefix = prefix.endsWith('_') ? prefix : `${prefix}_`;
    const rawKey = `${safePrefix}${randomBytes}`;
    const keyPrefix = rawKey.substring(0, 14) + '...';
    const keyHash = hashKey(rawKey);

    const record: ApiKeyRecord = {
      id: `key_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      name: name.trim(),
      keyPrefix,
      keyHash,
      scopes: Array.isArray(scopes) && scopes.length > 0 ? scopes : ['all'],
      isActive: true,
      createdAt: new Date().toISOString(),
    };

    await db.createApiKey(record);

    return res.status(201).json({
      success: true,
      message: 'API Key generated successfully. Save this key now; it will not be displayed again.',
      apiKey: {
        id: record.id,
        name: record.name,
        keyPrefix: record.keyPrefix,
        scopes: record.scopes,
        isActive: record.isActive,
        createdAt: record.createdAt,
        rawKey, // Returned only ONCE upon creation
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to create API key', message: err.message });
  }
});

// View automation logs (MUST be before /:id)
router.get('/logs', requireSessionAuth, async (_req, res) => {
  try {
    const logs = await db.getApiKeyLogs();
    return res.json(logs);
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch logs', message: err.message });
  }
});

// Toggle API key active/inactive
router.patch('/:id/toggle', requireSessionAuth, async (req, res) => {
  const { id } = req.params;
  const { isActive } = req.body;

  if (typeof isActive !== 'boolean') {
    return res.status(400).json({ error: 'Invalid state', message: 'isActive must be a boolean.' });
  }

  try {
    await db.toggleApiKey(id, isActive);
    return res.json({ success: true, message: `API key ${isActive ? 'activated' : 'disabled'}.` });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to toggle API key', message: err.message });
  }
});

// Revoke / Delete API key
router.delete('/:id', requireSessionAuth, async (req, res) => {
  const { id } = req.params;
  try {
    await db.deleteApiKey(id);
    return res.json({ success: true, message: 'API key revoked and deleted.' });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to delete API key', message: err.message });
  }
});

export default router;
