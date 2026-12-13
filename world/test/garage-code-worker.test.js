import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { GARAGE_FINISH_PATH, parseGarageVisualProposal, proposeSourceChange, requestGarageVisualProposal } from '../src/production/garage-code-worker.mjs';
const ready={floorTone:132,lightPool:15,doorwayLift:8};
const allowed=JSON.stringify(ready);
test('only one data line changes on the exact Garage source',async()=>{
  const source=await readFile(new URL('../src/world/reality/garage-finishes.js',import.meta.url),'utf8');
  const result=proposeSourceChange(source,allowed);
  assert.equal(result.path,GARAGE_FINISH_PATH);
  assert.equal(result.content.split('\n').filter((line,i)=>line!==source.split('\n')[i]).length,1);
  assert.match(result.content,/const tone=132\+stone\+float\+cured-tread-drip\+practical\*15\+doorway\*8/);
  assert.throws(()=>proposeSourceChange(result.content,allowed),/source line moved/);
});
test('worker refuses commands, extra fields, invalid numbers and no-op changes',()=>{
  for(const payload of ['bash -c example', '{}', JSON.stringify({...ready,command:'npm test'}), JSON.stringify({...ready,floorTone:999}),
    JSON.stringify({...ready,doorwayLift:1.5}),JSON.stringify({floorTone:129,lightPool:12,doorwayLift:7})])
    assert.throws(()=>parseGarageVisualProposal(payload));
});
test('one brief calls only an installed local bounded model and rejects any failed response',async()=>{
  const routes=[];
  const fetcher=async (url,options)=>{
    routes.push(url);
    assert.equal(options.redirect,'error');
    if(url.endsWith('/tags')) return Response.json({models:[{name:'qwen2.5-coder:3b',size:2e9}]});
    const wire=JSON.parse(options.body);
    assert.equal(wire.stream,false);
    assert.equal(wire.options.num_predict,128);
    return Response.json({done:true,model:wire.model,response:allowed});
  };
  assert.deepEqual(await requestGarageVisualProposal('Make the garage feel brighter near the door.',{fetcher}),{model:'qwen2.5-coder:3b',values:ready});
  assert.deepEqual(routes,['http://127.0.0.1:11434/api/tags','http://127.0.0.1:11434/api/generate']);
  await assert.rejects(()=>requestGarageVisualProposal('Make the room brighter.',{fetcher:async()=>Response.json({models:[]})}),/No installed model/);
});
