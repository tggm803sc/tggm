import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { Raycaster, Vector3 } from 'three';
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
