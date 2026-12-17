import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const [entry] = process.argv.slice(2);
assert.ok(entry);
const browser = await chromium.launch({
  executablePath: process.env.TGG_CHROMIUM || undefined,
  args: ['--no-sandbox'],
});
try {
  const context = await browser.newContext({serviceWorkers:'block'});
  const page = await context.newPage();
  // The load test exercises real browser HTTP, not the 3D renderer 32 times.
  // No career or other local game data is loaded by these simulated clients.
  await page.route(entry, route => route.fulfill({contentType:'text/html', body:'<!doctype html><title>Slice 5 room transport load</title>'}));
  await page.goto(entry);
  let proof = await page.evaluate(async () => {
    const report = [];
    async function post(op, body) {
      const res = await fetch('/__tgg/coop/' + op, {
        method: 'POST', headers:{'content-type':'application/json'}, body: JSON.stringify(body),
      });
      if (!res.ok) throw Error(op + ' HTTP ' + res.status + ' ' + await res.text());
      return res.json();
    }
    function verify(clear, description) { if (!clear) throw Error(description); }
    for (const stage of [2,4,8,16,32]) {
      const rooms = [];
      const cap = stage === 2 ? 2 : 4;
      for (let first = 0; first < stage; first += cap) {
        const mode = first % 8 === 0 ? 'jam' : 'city';
        const host = await post('create', {kind:mode, capacity:cap, profile:{alias:'Tester_' + first,outfit:'street'}});
        const members = [host];
        for (let index = 1; index < cap; index++) {
          members.push(await post('join', {room:host.room, profile:{alias:'Tester_' + (first + index),outfit:'street'}}));
        }
        rooms.push(members);
      }
      const pose = {scene:'scene-family-home',x:0,y:0,z:0,heading:0,speed:0,onFoot:true};
      for (const room of rooms) {
        for (const player of room) await post('pulse', {room:player.room,member:player.member,pose});
      }
      await new Promise(resolve => setTimeout(resolve, 300));
      const results = await Promise.all(rooms.map((members, roomIndex) =>
        Promise.all(members.map(player => post('pulse',{room:player.room,member:player.member,pose})))
          .then(snapshots => {
            for (const v of snapshots) {
              verify(v.count === cap, 'wrong count');
              verify(v.peers.length === cap - 1, 'missing or crossed-room peers');
              verify(v.peers.every(peer => Number(peer.profile.alias.split('_')[1]) >= roomIndex * cap &&
                Number(peer.profile.alias.split('_')[1]) < (roomIndex + 1) * cap), 'peer scope crossed rooms');
            }
            return snapshots.length;
          })));
      verify(results.reduce((a,b) => a+b,0) === stage,'wrong client total');
      await Promise.all(rooms.flat().map(({room,member}) => post('leave',{room,member})));
      report.push({stage, rooms:rooms.length, playersPerRoom:cap});
    }
    return report;
  });
  assert.deepEqual(proof.map(item => item.stage),[2,4,8,16,32]);
  console.log('Slice 5 simulated Chromium clients over the packaged localhost HTTP service:', JSON.stringify(proof));
} finally {
  await browser.close();
}
