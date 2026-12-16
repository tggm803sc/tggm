import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import assert from 'node:assert/strict';
import test from 'node:test';

const modules=Object.fromEntries(['server','host'].map((k,i)=>[k,new URL([
  '../controller-bridge/game-controller-stdio.mjs','../game-studio/src/game-only-host.js'
][i],import.meta.url).href]));
const childSource=`
import { serveGameController } from ${JSON.stringify(modules.server)};
import { createGameOnlyHost } from ${JSON.stringify(modules.host)};
let host;
host=createGameOnlyHost({disposable:true,clientId:'fixture-client',roomId:'fixture-room',
 receiverProof:'fixture-only',authenticate:({proof,clientId,roomId})=>proof==='fixture-only' && clientId==='fixture-client' && roomId==='fixture-room',
 verifyGameAck:({proof,grantId,roomId})=>proof==='ack:'+grantId && roomId==='fixture-room',
 game:{offer(){},stepForward(){process.send('stepped');},revoke(){process.send('revoked');}},
 now:()=>100, random:()=>'fixture-grant',
 onOffer(){process.send('offered');},onReady(){process.send('ready');}});
process.on('message', m=>{
 if(m==='offer')host.offerGrant();
 if(m==='approve'){host.approve();host.gameAcknowledged('fixture-grant','fixture-room','ack:fixture-grant');}
 if(m==='revoke'){host.takeBack();process.send('owner-revoked');}
});
await serveGameController({input:process.stdin,output:process.stdout,host,disposable:true});
process.disconnect();
`;
function launch(t) {
  const p=spawn(process.execPath,['--input-type=module','-e',childSource],
    {stdio:['pipe','pipe','pipe','ipc'],env:{}});
  t.after(()=>{if(p.exitCode===null) p.kill();});
  const lines=createInterface({input:p.stdout})[Symbol.asyncIterator]();
  let id=0;
  const notify=(method,params)=>p.stdin.write(JSON.stringify({jsonrpc:'2.0',method,params})+'\n');
  const ask=async(method,params)=>{
    const requestId=++id;
    p.stdin.write(JSON.stringify({jsonrpc:'2.0',id:requestId,method,params})+'\n');
    const message=JSON.parse((await lines.next()).value);
    assert.equal(message.id,requestId);
    return message;
  };
  const side=(command, expected)=>new Promise((resolve,reject)=>{
    const onMessage=m=>{if(m===expected){p.off('message',onMessage);p.off('exit',onExit);resolve();}};
    const onExit=()=>{p.off('message',onMessage);reject(new Error('Fixture exited'));};
    p.on('message',onMessage);p.once('exit',onExit);
    if(command) p.send(command);
  });
  const init=async()=>{
    assert.equal((await ask('initialize',{protocolVersion:'2025-11-25'})).result.protocolVersion,'2025-11-25');
    notify('notifications/initialized');
  };
  const call=(name,args)=>ask('tools/call',{name,arguments:args});
  return {p,lines,ask,init,call,side};
}
const data=r=>JSON.parse(r.result.content[0].text);
test('handshake and two exact game tools; rejects extra and unknown commands',{timeout:5000},async t=>{
  const f=launch(t);
  assert.equal((await f.ask('tools/list')).error.code,-32002);
  await f.init();
  const {tools}=(await f.ask('tools/list')).result;
  assert.deepEqual(tools.map(x=>x.name),['tgg_room_status','tgg_game_action']);
  assert.equal(data(await f.call('tgg_room_status',{})).connected,false);
  assert.equal((await f.call('tgg_game_drive',{})).error.code,-32602);
  assert.equal((await f.call('tgg_game_action',{action:'forward',path:'/untrusted'})).error.code,-32602);
  assert.equal(data(await f.call('tgg_game_action',{action:'forward'})).queued,false);
});
test('stdio cannot approve: one owner-authorized fixture step, no replay or post-revoke step',{timeout:5000},async t=>{
  const f=launch(t); await f.init();
  await f.side('offer','offered');
  assert.equal(data(await f.call('tgg_game_action',{action:'forward'})).queued,false);
  assert.equal((await f.call('approve',{})).error.code,-32602);
  await f.side('approve','ready');
  assert.equal(data(await f.call('tgg_room_status',{})).connected,true);
  const step=f.side(null,'stepped');
  const result=data(await f.call('tgg_game_action',{action:'forward'}));
  await step;
  assert.equal(result.queued,true); assert.equal(result.movementVerified,false);
  assert.equal(data(await f.call('tgg_game_action',{action:'forward'})).queued,false);
  await f.side('revoke','owner-revoked');
  assert.equal(data(await f.call('tgg_room_status',{})).connected,false);
  assert.equal(data(await f.call('tgg_game_action',{action:'forward'})).queued,false);
});
test('oversized record ends the session; malformed JSON never reaches tools',{timeout:5000},async t=>{
  const f=launch(t);
  f.p.stdin.write('{no-json}\n');
  assert.equal(JSON.parse((await f.lines.next()).value).error.code,-32700);
  const exited=once(f.p,'exit');
  f.p.stdin.write('x'.repeat(8193));
  assert.equal(JSON.parse((await f.lines.next()).value).error.code,-32600);
  await exited;
});
