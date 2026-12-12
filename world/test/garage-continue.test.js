import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyGarage } from '../scripts/garage-continue.mjs';
import { writeSave, loadSave } from '../src/world/save.js';
import { readWorldPosition } from '../src/world/world-position.js';
import { readFileSync } from 'node:fs';

for (const stage of ['before-load','loaded','street']) {
  test('garage save round trip and mismatch detection at '+stage, () => {
    const street = stage === 'street';
    const save = JSON.parse(readFileSync(new URL('./fixtures/garage-before-load.json',import.meta.url))).slots[0];
    const {entry,position} = save.world;
    if (stage !== 'before-load') entry.movingDay.done.push('load');
    if (street) {
      entry.movingDay.done.push('leave');
      delete entry.starterGaragePending;
      entry.stage='chester';
      Object.assign(position,{sceneId:'scene-neighborhood',mode:'vehicle',seatId:'driver'});
      Object.assign(position.vehicle,{x:16.36,z:11.39,heading:1.54});
      Object.assign(position.player,{x:12.7,z:11.85});
    }
    const snapshot = s => ({
      ...readWorldPosition(s), speed:0, live:s.world.garage.activeVehicleId,
      identity:{slot:s.slot,id:s.world.garage.activeVehicleId,plate:s.world.garage.vehicles[0].plate},
      owned:s.world.garage.vehicles.length, pending:!!s.world.entry.starterGaragePending,
      done:s.world.entry.movingDay.done,
    });
    const data = new Map();
    const storage = {getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
    const before = snapshot(save);
    assert.ok(writeSave(save,storage).ok);
    const restored = loadSave(save.slot,storage).save;
    const dom = installDom();
    const {session,engine} = createHeadlessSession({dom,save:restored});
    let after;
    try {
      const point = readWorldPosition(restored);
      assert.deepEqual(point,readWorldPosition(save));
      // Rebuilding the scene twice must leave exactly one starter car.
      for (let i=0;i<2;i++) {
        assert.equal(session.restoreWorldPosition(point).restored,true);
        const roots = engine.scene.children.filter(node=>node.userData.vehicleId===before.identity.id);
        assert.equal(roots.length,1);
      }
      after = {...snapshot(restored),...session.worldPosition(),
        live:session.debugVehicle().id,speed:session.debugDriveState().speed};
    } finally {
      session.destroy();
      dom.restore();
    }
    const check = row => verifyGarage(stage,before,row,before.identity);
    check(after);
    assert.throws(()=>check({...after,player:{...after.player,x:100}}));
    assert.throws(()=>check({...after,owned:2}));
    assert.throws(()=>check({...after,live:'family-sedan'}));
    assert.throws(()=>check({...after,vehicle:{...after.vehicle,x:0}}));
    assert.throws(()=>check({...after,done:after.done.filter(id=>id!=='gear')}));
  });
}
