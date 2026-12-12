import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createLocalCoopBoundary } from '../server/lib/local-coop-boundary.mjs';

function response() {
  return {
    headers:{}, setHeader(key,value){this.headers[key]=value;},
    writeHead(status,headers){this.status=status;Object.assign(this.headers,headers);this.headersSent=true;},
    end(value){this.body=JSON.parse(value);},
  };
}
const port=4767,host='127.0.0.1:'+port,origin='http://'+host,controlOrigin='http://localhost:'+port;
function request(path='/__tgg/coop/create',extra={}) {
  const {headers={},data={},...rest}=extra;
  return Object.assign(Readable.from([Buffer.from(JSON.stringify(data))]),{
    url:path,method:'POST',socket:{remoteAddress:'127.0.0.1'},
    headers:{host,origin,'content-type':'application/json','sec-fetch-site':'same-origin',...headers},
    ...rest,
  });
}
const options={bind:'127.0.0.1',port,controlOrigin,appOrigin:origin};
test('opt-in only, local app/control planes are distinct and no public or wildcard bind is accepted',()=>{
  assert.equal(createLocalCoopBoundary({}),null);
  const handler=()=>assert.fail('must not route');
  for(const patch of [{bind:'0.0.0.0'},{port:0},{appOrigin:'https://example.test'},{controlOrigin:origin},{controlOrigin:null},{handler:'http://127.0.0.1'}])
    assert.throws(()=>createLocalCoopBoundary({...options,handler,...patch}),/literal loopback/);
});
test('only direct exact app-origin JSON POST enters the relay; management and static routes pass through',async()=>{
  let calls=0;
  const route=createLocalCoopBoundary({...options,handler:(req,res)=>{calls++;res.writeHead(200,{});res.end('{"ok":true}');}});
  for(const pathname of ['/apps/living-city/world.html','/api/v1/apps','/admin'])
    assert.equal(await route(request(pathname),response(),pathname),false);
  for(const [extra,status] of [
    [{headers:{origin:undefined}},403],
    [{headers:{origin:'null'}},403],
    [{headers:{origin:controlOrigin}},403],
    [{headers:{host:'localhost:'+port}},403],
    [{headers:{'sec-fetch-site':'same-site'}},403],
    [{headers:{'x-forwarded-host':host}},403],
    [{headers:{forwarded:'host='+host}},403],
    [{headers:{authorization:'fixture-never-forward'}},403],
    [{headers:{cookie:'fixture-never-forward'}},403],
    [{socket:{remoteAddress:'192.0.2.23'}},403],
    [{url:'/__tgg/coop/create?key=fixture-not-returned'},404],
    [{method:'OPTIONS'},405],
    [{headers:{'content-type':'text/plain'}},415],
  ]) {
    const res=response();
    assert.equal(await route(request(undefined,extra),res,'/__tgg/coop/create'),true);
    assert.equal(res.status,status);
    assert.equal(res.headers['cache-control'],'no-store');
    assert.ok(!JSON.stringify(res.body).includes('fixture'));
  }
  const res=response();
  assert.equal(await route(request(),res,'/__tgg/coop/create'),true);
  assert.equal(res.status,200);
  assert.equal(res.headers['cache-control'],'no-store');
  assert.equal(calls,1);
});

import { createServer } from 'node:net';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTggServer } from '../server/lib/tgg-server.mjs';
import { createCoopMiddleware } from '../server/lib/coop-rooms.mjs';

async function testPort() {
  const probe=createServer();
  await new Promise((resolve,reject)=>{probe.once('error',reject);probe.listen(0,'127.0.0.1',resolve);});
  const selected=probe.address().port;
  await new Promise((resolve,reject)=>probe.close(err=>err?reject(err):resolve()));
  return selected;
}

test('TGG Server serves the local application fixture and co-op on one origin, with no bearer',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'tgg-coop-host-'));
  let server;
  try {
    const port=await testPort();
    const appHost='127.0.0.1:'+port;
    const origin='http://'+appHost;
    server=await createTggServer({dataDir:join(dir,'data'),adminToken:'local-fixture-only-do-not-use',
      host:'127.0.0.1',port,appHost,appOrigin:origin,controlHost:'localhost:'+port,
      controlOrigin:'http://localhost:'+port,localCoopPreview:createCoopMiddleware()});
    const dist=join(dir,'dist');
    await mkdir(dist);
    await writeFile(join(dist,'world.html'),'<h1>same-origin game build fixture</h1>');
    await server.deploy.createApp({id:'coop-local',name:'Local game fixture'});
    await server.deploy.deploy({appId:'coop-local',directory:dist,manifest:{entry:'world.html'}});
    const app=await fetch(origin+'/apps/coop-local/world.html');
    assert.equal(app.status,200);
    assert.match(await app.text(),/same-origin game build fixture/);
    assert.equal((await fetch(origin+'/admin')).status,404);
    assert.equal((await fetch(origin+'/api/v1/apps')).status,404);
    const post=(op,body,withOrigin=true)=>fetch(origin+'/__tgg/coop/'+op,{
      method:'POST',headers:{'content-type':'application/json',...(withOrigin?{origin}:{})},body:JSON.stringify(body),
    });
    assert.equal((await post('create',{},false)).status,403);
    const a=await (await post('create',{})).json();
    const b=await (await post('join',{room:a.room})).json();
    assert.equal(a.room,b.room);
    assert.notEqual(a.member,b.member);
    assert.equal((await post('leave',a)).status,200);
    assert.equal((await post('leave',b)).status,200);
    assert.ok(!server.logs.list(100).some(item=>JSON.stringify(item).includes(a.room)));
  }finally{
    await server?.close();await rm(dir,{recursive:true,force:true});
  }
});

test('solo default does not expose an enabled room route',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'tgg-coop-off-'));
  let server;
  try {
    server=await createTggServer({dataDir:dir,adminToken:'local-fixture-only-do-not-use',port:0});
    const response=await fetch(server.url+'/__tgg/coop/create',{method:'POST',headers:{origin:server.url,'content-type':'application/json'},body:'{}'});
    assert.equal(response.status,404);
  }finally {
    await server?.close();await rm(dir,{recursive:true,force:true});
  }
});
