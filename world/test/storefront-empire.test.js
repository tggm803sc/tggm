import test from 'node:test';
import assert from 'node:assert/strict';
import { createCareerSave, writeSave, loadSave } from '../src/world/save.js';
import { changeRoom, emptyRoom, readRoom, validateRoom } from '../src/world/life/furniture-room.js';
import {
  STOREFRONT_BUSINESSES, STOREFRONT_MAX_ACCRUAL_DAYS,
  applyStorefrontAction, readStorefronts, storefrontUnit, storefrontView,
} from '../src/world/storefront-empire.js';

const now = 1780000000000;
const id = 'paper-lantern';
const unit = storefrontUnit(id);
const purchase = { id, business:'boutique', total:750, confirm:true };
const fresh = cash => {
  const { save } = createCareerSave({ profile:{ id:'storefront-qa', name:'Jordan', careerId:'producer', districtId:'runway', cash, xp:0, reputation:0 }, now });
  save.profile.cash = cash;
  return save;
};
const run = (save, action, options = {}, day = 4) =>
  applyStorefrontAction(save, action, options, { day, now });
const bought = () => run(fresh(2000),'purchase',purchase).save;
const furniture = { ...emptyRoom(unit), items:[{
  id:'front-table', catalogId:'side-table', x:3.25, z:-1, rotation:35, swatch:'amber-oak',
}] };

test('storefront review confirmation validates exact price; no cancel, replay or unaffordable debit', () => {
  const save = fresh(1200);
  for (const input of [{}, {...purchase,confirm:false}, {...purchase,total:749}, {...purchase,id:'__proto__'}]) {
    const result = run(save,'purchase',input);
    assert.equal(result.ok,false);
    assert.equal(result.save,save);
  }
  assert.equal(run(fresh(700),'purchase',purchase).ok,false);
  const open = run(save,'purchase',purchase);
  assert.equal(open.ok,true);
  assert.equal(open.save.profile.cash,450);
  assert.equal(save.profile.cash,1200);
  assert.equal(run(open.save,'purchase',purchase).save,open.save);
  assert.deepEqual(open.save.progress,save.progress);
});

test('all three business formats can open at independent properties', () => {
  let save = fresh(5000);
  const ids = [id,'cinder-window','nightglass'];
  const prices = [600,900,1200];
  for (let i=0;i<ids.length;i++) {
    const business = STOREFRONT_BUSINESSES[i];
    const result = run(save,'purchase',{ id:ids[i], business:business.id,total:prices[i]+business.setup,confirm:true });
    assert(result.ok);
    save=result.save;
  }
  assert.equal(save.profile.cash,5000 - (600+900+1200+150+250+350));
  assert.deepEqual(ids.map(key=>readStorefronts(save)[key].business),['boutique','studio','nightclub']);
  assert.equal(run(save,'collect',{},5).amount,120+155+190);
});

test('income starts on the next game day; duplicate/backward clocks and oversized day skips cannot overpay', () => {
  const save = bought();
  assert.equal(run(save,'collect',{},4).ok,false);
  assert.equal(run(save,'collect',{},2).ok,false);
  const first = run(save,'collect',{},5);
  assert.equal(first.amount,120);
  assert.equal(first.save.profile.cash,save.profile.cash+120);
  assert.equal(run(first.save,'collect',{},5).ok,false);
  const capped = run(first.save,'collect',{},105);
  assert.equal(capped.amount,120*STOREFRONT_MAX_ACCRUAL_DAYS);
  assert.equal(readStorefronts(capped.save)[id].paidThrough,105);
  assert.equal(run(capped.save,'collect',{},105).ok,false);
  assert.equal(run(capped.save,'collect',{},106).amount,120);
});

test('only owned rooms can be furnished; Build/Buy applies checked layout and charges once', () => {
  assert.equal(changeRoom(fresh(2000),furniture,{unit}).ok,false);
  const save = bought();
  assert.equal(validateRoom({ ...furniture, items:[{ ...furniture.items[0], x:.8 }] },{unit}).ok,false);
  assert.equal(validateRoom(furniture,{unit:'storefront-cinder-window'}).ok,false);
  assert.equal(changeRoom(save,furniture,{unit, player:{ x:3.25,z:-1 }}).ok,false);
  const placed = changeRoom(save,furniture,{unit});
  assert(placed.ok);
  assert.equal(placed.cost,65);
  assert.equal(placed.save.profile.cash,save.profile.cash-65);
  assert.equal(changeRoom(placed.save,furniture,{unit}).cost,0);
  assert.deepEqual(readRoom(placed.save,unit),furniture);
  assert.deepEqual(readRoom(placed.save,'2b'),readRoom(save,'2b'));
  assert.deepEqual(readRoom(placed.save,'808'),readRoom(save,'808'));
});

test('storefront purchase, floorplan and income survive real save serialization without spilling to another career', () => {
  const values = new Map();
  const storage = { getItem:k=>values.get(k) || null, setItem:(k,v)=>values.set(k,v) };
  const owned = changeRoom(bought(),furniture,{unit}).save;
  const settled = run(owned,'collect',{},5).save;
  assert.equal(writeSave(settled,storage).ok,true);
  const { save:restored } = loadSave(settled.slot,storage);
  assert.deepEqual(readRoom(restored,unit),furniture);
  assert.equal(storefrontView(restored,5).properties[0].owned.lifetime,120);
  assert.equal(restored.profile.cash,settled.profile.cash);
  assert.equal(run(restored,'collect',{},5).ok,false);
  assert.deepEqual(readStorefronts(fresh(2000)),{});
});

test('the three authored owner floors use actual scene colliders and a clear exit after furnishing', async () => {
  const { installDom } = await import('./fixtures/headless-dom.js');
  installDom();
  const { buildStorefront } = await import('../src/world/game/storefront-scene.js');
  const { refreshApartmentFurniture } = await import('../src/world/game/apartment-furniture.js');
  const { auditEnvironment } = await import('../src/world/game/walkability-gate.js');
  const { blockedByCapsule } = await import('../src/world/game/foot-physics.js');
  const save = changeRoom(bought(), furniture, {unit}).save;
  for (const business of STOREFRONT_BUSINESSES) {
    const scene = buildStorefront(id,business.id);
    assert.equal(scene.storefront.business.id,business.id);
    refreshApartmentFurniture(scene,save,() => {},unit);
    const audit = auditEnvironment(scene.root.name,scene);
    assert.deepEqual(audit.findings,[]);
    assert(scene.root.getObjectByName('bought:front-table').isGroup);
    assert(blockedByCapsule(scene.colliders,3.25,-1,0));
    for (const z of [-4,-2,0,2.25,3.5,5.25]) assert(!blockedByCapsule(scene.colliders,0,z,0));
  }
  assert.equal(buildStorefront(id,'unknown'),null);
});
