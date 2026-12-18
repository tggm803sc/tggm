import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkCustomMusicCatalog } from '../scripts/check-custom-music-catalog.mjs';

async function fixture(t,rows){
  const root=await mkdtemp(join(tmpdir(),'catalog-readiness-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  if(rows){
    await mkdir(join(root,'src/world/story'),{recursive:true});
    await mkdir(join(root,'public/audio/tgg-catalog'),{recursive:true});
    await writeFile(join(root,'src/world/story/custom-music-missions.json'),JSON.stringify({tracks:rows}));
  }
  return root;
}
const normalize=data=>data.tracks;
test('absence is never reported as playback readiness',async t=>{
  const worldDir=await fixture(t);
  assert.deepEqual(await checkCustomMusicCatalog({worldDir,normalize}),{
    status:'catalog-missing',declared:0,valid:0,verifiedAssets:0,issues:[],
  });
});
test('readiness counts repository-local files, not codec playback or private library bytes',async t=>{
  const worldDir=await fixture(t,[{audioPath:'./audio/tgg-catalog/fixture%20one.mp3'}]);
  await writeFile(join(worldDir,'public/audio/tgg-catalog/fixture one.mp3'),'synthetic file metadata only');
  assert.equal((await checkCustomMusicCatalog({worldDir,normalize})).status,'files-ready');
});
test('reject missing, outside, encoded path traversals and linked assets without opening audio',async t=>{
  const worldDir=await fixture(t,[
    {audioPath:'./audio/tgg-catalog/missing.mp3'},
    {audioPath:'https://example.test/audio/tgg-catalog/synthetic.mp3'},
    {audioPath:'./audio/tgg-catalog/%2e%2e%2fprivate.mp3'},
    {audioPath:'./audio/tgg-catalog/link.mp3'},
  ]);
  await symlink(join(worldDir,'src/world/story/custom-music-missions.json'),join(worldDir,'public/audio/tgg-catalog/link.mp3'));
  const verdict=await checkCustomMusicCatalog({worldDir,normalize});
  assert.equal(verdict.status,'assets-incomplete');
  assert.equal(verdict.verifiedAssets,0);
  assert.deepEqual(verdict.issues.map(x=>x.error),[
    'missing-local-audio','not-a-local-catalog-audio-path','not-a-local-catalog-audio-path','linked-path',
  ]);
});
