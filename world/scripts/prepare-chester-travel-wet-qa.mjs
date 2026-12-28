import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const [file]=process.argv.slice(2);
const original=await readFile(file,'utf8');
const blob=s=>createHash('sha1').update('blob '+Buffer.byteLength(s)+'\0').update(s).digest('hex');
assert.equal(blob(original),'725e6e2db87a6787afd3e28352d9395fa65446ca');
const needle='    debugRenderAudit(options = {}) {';
assert.equal(original.split(needle).length,2);
// Temporary observer, never committed in session.js. Read-only and only in QA build.
const hook=`
    debugChesterWetSurfaceQA() {
      if(import.meta.env?.VITE_TGG_FAMILY_HOUSE_QA!=='1')throw Error('QA only');
      if(currentSceneId!=='scene-neighborhood')throw Error('Chester fixture only');
      const road=sceneInfo?.root?.getObjectByName('chester-pavement-main');
      if(!road?.isMesh||!road.material?.userData?.tggTravelRoad)throw Error('authored Main Street road unavailable');
      const m=road.material,shape=t=>t?{width:t.image?.width??0,height:t.image?.height??0,space:t.colorSpace}:null;
      const project=([x,y,z])=>{const v=new THREE.Vector3(x,y,z).project(engine.camera);return {x:(v.x+1)/2,y:(1-v.y)/2,z:v.z};};
      const projections={road:[[20,.06,10.5],[20,.06,13.5],[23,.06,10.5]].map(project),control:[[20,.12,18.42],[20,.12,5.58],[23,.12,18.42]].map(project),mark:[[20,.077,12.145],[20,.077,11.855],[23,.077,12.145]].map(project)};
      return {projections,material:{travel:m.userData.tggTravelRoad===true,chester:m.userData.tggChesterRoad===true,
        color:m.color.toArray(),roughness:m.roughness,metalness:m.metalness,envMapIntensity:m.envMapIntensity,
        dry:m.userData.__dry?.color?.toArray()??null,maps:['map','normalMap','roughnessMap'].map(k=>shape(m[k]))},
        counters:{serial:engine.renderer.info.render.frame,calls:engine.renderer.info.render.calls,triangles:engine.renderer.info.render.triangles,textures:engine.renderer.info.memory.textures},
        weather:{id:weather.id,rain:weather.rain,wetness:weather.wetness},hour:cityHour,
        light:{phase:engine.timeOfDay,sky:engine.scene.background?.getHexString?.()},frame:this.debugRenderAudit({frameEvidence:true})};
    },
`;
await writeFile(file,original.replace(needle,hook+needle));
console.log('temporary observer '+blob(original.replace(needle,hook+needle)));