import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from './config';
import { app } from './app';
import { outboxDispatcher } from './services/outbox.service';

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

  // Start background outbox dispatcher for local dev polling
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
