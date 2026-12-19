import { setStudioFace } from '../game/character-2026.js';
import { animateAvatar } from '../game/meshes.js';
import { courtJointPose } from '../game/streetball-court-life.js';

export const HUMAN_MOTIONS=Object.freeze([
  Object.freeze({id:'rap',label:'Rap stage gestures',credit:'TGG World performance pose'}),
  Object.freeze({id:'dj',label:'DJ booth gestures',credit:'Original TGG preview loop'}),
  Object.freeze({id:'basketball',label:'Basketball dribble & gather',credit:'TGG Chester Court joint poses'}),
  Object.freeze({id:'sparring',label:'Sparring guard & mitts',credit:'Original TGG preview loop'}),
]);
const TAU=Math.PI*2;
const finite=(x,def=0)=>Number.isFinite(x)?x:def;
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,finite(x)));

/** Pure, bounded original in-game motion cues. No video or motion capture. */
export function humanPoseSample(mode,time=0) {
  const t=Math.max(0,finite(time));
  if(mode==='dj'){
    const a=.5+.5*Math.sin(t*TAU*.82), b=.5+.5*Math.sin(t*TAU*1.07);
    return {shoulders:[-.67-.33*a,-.56-.47*b],elbows:[.78+.16*a,.65+.29*b],
      spread:[-.18,.28],hinge:.10,lift:.012*a,head:.038*Math.sin(t*TAU*.82)};
  }
  if(mode==='basketball'){
    const cycle=t%3.3;
    const charge=cycle<2.1?0:Math.max(0,Math.min(1,(cycle-2.1)/.56))*(cycle<2.73?1:0);
    const release=cycle>=2.73?(cycle-2.73)/.57:0;
    const cue=courtJointPose({phase:t*TAU*1.42,pace:.4,owner:true,charge,release,
      crossover:(.5+.5*Math.sin(t*2.8))**4*.6});
    return {...cue,shoulders:cue.shoulders.map(value=>value-cue.aim*1.13),
      elbows:cue.elbows.map(value=>-value),spread:[-.21,.23],head:.04};
  }
  if(mode==='sparring'){
    const p=t%2.2;
    const jab=p<.70?Math.sin((p/.70)*Math.PI)**3:0, guard=p>1.1?.5+.5*Math.sin((p-1.1)*2.5):0;
    return {shoulders:[-.58-.52*jab,-.57-.13*guard],elbows:[.81-.26*jab,.83+.16*guard],
      spread:[-.26,.20],hinge:.08+.09*jab, hip:[-.12,-.16],knee:[.32+.09*guard,.30],head:-.04-guard*.025};
  }
  return null;
}

/** Host calls after its regular rig update and only for its temporary procedural avatar. */
export function applyHumanPerformanceFrame(character,{
  pose=null,mouth=null,time=0,delta=0,reducedMotion=false,expression='neutral',
}={}) {
  const rig=character?.userData?.rig;
  if(!rig?.studio)return false; // Real licensed heads without targets stay unchanged.
  const t=reducedMotion?0:Math.max(0,finite(time));
  if(pose==='rap'){
    animateAvatar(character,{time:t,delta:reducedMotion?0:delta,performing:true});
  }else{
    const value=humanPoseSample(pose,t);
    if(value){
      for(let i=0;i<2;i++){
        if(rig.arms?.[i])rig.arms[i].rotation.set(value.shoulders[i],0,value.spread[i]);
        if(rig.elbows?.[i])rig.elbows[i].rotation.x=value.elbows[i];
        if(rig.legs?.[i]&&value.hip)rig.legs[i].rotation.x=value.hip[i];
        if(rig.knees?.[i]&&value.knee)rig.knees[i].rotation.x=value.knee[i];
      }
      rig.root.rotation.x=value.hinge;
      rig.root.position.y=value.lift||0;
      rig.headGroup.rotation.x=value.head;
    }
  }
  if(mouth&&rig.studio.face&&(mouth.level>0||mouth.open>0||mouth.round>0||mouth.spread>0)){
    const pulse=t%4.2;
    const blink=pulse>3.88&&pulse<4.12?Math.sin((pulse-3.88)/.24*Math.PI):0;
    const gap=clamp(mouth.open,0,.55);
    // Current procedural face has a jaw and lip pivots, not branded visemes.
    setStudioFace(character,{expression,blink,jawOpen:gap,
      smile:clamp(mouth.spread-mouth.round,-.52,.52)});
    const lips=rig.studio.face.mouth;
    if(lips){
      const width=1-clamp(mouth.round,0,.76)*.28+clamp(mouth.spread,0,.72)*.18;
      for(const item of [lips.upperLip,lips.lowerLip,lips.mouthLine]){
        item.scale.x*=width; // setStudioFace resets to its authored base every tick.
      }
    }
  }
  return true;
}
