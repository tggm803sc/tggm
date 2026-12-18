import test from 'node:test';
import assert from 'node:assert/strict';
import { createCareerSave, loadSave, writeSave } from '../src/world/save.js';
import { normalizeVehicleLivery, saveVehicleLivery } from '../src/world/vehicle-livery.js';

const wrap={pattern:'numbered',primary:'#28476A',accent:'#EAB760',number:17};
test('wraps accept only compact catalog patterns, clean colors and two-digit numbers',()=>{
  assert.deepEqual(normalizeVehicleLivery({...wrap,extra:'ignored'}),{...wrap,primary:'#28476a',accent:'#eab760'});
  for(const bad of [{pattern:'__proto__'},{primary:'url(http://bad.test)'},{accent:'#zzz'},{number:100},{number:-1},{number:1.2},{number:'17'}]){
    assert.equal(normalizeVehicleLivery({...wrap,...bad}),null);
  }
});
test('a wrap applies only to an owned car, costs nothing, survives a real save and can be removed',()=>{
  const {save}=createCareerSave({profile:{id:'wrap-qa',name:'Jordan',careerId:'music-producer',cash:721}});
  const id=save.world.garage.vehicles[0].id;
  assert.equal(saveVehicleLivery(save,'unowned',wrap).save,save);
  assert.equal(saveVehicleLivery(save,id,{...wrap,number:100}).save,save);
  const fitted=saveVehicleLivery(save,id,wrap);
  assert.ok(fitted.ok);
  assert.equal(fitted.save.profile,save.profile);
  assert.equal(fitted.save.profile.cash,721);
  assert.equal(fitted.save.world.garage.vehicles[0].fuel,save.world.garage.vehicles[0].fuel);
  assert.equal(save.world.garage.vehicles[0].livery,undefined);
  const store=new Map(),storage={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)};
  assert.equal(writeSave(fitted.save,storage).ok,true);
  const loaded=loadSave('slot-1',storage).save;
  assert.deepEqual(loaded.world.garage.vehicles[0].livery,fitted.livery);
  const cleared=saveVehicleLivery(loaded,id,null);
  assert.ok(cleared.ok);
  assert.equal(cleared.save.world.garage.vehicles[0].livery,undefined);
});
