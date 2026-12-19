import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, symlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { parseCommand, isPrivatePath, guardRequest, stagePublic, assertSafeTree, validateAudit, validateManifest, sourceGuard } from '../tools/tgg-bundler.mjs';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'tgg-bundler-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (path, content = 'fixture only') => {
    const file = join(root, path); mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, content); return file;
  };
  return { root, put };
}

test('supported commands refuse unsafe host, live port, broad flags and alternate outputs', () => {
  assert.deepEqual(parseCommand(['dev','--host','127.0.0.1','--port','5185','--strictPort']), { command:'dev',port:5185 });
  assert.deepEqual(parseCommand(['build']), { command:'build',port:3000 });
  for (const args of [['dev','--host','0.0.0.0'],['preview','--host'],['dev','--port','4173'],['dev','--port','65536'],['build','--outDir','public/music'],['dev','--config','alternate.js'],['preview','--port','abc']])
    assert.throws(() => parseCommand(args));
});

test('staging omits private paths without touching original synthetic files', t => {
  const { root, put } = fixture(t);
  const keep = put('public/MuSiC/unreleased.txt', 'private fixture');
  put('public/audio/tgg-catalog/private.txt');
  put('public/Saves/state.json'); put('public/face-scan-kit/scan.bin');
  put('public/assets/music/approved.txt', 'approved');
  put('public/music-room/approved.txt');
  put('public/assets/world/model.glb');
  const out = join(root, 'stage');
  stagePublic(join(root, 'public'), out);
  assert.equal(readFileSync(keep,'utf8'), 'private fixture');
  for (const p of ['MuSiC','audio/tgg-catalog','Saves','face-scan-kit']) assert.equal(existsSync(join(out,p)),false);
  for (const p of ['assets/music/approved.txt','music-room/approved.txt','assets/world/model.glb']) assert.ok(existsSync(join(out,p)));
  assertSafeTree(out);
});

test('stale private output and safe-looking aliases fail closed, without deletion', t => {
  const { root, put } = fixture(t);
  const stale = put('dist/MUSIC/secret.txt');
  assert.throws(() => assertSafeTree(join(root,'dist')), /Private path/);
  assert.ok(existsSync(stale));
  put('public/music/private.txt');
  symlinkSync(join(root,'public/music'),join(root,'public/alias'),'junction');
  assert.throws(() => stagePublic(join(root,'public'),join(root,'stage')), /alias/);
});

test('HTTP guard denies private aliases, traversal, encoded paths, hostile hosts, and arbitrary filesystem requests', t => {
  const { root, put } = fixture(t);
  put('src/entry.js'); put('public/music/raw.txt'); put('index.html'); put('dist/world.html'); put('saves/career.json');
  const allow = [join(root,'src'),join(root,'index.html')];
  for (const url of ['/music/raw.txt','/MuSiC/raw.txt','/public/music/raw.txt','/%6dusic/raw.txt','/%256dusic/raw.txt','/audio/tgg-catalog/a.mp3','/SAVES/career.json','/src/../saves/career.json','/src/%2e%2e/saves/career.json','/src/%5csaves/a','/src/a%00','/.env','/artifacts/a','/studio-cloud/data/a','/@fs/'+join(root,'saves/career.json').replace(/\\/g,'/')])
    assert.equal(guardRequest(url,'127.0.0.1:5185',root,allow),false,url);
  for (const url of ['/','/index.html','/src/entry.js','/assets/music/approved.txt','/@vite/client'])
    assert.equal(guardRequest(url,'localhost:5185',root,allow),true,url);
  assert.equal(guardRequest('/src/entry.js','example.test',root,allow),false);
  assert.equal(guardRequest('/world.html','127.0.0.1:3000',join(root,'dist'),[join(root,'dist')]),true);
  assert.equal(isPrivatePath('assets/music/approved.txt'),false);
  assert.throws(() => sourceGuard(root, allow).load(join(root,'public/music/raw.txt')+'?raw'), /Local-only/);
});

test('audit accepts only an authentic zero-count successful process receipt', () => {
  const ok = { status:0, stdout:JSON.stringify({metadata:{vulnerabilities:{total:0}}}) };
  assert.equal(validateAudit(ok),0);
  for (const r of [{...ok,status:1},{...ok,error:new Error('offline')},{status:0,stdout:'{}'},{status:0,stdout:'not json'},{status:0,stdout:'{"metadata":{"vulnerabilities":{"total":1}}}'}])
    assert.throws(() => validateAudit(r));
});

test('manifest pins both versions, including lock root and nested compiler copies', () => {
  const versions = { vite:'6.4.6', esbuild:'0.25.12' };
  const manifest = {devDependencies:versions};
  const lock = {packages:{'':{devDependencies:versions},'node_modules/vite':{version:versions.vite},'node_modules/esbuild':{version:versions.esbuild}}};
  validateManifest(manifest,lock);
  assert.throws(() => validateManifest(manifest,{packages:{...lock.packages,'node_modules/foo/node_modules/esbuild':{version:'0.21.5'}}}));
  assert.throws(() => validateManifest({devDependencies:{...versions,vite:'5.4.21'}},lock));
});
