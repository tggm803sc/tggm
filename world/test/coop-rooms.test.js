import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createCoopRooms, createCoopMiddleware } from '../server/lib/coop-rooms.mjs';

const pose = (extra = {}) => ({ scene: 'scene-neighborhood', x: 8, y: 0, z: 12, speed: 3, heading: 0, onFoot: true, ...extra });
test('private rooms relay only live same-scene peers, never tokens or saves', () => {
  let t = 0;
  const use = createCoopRooms({ now: () => t });
  const a = use('create', {}).body;
  const b = use('join', { room: a.room }).body;
  const stranger = use('create', {}).body;
  assert.equal(use('pulse', { ...b, pose: pose() }).status, 200);
  const same = use('pulse', { ...a, pose: pose({ x: 3 }), save: { money: 1 } }).body;
  assert.equal(same.count, 2);
  assert.equal(same.peers[0].x, 8);
  assert.equal(same.peers[0].member, undefined);
  assert.equal(same.peers[0].save, undefined);
  assert.deepEqual(use('pulse', { ...stranger, pose: pose() }).body.peers, []);
  t += 250;
  assert.deepEqual(use('pulse', { ...a, pose: pose({ scene: 'scene-family-home' }) }).body.peers, []);
  assert.equal(use('leave', b).status, 200);
  t += 16000;
  assert.equal(use('pulse', { ...a, pose: pose() }).status, 404);
});

test('bad positions, spoofed membership, over-cap rooms and rapid updates are refused', () => {
  const use = createCoopRooms({ now: () => 1000 });
  const a = use('create', {}).body;
  for (let i = 0; i < 3; i++) assert.equal(use('join', a).status, 200);
  assert.equal(use('join', a).status, 409);
  assert.equal(use('pulse', { ...a, member: a.room, pose: pose() }).status, 404);
  assert.equal(use('pulse', { ...a, pose: pose({ x: Infinity }) }).status, 400);
  assert.equal(use('pulse', { ...a, pose: pose() }).status, 200);
  assert.equal(use('pulse', { ...a, pose: pose() }).status, 429);
});

test('real HTTP posts work and the room endpoint is same-origin and bounded', async t => {
  const app = createCoopMiddleware();
  const server = createServer((req,res) => app(req,res,() => {res.writeHead(404);res.end();}));
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port + '/__tgg/coop/';
  const post = (path, body, origin) => fetch(base + path, {method:'POST',
    headers:{'Content-Type':'application/json',...(origin?{origin}:{})},body:JSON.stringify(body)});
  assert.equal((await post('create',{},'https://not-the-game.example')).status, 403);
  assert.equal((await post('create',{padding:'x'.repeat(1200)})).status,413);
  const a = await (await post('create',{})).json();
  const b = await (await post('join',{room:a.room})).json();
  await post('pulse',{...a,pose:pose()});
  const result = await (await post('pulse',{...b,pose:pose()})).json();
  assert.equal(result.peers.length,1);
});

test('room-only nickname and approved outfit are published only to same-scene peers', () => {
  let t = 1000;
  const use = createCoopRooms({ now: () => t });
  const profile = { alias:'  Night  Shift ', outfit:'studio', account:'not copied', inventory:['not copied'], avatarUrl:'not copied' };
  const a = use('create', { profile }).body;
  const b = use('join', { room:a.room }).body;
  assert.equal(a.profile,undefined);
  assert.equal(use('join',{room:a.room,profile:{alias:'<img src=x>',outfit:'street'}}).status,400);
  assert.equal(use('join',{room:a.room,profile:{alias:'Valid',outfit:'http://anything.invalid'}}).status,400);
  assert.equal(use('join',{room:a.room,profile:{alias:'x'.repeat(25)}}).status,400);
  assert.equal(use('join',{room:a.room,profile:{alias:'Bad\nLine'}}).status,400);
  assert.equal(use('join',{room:a.room,profile:{alias:{anything:'nested'}}}).status,400);
  assert.equal(use('pulse',{...a,pose:pose({profile:{alias:'cannot override'}}),profile:{alias:'cannot override'}}).status,200);
  const first = use('pulse',{...b,pose:pose()}).body;
  assert.deepEqual(first.peers[0].profile,{alias:'Night Shift',outfit:'studio'});
  assert.equal(first.count,2);
  t += 250;
  const serverView = use('pulse',{...a,pose:pose()}).body;
  assert.deepEqual(serverView.peers[0].profile,{alias:'Guest',outfit:'street'});
  t += 250;
  assert.deepEqual(use('pulse',{...b,pose:pose({scene:'scene-family-home'})}).body.peers,[]);
  assert.equal(use('leave',a).status,200);
  t += 250;
  assert.deepEqual(use('pulse',{...b,pose:pose()}).body.peers,[]);
  assert.equal(use('pulse',{...a,pose:pose()}).status,404);
});
