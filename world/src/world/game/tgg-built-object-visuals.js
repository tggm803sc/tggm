/** Scene-local mechanical/display layers for purchased props. A binding is
 * prepared once when the prop enters Live Mode; the per-frame loop only
 * writes existing Three objects and uniforms. No added lights or textures.
 */
const entries=new WeakMap();
const TAU=Math.PI*2;
const PREVIEW_TIME=18;
const activeDisplay=(id,def)=>id==='flat-screen-tv'||def?.use==='watch';
const audio=(id,def)=>def?.use==='listen'||['tgg-build-speakers','tgg-build-turntable',
 'studio-monitor-stand','tgg-build-dj-deck'].includes(id);
const glowWave=def=>/neon|linear-wash/.test(def?.shape||'');

/** Independent of renderer time, the TGG test-pattern stands still when low
 * motion is enabled. UV animation adds no draw calls, media, audio, or light. */
function televisionPattern(material){
 const power={value:0},clock={value:0};
 const original=material.onBeforeCompile,priorKey=material.customProgramCacheKey();
 material.customProgramCacheKey=()=>priorKey+':tgg-built-tv-v1';
 material.onBeforeCompile=function(shader,renderer){
  original?.call(this,shader,renderer);
  shader.uniforms.tggTvPower=power;
  shader.uniforms.tggTvClock=clock;
  shader.vertexShader=shader.vertexShader.replace('#include <common>',
    '#include <common>\nvarying vec2 tggTvUV;').replace('#include <uv_vertex>',
    '#include <uv_vertex>\ntggTvUV=uv;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
   varying vec2 tggTvUV;
   uniform float tggTvPower;
   uniform float tggTvClock;`).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    vec2 tvp=tggTvUV;
    float drift=tvp.x+tggTvClock*.13;
    vec3 bars=.24+.19*cos(6.283*drift+vec3(.3,1.9,4.1));
    float landscape=smoothstep(.43,.65,tvp.y+.09*sin(15.*tvp.x+tggTvClock*.45));
    vec3 picture=mix(bars,vec3(.05,.22,.27)+bars*.28,landscape);
    picture+=vec3(.11,.07,.04)*(smoothstep(.14,.16,tvp.y)-smoothstep(.18,.20,tvp.y));
    totalEmissiveRadiance=mix(totalEmissiveRadiance,picture,tggTvPower*.81);
   `);
 };
 material.needsUpdate=true;
 return {power,clock};
}

export function bindBuiltObjectVisual(model,def){
 if(!model||!def)return null;
 if(entries.has(model))return entries.get(model);
 const outputs=[],patterns=[],rotors=[],cones=[],seen=new Set();
 const fiber=def.id==='tgg-build-spectrum-fiber-router';
 const screen=activeDisplay(def.id,def),neon=glowWave(def),speaker=audio(def.id,def)||def.shape==='tgg-ported-sub';
 model.traverse(mesh=>{
  if(mesh.name==='build-power-rotor'&&mesh.isGroup)rotors.push(mesh);
  if(mesh.name==='build-speaker-cone'&&mesh.isMesh)cones.push({mesh,z:mesh.position.z});
  if(!mesh.isMesh||(mesh.name!=='build-power-display'&&mesh.name!=='build-power-indicator'&&!mesh.userData.nightEmitter))return;
  for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
   if(!material?.emissive?.isColor||seen.has(material))continue;
   seen.add(material);
   const idle=def.use==='lights'||def.id==='warm-floor-lamp'||def.id==='tgg-build-fan'||def.id==='tgg-build-neon'?0:Math.min(material.emissiveIntensity,.18);
   outputs.push({material,idle});
   material.emissiveIntensity=idle;
   if(screen&&mesh.name==='build-power-display')patterns.push(televisionPattern(material));
  }
 });
 if(!outputs.length&&!rotors.length&&!cones.length){entries.set(model,null);return null;}
 const entry={model,outputs,patterns,rotors,cones,speaker,neon,fiber,on:false,level:0,clock:0,seconds:0,remaining:0};
 entries.set(model,entry);
 return entry;
}

export function activateBuiltObjectVisual(model,preview=false,power,immediate=false){
 const entry=entries.get(model);
 if(!entry)return false;
 entry.on=typeof power==='boolean'?power:preview||!entry.on;
 entry.remaining=preview?PREVIEW_TIME:0;
 if(immediate){
  entry.level=entry.on?1:0;
  for(const channel of entry.outputs)channel.material.emissiveIntensity=channel.idle+1.60*entry.level;
  for(const pattern of entry.patterns)pattern.power.value=entry.level;
 }
 return true;
}

/** Boolean lowMotion gives a steady appearance (rotors and cones stopped)
 * on Mobile Low or when Reduced Motion is active. */
export function stepBuiltObjectVisuals(scene,dt,lowMotion=false){
 const layouts=scene?.playerFurnitureVisualLayouts;
 if(!layouts?.length||!Number.isFinite(dt)||dt<=0)return;
 const delta=Math.min(dt,.10),ease=1-Math.exp(-delta*8);
 for(let k=0;k<layouts.length;k++){
 const layout=layouts[k],a=layout.visuals;
 if(!a.length||!layout.group.visible||layout.group.parent!==scene.root)continue;
 for(let i=0;i<a.length;i++){
  const e=a[i];
  if(e.model.parent!==layout.group||!e.model.visible)continue;
  if(!e.on&&e.level===0)continue;
  if(e.remaining>0){
   e.remaining=Math.max(0,e.remaining-delta);
   if(!e.remaining)e.on=false;
  }
  const target=e.on?1:0;
  const next=e.level+(target-e.level)*ease;
  e.level=Math.abs(next-target)<.003?target:next;
  if(!lowMotion)e.clock=(e.clock+delta)%TAU;
  const beat=lowMotion||!e.speaker?0:.5+.30*Math.sin(e.clock*4)+.20*Math.sin(e.clock*7);
  const wave=lowMotion||!e.neon?0:Math.sin(e.clock*2);
  const brightness=(1.60+wave*.14+beat*.25)*e.level;
  for(let j=0;j<e.outputs.length;j++){
   const channel=e.outputs[j];
   const pulse=e.fiber&&!lowMotion ? .64+.36*Math.sin(e.clock*4-j*1.05) : 1;
   channel.material.emissiveIntensity=channel.idle+brightness*pulse;
  }
  for(let j=0;j<e.patterns.length;j++){
   const p=e.patterns[j];p.power.value=e.level;p.clock.value=lowMotion?0:e.seconds;
  }
  if(!lowMotion&&e.patterns.length)e.seconds=(e.seconds+delta)%(TAU*100);
  for(let j=0;j<e.rotors.length;j++){
   const r=e.rotors[j];
   if(!lowMotion)r.rotation.y=(r.rotation.y+delta*(2.8*e.level))%TAU;
  }
  for(let j=0;j<e.cones.length;j++){
   const cone=e.cones[j],amplitude=beat*e.level;
   cone.mesh.position.z=cone.z+.0048*amplitude;
  }
 }
}
}
