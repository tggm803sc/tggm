import http from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { LeaseStore } from './lease-store.mjs';
import { PostgresLeaseStore } from './postgres-store.mjs';

const host = process.env.TGG_COORDINATION_HOST || '127.0.0.1';
const port = Number(process.env.TGG_COORDINATION_PORT || 10070);
const token = process.env.TGG_COORDINATION_TOKEN || '';
const store = process.env.TGG_COORDINATION_DATABASE_URL
  ? await PostgresLeaseStore.connect({ connectionString: process.env.TGG_COORDINATION_DATABASE_URL })
  : new LeaseStore();
const MAX_BODY = 16 * 1024;

function authorized(req) {
  const header = req.headers.authorization || '';
  const expected = Buffer.from('Bearer ' + token);
  const supplied = Buffer.from(header);
  return Boolean(token) && expected.length === supplied.length && timingSafeEqual(supplied, expected);
}
function send(res, status, value) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-tgg-owner': 'TGG', 'x-tgg-service': 'tgg-coordination' });
  res.end(JSON.stringify(value));
}
async function readBody(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw Object.assign(new Error('body_too_large'), { status: 413 });
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw Object.assign(new Error('invalid_json'), { status: 400 }); }
}
function routeError(error) {
  return { ok: false, status: error.status || 400, error: error.message || 'request_failed' };
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/health') {
      return send(res, 200, { ok: true, owner: 'TGG', service: 'tgg-coordination', status: 'online', storage_mode: store.storageMode || 'single-authority-durable-json', shared_storage: store.storageMode === 'postgresql-shared-transactional', high_availability: false, checked_at: new Date().toISOString() });
    }
    if (!authorized(req)) return send(res, 401, { ok: false, error: 'unauthorized' });

    if (req.method === 'GET' && url.pathname === '/v1/leases') {
      return send(res, 200, { ok: true, provider: 'tgg-coordination', owner: 'TGG', storage_mode: store.storageMode || 'single-authority-durable-json', shared_storage: store.storageMode === 'postgresql-shared-transactional', high_availability: false, capabilities: ['atomic-leases', 'fencing-tokens', 'ttl', 'renewal', 'owner-bound-release', 'idempotency', 'audit', ...(store.storageMode === 'postgresql-shared-transactional' ? ['shared-transactional-storage'] : ['single-authority-storage'])] });
    }
    const statusMatch = url.pathname.match(/^\/v1\/leases\/([^/]+)\/status$/);
    if (req.method === 'GET' && statusMatch) {
      const result = await store.status(decodeURIComponent(statusMatch[1]));
      return send(res, 200, result);
    }
    if (req.method === 'POST' && url.pathname === '/v1/leases/acquire') {
      const result = await store.acquire(await readBody(req));
      return send(res, result.status || (result.ok ? 200 : 409), result);
    }
    const mutationMatch = url.pathname.match(/^\/v1\/leases\/([^/]+)\/(renew|release)$/);
    if (req.method === 'POST' && mutationMatch) {
      const resource = decodeURIComponent(mutationMatch[1]);
      const input = { ...(await readBody(req)), resource };
      const result = mutationMatch[2] === 'renew' ? await store.renew(input) : await store.release(input);
      return send(res, result.status || (result.ok ? 200 : 409), result);
    }
    return send(res, 404, { ok: false, error: 'not_found' });
  } catch (error) {
    const result = routeError(error);
    return send(res, result.status, result);
  }
});

if (!token || token.length < 32) {
  console.error('TGG_COORDINATION_TOKEN must be set to a generated secret of at least 32 characters; refusing to start.');
  process.exit(1);
}
await store.init();
server.listen(port, host, () => {
  console.log(JSON.stringify({ owner: 'TGG', service: 'tgg-coordination', host, port, storage_mode: store.storageMode || 'single-authority-durable-json', shared_storage: store.storageMode === 'postgresql-shared-transactional', high_availability: false }));
});
server.on('error', error => { console.error('tgg-coordination-server-error', error.message); process.exitCode = 1; });
