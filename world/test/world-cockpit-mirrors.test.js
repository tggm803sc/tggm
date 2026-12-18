import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCockpitMirrors } from '../src/world/game/cockpit-mirrors.js';
import { cockpitRadioReadout, cockpitTach } from '../src/world/game/cockpit-readout.js';
import { buildVehicle } from '../src/world/game/vehicle-factory.js';
import { VEHICLE_IDS } from '../src/world/game/vehicle-config.js';
import { installController, PAD } from '../src/world/game/controller.js';
import { installDom } from './fixtures/headless-dom.js';

const dom=installDom();after(()=>dom.restore());
const findMirrors=(vehicle)=>{
 const result=new Map();
 vehicle.traverse(mesh=>{if(mesh.userData.cockpitMirror)result.set(mesh.userData.cockpitMirror,mesh);});
 return result;
};

test('factory places three separate physical faces on each enclosed cockpit',()=>{
 for(const id of VEHICLE_IDS){
  const car=buildVehicle(id);
  const mirrors=findMirrors(car);
  if(id==='motorcycle'){assert.equal(mirrors.size,0);continue;}
  assert.deepEqual([...mirrors.keys()].sort(),['left','rear','right'],id);
  const positions=[...mirrors.values()].map(face=>face.getWorldPosition(new THREE.Vector3()));
  assert.equal(new Set(positions.map(p=>p.x.toFixed(2))).size,3,id);
  assert.ok(positions.every(p=>p.y>.6&&p.y<2.45),id);
 }
});

test('desktop refreshes independent world views, mobile renders only a low-rate rear view',()=>{
 const vehicle=buildVehicle('family-sedan'),scene=new THREE.Scene();
 vehicle.position.set(6,0,7);vehicle.rotation.y=.6;scene.add(vehicle);
 const mirrors=findMirrors(vehicle),originals=new Map([...mirrors].map(([k,m])=>[k,m.material]));
 const oldTarget={},calls=[];
 const renderer={target:oldTarget,autoClear:false,shadowMap:{autoUpdate:true,needsUpdate:true},
  getRenderTarget(){return this.target;},
  setRenderTarget(target){this.target=target;},
  render(world,camera){
   assert.equal(world,scene);
   assert.equal(vehicle.visible,false,'no feedback from rendering a mirror into itself');
   assert.equal(this.shadowMap.autoUpdate,false);
   calls.push({target:this.target,p:camera.position.clone(),far:camera.far});
  },
 };
 const system=createCockpitMirrors(renderer,scene);
 assert.equal(system.update({vehicle,active:false,delta:1}),false);
 assert.deepEqual(system.snapshot().targets,[]);
 for(let i=0;i<6;i++)system.update({vehicle,active:true,delta:.02,settings:{detail:'high'}});
 assert.deepEqual(system.snapshot().targets,['rear','left','right']);
 assert.ok(calls.every(row=>row.target.width===256&&row.far===110));
 assert.equal(new Set(calls.map(row=>row.p.x)).size,3);
 for(const [side,mesh] of mirrors){
  assert.notEqual(mesh.material,originals.get(side));
  assert.equal(mesh.material.map.repeat.x,-1);
 }
 assert.equal(renderer.target,oldTarget);
 assert.equal(vehicle.visible,true);
 assert.deepEqual(renderer.shadowMap,{autoUpdate:true,needsUpdate:true});
 assert.equal(renderer.autoClear,false);
 const firstTargets=[...new Set(calls.map(row=>row.target))];
 let disposed=0;firstTargets.forEach(t=>t.addEventListener('dispose',()=>disposed++));
 const before=calls.length;
 for(let i=0;i<8;i++)system.update({vehicle,active:true,delta:.04,settings:{mobile:true}});
 assert.equal(disposed,3);
 assert.equal(calls.length-before,1);
 assert.deepEqual(system.snapshot().targets,['rear']);
 assert.equal(mirrors.get('left').material,originals.get('left'));
 assert.equal(mirrors.get('right').material,originals.get('right'));
 assert.equal(calls.at(-1).target.width,128);
 system.update({vehicle,active:false,delta:.03});
 assert.deepEqual(system.snapshot().targets,[]);
 assert.equal(mirrors.get('rear').material,originals.get('rear'));
});

