import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT=path.dirname(fileURLToPath(import.meta.url));
const read=async name=>fs.readFile(path.join(ROOT,name),'utf8');

test('TGG CONNECT launcher is a least-permission Manifest V3 extension',async()=>{
  const manifest=JSON.parse(await read('manifest.json'));
  assert.equal(manifest.manifest_version,3);
  assert.deepEqual(manifest.permissions,['storage','tabs']);
  assert.equal(manifest.action.default_popup,'popup.html');
  assert.equal(manifest.host_permissions,undefined);
  assert.equal(manifest.content_scripts,undefined);
});

test('launcher stores only a server origin and opens the existing console',async()=>{
  const js=await read('popup.js');
  const html=await read('popup.html');
  assert.match(js,/chrome\.storage\.sync\.set\(\{ baseUrl \}\)/);
  assert.match(js,/baseUrl \+ "\/console"/);
  assert.doesNotMatch(js,/localStorage|sessionStorage/);
  assert.doesNotMatch(js,/storage\.sync\.set\([^)]*(token|password)/i);
  assert.match(html,/Open CONNECT console/);
  assert.match(html,/Do not paste an access token here/);
});

test('setup guide keeps the relay loopback-only and uses Tailscale Serve, not Funnel',async()=>{
  const guide=await read('README.md');
  assert.match(guide,/tailscale serve --bg 10050/);
  assert.match(guide,/127\.0\.0\.1:10050/);
  assert.match(guide,/Do \*\*not\*\* use Tailscale Funnel/);
  assert.match(guide,/Android Chrome does not support ordinary desktop Chrome extensions/);
});
