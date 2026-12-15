import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createStudioWindowView } from '../server/lib/studio-window-view.mjs';

const origin = 'https://studio.example.ts.net';
const frame = Buffer.from([255, 216, 4, 7, 9, 255, 217]);
function fixture() {
  let time = 1000;
  const gate = createStudioWindowView({ origin, now: () => time });
  async function post(route, { data, token, headers = {}, peer = '127.0.0.1', method = 'POST' } = {}) {
    const json = data && !Buffer.isBuffer(data);
    const bytes = json ? Buffer.from(JSON.stringify(data)) : data;
    const req = Object.assign(Readable.from(bytes ? [bytes] : []), {
      url: '/__tgg/window-view/' + route, socket: { remoteAddress: peer }, method,
      headers: { host: 'studio.example.ts.net', origin, 'sec-fetch-site': 'same-origin',
        ...(bytes ? { 'content-length': String(bytes.length), 'content-type': json ? 'application/json' : 'image/jpeg' } : {}),
        ...(token ? { cookie: token } : {}), ...headers },
    });
    const out = {};
    await gate.handle(req, {
      writeHead(status, head) { out.status = status; out.head = head; },
      end(bytes) { out.data = bytes; },
    });
    return out;
  }
  const claim = (role, code) => post('claim', { data: { role, code } });
  const cookie = reply => reply.head['set-cookie'].split(';')[0];
  return { gate, post, claim, cookie, advance: ms => { time += ms; } };
}

test('owner must opt in; viewer can only read frames and never send input', async () => {
  const { gate, post, claim, cookie } = fixture();
  assert.equal((await post('pull')).status, 410);
  const pair = gate.issue();
  assert.equal((await claim('viewer', pair.owner)).status, 403);
  const owner = cookie(await claim('owner', pair.owner));
  const viewer = cookie(await claim('viewer', pair.viewer));
  assert.equal((await claim('viewer', pair.viewer)).status, 403);
  assert.equal((await post('push', { token: viewer, data: frame })).status, 403);
  assert.equal((await post('stop', { token: viewer })).status, 403);
  assert.equal((await post('input', { token: viewer, data: { key: 'w' } })).status, 404);
  assert.equal((await post('pull', { token: owner })).status, 403);
  assert.equal((await post('push', { token: owner, data: frame })).status, 204);
  const shown = await post('pull', { token: viewer });
  assert.equal(shown.status, 200);
  assert.equal(shown.head['cache-control'], 'no-store');
  assert.deepEqual(shown.data, frame);
  assert.equal((await post('stop', { token: owner })).status, 204);
  assert.equal((await post('pull', { token: viewer })).status, 410);
});

test('off-origin/Funnel/oversize rejected; stale or expired sessions show nothing', async () => {
  const { gate, post, claim, cookie, advance } = fixture();
  const pair = gate.issue();
  const owner = cookie(await claim('owner', pair.owner));
  const viewer = cookie(await claim('viewer', pair.viewer));
  for (const opts of [{ peer: '10.2.3.4' }, { headers: { origin: 'https://unknown.example' } },
    { headers: { 'tailscale-funnel-request': 'true' } }])
    assert.equal((await post('pull', { token: viewer, ...opts })).status, 403);
  assert.equal((await post('push', { token: owner, data: frame,
    headers: { 'content-length': '184321' } })).status, 400);
  advance(600);
  assert.equal((await post('push', { token: owner, data: frame })).status, 204);
  advance(2600);
  assert.equal((await post('pull', { token: viewer })).status, 204);
  advance(600000);
  assert.equal((await post('push', { token: owner, data: frame })).status, 410);
});
