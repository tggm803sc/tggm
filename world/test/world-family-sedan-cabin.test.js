import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Raycaster, Vector3 } from 'three';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';
import { makeSedan } from '../src/world/game/sedan.js';
import { vehicleConfig } from '../src/world/game/vehicle-config.js';
import { installDom } from './fixtures/headless-dom.js';

const dom = installDom();
after(() => dom.restore());

test('Horizon gains a distinctive two-screen cabin without changing shared driver contracts', () => {
  const car = buildVehicle('family-sedan');
  const gt = buildVehicle('performance-sedan');
  const { instruments, controls, wheelGrips, pedalContacts, seatCushions, doors } = car.userData;
  assert.equal(instruments.horizon, true);
  assert.equal(gt.userData.instruments.horizon, false);
  assert.equal(instruments.centre.mesh.name, 'horizon-status-screen');
  assert.equal(gt.userData.instruments.centre.mesh.name, 'sedan-centre-screen');
  assert.ok(instruments.centre.canvas.width > instruments.centre.canvas.height);
  assert.ok(instruments.centre.canvas.width * instruments.centre.canvas.height <
    gt.userData.instruments.centre.canvas.width * gt.userData.instruments.centre.canvas.height);
  assert.equal(seatCushions.length, 4);
  assert.notEqual(seatCushions[0].material.color.getHexString(), gt.userData.seatCushions[0].material.color.getHexString());
  assert.equal(car.userData.seats.length, 4);
  assert.equal(Object.keys(doors).length, 4);
  assert.equal(wheelGrips.left.parent, controls.steeringWheel);
  assert.equal(pedalContacts.brake.parent, controls.brakePedal);
  assert.equal(pedalContacts.accelerator.parent, controls.accelerator);
  // The landscape screen remains below and to the right of the fixed speed cluster.
  const cluster = instruments.screen.mesh.getWorldPosition(new Vector3());
  const console = instruments.centre.mesh.getWorldPosition(new Vector3());
  assert.ok(console.x > cluster.x && console.y < cluster.y);
});

test('live Horizon canvas presents true mph, fuel, drive and reverse without a false camera feed', () => {
  const car = buildVehicle('family-sedan');
  const { instruments, updateInstruments } = car.userData;
  const cluster = [];
  const centre = [];
  instruments.screen.ctx.fillText = (text) => cluster.push(text);
  instruments.centre.ctx.fillText = (text) => centre.push(text);
  const values = { speed: 22.35, fuel: 14, direction: 'D', engine: 'running' };
  assert.equal(updateInstruments(car, values), true);
  assert.equal(instruments.speedKmh, 80);
  assert.equal(instruments.speedMph, 50);
  assert.ok(cluster.includes('50') && cluster.includes('MPH') && cluster.includes('FUEL 14%'));
  assert.ok(centre.includes('MERIDIAN HORIZON') && centre.includes('GEAR D   ·   READY'));
  const texts = cluster.length + centre.length;
  updateInstruments(car, values);
  assert.equal(cluster.length + centre.length, texts, 'unchanged inputs do not repaint the canvases');

  cluster.length = 0;
  centre.length = 0;
  updateInstruments(car, { ...values, speed: -2.2, direction: 'R', brake: 1 });
  assert.equal(instruments.speedMph, 5);
  assert.equal(instruments.reversing, true);
  assert.ok(cluster.includes('R') && cluster.includes('BRAKE'));
  assert.ok(centre.includes('HORIZON · REVERSE') && centre.includes('NO CAMERA FEED'));
  assert.ok(!centre.some((line) => line.includes('REV CAM')));
});

test('both Horizon displays clear the steering wheel and trim from the driver eye', () => {
  const car = buildVehicle('family-sedan');
  car.updateMatrixWorld(true);
  const { x, y, z } = car.userData.vehicleConfig.camera.cockpit.eye;
  const eye = car.localToWorld(new Vector3(x, y, z));
  const ray = new Raycaster();
  for (const screen of [car.userData.instruments.screen.mesh, car.userData.instruments.centre.mesh]) {
    const { width, height } = screen.geometry.parameters;
    for (const u of [-0.35, 0, 0.35]) for (const v of [-0.35, 0, 0.35]) {
      const target = screen.localToWorld(new Vector3(u * width, v * height, 0));
      ray.set(eye, target.sub(eye).normalize());
      const first = ray.intersectObject(car, true).find(({ object }) =>
        object.visible !== false && !object.material?.transparent);
      assert.ok(first?.object === screen, screen.name + ' pixel blocked at ' + u + ', ' + v);
    }
  }
});


