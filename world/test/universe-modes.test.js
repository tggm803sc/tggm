import test from 'node:test';
import assert from 'node:assert/strict';
import { universeMode, universeModeRows } from '../src/world/universe-modes.js';

test('six main cards advertise actual career destinations, not alternative save slots',()=>{
  const rows = universeModeRows({hasCareer:true});
  assert.deepEqual(rows.map(row=>row.id),['world','studio-808','motors','pro-pickup','active-fit','lost-heir']);
  assert.deepEqual(rows.filter(row=>row.available).map(row=>row.id),['world','studio-808','motors','pro-pickup']);
  assert.equal(rows.find(row=>row.id==='motors').secondary.id,'goldline');
  assert.equal(rows.find(row=>row.id==='motors').secondary.available,true);
  assert.ok(rows.filter(row=>row.type==='optional').every(row=>row.reason==='Not available in this build.'));
});

test('no career can start World or a real standalone bonus, never a career-dependent shortcut',()=>{
  const capabilities = {'lost-heir':true,'active-fit':true};
  const context = {hasCareer:false,capabilities};
  assert.deepEqual(universeModeRows(context).filter(row=>row.available).map(row=>row.id),['world','lost-heir']);
  assert.equal(universeMode('goldline',context).available,false);
  assert.match(universeMode('active-fit',context).reason,/same save/);
  assert.equal(universeMode('lost-heir',context).standalone,true);
});

test('uninstalled flags, fabricated routes and active objectives fail closed',()=>{
  assert.equal(universeMode('constructor',{hasCareer:true}),null);
  assert.equal(universeMode('https://other.invalid'),null);
  assert.equal(universeMode('lost-heir',{capabilities:{'lost-heir':'yes'}}).available,false);
  const context = {hasCareer:true,busy:true,capabilities:{'lost-heir':true,'active-fit':true}};
  assert.deepEqual(universeModeRows(context).filter(row=>row.available).map(row=>row.id),['world']);
  assert.match(universeMode('motors',context).reason,/Finish the current objective/);
  assert.equal(universeMode('goldline',context).available,false);
});
