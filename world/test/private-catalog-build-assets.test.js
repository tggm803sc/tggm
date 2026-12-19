import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { build } from 'vite';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import test from 'node:test';
import { assertNoPrivateBuildAssets, copyPublicBuildAssets, isPrivateBuildAsset, privateCatalogBuildAssets } from '../scripts/public-build-assets.mjs';
import { walkFiles } from '../scripts/lib/asset-census.mjs';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'tgg-catalog-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return { src: join(root,'public'), out: join(root,'dist') };
}
function create(root, path, text = path) {
  const file = join(root,path);
  mkdirSync(dirname(file),{recursive:true});
  writeFileSync(file,text);
  return file;
}

test('artifact copy excludes private catalog and face-kit files, keeping dev inputs intact', t => {
  const { src, out } = fixture(t);
  const dummy = create(src,'audio/tgg-catalog/nested/disposable.txt');
  const model = create(src,'face-scan-kit/face_landmarker.task','synthetic local kit marker');
  create(src,'audio/tgg-catalogue/allowed.txt');
  create(src,'audio/other/disposable-ambient.txt');
  create(src,'assets/marker.svg');
  create(src,'game-runtime.js');
  create(out,'game-runtime.js','keep Vite output on a name collision');
  copyPublicBuildAssets(src,out);
  assert.equal(existsSync(join(out,'audio/tgg-catalog')),false);
  assert.equal(existsSync(join(out,'face-scan-kit')),false);
  assert.equal(readFileSync(model,'utf8'),'synthetic local kit marker');
  assert.equal(readFileSync(dummy,'utf8'),'audio/tgg-catalog/nested/disposable.txt');
  for (const path of ['audio/tgg-catalogue/allowed.txt','audio/other/disposable-ambient.txt','assets/marker.svg'])
    assert.equal(readFileSync(join(out,path),'utf8'),path);
  assert.equal(readFileSync(join(out,'game-runtime.js'),'utf8'),'keep Vite output on a name collision');
  const plugin=privateCatalogBuildAssets();
  assert.equal(plugin.apply,'build');
  assert.deepEqual(plugin.config(),{build:{copyPublicDir:false}});
});

test('a stale private output or an alias cannot silently pass the artifact guard', t => {
  const { src, out } = fixture(t);
  create(src,'audio/tgg-catalog/private/dummy.txt');
  const stale = create(out,'audio/tgg-catalog/stale.txt');
  assert.throws(()=>copyPublicBuildAssets(src,out),/clean output directory/);
  assert.equal(readFileSync(stale,'utf8'),'audio/tgg-catalog/stale.txt');
  rmSync(out,{recursive:true});
  symlinkSync(join(src,'audio/tgg-catalog'),join(src,'catalog-alias'),'junction');
  assert.throws(()=>copyPublicBuildAssets(src,out),/Symlinked public assets/);
  assert.equal(existsSync(join(out,'catalog-alias')),false);
});

test('Git ignores album folders only at reserved public roots (plus generated dist)', () => {
  const paths = [
    'public/music/raw/draft.txt', 'public/MuSiC/raw/draft.txt', 'dist/music/stale.txt',
    'public/assets/music/approved.txt', 'public/music-room/approved.txt',
  ];
  const result = spawnSync('git', ['check-ignore', '--', ...paths], {
    cwd: new URL('../', import.meta.url), encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.trim().split(/\r?\n/), paths.slice(0, 3));
});

test('album quarantine keeps adjacent approved paths and excludes raw companion art from Pages census', t => {
  const { src, out } = fixture(t);
  const privatePath = create(src, 'MuSiC/album/cover.jpg', 'synthetic only');
  create(src, 'music/nests/metadata.txt');
  create(src, 'music-room/cover.jpg');
  create(src, 'assets/music/cover.jpg');
  copyPublicBuildAssets(src, out);
  assert.equal(readFileSync(privatePath, 'utf8'), 'synthetic only');
  assert.equal(existsSync(join(out, 'MuSiC')), false);
  assert.equal(existsSync(join(out, 'music')), false);
  assert.deepEqual(walkFiles(src, { exclude: isPrivateBuildAsset }).sort(), [
    'assets/music/cover.jpg', 'music-room/cover.jpg',
  ]);
});

test('stale album output is rejected even without public inputs, with case-folding and no deletion', t => {
  const { src, out } = fixture(t);
  const stale = create(out, 'MuSic/stale.txt', 'synthetic prior output');
  assert.throws(() => copyPublicBuildAssets(src, out), /raw album input.*clean output directory/);
  assert.equal(readFileSync(stale, 'utf8'), 'synthetic prior output');
  assert.throws(() => assertNoPrivateBuildAssets(out), /raw album input/);
});

for (const target of [
  { name: 'default dist', config: {}, path: 'dist' },
  { name: 'custom Vite outDir', config: { outDir: 'artifact' }, path: 'artifact' },
  { name: 'custom Rollup output dir', path: 'rollup-artifact', rollup: true },
]) {
  test(`Vite ${target.name} keeps approved files, filters raw album and refuses a stale output before cleaning`, async t => {
    const { src } = fixture(t);
    const root = dirname(src);
    create(root, 'index.html', '<script type="module" src="./entry.js"></script>');
    create(root, 'entry.js', 'document.title = "approved";');
    const source = create(src, 'music/raw/disposable.txt', 'synthetic raw input');
    create(src, 'audio/approved/disposable.txt', 'sanctioned release fixture');
    const out = join(root, target.path);
    const output = target.rollup ? { rollupOptions: { output: { dir: relative(process.cwd(), out) } } } : target.config;
    const options = { root, configFile: false, logLevel: 'silent', plugins: [privateCatalogBuildAssets()],
      build: { emptyOutDir: true, ...output } };
    await build(options);
    assert.ok(existsSync(join(out, 'index.html')));
    assert.equal(existsSync(join(out, 'music')), false);
    assert.equal(readFileSync(join(out, 'audio/approved/disposable.txt'), 'utf8'), 'sanctioned release fixture');
    const stale = create(out, 'Music/stale.txt', 'synthetic stale output');
    await assert.rejects(build(options), /raw album input/);
    assert.equal(readFileSync(stale, 'utf8'), 'synthetic stale output');
    assert.equal(readFileSync(source, 'utf8'), 'synthetic raw input');
  });
}

test('Vite cannot wipe input files by using the public tree as its build output', async t => {
  const { src } = fixture(t);
  const root = dirname(src);
  const source = create(src, 'music/raw/input.txt', 'keep original');
  await assert.rejects(build({ root, configFile: false, logLevel: 'silent', plugins: [privateCatalogBuildAssets()],
    build: { outDir: join(src, 'music'), emptyOutDir: true } }), /must be separate from the public inputs/);
  assert.equal(readFileSync(source, 'utf8'), 'keep original');
});

test('an explicit relative ?raw import cannot bypass the normal public asset copy filter', async t => {
  const { src } = fixture(t);
  const root = dirname(src);
  create(root, 'index.html', '<script type="module" src="./entry.js"></script>');
  create(root, 'entry.js', 'import raw from "./public/music/private.txt?raw"; document.title = raw;');
  create(src, 'music/private.txt', 'synthetic raw text');
  await assert.rejects(build({ root, configFile: false, logLevel: 'silent', plugins: [privateCatalogBuildAssets()] }),
    /Local-only public files cannot be imported|Cannot import non-asset file/);
});
