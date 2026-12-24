/**
 * TGG Higgsfield Keyless V1 — deterministic creative pre-production.
 *
 * Reuses EXISTING World screenplay panels; does NOT use the Higgsfield
 * provider router, Ollama, cloud APIs, network, process spawning or saves.
 */
import {createHash} from 'node:crypto';
import {SCENES,STORYBOARD_PANELS} from '../../world/src/world/data/story.js';
import {buildShotList} from '../../world/src/world/storyboard.js';

export const ADAPTER_ID='tgg-higgsfield-keyless-storyboard';
export const CAMERA_RIGS=Object.freeze(['dolly','orbit','crane','handheld','fpv-tracking']);
export const LIGHTING=Object.freeze(['night','day','golden-hour','studio']);
const ALLOWED_INPUT=Object.freeze(['sceneId','shotCount','lighting','aspectRatio']);
const SCENE_MAP=new Map(SCENES.map(s=>[s.id,s]));
const round=v=>Number(v.toFixed(4));
const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t);
const seedOf=s=>Number.parseInt(createHash('sha256').update(String(s)).digest('hex').slice(0,8),16);
function safeNumber(n,min,max){return typeof n==='number'&&Number.isInteger(n)&&n>=min&&n<=max;}
function demand(value,reason){if(!value)throw Error(reason);}
export function validateStoryboardRequest(input={}){
  demand(input&&typeof input==='object'&&!Array.isArray(input),'invalid_request');
  demand(Object.keys(input).every(k=>ALLOWED_INPUT.includes(k)),'unknown_or_unsafe_request_field');
  const sceneId=input.sceneId??'sc-air-01';
  demand(typeof sceneId==='string'&&SCENE_MAP.has(sceneId),'scene_not_allowlisted');
  const shotCount=input.shotCount??8;
  demand(safeNumber(shotCount,1,12),'shot_count_out_of_bounds');
  const lighting=input.lighting??'night';
  demand(LIGHTING.includes(lighting),'lighting_not_allowlisted');
  const aspectRatio=input.aspectRatio??'16:9';
  demand(['16:9','9:16'].includes(aspectRatio),'invalid_aspect_ratio');
  return Object.freeze({sceneId,shotCount,lighting,aspectRatio});
}
export function inferRig(description=''){
  const value=String(description).toLowerCase();
  if(/crane|jib|rise|descend|overhead/.test(value))return 'crane';
  if(/orbit|arc|circle|around/.test(value))return 'orbit';
  if(/handheld|shoulder|drift|shake/.test(value))return 'handheld';
  if(/fpv|tracking|chase|follow|pov/.test(value))return 'fpv-tracking';
  return 'dolly';
}
export function cameraRigFrames({rig='dolly',duration=4,seed='shot',subject={x:0,y:1.4,z:0}}={}){
  demand(CAMERA_RIGS.includes(rig),'camera_rig_not_allowlisted');
  demand(Number.isFinite(duration)&&duration>=.5&&duration<=30,'invalid_camera_duration');
  demand(subject&&['x','y','z'].every(k=>Number.isFinite(subject[k])&&Math.abs(subject[k])<=1000),
    'invalid_camera_subject');
  const bias=(seedOf(seed)%1000)/1000;
  const frames=[];
  for(let i=0;i<=8;i++){
    const u=i/8,e=smooth(u),angle=lerp(-.45,1.05,e);
    let x,y,z,fov;
    switch(rig){
      case 'dolly': x=lerp(-4.5,-1.5,e);y=1.9;z=lerp(6,2.8,e);fov=45;break;
      case 'orbit': x=Math.sin(angle*Math.PI)*5;y=2.6;z=Math.cos(angle*Math.PI)*5;fov=45;break;
      case 'crane': x=lerp(-4,-1,e);y=lerp(1.3,7,e);z=lerp(5,3,e);fov=52;break;
      case 'handheld': {
        const jitter=Math.sin((u+bias)*17)*.055+Math.sin((u+bias)*31)*.022;
        x=-2.5+jitter;y=1.75+Math.sin((u+bias)*27)*.028;z=3.4+Math.cos((u+bias)*21)*.045;
        fov=52;break;
      }
      case 'fpv-tracking': x=lerp(-7,0,e);y=lerp(2.1,1.45,e);z=lerp(6,1.7,e);fov=66;break;
    }
    frames.push({t:round(u*duration),position:[round(subject.x+x),round(subject.y+y-1.4),round(subject.z+z)],
      target:[round(subject.x),round(subject.y),round(subject.z)],
      fov,ease:'smoothstep'});
  }
  return frames;
}
export function generateStoryboard(request={}){
  const cfg=validateStoryboardRequest(request);
  const scene=SCENE_MAP.get(cfg.sceneId);
  const panelSource=STORYBOARD_PANELS.filter(p=>p.sceneId===cfg.sceneId);
  demand(panelSource.length>0,'scene_has_no_authored_panels');
  const plan=buildShotList(panelSource).shots.slice(0,cfg.shotCount);
  demand(plan.length>0,'no_shots');
  const shots=plan.map((p,i)=>{
    const rig=inferRig(p.camera);
    const seed=cfg.sceneId+':'+p.id;
    const subject={x:round((i%3-1)*.8),y:1.4,z:round(-(i%2)*.4)};
    const keyframes=cameraRigFrames({rig,duration:p.duration,seed,subject});
    return {id:p.id,number:p.shotNumber,name:'Shot '+String(i+1).padStart(2,'0'),
      sceneId:p.sceneId,framing:p.framing,lens:p.lens,duration:p.duration,
      rig,authoredCamera:p.camera,blocking:p.blocking,transition:p.transition,
      sound:p.sound,dialogueIds:p.dialogueIds||[],
      subject,lighting:cfg.lighting,keyframes,assetSource:'TGG World authored screenplay',
      renderStatus:'preview-only',approval:'pending-owner'};
  });
  const totalDuration=round(shots.reduce((n,s)=>n+s.duration,0));
  return {schema:'tgg.higgsfield.keyless-storyboard.v1',adapterId:ADAPTER_ID,
    provenance:{source:'world/src/world/data/story.js',shotListModule:'world/src/world/storyboard.js',
      sceneId:cfg.sceneId,externalMedia:false,providerCalls:false},
    title:scene.slug||scene.id,sceneId:cfg.sceneId,aspectRatio:cfg.aspectRatio,
    lighting:cfg.lighting,shotCount:shots.length,totalDuration,shots,
    status:'implemented-offline-preview-only',
    gates:{ownerApproved:false,productionReady:false,providerConnected:false,
      localStudioConnected:false,deviceAcceptance:false,externalUploads:false,
      paidServices:false,liveSaveWrites:false},
  };
}
export function toShotList(board){
  demand(board?.schema==='tgg.higgsfield.keyless-storyboard.v1','invalid_storyboard');
  let start=0;
  return {schema:'tgg.higgsfield.shot-list.v1',sceneId:board.sceneId,
    totalDuration:board.totalDuration,shots:board.shots.map(s=>{
      const row={id:s.id,number:s.number,rig:s.rig,framing:s.framing,lens:s.lens,
        start:round(start),end:round(start+s.duration),duration:s.duration,
        transition:s.transition,review:'pending-owner'};
      start+=s.duration;return row;
    })};
}
export function toCameraManifest(board){
  demand(board?.schema==='tgg.higgsfield.keyless-storyboard.v1','invalid_storyboard');
  return {schema:'tgg.higgsfield.camera-manifest.v1',sceneId:board.sceneId,
    profile:'deterministic-keyless',aspectRatio:board.aspectRatio,lighting:board.lighting,
    motionPresets:CAMERA_RIGS,keyframes:board.shots.map(s=>({
      shotId:s.id,rig:s.rig,duration:s.duration,path:s.keyframes,
    })),provider:'none',requiresApproval:true};
}
