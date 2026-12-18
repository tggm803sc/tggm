/**
 * TGG Server + TGG OS Control Plane Gateway.
 * Exposes unified health, Service Registry, Durable Gravity Queue, Release Engine, and Builder endpoints.
 */
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { WorkerAuth } from './auth-token.mjs';
import { ServiceRegistry } from './service-registry.mjs';
import { buildIdentityUrl, verifyDeployment } from './release-engine.mjs';
import { GravityCoordinator } from './gravity-worker.mjs';
import { runVerificationCommand } from './builder-runner.mjs';

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      if (raw.length + chunk.length > 1_000_000) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      raw += chunk;
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

export function createUnifiedGateway({
  stateFile = null,
  gravity = new GravityCoordinator({ stateFile }),
  registry = new ServiceRegistry(),
  auth = new WorkerAuth(),
  previewBase = 'https://tggm803sc.github.io/tggm/world/',
} = {}) {
  const identityUrl = buildIdentityUrl(previewBase);
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    try {
      // Public read-only health & OS overview
      if (req.method === 'GET' && url.pathname === '/health') {
        return sendJson(res, 200, { status: 'ok', service: 'tgg-unified-gateway', uptimeSec: Math.round(process.uptime()) });
      }

      if (req.method === 'GET' && url.pathname === '/os/status') {
        const snapshot = gravity.getSnapshot();
        return sendJson(res, 200, {
          ecosystem: 'TGG',
          serviceCount: registry.list().length,
          services: registry.list().map((s) => ({ id: s.id, track: s.track, status: s.status })),
          gravity: {
            workerCount: snapshot.workers.length,
            queuedTasks: snapshot.tasks.filter((t) => t.status === 'queued').length,
            activeTasks: snapshot.tasks.filter((t) => t.status === 'in_progress').length,
            recoveredJobs: snapshot.recoveredJobs.length,
          },
        });
      }

      // All execution & control endpoints require valid HMAC worker token
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const authResult = auth.verifyToken(token);
      if (!authResult.valid) {
        return sendJson(res, 401, { error: 'Unauthorized', reason: authResult.reason });
      }

      const { sub, role } = authResult.payload;
      const workerRoute = req.method === 'POST' &&
        ['/gravity/workers', '/gravity/claim', '/gravity/complete'].includes(url.pathname);
      if (role !== 'coordinator' && !(role === 'worker' && workerRoute)) {
        return sendJson(res, 403, { error: 'Forbidden' });
      }

      if (req.method === 'GET' && url.pathname === '/registry/services') {
        return sendJson(res, 200, { startupOrder: registry.resolveStartupOrder(), services: registry.list() });
      }

      if (req.method === 'POST' && url.pathname === '/registry/probe') {
        const body = await readJsonBody(req);
        if (body.id) {
          const svc = await registry.probeService(body.id, { timeoutMs: body.timeoutMs });
          return sendJson(res, 200, { service: svc, dependencyHealth: registry.getDependencyHealth(body.id) });
        }
        const results = await registry.probeAll({ timeoutMs: body.timeoutMs });
        return sendJson(res, 200, { services: results });
      }

      if (req.method === 'POST' && url.pathname === '/release/verify') {
        const { currentSha } = await readJsonBody(req);
        const outcome = await verifyDeployment({ currentSha, identityUrl });
        return sendJson(res, outcome.status === 'verified' ? 200 : 502, outcome);
      }

      if (req.method === 'POST' && url.pathname === '/gravity/workers') {
        const body = await readJsonBody(req);
        return sendJson(res, 201, gravity.registerWorker({ ...body, id: role === 'worker' ? sub : body.id }));
      }

      if (req.method === 'POST' && url.pathname === '/gravity/tasks') {
        const body = await readJsonBody(req);
        return sendJson(res, 201, gravity.enqueueTask(body));
      }

      if (req.method === 'POST' && url.pathname === '/gravity/claim') {
        const body = await readJsonBody(req);
        const task = gravity.claimNextTask(role === 'worker' ? sub : body.workerId);
        return sendJson(res, 200, { task });
      }

      if (req.method === 'POST' && url.pathname === '/gravity/complete') {
        const body = await readJsonBody(req);
        const task = gravity.completeTask(body.taskId, { ...body, workerId: role === 'worker' ? sub : body.workerId });
        return sendJson(res, 200, { task });
      }

      if (req.method === 'POST' && url.pathname === '/builder/verify') {
        const result = runVerificationCommand();
        return sendJson(res, 200, result);
      }

      return sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  });

  return { server, gravity, registry, auth };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 8787);
  const stateFile = process.env.TGG_STATE_FILE || './tgg-coordination/unified-bridge/.tgg-queue-state.json';
  const { server } = createUnifiedGateway({ stateFile });
  server.listen(port, '127.0.0.1', () => {
    console.log(`TGG Unified Gateway listening on http://127.0.0.1:${port}`);
  });
}
