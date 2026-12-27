import * as THREE from 'three';
import { createAuthoredFigure, loadAuthoredCharacter } from './characters.js';
import {createNyceNearVisual,NYCE_VISUAL_ID} from './chester-nyce-visual.js';
export {NYCE_VISUAL_ID};

// The reusable Quaternius outfit and clips are licensed fictional game assets.
// Clone only the accent material per NPC; do not modify the shared GLB cache.
export function createPilotCastVisual({npc,fallback,disposeFallback,reservation}) {
  if(npc.id===NYCE_VISUAL_ID&&reservation)return createNyceNearVisual({npc,fallback,disposeFallback,reservation});
  const root=new THREE.Group();
  root.name='tgg-cast-'+npc.id;
  root.add(fallback);
  let figure=null,disposed=false,currentRole='';
  let hasFallback=true;
  const accents=new Map();
  function dropFallback(){
    if(!hasFallback)return;
    hasFallback=false;
    fallback.removeFromParent();disposeFallback(fallback);
  }
  loadAuthoredCharacter(npc.appearance.bodyPreset).then(resource=>{
    if(disposed)return;
    // Do not play a locomotion clip in place at a safe fixed encounter anchor.
    const role=npc.idle.role==='walk'?'idle':npc.idle.role;
    figure=createAuthoredFigure({resource,proxySeed:(npc.actorId||npc.id).length+107,role});
    currentRole=role;
    figure.model.traverse(mesh=>{
      if(!mesh.isSkinnedMesh||!/(_Body|_Torso)$/.test(mesh.parent?.name||''))return;
      if(!/Purple|LightBlue|Black|DarkBlue|Green/.test(mesh.material?.name||''))return;
      const source=mesh.material;
      if(!accents.has(source)){
        const tint=source.clone();
        tint.color.set(npc.appearance.accent);
        accents.set(source,tint);
      }
      mesh.material=accents.get(source);
    });
    root.add(figure.lod);
    dropFallback();
  }).catch(()=>{}); // The immediate procedural 3D fallback remains usable.
  return {
    root,fallback,
    get authored(){return Boolean(figure);},
    update(delta,talking){
      if(!figure)return false;
      const next=talking?'talk':npc.idle.role==='walk'?'idle':npc.idle.role;
      if(next!==currentRole){figure.setRole(next);currentRole=next;}
      figure.mixer.update(delta);
      return true;
    },
    dispose(){
      disposed=true;
      figure?.dispose();
      for(const tint of accents.values())tint.dispose();
      dropFallback();
      root.removeFromParent();
    },
  };
}
