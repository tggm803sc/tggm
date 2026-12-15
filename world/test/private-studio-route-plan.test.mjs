import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {planPrivateStudioRoute,privateStudioRouteStatus,privateStudioRouteRevokeRecipe,runTggPrivateRouteCli} from '../server/lib/private-studio-route-plan.mjs';
import {createStudioConnector} from '../server/lib/studio-connector.mjs';

const now=1797368700000,fail=/TGG_ROUTE_PLAN_INVALID/;
const req=()=>({app:'disposable',origin:'https://studio.fixture.ts.net:10443',loopbackPort:19881,seconds:180,
  inventory:{source:'operator-observation',observedAt:now-1000,httpsPorts:[443],loopbackPorts:[10050,8789]}});
const stream=o=>Readable.from([JSON.stringify(o)]);

test('a fresh isolated proposal is never a verified route and expires',()=>{
  const p=planPrivateStudioRoute(req(),now),s=privateStudioRouteStatus(p,now);
  assert.equal(s.state,'proposal-only');
  assert.equal(s.routeLive,false);
  assert.equal(s.accessVerified,false);
  assert.equal(s.manualGrantRequired,true);
  assert.equal(s.transport.listenHost,'127.0.0.1');
  assert.match(s.pages.controller,/truck-controller\.html$/);
  assert.equal(privateStudioRouteStatus(p,now+180000).state,'proposal-expired');
  assert.equal(privateStudioRouteRevokeRecipe(p,now+180001).settingsChanged,false);
});

test('arbitrary routes, public escalation, port collisions and stale observations fail closed',()=>{
  for(const origin of ['http://studio.fixture.ts.net:10443','https://external.test:10443','https://127.0.0.1:10443',
    'https://studio.fixture.ts.net','https://studio.fixture.ts.net:8443','https://studio.fixture.ts.net:10000',
    'https://studio.fixture.ts.net:10443/foo','https://studio.fixture.ts.net:10443?redirect=evil',
    'https://other@studio.fixture.ts.net:10443']){
    assert.throws(()=>planPrivateStudioRoute({...req(),origin},now),fail);
  }
  for(const patch of [{app:'accounts'},{transport:'tcp'},{mode:'public'},{loopbackPort:10050},{loopbackPort:8789},
    {loopbackPort:10443},{seconds:301},{loopbackPort:'19881'}]){
    assert.throws(()=>planPrivateStudioRoute({...req(),...patch},now),fail);
  }
  for(const patch of [{observedAt:now-301000},{observedAt:now+1},{httpsPorts:[443,10443]},
    {loopbackPorts:[19881]},{loopbackPorts:[1,1]},{source:'pretend-verified'}]){
    const r=req();Object.assign(r.inventory,patch);assert.throws(()=>planPrivateStudioRoute(r,now),fail);
  }
  assert.throws(()=>privateStudioRouteStatus({...planPrivateStudioRoute(req(),now),accessVerified:true},now),fail);
});

test('existing connector accepts exact proposed HTTPS origin and separates revocable roles',async()=>{
  const p=planPrivateStudioRoute(req(),now),origin=privateStudioRouteStatus(p,now).transport.origin;
  const connector=createStudioConnector({origin,now:()=>now}),codes=connector.issuePair();
  async function claim(code,role,extra={}){
    const bytes=Buffer.from(JSON.stringify({code,role}));
    const request={url:'/__tgg/connector/claim',method:'POST',socket:{remoteAddress:'127.0.0.1'},
      headers:{host:new URL(origin).host,origin,'sec-fetch-site':'same-origin',
        'content-type':'application/json','content-length':String(bytes.length),...extra},
      *[Symbol.asyncIterator](){yield bytes;}};
    const response={writeHead(status,headers){this.status=status;this.headers=headers;},end(){}};
    await connector.claim(request,response);return response;
  }
  assert.equal((await claim(codes.pad,'pad',{host:'studio.fixture.ts.net'})).status,403);
  assert.equal((await claim(codes.pad,'pad',{'tailscale-funnel-request':'?1'})).status,403);
  assert.equal((await claim(codes.pad,'host')).status,409);
  assert.equal((await claim(codes.host,'host')).status,200);
  const pad=await claim(codes.pad,'pad');
  assert.equal(pad.status,200);
  const peer={headers:{host:new URL(origin).host,origin,'sec-fetch-site':'same-origin',
    cookie:pad.headers['set-cookie'].split(';')[0]},socket:{remoteAddress:'127.0.0.1'}};
  assert.equal(connector.authenticate(peer,{scope:'controller:host'}),null);
  assert.ok(connector.authenticate(peer,{scope:'controller:pad'}));
  connector.revoke();
  assert.equal(connector.authenticate(peer,{scope:'controller:pad'}),null);
});

test('the read-only CLI validates stdin and refuses Funnel or apply',async()=>{
  let value,exit=false;
  const write=line=>{value=JSON.parse(line);};
  await runTggPrivateRouteCli(['tgg-serve','plan'],{input:stream(req()),write,now:()=>now});
  const proposal=value;
  await runTggPrivateRouteCli(['tgg-serve','status'],{input:stream(proposal),write,now:()=>now});
  assert.equal(value.state,'proposal-only');
  await runTggPrivateRouteCli(['tgg-serve','revoke'],{input:stream(proposal),write,now:()=>now});
  assert.equal(value.state,'revoke-recipe-only');
  const input={get isTTY(){throw Error('unexpected');},async *[Symbol.asyncIterator](){throw Error('unexpected');}};
  await runTggPrivateRouteCli(['tgg-funnel','--public'],{input,write,setFailure:()=>{exit=true;}});
  assert.equal(value.publicAccess,'disabled');
  assert.equal(exit,true);
  await assert.rejects(runTggPrivateRouteCli(['tgg-serve','apply'],{input:stream(req()),write}),fail);
  await assert.rejects(runTggPrivateRouteCli(['tgg-serve','plan'],{input:Readable.from(['x'.repeat(4097)]),write}),fail);
});
