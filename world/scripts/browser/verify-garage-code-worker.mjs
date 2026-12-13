import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';

const exec=promisify(execFile);
const scratch=await mkdtemp(join(tmpdir(),'tgg-code-worker-accept-'));
const calls=[];
const model='qwen2.5-coder:3b';
const fixture=createServer((req,res)=>{
  calls.push([req.method,req.url]);
  let data;
  if(req.method==='GET'&&req.url==='/api/tags') data={models:[{name:model,size:2e9}]};
  if(req.method==='POST'&&req.url==='/api/generate'){
    req.resume();
    data={model,done:true,response:JSON.stringify({floorTone:131,lightPool:14,doorwayLift:8})};
  }
  if(!data){res.writeHead(404).end();return;}
  res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(data));
});
try {
  await new Promise((resolve,reject)=>{fixture.once('error',reject);fixture.listen(11434,'127.0.0.1',resolve);});
  const readHead=()=>execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
  const status=()=>execFileSync('git',['status','--porcelain'],{encoding:'utf8'});
  const base=readHead(), before=status(), brief=join(scratch,'brief.txt'), out=join(scratch,'review');
  await writeFile(brief,'Make the paved Garage finish a little brighter near the entry, without adding light meshes.');
  const args=['world/scripts/run-garage-code-worker.mjs','--approve-visual-only',base,brief,out];
  const run=await exec(process.execPath,args,{timeout:150_000,maxBuffer:1024*1024});
  process.stdout.write(run.stdout);
  assert.equal(readHead(),base);
  assert.equal(status(),before);
  assert.deepEqual(calls,[['GET','/api/tags'],['POST','/api/generate']]);
  const receipt=JSON.parse(await readFile(join(out,'receipt.json'),'utf8'));
  assert.equal(receipt.base,base);
  assert.equal(receipt.status,'tested-review-only');
  assert.equal(receipt.pushed,false);
  assert.equal(receipt.published,false);
  assert.deepEqual(receipt.values,{floorTone:131,lightPool:14,doorwayLift:8});
  assert.deepEqual(receipt.changed,['world/src/world/reality/garage-finishes.js']);
  assert.match(await readFile(join(out,'garage.patch'),'utf8'),/\+.*tone=131/);
  console.log('Fixture model → scoped edit → real fixed regressions → review receipt passed; source checkout unchanged.');
} finally {
  await new Promise(resolve=>fixture.close(()=>resolve()));
  await rm(scratch,{recursive:true,force:true});
}
