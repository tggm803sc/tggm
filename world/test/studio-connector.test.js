import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTggServer } from '../server/lib/tgg-server.mjs';
import { createStudioConnector } from '../server/lib/studio-connector.mjs';

test('owner-only TGG connector scopes one-time claims to an isolated driving pair',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'tgg-connector-'));
  const controlHost='control.fixture.invalid', appHost='studio-fixture.ts.net';
  const appOrigin='https://'+appHost, controlOrigin='https://'+controlHost;
  assert.throws(()=>createStudioConnector({origin:'https://public.example'}),/private game origin/);
  let clock=Date.now();
  const connector=createStudioConnector({origin:appOrigin,now:()=>clock});
  let instance;
  try{
    instance=await createTggServer({adminToken:'test-management-token',dataDir:directory,port:0,appHost,
      appOrigin,controlHost,controlOrigin,studioConnector:connector});
    const call=(path,value,overrides={})=>new Promise((resolve,reject)=>{
      const body=JSON.stringify(value);
      const req=request({hostname:'127.0.0.1',port:instance.port,path,method:'POST',headers:{
        host:appHost,origin:appOrigin,'sec-fetch-site':'same-origin','content-type':'application/json',
        'content-length':Buffer.byteLength(body),...overrides,
      }},res=>{
        const chunks=[];res.on('data',x=>chunks.push(x));res.on('error',reject);
        res.on('end',()=>{
        const raw=Buffer.concat(chunks).toString('utf8');
        let parsed=raw;try{parsed=JSON.parse(raw);}catch{/* older server denial is plain text */}
        resolve({status:res.statusCode,body:parsed,cookie:res.headers['set-cookie']?.[0]});
      });
      });
      req.on('error',reject);req.end(body);
    });
    const claim='/__tgg/connector/claim',at='/__tgg/controller/';
    const a=connector.issuePair();
    assert.equal((await call(claim,{code:a.host,role:'host'},{host:controlHost,origin:controlOrigin})).status,404);
    assert.equal((await call(claim,{code:a.host,role:'host'},{origin:'https://other.invalid'})).status,403);
    assert.equal((await call(claim,{code:a.host,role:'host'},{'tailscale-funnel-request':'?1'})).status,403);
    assert.equal((await call(claim,{code:a.host,role:'pad'})).status,409);
    const host=await call(claim,{code:a.host,role:'host'});
    const pad=await call(claim,{code:a.pad,role:'pad'});
    assert.equal(host.status,200);assert.equal(pad.status,200);
    assert.match(host.cookie,/HttpOnly; SameSite=Strict; Max-Age=\d+; Secure/);
    const H={cookie:host.cookie.split(';')[0]},P={cookie:pad.cookie.split(';')[0]};
    assert.notEqual(H.cookie,P.cookie);
    assert.equal((await call(claim,{code:a.host,role:'host'})).status,409);
    assert.equal((await call(at+'start',{mode:'vehicle'},P)).status,401);
    assert.equal((await call(at+'start',{mode:'vehicle'},{authorization:'Bearer test-management-token'})).status,401);
    const started=await call(at+'start',{mode:'vehicle'},H);
    assert.equal(started.status,200);
    const {pairId,code}=started.body;
    assert.equal((await call(at+'join',{code},P)).status,200);
    assert.equal((await call(at+'telemetry',{pairId,x:12,z:6,heading:1,speed:0},H)).status,200);
    assert.deepEqual((await call(at+'view',{pairId},P)).body.vehicle,{x:12,z:6,heading:1,speed:0});
    assert.equal((await call(at+'input',{pairId,seq:1,direction:'northwest',interact:false},P)).status,200);
    assert.equal((await call(at+'poll',{pairId},H)).body.direction,'northwest');
    connector.revoke();
    assert.equal((await call(at+'poll',{pairId},H)).status,401);
    assert.equal((await call(at+'view',{pairId},P)).status,401);
    const next=connector.issuePair();clock=next.inviteExpiresAt+1;
    assert.equal((await call(claim,{code:next.pad,role:'pad'})).status,409);
  }finally{await instance?.close();await rm(directory,{recursive:true,force:true});}
});
