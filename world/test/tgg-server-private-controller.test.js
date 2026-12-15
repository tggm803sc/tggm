import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTggServer } from '../server/lib/tgg-server.mjs';

const controlHost='control.fixture.invalid';
const appHost='studio-fixture.ts.net';
const setup={adminToken:'test-management-token',viewerToken:'test-viewer-token',
  controlHost,appHost,controlOrigin:'https://'+controlHost,appOrigin:'https://'+appHost,port:0};

function call(instance,host,origin,headers={}){
  return new Promise((resolve,reject)=>{
    const req=request({hostname:'127.0.0.1',port:instance.port,path:'/__tgg/controller/start',method:'POST',
      headers:{host,origin,'content-type':'application/json','sec-fetch-site':'same-origin',...headers}},res=>{
      const chunks=[];res.on('data',x=>chunks.push(x));
      res.on('end',()=>{
        const raw=Buffer.concat(chunks).toString('utf8');
        let parsed=raw;try{parsed=JSON.parse(raw);}catch{/* host denials can be plain text */}
        resolve({status:res.statusCode,body:parsed});
      });
      res.on('error',reject);
    });
    req.on('error',reject);req.end('{"mode":"vehicle"}');
  });
}
async function withServer(options,run){
  const dataDir=await mkdtemp(join(tmpdir(),'tgg-server-remote-test-'));
  let instance;
  try{instance=await createTggServer({...setup,dataDir,...options});await run(instance);}
  finally{await instance?.close();await rm(dataDir,{recursive:true,force:true});}
}

test('TGG Server private game input is disabled on both hosts by default',async()=>{
  await withServer({},async server=>{
    assert.equal((await call(server,appHost,setup.appOrigin)).status,404);
    assert.equal((await call(server,controlHost,setup.controlOrigin)).status,404);
  });
});

test('TGG Server accepts only a scoped authenticated app session, not admin tokens or control origin',async()=>{
  // The identity provider is fixture-only; real deployment must inject its own.
  const authorize=(req,{scope})=>req.headers.cookie==='fixture-host=1'&&scope==='controller:host'?{
    subject:'qa',sessionId:'qa-host',scopes:['controller:host'],active:true,revoked:false,
    privateIngress:true,expiresAt:Date.now()+60000,
  }:null;
  await withServer({authenticatePrivateController:authorize},async server=>{
    assert.equal((await call(server,controlHost,setup.controlOrigin,{cookie:'fixture-host=1'})).status,404);
    assert.equal((await call(server,appHost,setup.controlOrigin,{cookie:'fixture-host=1'})).status,403);
    assert.equal((await call(server,appHost,setup.appOrigin,{authorization:'Bearer '+setup.adminToken})).status,401);
    const accepted=await call(server,appHost,setup.appOrigin,{cookie:'fixture-host=1'});
    assert.equal(accepted.status,200);
    assert.match(accepted.body.code,/^[a-f0-9]{20}$/);
  });
  await assert.rejects(createTggServer({adminToken:'fixture',authenticatePrivateController:authorize}),/separated hosts/);
});
