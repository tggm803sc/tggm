import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const relevant=(scene)=>Object.fromEntries(['spawn','bounds','colliders','grounds','doorExit','homeAnchors','npcs'].map(key=>[key,scene[key]]));
const state=async (dir,profile)=>{
  const base=pathToFileURL(resolve(dir)+'/');
  const {buildFamilyHome}=await import(new URL('src/world/game/family-home.js',base));
  const scene=buildFamilyHome({settings:{id:profile,mobile:profile==='mobile-low',dynamicLights:profile==='mobile-low'?0:5}});
  const props=scene.root.getObjectByName('digital-mindset-bedroom-desk-props');
  let count=0, draws=0, triangles=0;
  props.traverse(node=>{
    if(!node.isMesh)return;
    count++;
    draws+=Array.isArray(node.material)?node.geometry.groups.length:1;
    triangles+=node.geometry.index.count/3;
  });
  return {props:{count,draws,triangles},room:scene.batching.after,state:relevant(scene),doors:scene.doors.map(door=>({
    id:door.id,hingeX:door.hingeX,hingeZ:door.hingeZ,width:door.width,open:door.open,kind:door.kind
  }))};
};
for(const profile of ['pc-high','mobile-low']){
  const older=await state(process.argv[2],profile),newer=await state(process.argv[3],profile);
  assert.deepEqual(older.state,newer.state);
  assert.deepEqual(older.doors,newer.doors);
  assert.equal(older.props.count,7);
  assert.equal(newer.props.count,2);
  assert.equal(older.props.draws,7);
  assert.equal(newer.props.draws,4);
  assert.equal(older.props.triangles,newer.props.triangles);
  assert.equal(older.room-newer.room,5);
  if(profile==='mobile-low')assert.ok(newer.room<185,`Mobile Low room has ${newer.room}; the strict limit is <185`);
  console.log('BEDROOM PARITY '+JSON.stringify({profile,room:[older.room,newer.room],props:[older.props,newer.props],collisionAndInteractionsUnchanged:true}));
}
