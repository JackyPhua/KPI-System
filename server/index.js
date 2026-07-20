const express = require('express');
const path = require('path');
const { getDatabase, loadBootstrap, saveBootstrap, getDbPath } = require('./db');

function createApp(staticDir) {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, db: getDbPath(), desktop: !!process.env.SERVICE_KPI_DB_PATH });
  });

  app.get('/api/bootstrap', (_req, res) => {
    const db = getDatabase();
    res.json(loadBootstrap(db));
  });

  app.put('/api/bootstrap', (req, res) => {
    const db = getDatabase();
    saveBootstrap(db, req.body || {});
    res.json({ ok: true });
  });

  app.use(express.static(staticDir));
  app.get('/', (_req, res) => {
    res.sendFile(path.join(staticDir, 'ServiceKPI.html'));
  });

  return app;
}

function startServer(options = {}) {
  const port = options.port || 3847;
  const staticDir = options.staticDir || path.join(__dirname, '..');
  if (options.dbPath) process.env.SERVICE_KPI_DB_PATH = options.dbPath;

  getDatabase();
  const app = createApp(staticDir);

  return new Promise((resolve, reject) => {
    const server = app.listen(port, '127.0.0.1', () => {
      console.log(`Service KPI API http://127.0.0.1:${port}`);
      console.log(`Database: ${process.env.SERVICE_KPI_DB_PATH || 'data/service_kpi.db'}`);
      resolve({ app, server, port });
    });
    server.on('error', reject);
  });
}

if (require.main === module) {
  startServer();
}

module.exports = { createApp, startServer };
