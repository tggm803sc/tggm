import assert from 'node:assert/strict';
import test from 'node:test';
import {BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3} from 'three';
import {createLiveKitchenProps} from '../src/world/game/live-kitchen-props.js';
import {buildFamilyHome} from '../src/world/game/family-home.js';
import {createAudio} from '../src/world/game/audio.js';

const phases=[
  'fridge-open','fridge-reach','fridge-close','to-counter','prep','to-stove',
  'cook','plate','to-table','sit','eat','to-sink','clean',
];
function scene() {
  const root=new Group();
  root.position.set(0,2,17);
  const baseline=new Mesh(new BoxGeometry(.7,1.9,.7),new MeshStandardMaterial());
  baseline.position.set(8.5,.95,2);
  root.add(baseline);
  const door=new Mesh(new BoxGeometry(.035,1.26,.68),new MeshStandardMaterial());
  door.name='fridge-door';
  door.position.set(8.135,.65,2);root.add(door);
  return {root,baseline,door};
}

test('hinge, stocks, boarded prep, hot pan, plated carry and washing are actual 3D props',()=>{
  const {root,door,baseline}=scene(),cues=[];
  const kitchen=createLiveKitchenProps({root,audio:{cue(kind){cues.push(kind);}}});
  assert.equal(root.getObjectByName('tgg-live-kitchen-performance'),undefined);
  const before=root.children.length;
  const frame=(phase,progress=.60,elapsed=1)=>kitchen.update({phase,progress,elapsed,recipe:'steak'},
    {hand:new Vector3(5.5,3.2,20)});
  assert.equal(frame('fridge-open').fridgeStocked,true);
  assert.equal(door.visible,false);
  assert.equal(baseline.visible,false);
  assert.ok(root.getObjectByName('tgg-live-fridge-door').rotation.y>.60);
  assert.ok(root.getObjectByName('fridge-shelf').isMesh);
  assert.ok(root.getObjectByName('milk-carton').isMesh);
  assert.ok(root.getObjectByName('butcher-paper-package').isMesh);
  const fr=frame('fridge-reach');
  assert.equal(fr.carrying,'ingredients');
  assert.equal(root.getObjectByName('kitchen-fridge-eggs').visible,false);
  assert.ok(root.getObjectByName('tgg-kitchen-carried-ingredients').getWorldPosition(new Vector3()).distanceTo(new Vector3(5.5,3.221,20))<1e-9);
  assert.ok(frame('fridge-close',.90).fridgeOpen<.06);
  frame('to-counter');
  assert.ok(door.visible&&baseline.visible);
  assert.ok(frame('prep',.20).cabinetOpen>.75);
  frame('prep',.60,4);
  assert.ok(root.getObjectByName('wooden-cutting-board').isMesh);
  assert.ok(root.getObjectByName('knife-blade').isMesh);
  assert.equal(frame('to-stove').carrying,'skillet');
  const hot=frame('cook',.62,6.2);
  assert.equal(hot.burner,true);
  assert.equal(hot.steam,8);
  assert.ok(root.getObjectByName('grilled-steak').isMesh);
  assert.ok(root.getObjectByName('tgg-kitchen-steam').isInstancedMesh);
  assert.equal(frame('plate').plate,true);
  assert.ok(root.getObjectByName('table-knife-blade').isMesh);
  assert.equal(frame('to-table').carrying,'plate');
  assert.equal(frame('eat').plate,false,'the existing seated-meal rig renders the plate while eating');
  assert.equal(frame('to-sink').carrying,'plate');
  assert.equal(frame('clean',.52,20).suds,6);
  assert.ok(root.getObjectByName('dirty-plate-crumbs').visible);
  assert.ok(cues.includes('kitchen-sizzle')&&cues.includes('kitchen-rinse'));
  frame('done');
  assert.equal(root.children.length,before);
  assert.equal(kitchen.snapshot(),null);
  assert.ok(door.visible&&baseline.visible);
});

test('Mobile Low caps steam and geometry, adds no point light, and fast mode is render-free',()=>{
  const {root,door}=scene(),cues=[];
  const kitchen=createLiveKitchenProps({root,mobile:true,audio:{cue(kind){cues.push(kind);}}});
  assert.equal(kitchen.update({phase:'cook',fast:true}),null);
  assert.deepEqual(cues,[]);
  let highest=0;
  for(const [i,phase] of phases.entries()){
    const r=kitchen.update({phase,progress:.61,elapsed:i+1,recipe:'pasta'});
    highest=Math.max(highest,r.leafDraws);
    if(phase==='cook')assert.equal(r.steam,3);
    if(phase==='clean')assert.equal(r.suds,3);
  }
  assert.ok(highest<=47,'maximum extra visible meshes: '+highest);
  assert.equal(root.getObjectByName('warm-fridge-practical'),undefined);
  kitchen.update({phase:'fridge-open',progress:.5});
  assert.equal(door.visible,false);
  kitchen.dispose();
  assert.ok(door.visible);
  assert.equal(root.getObjectByName('tgg-live-kitchen-performance'),undefined);
});

test('sizzle, chop and rinse route actual samples through the game mixer and honor mute',()=>{
  const tracks=[],filters=[];
  const node=()=>({connect(other){return other;},gain:{value:0},pan:{value:0}});
  const audio=createAudio({enabled:true,createContext:()=>({
    sampleRate:8000,state:'running',currentTime:0,destination:node(),createGain:node,
    createStereoPanner:node,
    createBuffer(channels,length){
      assert.equal(channels,1);const samples=new Float32Array(length);
      return {getChannelData(){return samples;}};
    },
    createBufferSource(){return {...node(),start(){tracks.push(this.buffer.getChannelData(0));}};},
    createBiquadFilter(){const filter={...node(),frequency:{},Q:{}};filters.push(filter);return filter;},
  })});
  for(const cue of ['kitchen-sizzle','kitchen-chop','kitchen-rinse'])audio.cue(cue);
  assert.deepEqual(filters.map(f=>[f.type,f.frequency.value]),[['bandpass',3350],['bandpass',810],['bandpass',1740]]);
  assert.deepEqual(tracks.map(t=>t.length),[2560,680,2720]);
  assert.ok(tracks.every(data=>data.some(n=>Math.abs(n)>.1)));
  audio.setMuted(true);
  audio.cue('kitchen-sizzle');
  assert.equal(tracks.length,3);
});


test("Chester's real batched fridge is removed from the open doorway, then restored",()=>{
  const {root,batching,colliders}=buildFamilyHome({settings:{dynamicLights:0,mobile:true,detail:'low'},includeThresholdView:false});
  assert.ok(batching.after<=185, 'static mesh budget: '+batching.after);
  const stock=root.getObjectByName('tgg-kitchen-closed-fridge');
  const cabinet=root.getObjectByName('tgg-kitchen-closed-cabinet');
  assert.ok(stock?.isMesh&&cabinet?.isMesh);
  assert.deepEqual(colliders.find(x=>x.tag==='fridge'),{minX:8.15,maxX:8.85,minZ:1.65,maxZ:2.35,tag:'fridge'});
  const kitchen=createLiveKitchenProps({root,mobile:true});
  kitchen.update({phase:'fridge-reach',progress:.3});
  assert.equal(stock.visible,false);
  assert.ok(root.getObjectByName('fridge-shelf').isMesh);
  kitchen.update({phase:'prep',progress:.18});
  assert.equal(stock.visible,true);
  assert.equal(cabinet.visible,false);
  kitchen.stop();
  assert.equal(cabinet.visible,true);
});
