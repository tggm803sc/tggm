const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export function locateLivingCue(cue,position,heading=0) {
  if(!position || !cue)return null;
  const dx=cue.x-position.x,dz=cue.z-position.z;
  const distance=Math.hypot(dx,dz);
  if(distance>cue.range)return null;
  const ratio=1-distance/cue.range;
  return { kind:cue.kind,
    pan:clamp((dx*Math.cos(heading)-dz*Math.sin(heading))/Math.max(4,distance),-.85,.85),
    gain:cue.gain*ratio*ratio, muffled:cue.muffled===true
  };
}
const cue=(kind,x,z,range,gain,muffled=false)=>({kind,x,z,range,gain,muffled});
export function livingCues({sceneId,scene,position,hour=12}={}) {
  if(!position)return [];
  const {x,z}=position;
  const night=hour>=19||hour<6.5;
  switch(sceneId) {
    case 'scene-family-home': {
      const off=scene?.streetFrame?0:(scene?.street?.freeRoamSpawn?.z ?? 0)-(scene?.home?.freeRoamSpawn?.z ?? 0);
      return [cue(night?'living-crickets':'birds',-9,4,52,.22,true),cue('living-city',x+12,18+off,70,.18,true)];
    }
    case 'scene-neighborhood': {
      const court=scene?.streetballVenues?.[0];
      const cues=[cue(night?'living-crickets':'birds',x-8,z+3,40,.68),cue('living-city',x+10,12,75,.49)];
      if(court)cues.push(cue('living-bounce',court.x,court.z,33,.82));
      if(x>930)cues.push(cue('living-highway',x+22,z+6,115,.50));
      return cues;
    }
    case 'scene-corridor':
      return [cue('living-highway',x<16?6.6:24.5,z+21,115,.88),cue(night?'living-crickets':'birds',x-24,z-5,60,.46)];
    case 'scene-district':
      return [cue('living-city',x+12,z+6,78,.72),cue(night?'living-crickets':'birds',x-17,z-8,62,.30)];
    case 'scene-apartments':
      return [cue('living-city',x+11,z+3,70,.21,true),cue(night?'living-crickets':'birds',x+11,z-7,50,.24,true)];
    default:
      return scene?.exteriorView ? [cue('living-city',6.5,13,65,.31,true)] : [];
  }
}
const repeat = {'living-bounce':1.30,'living-highway':4.3,'living-city':5.45,'living-crickets':4.9,birds:8};
export function createLivingAmbience(audio) {
  let elapsed=0,nextScan=0;
  const next=new Map();
  return {update(delta,context={}) {
    if(!Number.isFinite(delta)||delta<=0)return;
    elapsed+=Math.min(.25,delta);
    if(elapsed<nextScan)return;
    nextScan=elapsed+.20;
    for(const source of livingCues(context)){
      const cue=locateLivingCue(source,context.position,context.heading);
      if(!cue || cue.gain<.035 || elapsed<(next.get(source.kind)||0))continue;
      // Jitter attacks so neighborhood and traffic beds don't pulse in sync.
      const period=repeat[cue.kind]||5;
      next.set(cue.kind,elapsed+period*(.91+.16*Math.cos(elapsed*.4+source.range)));
      audio?.cue?.(cue.kind,{gain:cue.gain,pan:cue.pan,muffled:cue.muffled});
    }
  }};
}
