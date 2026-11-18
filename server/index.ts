import express from 'express';
import cors from 'cors';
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
import { outboxDispatcher } from './services/outbox.service';

const app = express();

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

// 404 Handler for API
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not Found', message: 'API endpoint does not exist.' });
});
import path from 'path';

// Serve frontend static files
const distPath = path.join(import.meta.dirname, '../dist');
app.use(express.static(distPath));
app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(distPath, 'index.html'));
});


// Start background outbox dispatcher for Make.com webhook delivery
outboxDispatcher.start(2500);

app.listen(config.port, () => {
  console.log(`=======================================================`);
  console.log(`🚀 Olioceta CRM Backend running on port ${config.port}`);
  console.log(`   Healthcheck: http://localhost:${config.port}/api/health`);
  console.log(`   Branding:    http://localhost:${config.port}/api/branding`);
  console.log(`   Outbox:      Dispatcher active (polling every 2.5s)`);
  console.log(`=======================================================`);
});

export default app;
