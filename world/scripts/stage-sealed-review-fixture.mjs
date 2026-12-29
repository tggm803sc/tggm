// Hosted acceptance only: create synthetic, closed receipt files in the
// fresh checkout. Never read/copy owner files or modify an existing package.
import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {SEALED_FILES,SEALED_MANIFEST} from '../game-studio/src/sealed-receipts-domain.mjs';
const root=resolve('.'),evidence=resolve(root,'evidence'),sha=c=>c.repeat(40),hash=x=>createHash('sha256').update(x).digest('hex');
const build=JSON.stringify({sourcePR:77,commit:sha('b'),runtimeBuiltFrom:sha('c'),mode:'family-house-qa',qaSaveKey:'tgg-world:qa:family-house:saves:v1',regularSaveKey:'tgg-world:saves:v1',noInstall:true,separatePreview:true});
const feed=(id,revision,state,proof=null)=>JSON.stringify({schema:'tgg.game-studio.review-feed.v1',sha:revision,pr:77,updatedAt:new Date().toISOString(),items:[{id,kind:'walkthrough',title:'Synthetic '+id+' fixture',state,evidence:'Synthetic independent evidence; not continuous gameplay.',proof}]});
const files={upper:feed('upper',sha('a'),'blocked'),lower:feed('lower',sha('b'),'passed',{renderedFrames:10,saveIsolation:true,route:'Independent synthetic lower route'})};
const manifest=JSON.stringify({schema:SEALED_MANIFEST,sourcePR:77,packageCommit:sha('b'),runtimeBuiltFrom:sha('c'),packageSha256:'f'.repeat(64),buildSha256:hash(build),buildBytes:Buffer.byteLength(build),receipts:Object.entries(files).map(([id,raw])=>({id,sha:id==='upper'?sha('a'):sha('b'),sha256:hash(raw),bytes:Buffer.byteLength(raw)}))});
await mkdir(evidence);
await writeFile(resolve(root,'BUILD.json'),build,{flag:'wx'});
for(const [id,raw] of Object.entries(files))await writeFile(resolve(evidence,SEALED_FILES[id]),raw,{flag:'wx'});
await writeFile(resolve(evidence,'review-receipts-manifest.json'),manifest,{flag:'wx'});
console.log(hash(manifest));
