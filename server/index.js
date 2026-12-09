import 'dotenv/config';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dbRoutes from './routes/dbRoutes.js';
import executeRoutes from './routes/executeRoutes.js';
import collabRoutes from './routes/collabRoutes.js';
import terminalRoutes from './routes/terminalRoutes.js';
import fsRoutes from './routes/fsRoutes.js';
import workspaceRoutes from './routes/workspaceRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import assessmentRoutes from './routes/assessmentRoutes.js';
import packageRoutes from './routes/packageRoutes.js';
import { createAccountProxy } from './accountProxy.js';
import authRoutes from './routes/authRoutes.js';
import { seedSampleDatabases } from './dbManager.js';
import { checkWorkspaceDatabase, isWorkspaceDatabaseConfigured } from './workspaceStore.js';
import { runMigrations } from './migrations.js';
import { isHostedEnvironment, localMachineOnly } from './hostedMode.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// Vite projects commonly keep machine-specific secrets in .env.local. The
// regular .env and process environment retain precedence when a value exists.
dotenv.config({ path: path.resolve(__dirname, '../.env.local') });
const distPath = process.env.FULLCODE_STATIC_DIR || path.resolve(__dirname, '../dist');

const app = express();
const PORT = process.env.PORT || 5001;
const hosted = isHostedEnvironment();
const allowedOrigins = String(process.env.CORS_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

// Middleware
app.disable('x-powered-by');
app.set('trust proxy', process.env.TRUST_PROXY === 'false' ? false : hosted && process.env.NODE_ENV === 'production' ? 1 : false);
const githubPagesOrigin = 'https://himanshugarg7707.github.io';
const loopbackHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;
const loopbackOrigin = /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;
app.use((req, res, next) => {
  const host = req.get('host');
  const origin = req.get('origin');
  if (!hosted && !loopbackHost.test(host || '')) {
    return res.status(403).json({ success: false, error: 'The desktop service requires a loopback host.' });
  }
  if (origin !== undefined) {
    const isHttpsOrigin = /^https:\/\/[^/]+$/i.test(origin);
    const isDeploymentOrigin = /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:vercel\.app|onrender\.com)$/i.test(origin);
    const allowed = hosted
      ? (
        origin === `https://${host}` ||
        loopbackOrigin.test(origin) ||
        isDeploymentOrigin ||
        origin === githubPagesOrigin ||
        (origin !== 'null' && allowedOrigins.includes(origin)) ||
        (allowedOrigins.length === 0 && isHttpsOrigin)
      )
      : (
        loopbackOrigin.test(origin) ||
        origin === 'null' ||
        origin.startsWith('file://') ||
        origin.startsWith('app://')
      );
    if (!allowed) return res.status(403).json({ success: false, error: 'Origin is not allowed.' });
  }
  return next();
});
app.use(cors({
  origin: true,
  credentials: true,
  allowedHeaders: ['Content-Type'],
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
}));
const localBody = express.json({ limit: process.env.API_BODY_LIMIT || '50mb' });
app.use(['/api', '/auth', '/workspaces', '/ai', '/collab', '/fs', '/execute', '/terminal', '/db'], (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  return next();
});

// Local account requests use the shared service unless a local account database is configured.
const accountApi = process.env.ACCOUNT_API_URL ||
  (!hosted && !isWorkspaceDatabaseConfigured() ? 'https://onlinecompiler-api.onrender.com' : '');
if (!hosted && accountApi) {
  app.use(['/api/auth', '/api/workspaces', '/api/assessments'], createAccountProxy(accountApi));
}

// Healthcheck
app.get(['/api/health', '/health', '/api/ready', '/ready'], async (req, res) => {
  const workspaceDatabase = isWorkspaceDatabaseConfigured()
    ? await checkWorkspaceDatabase()
    : { configured: false, connected: false };
  const unavailable = req.path.endsWith('/ready') && !workspaceDatabase.connected;
  res.set('Cache-Control', 'no-store').status(unavailable ? 503 : 200).json({
    status: unavailable ? 'unavailable' : 'ok',
    timestamp: new Date().toISOString(),
    service: 'Full Code Backend',
    workspaceDatabase,
  });
});

// Routes - supports both /api/xxx and /xxx for seamless Vercel serverless proxy routing
app.use(['/api/db', '/db'], localMachineOnly, localBody, dbRoutes);
app.use(['/api/execute', '/execute'], ...(hosted ? [] : [localBody]), executeRoutes);
app.use(['/api/terminal', '/terminal'], localMachineOnly, localBody, terminalRoutes);
app.use(['/api/collab', '/collab'], express.json({ limit: '512kb' }), collabRoutes);
app.use(['/api/fs', '/fs'], localMachineOnly, localBody, fsRoutes);
app.use(['/api/auth', '/auth'], express.json({ limit: '16kb' }), authRoutes);
app.use('/api/assessments', assessmentRoutes);
app.use(['/api/workspaces', '/workspaces'], workspaceRoutes);
app.use(['/api/ai', '/ai'], aiRoutes);
app.use(['/api/packages', '/packages'], localMachineOnly, localBody, packageRoutes);

app.use(['/api', '/auth', '/workspaces', '/db', '/execute', '/terminal', '/fs', '/collab', '/ai'], (_req, res) => {
  res.status(404).json({ success: false, error: 'API route not found.' });
});

// Static frontend serving for production desktop/web distributions
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  // In Express 5, use fallback middleware (avoids PathError from app.get('*'))
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    const indexPath = path.join(distPath, 'index.html');
    if (fs.existsSync(indexPath)) {
      return res.sendFile(indexPath);
    }
    return next();
  });
}

app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error);
  const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 500 ? error.status : 500;
  if (status >= 500) console.error('[API] Unhandled request error:', error);
  return res.status(status).json({
    success: false,
    error: status === 500 ? 'The server could not complete this request.' :
      status === 413 ? 'Request exceeds the allowed size.' : 'Invalid request.',
  });
});

// Seed sample databases and start server for local dev
if (!process.env.VERCEL) {
  if (!hosted) {
    seedSampleDatabases().catch((err) => console.warn('Database seed skipped:', err.message));
  }
  if (isWorkspaceDatabaseConfigured()) {
    runMigrations().catch((err) => console.error('Database migration unavailable; local compiler features remain online:', err.message));
  }
  const address = hosted ? '0.0.0.0' : '127.0.0.1';
  app.listen(PORT, address, () => {
    console.log(`Full Code ${hosted ? 'hosted' : 'local'} API listening on ${address}:${PORT}`);
  });
}

export default app;
