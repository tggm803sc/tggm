import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('native hosting serves entrypoints and rejects unsafe requests',async()=>{
 const root=await mkdtemp(join(tmpdir(),'tgg-host-'));
 await writeFile(join(root,'universe.html'),'<h1>TGG</h1>');
 await writeFile(join(root,'world.html'),'world');
 await mkdir(join(root,'game-studio'));
 await writeFile(join(root,'game-studio','index.html'),'studio');
 const child=spawn(process.execPath,['scripts/tgg-hosting.mjs'],{env:{...process.env,TGG_HOST_ROOT:root,TGG_HOST_PORT:'18763',TGG_HOST_BIND:'127.0.0.1'}});
 try{
 const base='http://127.0.0.1:18763';
 let ready=false;
 for(let i=0;i<50;i++){try{ready=(await fetch(base+'/healthz')).ok;if(ready)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 assert.ok(ready);
 assert.match(await (await fetch(base)).text(),/TGG/);
 assert.equal(await (await fetch(base+'/world.html')).text(),'world');
 assert.equal(await (await fetch(base+'/game-studio/')).text(),'studio');
 assert.equal((await fetch(base+'/missing')).status,404);
 assert.equal((await fetch(base+'/.env')).status,403);
 assert.equal((await fetch(base+'/',{method:'POST'})).status,405);
 assert.equal(await (await fetch(base+'/world.html',{method:'HEAD'})).text(),'');
 }finally{child.kill();await rm(root,{recursive:true,force:true});}
});