test('Horizon seats visually face +Z: rearward reclined backrests, front support and unchanged cushion/entry anchors',()=>{
  const cfg=vehicleConfig('family-sedan');
  const h=makeSedan(cfg,{batchHorizon:false});
  for(const [name,id] of [['front-left','driver'],['front-right','passenger'],['rear-left','rear-left'],['rear-right','rear-right']]){
    const seat=h.getObjectByName('sedan-seat-'+name),anchor=vehicleConfig('performance-sedan').seats.find(s=>s.id===id);
    assert.deepEqual(seat.position.toArray(),[anchor.x,0,anchor.z]);
    const cushion=seat.userData.cushion;
    assert.deepEqual(cushion.position.toArray(),[0,.52,0]);
    const back=seat.children.find(m=>m.position.y===.86&&m.position.z===-.20);
    assert.ok(back&&back.rotation.x<0);
    back.updateMatrix();
    const top=new Vector3(0,.32,0).applyMatrix4(back.matrix);
    const bottom=new Vector3(0,-.32,0).applyMatrix4(back.matrix);
    assert.ok(top.z<bottom.z&&bottom.z<cushion.position.z,'backrest tips rearward from the unchanged seat');
    const bolsters=seat.children.filter(m=>Math.abs(m.position.x)>.1&&m.position.y===.84);
    assert.equal(bolsters.length,2);
    assert.ok(bolsters.every(m=>m.position.z>back.position.z),'side supports face dash');
    const rest=seat.children.find(m=>m.position.y===1.22);
    assert.ok(rest.position.z<back.position.z);
  }
});

test('Horizon glass fits roof and sloped pillars in one lightweight moving sheet per door',()=>{
  const car=makeSedan(vehicleConfig('family-sedan'),{batchHorizon:false});
  for(const side of ['left','right']){
    const s=side==='left'?-1:1;
    for(const [door,hinge] of [['front',.975],['rear',-.95]]){
      const mesh=car.getObjectByName('horizon-side-glass-'+door+'-'+side);
      assert.equal(mesh.parent.name,'sedan-door-'+door+'-'+side);
      assert.equal(mesh.material.transparent,true);assert.equal(mesh.material.forceSinglePass,true);
      assert.equal(mesh.geometry.attributes.position.count,66);
      const p=mesh.geometry.attributes.position,lo=[],hi=[];
      for(let i=0;i<p.count;i++){
        if(Math.abs(p.getY(i)-.968)<1e-5)lo.push(p.getZ(i)+hinge);
        if(Math.abs(p.getY(i)-1.348)<1e-5)hi.push(p.getZ(i)+hinge);
        assert.ok(Math.abs(s*.91+p.getX(i))<.93,'inside sedan lateral envelope');
      }
      assert.equal(lo.length,11);assert.equal(hi.length,11);
      if(door==='front'){
        assert.ok(Math.max(...lo)>1.08&&Math.max(...hi)<.62,'raked A-pillar edge');
      }else assert.ok(Math.min(...lo)<-.95&&Math.min(...hi)>-.92,'rear glass narrows toward roof');
    }
    const quarter=car.getObjectByName('horizon-quarter-glass-'+side);
    assert.ok(quarter&&quarter.geometry.index.count===36,'same twelve triangles as the old glass box');
  }
  const finished=buildVehicle('family-sedan');let meshes=0,triangles=0,lights=0;
  finished.traverse(o=>{if(o.isLight)lights++;if(o.isMesh){meshes++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3}});
  assert.ok(meshes<=198&&triangles<=71662);assert.equal(lights,2);
  assert.equal(buildVehicle('pickup').getObjectByName('horizon-side-glass-front-left'),undefined);
});


