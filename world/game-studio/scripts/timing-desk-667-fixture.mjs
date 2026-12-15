/** Exact #667 disposable host QA connector. No browser, device, server or
 * network connection. Supply a local checkout with the pinned #667 sources:
 * node world/game-studio/scripts/timing-desk-667-fixture.mjs <checkout-dir>
 * Writes only redacted JSON to stdout. The mocked feed does not count as a
 * received frame; dispatch is not motion. Never use this receipt as latency.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { open } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { timingDesk } from './timing-desk.mjs';

const REV='382a095f338550ac84c01fab7f9b22ad17d622f5';
const HOST=['world/game-studio/src/beta-vehicle-remote.js',4739,
  '1d035094ddf1cd71726c59a4692696e3414975ed85b63ba9c8b406835143bd0d'];
const CLIENT=['world/src/world/game/private-controller-client.mjs',6018,
  'c13e430ce69eca60d345f406f2f7993fe072bfae417a602c10fdbaa3c7b22d6e'];

async function pinned(base,[relative,size,sha]) {
  const handle=await open(resolve(base,relative),'r');
  try {
    const stat=await handle.stat();
    assert.ok(stat.isFile() && stat.size===size);
    const bytes=Buffer.alloc(size+1);
    let total=0;
    while(total<bytes.length) {
      const {bytesRead}=await handle.read(bytes,total,bytes.length-total,null);
      if(!bytesRead) break;
      total+=bytesRead;
    }
    const exact=bytes.subarray(0,total);
    assert.equal(total,size);
    assert.equal(createHash('sha256').update(exact).digest('hex'),sha);
    return exact.toString('utf8');
  } finally { await handle.close(); }
}
const moduleUrl=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');

export async function run667Fixture(base) {
  const [host,clientModule]=await Promise.all([pinned(base,HOST),pinned(base,CLIENT)]);
  const dependency="'../../src/world/game/private-controller-client.mjs'";
  assert.equal(host.split(dependency).length,2);
  // Resolve the verified dependency out of memory. No original source files
  // are imported from disk after verification or edited on the checkout.
  const {mountStudioVehicleRemote}=await import(moduleUrl(host.replace(dependency,JSON.stringify(moduleUrl(clientModule)))));
  const t0=performance.now();
  const events=[];
  const elapsed=()=>Math.round((performance.now()-t0)*1000)/1000;
  const mark=(type,fields={})=>events.push({type,atMs:elapsed(),...fields});
  const receipt=()=>({schema:'tgg-timing-receipt-1',clock:'local-monotonic',observedAtMs:elapsed(),events:[...events]});
  const doc={hidden:false,createElement(){return {children:[],append(...x){this.children.push(...x);},setAttribute(){}};}};
  const root={ownerDocument:doc,children:[],append(x){this.children.push(x);}};
  const stationary={x:1,z:2,heading:3,speed:0};
  let view=null, starts=0, stops=0, cancels=0, published=0, dispatched=0, paired=false;
  const client={
    async start(){starts++;return {code:'fixture-only-do-not-export'};},
    async poll(){if(!paired){paired=true;mark('handoff');}return true;},
    async publish(frame){assert.deepEqual(frame,stationary);published++;return true;},
    sample(){return {direction:'northwest'};},
    async stop(){stops++;mark('revoke');},
  };
  const remote=mountStudioVehicleRemote(root,{
    location:{href:'http://127.0.0.1:41858/'},client,now:()=>1000, read:()=>view,
    drive(key){assert.equal(key,'wa');dispatched++;mark('input',{seq:dispatched});view=null;},
    cancelInput:()=>cancels++,
  });
  const [start,,,code]=root.children[0].children.slice(-4);
  try {
    mark('ready');
    await start.onclick();
    assert.equal(starts,0);
    assert.equal(timingDesk(receipt()).state,'no-handoff');
    view=stationary;
    await start.onclick();
    const timeout=performance.now()+2500;
    while(!stops && performance.now()<timeout) await wait(20);
    assert.equal(starts,1);
    assert.equal(published,1);
    assert.equal(dispatched,1);
    assert.equal(stops,1);
    assert.equal(cancels,1);
    assert.equal(code.textContent,'');
    view=stationary;
    await wait(175);
    assert.equal(dispatched,1);
    const result=receipt();
    const report=timingDesk(result);
    assert.equal(report.state,'handoff-revoked');
    assert.equal(report.motion,'unverified');
    assert.equal(report.metrics['input-to-observed-motion'].count,0);
    return {
      sourceCommit:REV, evidence:'scripted-stationary-fixture-only; no latency or real movement',
      checks:{requiresHandoff:true, mockedHostDispatch:true, revokedOnReadoutLoss:true, noReplay:true},
      receipt:result,report,
    };
  } finally { await remote.stop(); }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  Promise.resolve().then(async()=>{
    if(process.argv.length!==3) throw new Error();
    console.log(JSON.stringify(await run667Fixture(process.argv[2]),null,2));
  }).catch(()=>{
    console.error('Timing Desk fixture failed. Use the exact #667 checkout; no receipt was emitted.');
    process.exitCode=1;
  });
}
