import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { copyPublicBuildAssets, privateCatalogBuildAssets } from '../scripts/public-build-assets.mjs';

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
