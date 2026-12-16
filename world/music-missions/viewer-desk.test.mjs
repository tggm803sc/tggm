import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { localViewerUrl } from './viewer-desk.mjs';
test('allow existing loopback viewer URLs only', () => {
  for (const url of ['http://127.0.0.1:8811/view','http://localhost:8811/','https://[::1]:8811/']) assert.equal(localViewerUrl(url),url);
  for (const url of ['https://localhost.example.org/','http://127.0.0.1@evil.example/','http://127.0.0.1:pass@127.0.0.1:8811/',
    'file:///C:/a.html','javascript:alert(1)','http://2130706433/','http://192.168.1.10:8811/']) assert.equal(localViewerUrl(url),null);
});
test('the demo opens the bundled game in a separate tab, not the desktop frame', async () => {
  const html = await readFile(new URL('./viewer-desk.html',import.meta.url),'utf8');
  assert.match(html,/href="index\.html" target="_blank" rel="noopener noreferrer">Open disposable music demo/);
  assert.match(html,/id="open-viewer"[^>]*hidden/);
  assert.doesNotMatch(html,/<iframe|<form|<object|<embed/);
});