test('Horizon real closed door skin clears the inset sill and keeps a narrow panel seam on both sides',()=>{
  const car=makeSedan(vehicleConfig('family-sedan'),{batchHorizon:false});
  const body=car.userData.motionRig.body;
  car.updateMatrixWorld(true);
  for(const side of ['left','right']){
    const sign=side==='left'?-1:1;
    const skins=['front','rear'].map(row=>car.getObjectByName('sedan-door-'+row+'-'+side).getObjectByName('horizon-sculpted-door-skin'));
    const box=skins.map(s=>new Box3().setFromObject(s));
    const gap=box[0].min.z-box[1].max.z;
    assert.ok(gap>.005&&gap<.020,'real door panel seam is narrow '+side+': '+gap);
    assert.ok(box.every(b=>b.min.y<.35&&b.max.y>.96),'skin joins rocker to beltline');
    const sill=body.children.find(m=>m.isMesh&&Math.sign(m.position.x)===sign&&Math.abs(m.position.y-.365)<1e-6&&m.geometry.parameters?.height===.23);
    assert.ok(sill,side+' original sill reused');
    const s=new Box3().setFromObject(sill);
    assert.ok(box.every(b=>sign>0?b.min.x>s.max.x:b.max.x<s.min.x),'underlying rocker never shows through the sheet');
    const quarter=car.getObjectByName('horizon-quarter-glass-'+side);
    const rearGlass=car.getObjectByName('horizon-side-glass-rear-'+side);
    assert.ok(quarter&&rearGlass&&quarter.material===rearGlass.material);
  }
  const paint=car.userData.paint;
  assert.equal(paint.metalness,.38);assert.equal(paint.roughness,.285);assert.equal(paint.clearcoat,1);
  const other=makeSedan(vehicleConfig('performance-sedan'));
  assert.equal(other.userData.paint.metalness,.66);
});

test('Horizon cabin has continuous front and rear flooring, real door cards and original controls',()=>{
  const car=makeSedan(vehicleConfig('family-sedan'),{batchHorizon:false});
  const footwell=car.getObjectByName('sedan-footwell');
  const pan=footwell.children.find(m=>m.geometry.parameters?.depth===2.36);
  assert.ok(pan);pan.updateMatrixWorld(true);
  const floor=new Box3().setFromObject(pan);
  assert.ok(floor.min.z<-1.2&&floor.max.z>1.11);
  for(const side of ['left','right'])for(const row of ['front','rear']){
    const door=car.getObjectByName('sedan-door-'+row+'-'+side);
    const card=door.getObjectByName('sedan-door-card-'+side+'-'+row);
    assert.ok(card&&card.parent===door&&card.children.length>=6);
    const cone=card.children.find(m=>m.geometry.type==='CircleGeometry');
    const inward=side==='left'?1:-1;
    assert.equal(Math.sign(Math.sin(cone.rotation.y)),inward,'speaker faces cabin');
  }
  assert.equal(car.userData.controls.steeringWheel.position.z,.65);
  assert.equal(car.userData.controls.gearLever.position.z,.58);
  assert.equal(car.userData.seatCushions.length,4);
  const actual=buildVehicle('family-sedan');let meshes=0,tris=0,lights=0;
  actual.traverse(o=>{if(o.isLight)lights++;if(o.isMesh){meshes++;tris+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3}});
  assert.ok(meshes<=194&&tris<=71662);assert.equal(lights,2);
});


test('Horizon window seals move with all four doors, not as a fixed rail across the cabin',()=>{
  const car=makeSedan(vehicleConfig('family-sedan'),{batchHorizon:false});
  const body=car.userData.motionRig.body;
  assert.ok(!body.children.some(m=>m.isMesh&&m.geometry.parameters?.depth===2.27),'no fixed long beltline rail');
  for(const [id,d] of Object.entries(car.userData.doors)){
    const seal=d.group.getObjectByName('horizon-door-seal-'+id);
    assert.ok(seal&&seal.parent===d.group);
    car.updateMatrixWorld(true);
    const closed=new Box3().setFromObject(seal).getCenter(new Vector3());
    d.group.rotation.y=d.sign*d.openAngle;car.updateMatrixWorld(true);
    const open=new Box3().setFromObject(seal).getCenter(new Vector3());
    assert.ok(Math.abs(open.x-closed.x)>.14,id+' seal swings with actual leaf');
    d.group.rotation.y=0;
  }
  const nose=car.getObjectByName('horizon-rounded-front-quarters');
  car.updateMatrixWorld(true);
  const box=new Box3().setFromObject(nose);
  assert.ok(box.min.z<.92&&box.max.z<2.4&&box.max.y>.88,'front jamb filled within existing body');
});
