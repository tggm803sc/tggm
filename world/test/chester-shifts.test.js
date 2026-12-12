import assert from 'node:assert/strict';
import test from 'node:test';
import { availableActivities, doActivity, isOpen, ACTIVITIES, readActivities } from '../src/world/life/city-activities.js';

const fixture = () => ({ profile: { cash: 100, xp: 0, reputation: 0 }, world: { day: 8, hour: 9, life: { activities: { stats: { energy: 80 } } } } });
const row = id => ACTIVITIES.find(a=>a.id===id);
const listed = (s,id,day=8,hour=9) => availableActivities(s,{day,hour}).find(a=>a.id===id);

test('weekly hours repeat on absolute calendar days and overnight hours belong to opening night',()=>{
 assert.equal(isOpen(row('diner-breakfast'),{day:15,hour:8}),true);
 assert.equal(isOpen(row('desk-shift'),{day:8,hour:9}),true);
 assert.equal(isOpen(row('desk-shift'),{day:13,hour:9}),false);
 assert.equal(isOpen(row('open-mic-night'),{day:11,hour:0.5}),true,'Wednesday show into Thursday');
 assert.equal(isOpen(row('open-mic-night'),{day:10,hour:0.5}),false);
 assert.equal(isOpen(row('diner-breakfast'),{day:8,hour:24}),false);
});

test('market shift pays the real wallet once across work opportunities and survives truncated history and reload',()=>{
 const before=fixture();
 assert.equal(listed(before,'market-stock-shift').enabled,true);
 const job=doActivity(before,'market-stock-shift',{day:8,hour:9});
 assert.ok(job.ok);
 assert.equal(job.save.profile.cash,166);
 assert.equal(readActivities(job.save).stats.energy,60);
 assert.equal(readActivities(job.save).last.id,'market-stock-shift');
 assert.equal(before.profile.cash,100);
 const reloaded=JSON.parse(JSON.stringify(job.save));
 reloaded.world.life.activities.history=[];
 assert.match(listed(reloaded,'desk-shift').reason,/already worked/);
 assert.equal(doActivity(reloaded,'desk-shift',{day:8,hour:9}).save,reloaded);
 const next=doActivity(reloaded,'market-stock-shift',{day:9,hour:9});
 assert.ok(next.ok);
 assert.equal(next.save.profile.cash,232);
});

test('work refuses late starts, exhaustion and old same-day receipts without mutation',()=>{
 const before=fixture();
 assert.match(listed(before,'desk-shift',8,14.01).reason,/too late/);
 assert.ok(doActivity(before,'desk-shift',{day:8,hour:14}).ok);
 assert.equal(doActivity(before,'desk-shift',{day:8,hour:14.01}).save,before);
 before.world.life.activities.stats.energy=14;
 assert.match(listed(before,'market-stock-shift').reason,/energy/);
 assert.equal(doActivity(before,'market-stock-shift',{day:8,hour:9}).save,before);
 before.world.life.activities.history=[{id:'desk-shift',day:8,cashGain:92}];
 assert.match(listed(before,'market-stock-shift').reason,/already worked/);
});
