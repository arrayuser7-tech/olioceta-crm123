import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from './config';
import authRoutes from './routes/auth.routes';
import apiKeysRoutes from './routes/apiKeys.routes';
import leadsRoutes from './routes/leads.routes';
import appointmentsRoutes from './routes/appointments.routes';
import dealsRoutes from './routes/deals.routes';
import callsRoutes from './routes/calls.routes';
import automationsRoutes from './routes/automations.routes';
import campaignsRoutes from './routes/campaigns.routes';
import costsRoutes from './routes/costs.routes';
import analyticsRoutes from './routes/analytics.routes';
import settingsRoutes from './routes/settings.routes';
import activitiesRoutes from './routes/activities.routes';
import messagesRoutes from './routes/messages.routes';
import invoicesRoutes from './routes/invoices.routes';
import { outboxDispatcher } from './services/outbox.service';

const app = express();
app.set('trust proxy', 1);

app.use(cors({ origin: config.corsOrigin, credentials: true }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Health Check
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'Olioceta CRM Backend',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  });
});

// Mount Routes
app.use('/api', authRoutes);
app.use('/api/api-keys', apiKeysRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api', leadsRoutes);
app.use('/api', appointmentsRoutes);
app.use('/api', dealsRoutes);
app.use('/api', callsRoutes);
app.use('/api', automationsRoutes);
app.use('/api', campaignsRoutes);
app.use('/api', costsRoutes);
app.use('/api', analyticsRoutes);
app.use('/api', activitiesRoutes);
app.use('/api', messagesRoutes);
app.use('/api/invoices', invoicesRoutes);

// 404 Handler for API
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not Found', message: 'API endpoint does not exist.' });
});

async function startServer() {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const distPath = path.join(currentDir, '../dist');
  const hasDist = fs.existsSync(path.join(distPath, 'index.html'));

  if (config.nodeEnv !== 'production' || !hasDist) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    // Express v5-compatible SPA history fallback (avoids path-to-regexp '*' PathError)
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      return res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Start background outbox dispatcher for Make.com webhook delivery
  outboxDispatcher.start(2500);

  app.listen(config.port, '0.0.0.0', () => {
    console.log(`=======================================================`);
    console.log(`Olioceta CRM Server running on http://0.0.0.0:${config.port}`);
    console.log(`Mode: ${config.nodeEnv}`);
    console.log(`=======================================================`);
  });
}

const isTestImport = process.argv[1]?.endsWith('testServer.ts') || process.argv[1]?.endsWith('testAppointmentApi.ts');
if (!isTestImport) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

export default app;
