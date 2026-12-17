import assert from 'node:assert/strict';
import test from 'node:test';
import { dailySchedule } from '../src/world/life/daily-scheduler.js';
import { useLaundry } from '../src/world/life/apartment-laundry.js';
import { bookStudioRoom, STUDIO_BOOKING_OPTIONS } from '../src/world/studio-booking.js';
import { saveStudioSession } from '../src/world/studio-sessions.js';

const initial = () => ({
  profile:{cash:5000},world:{day:2,hour:21.9,life:{apartment:{lease:{unitId:'2b'},keys:true,movedIn:['boxes','bed'],studio:true}}},
});
const row = (plan,id) => plan.rows.find(item => item.id===id);

test('reads one active paid laundry cycle once, keeping its existing clock and wallet through Continue',()=>{
  const saved=initial();
  const paid=useLaundry(saved,'wash',{day:2,hour:21.9});
  assert.equal(paid.ok,true);
  const encoded=JSON.stringify(paid.save);
  const plan=dailySchedule(paid.save,{day:2,hour:22});
  assert.equal(plan.rows.filter(item=>item.id==='laundry').length,1);
  assert.equal(row(plan,'laundry').phase,'washing');
  assert.match(row(plan,'laundry').detail,/Day 2 · 22:19/);
  assert.deepEqual(dailySchedule(JSON.parse(encoded),{day:2,hour:22}),plan);
  assert.equal(JSON.stringify(paid.save),encoded);
  assert.equal(paid.save.profile.cash,4995);
  assert.equal(row(dailySchedule(paid.save,{day:2,hour:22.4}),'laundry').phase,'washed');
});
test('reads the real Studio 808 booking and saved recording without inventing a current take',()=>{
  const save=initial();
  assert.equal(row(dailySchedule(save),'studio-808'),undefined);
  assert.equal(row(dailySchedule(save),'2b-recording').phase,'ready');
  assert.match(row(dailySchedule(save),'2b-recording').detail,/when you want/);
  const withSession=saveStudioSession(save,{id:'one',title:'After Hours',bpm:96,recorded:true}).save;
  const booked=bookStudioRoom(withSession,{optionId:STUDIO_BOOKING_OPTIONS[0].id,day:2,hour:22});
  assert.equal(booked.ok,true);
  const plan=dailySchedule(booked.save,{day:2,hour:22});
  assert.equal(row(plan,'studio-808').phase,'booked');
  assert.match(row(plan,'2b-recording').detail,/Last saved vocal take: After Hours/);
  assert.equal(row(dailySchedule(booked.save,{day:3,hour:22}),'studio-808'),undefined);
  assert.equal(row(plan,'rest').phase,'available');
});
test('does not show resident chores, recording or a booked studio on a locked or empty save',()=>{
  assert.deepEqual(dailySchedule(null).rows,[]);
  const save=initial();
  save.world.life.apartment.keys=false;
  const plan=dailySchedule(save);
  assert.deepEqual(plan.rows,[]);
  assert.equal(plan.clock,'Day 2 · 21:54');
});