test('portrait rear inset reuses the one rear target and restores the main viewport and scissor',()=>{
 const vehicle=buildVehicle('family-sedan'),scene=new THREE.Scene();
 const view=new THREE.Vector4(0,0,390,844),clip=new THREE.Vector4(2,3,390,844);
 let draws=0,scissor=true,lost=false;
 const renderer={target:null,autoClear:true,getRenderTarget(){return this.target;},
  setRenderTarget(target){this.target=target;},
  getContext:()=>({isContextLost:()=>lost}),
  getSize(target){return target.set(390,844);},
  getViewport(target){return target.copy(view);},
  setViewport(...args){args.length===1?view.copy(args[0]):view.set(...args);},
  getScissor(target){return target.copy(clip);},
  setScissor(rect){clip.copy(rect);},
  getScissorTest:()=>scissor,setScissorTest(value){scissor=value;},
  render(world){
   if(world===scene)return;
   draws++;
   assert.equal(this.target,null,'composite draws to the main screen, not another render target');
   assert.ok(view.z<130&&view.w<45);
   assert.equal(scissor,false);
  },
 };
 const mirror=createCockpitMirrors(renderer,scene);
 for(let n=0;n<3;n++)mirror.update({vehicle,active:true,settings:{mobile:true},delta:.1});
 assert.equal(mirror.drawPortraitInset(false),false);
 assert.equal(mirror.drawPortraitInset(true),true);
 assert.equal(draws,1);
 assert.deepEqual(view.toArray(),[0,0,390,844]);
 assert.deepEqual(clip.toArray(),[2,3,390,844]);
 assert.ok(scissor&&renderer.autoClear);
 assert.deepEqual(mirror.snapshot().targets,['rear']);
 assert.equal(mirror.snapshot().insetDraws,1);
 lost=true;
 assert.equal(mirror.update({vehicle,active:true,delta:.1}),false);
 assert.equal(mirror.drawPortraitInset(true),false);
 assert.deepEqual(mirror.snapshot().targets,[]);
});

test('an offscreen draw failure restores state and vehicle glass without throwing in the frame loop',()=>{
 const vehicle=buildVehicle('cargo-van'),scene=new THREE.Scene(),prevTarget={};
 const rear=findMirrors(vehicle).get('rear'),glass=rear.material;
 const renderer={target:prevTarget,autoClear:false,getRenderTarget(){return this.target;},
  setRenderTarget(t){this.target=t;},render(){throw new Error('draw failed');}};
 const mirrors=createCockpitMirrors(renderer,scene);
 assert.equal(mirrors.update({vehicle,active:true,delta:.05}),false);
 assert.equal(mirrors.snapshot().faulted,true);
 assert.equal(rear.material,glass);
 assert.equal(renderer.target,prevTarget);
 assert.equal(vehicle.visible,true);
});

test('head unit reflects actual station, private catalog playlist and ignition telemetry',()=>{
 const tuned={station:{label:'98.7 Charlotte Heat'},title:'Exit Sign Anthem',audible:true,listening:true};
 const live=cockpitRadioReadout(tuned);
 assert.deepEqual(live,{station:'98.7 Charlotte Heat',title:'Exit Sign Anthem',status:'LIVE'});
 assert.equal(cockpitRadioReadout({...tuned,muted:true}).status,'MUTED');
 const local=cockpitRadioReadout({...tuned,catalogActive:true},{source:'car',state:'playing',title:'Local original'});
 assert.equal(local.title,'Local original');
 assert.equal(local.status,'LOCAL');
 assert.notEqual(cockpitRadioReadout(tuned,{source:'car',state:'playing',title:'Local original'}).title,'Local original');
 assert.equal(cockpitTach(9,'off',5600),0);
 assert.ok(cockpitTach(10,'running')>cockpitTach(0,'running'));
 for(const id of ['family-sedan','performance-sedan','cargo-van','sports-coupe','pickup']){
  const vehicle=buildVehicle(id),dash=vehicle.userData.instruments;
  const display=dash.centre??dash.reverseScreen;
  const text=[];
  display.ctx.fillText=value=>text.push(value);
  vehicle.userData.updateInstruments(vehicle,{speed:5,direction:'D',engine:'running',radio:live,rpm:2500});
  assert.equal(dash.rpm,2500,id);
  assert.ok(text.includes(live.station)&&text.includes(live.title),id+': live station and track at the physical screen');
 }
});

test('Xbox Y uses a single edge to route cockpit toggle, leaving menu/foot photo path intact',()=>{
 const buttons=Array.from({length:16},()=>({pressed:false}));
 let frame,now=0,menu=false,driver=true,changed=0,photos=0;
 const win={navigator:{getGamepads:()=>[{connected:true,buttons,axes:[]}]},
  requestAnimationFrame(fn){frame=fn;return 1;},cancelAnimationFrame(){}};
 const doc={querySelector:()=>menu?{}:null};
 const controller=installController({win,doc,onPhoto:()=>photos++,onDriveCamera:()=>{
  if(!driver)return false;changed++;return true;
 }});
 const fire=(pressed)=>{buttons[PAD.Y].pressed=pressed;frame(now+=80);};
 fire(true);fire(true);assert.equal(changed,1);assert.equal(photos,0);
 fire(false);menu=true;fire(true);assert.equal(changed,1);assert.equal(photos,1);
 fire(false);menu=false;driver=false;fire(true);assert.equal(changed,1);assert.equal(photos,2);
 controller.destroy();
});
