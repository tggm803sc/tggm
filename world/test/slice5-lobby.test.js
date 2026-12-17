import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { createCoopMiddleware, createCoopRooms } from '../server/lib/coop-rooms.mjs';

const pose = (scene='scene-neighborhood') => ({ scene,x:3,y:0,z:5,heading:0,speed:0,onFoot:true });
const kit = (kind='city', capacity=2) => {
  let t=1000;
  const room=createCoopRooms({now:()=>t});
  const a=room('create',{kind,capacity,profile:{alias:'Host'}}).body;
  const b=room('join',{room:a.room,profile:{alias:'Friend'}}).body;
  return {room,a,b,at(time){t=time;}};
};

test('staged loopback HTTP holds concurrent room clients at 2, 4, 8, 16 and 32', async t => {
  const app=createCoopMiddleware();
  const server=createServer((req,res)=>app(req,res,()=>{res.writeHead(404);res.end();}));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const origin='http://127.0.0.1:'+server.address().port;
  const post=async (operation,payload)=>{
    const response=await fetch(origin+'/__tgg/coop/'+operation,{
      method:'POST',headers:{origin,'content-type':'application/json'},
      body:JSON.stringify(payload),
    });
    return {status:response.status,body:await response.json()};
  };
  const groups=[];
  let count=0;
  for (const target of [2,4,8,16,32]) {
    while (count<target) {
      const capacity=Math.min(4,target-count);
      const nickname = 'Stage '+groups.length;
      const created=await post('create',{kind:groups.length%2?'jam':'city',capacity,profile:{alias:nickname}});
      assert.equal(created.status,200);
      const a=created.body;
      const joins=await Promise.all(Array.from({length:capacity-1},()=>
        post('join',{room:a.room,profile:{alias:nickname}})));
      assert.ok(joins.every(x=>x.status===200));
      groups.push({id:a.room,nickname,members:[a,...joins.map(x=>x.body)]});
      count+=capacity;
    }
    const tick=()=>Promise.all(groups.flatMap(group=>group.members.map(async a=>{
      const answer=await post('pulse',{room:a.room,member:a.member,pose:pose(),
        career:{name:'Never relayed',cash:999},savedState:['not a room field']});
      assert.equal(answer.status,200);
      assert.equal(answer.body.count,group.members.length);
      assert.equal(answer.body.capacity,group.members.length);
      assert.equal(answer.body.roster.length,group.members.length-1);
      assert.ok(answer.body.roster.every(peer=>peer.profile.alias===group.nickname));
      assert.doesNotMatch(JSON.stringify(answer.body),/Never relayed|savedState|not a room field|"member"|"resume"/);
      return answer.body;
    })));
    await tick();
    await delay(125);
    const states=await tick();
    assert.equal(states.length,target);
    assert.ok(states.every(state=>state.peers.length===state.count-1));
    await delay(125);
  }
  assert.equal((await post('create',{kind:'city',capacity:4})).status,503);
  await Promise.all(groups.flatMap(group=>group.members.map(client=>post('leave',client))));
  assert.equal((await post('resume',groups[0].members[0])).status,404);
});

test('resume rotates both secrets, preserves profile and explicitly revokes old/stale sessions',()=>{
  const {room,a,b,at}=kit();
  assert.equal(room('pulse',{...a,pose:pose()}).status,200);
  assert.equal(room('pulse',{...b,pose:pose()}).body.peers[0].profile.alias,'Host');
  at(2400);
  const c=room('resume',{room:a.room,resume:a.resume}).body;
  assert.notEqual(c.member,a.member);
  assert.notEqual(c.resume,a.resume);
  assert.equal(room('pulse',{...a,pose:pose()}).status,404);
  assert.equal(room('resume',a).status,404);
  assert.equal(room('pulse',{...c,pose:pose()}).body.host,true);
  assert.equal(room('pulse',{...b,pose:pose()}).body.peers[0].profile.alias,'Host');
  at(17_401);
  assert.equal(room('resume',c).status,404);
  assert.equal(room('join',{room:a.room}).status,404);
});

