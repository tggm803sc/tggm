import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createQueueStore} from '../src/production/autopilot-store.mjs';
test('queue survives restart and does not duplicate assignments',async()=>{const dir=await mkdtemp(join(tmpdir(),'tgg-queue-'));try{const path=join(dir,'queue.json'),a=createQueueStore(path);await a.seed([{id:'geo'}]);await a.seed([{id:'geo'}]);const j=await a.claim('worker',0,10);assert.equal(j.id,'geo');const b=createQueueStore(path);assert.equal((await b.snapshot()).jobs.length,1);assert.equal(await b.claim('other',1,10),null);assert.equal((await b.claim('other',11,10)).attempt,2);}finally{await rm(dir,{recursive:true,force:true});}});
