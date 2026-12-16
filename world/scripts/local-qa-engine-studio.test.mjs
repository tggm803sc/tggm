import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { once } from 'node:events';
import test from 'node:test';
import { selectPackage, startDisposableServer } from './local-qa-engine-studio.mjs';

const id = 'f'.repeat(40);
const second = 'c'.repeat(40);
async function fixture(t) {
  // Windows may advertise TEMP via an 8.3 alias; place the fixture under the canonical temp root.
  const app = await mkdtemp(join(await realpath(tmpdir()), 'tgg-qa-studio-test-'));
  t.after(() => rm(app, {recursive:true,force:true}));
  const root = join(app, 'web');
  await mkdir(join(root, 'assets'), {recursive:true});
  await writeFile(join(root, 'world.html'), '<title>Packaged Disposable World</title>');
  await writeFile(join(root, 'assets', 'fixture.js'), 'const x = true;');
  await writeFile(join(root, 'private.txt'), 'not served');
  await writeFile(join(root, 'tgg-desktop-build.json'), JSON.stringify({commit:id}));
  return { app, root };
}

test('the pinned server accepts read-only assets and notices an on-disk build change', async t => {
  const {app,root} = await fixture(t);
  assert.equal(await selectPackage(app, root, id), root);
  await assert.rejects(selectPackage(app, app, id), /installed Studio package/);
  const server = await startDisposableServer(root);
  t.after(server.close);
  const get = (path, options) => fetch(new URL(path,server.url),options);
  assert.match(await (await fetch(server.url)).text(),/Disposable World/);
  assert.equal(await (await get('/assets/fixture.js')).text(), 'const x = true;');
  assert.equal((await get('/assets/fixture.js?extra=1')).status,404);
  assert.equal((await get('/assets/fixture.js',{method:'POST',body:'not sent'})).status,405);
  assert.equal((await get('/private.txt')).status,404);
  assert.equal((await get('/tgg-desktop-build.json')).status,404);
  assert.deepEqual(await (await get('/tgg-preview-build.json')).json(), {commit:id});
  await writeFile(join(root, 'tgg-desktop-build.json'), JSON.stringify({commit:second}));
  assert.deepEqual(await (await get('/tgg-preview-build.json')).json(), {commit:second});
});

test('an asset link outside the packaged build is not served', {skip:process.platform==='win32'}, async t => {
  const {app,root} = await fixture(t);
  await writeFile(join(app, 'outside.js'), 'outside');
  await symlink(join(app, 'outside.js'), join(root,'assets','other.js'));
  const server = await startDisposableServer(root);
  t.after(server.close);
  assert.equal((await fetch(new URL('/assets/other.js', server.url))).status,404);
});

test('native helper process writes a matching no-browser preflight receipt; wrong revision stays blocked', async t => {
  const {app,root} = await fixture(t);
  const qa=join(app,'qa');
  const good=join(app,'local-good');
  const bad=join(app,'local-bad');
  for(const path of [qa,good,bad]) await mkdir(path);
  for(const name of ['local-qa-engine-studio.mjs','local-qa-auto-next.mjs'])
    await cp(new URL(name,import.meta.url), join(qa,name));
  const runner=join(qa,basename(new URL(import.meta.url).pathname).replace('.test',''));
  const child=async (sha,evidence) => {
    const p=spawn(process.execPath,[runner,root,sha,evidence,'verify-dry-run'], {stdio:['pipe','ignore','ignore']});
    const [code] = await once(p,'close');
    return code;
  };
  assert.equal(await child(id,good),0);
  const r=JSON.parse(await readFile(join(good,'receipt.json'),'utf8'));
  assert.equal(r.buildId,id);
  assert.equal(r.outcome,'dry-run');
  assert.deepEqual(r.tasks.map(s=>s.outcome),['planned','planned','planned']);
  assert.equal(await child(second,bad),2);
  await assert.rejects(readFile(join(bad,'receipt.json')), {code:'ENOENT'});
});