test('mute hides jam cues, block removes mutual presence and moderation stays in room',()=>{
  const {room,a,b,at}=kit('jam');
  assert.equal(room('jam',{...b,cue:'count-in'}).status,200);
  assert.equal(room('jam',{...b,cue:'ready'}).status,429);
  const p=room('pulse',{...a,pose:pose('scene-venue-studio-808')}).body;
  assert.deepEqual(p.cues.map(c=>c.type),['count-in']);
  const bid=p.roster[0].id;
  assert.equal(room('moderate',{...a,peer:bid,mode:'mute',enabled:true}).status,200);
  at(1250);
  assert.deepEqual(room('pulse',{...a,pose:pose()}).body.cues,[]);
  assert.equal(room('pulse',{...b,pose:pose()}).body.peers.length,1);
  assert.equal(room('moderate',{...a,peer:bid,mode:'block',enabled:true}).status,200);
  at(1500);
  const blocked=room('pulse',{...a,pose:pose()}).body;
  assert.deepEqual(blocked.peers,[]);
  assert.equal(blocked.roster[0].blocked,true);
  const other=room('pulse',{...b,pose:pose()}).body;
  assert.deepEqual(other.peers,[]);
  assert.deepEqual(other.roster,[]);
  assert.equal(room('moderate',{...a,peer:bid,mode:'block',enabled:false}).status,200);
  at(1750);
  assert.equal(room('pulse',{...a,pose:pose()}).body.peers.length,1);
});

test('race settlement uses ordered server checkpoints, ignores client scores, and is stable after settlement',()=>{
  const {room,a,b,at}=kit();
  assert.equal(room('round',b).status,403);
  const r=room('round',a).body.round;
  const input=(who,step)=>room('action',{...who,round:r.id,input:'checkpoint',step,score:1000,reward:999,cash:4});
  assert.equal(input(a,1).status,409);
  at(2000);
  assert.equal(input(a,2).status,409);
  assert.equal(input(a,1).body.round.score,1);
  assert.equal(input(a,1).status,409);
  assert.equal(input(a,2).status,409);
  at(2550);
  assert.equal(input(a,2).status,200);
  at(3100);
  assert.equal(input(a,3).status,200);
  assert.equal(input(b,1).status,200);
  at(9000);
  const settled=room('pulse',{...a,pose:pose()}).body.round.receipt;
  assert.deepEqual(settled.map(row=>[row.alias,row.score,row.elapsedMs]),[['Host',3,1100],['Friend',1,null]]);
  assert.equal(input(b,2).status,409);
  at(9250);
  assert.deepEqual(room('pulse',{...b,pose:pose()}).body.round.receipt,settled);
  assert.doesNotMatch(JSON.stringify(settled),/reward|cash|wallet/);
});

test('jam show scores only server-timed named beats; a missed beat can recover on later beats',()=>{
  const {room,a,b,at}=kit('jam');
  const r=room('round',a).body.round;
  const tap=(who,step)=>room('action',{...who,round:r.id,input:'beat',step,sentAt:2650,score:100});
  at(2100);
  assert.equal(tap(a,1).status,409);
  at(2650);
  assert.equal(tap(a,1).body.round.score,2);
  assert.equal(tap(a,1).status,409);
  at(3450);
  assert.equal(tap(b,2).body.round.score,1);
  at(4600);
  assert.equal(tap(a,4).body.round.score,4);
  at(5400);
  const rows=room('pulse',{...b,pose:pose()}).body.round.receipt;
  assert.deepEqual(rows.map(row=>row.score),[4,1]);
});

test('lobby dismisses invalid capacity and street rooms cannot emit studio cues',()=>{
  const {room,a}=kit();
  assert.equal(room('create',{capacity:16,kind:'city'}).status,400);
  assert.equal(room('create',{capacity:4,kind:'public'}).status,400);
  assert.equal(room('join',{room:a.room}).status,409);
  assert.equal(room('jam',{...a,cue:'ready'}).status,400);
});

test('jam pad events are allowlisted, bounded, temporary, and hidden by mute',()=>{
  const {room,a,b,at}=kit('jam');
  assert.equal(room('jam',{...a,cue:'https://not-a-pad.invalid'}).status,400);
  const first=room('jam',{...a,cue:'pad-low'}).body.cue;
  assert.equal(first.type,'pad-low');
  assert.equal(room('jam',{...a,cue:'pad-high'}).status,429);
  at(1320);
  assert.equal(room('jam',{...a,cue:'pad-high'}).status,200);
  const feed=room('pulse',{...b,pose:pose()}).body;
  assert.deepEqual(feed.cues.map(c=>c.type),['pad-low','pad-high']);
  assert.equal(feed.cues[0].id,first.id);
  assert.equal(room('moderate',{...b,peer:feed.roster[0].id,mode:'mute',enabled:true}).status,200);
  at(1450);
  assert.deepEqual(room('pulse',{...b,pose:pose()}).body.cues,[]);
  assert.equal(room('moderate',{...b,peer:feed.roster[0].id,mode:'mute',enabled:false}).status,200);
  at(2200);
  assert.deepEqual(room('pulse',{...b,pose:pose()}).body.cues,[]);
});
