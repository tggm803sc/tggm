import * as THREE from 'three';
import { box, material, readableSignMaterial } from './meshes.js';
import { I277_LINKS } from '../data/i277-connector.js';

export const LORD_G_RUN=Object.freeze({
  id:'tgg-cast-1086:lord-g', venue:'exit65-dispatch',
  startScene:'scene-corridor',endScene:'scene-district',
  dispatch:Object.freeze({x:-10.3,z:48,heading:Math.PI/2}),
  leaveBay:Object.freeze({x:-7.8,z:47,heading:0}),
  bayTag:'lord-g-exit65-dispatch-apron',
  merge:Object.freeze({minX:.4,maxX:13.6,z:132}),
  link:I277_LINKS[0].id,
  park:Object.freeze({x:-127.5,z:-102,heading:-Math.PI/2}),
  drop:Object.freeze({x:-126,z:-106.3,radius:1.3}),
});
const {startScene,endScene,park,drop,merge}=LORD_G_RUN;
export const LORD_G_CHECKPOINTS=Object.freeze(['merge-northbound','take-exit-nine','park-south-end','deliver-south-end']);
export const lordGProofScene=step=>step===0?startScene:endScene;
const near=(a,b,r)=>!!a&&Number.isFinite(a.x)&&Number.isFinite(a.z)&&Math.hypot(a.x-b.x,a.z-b.z)<=r;
export function lordGParked(vehicle){
  return !!vehicle&&Math.abs(vehicle.x-park.x)<2.25&&Math.abs(vehicle.z-park.z)<.98&&
    Math.abs(vehicle.speed)<.38&&Math.sin(vehicle.heading)<-.85;
}
export function lordGCheckpoint(step,{sceneId,mode,driven,vehicle,previous,player,linkId,interact}={}){
  if(step===0){
    if(sceneId===startScene&&driven&&previous?.z<merge.z&&vehicle?.z>=merge.z&&
      vehicle.z<=merge.z+5&&vehicle.x>=merge.minX&&vehicle.x<=merge.maxX&&vehicle.speed>1&&Math.cos(vehicle.heading)>.55)
      return LORD_G_CHECKPOINTS[0];
    return null;
  }
  if(sceneId!==endScene)return null;
  if(step===1&&driven&&linkId===LORD_G_RUN.link)return LORD_G_CHECKPOINTS[1];
  if(step===2&&driven&&lordGParked(vehicle))return LORD_G_CHECKPOINTS[2];
  if(step===3&&mode==='foot'&&interact&&lordGParked(vehicle)&&near(player,drop,drop.radius))return LORD_G_CHECKPOINTS[3];
  return null;
}
export function lordGDrivingHint(step,sceneId,vehicle){
  if(step===0&&sceneId===startScene)return 'Midnight Run · Exit 65 northbound · pass the mile marker';
  if(step===1&&sceneId===startScene)return 'Midnight Run · I-77 North · take Exit 9 / I-277 to Uptown';
  if((step===2||step===3)&&sceneId===endScene){
    if(lordGParked(vehicle))return 'South End drop · car parked · get out and walk to the gold mark';
    if(vehicle?.z>58)return 'Midnight Run · 9th Street east · left onto West End';
    if(vehicle?.z>-88)return 'Midnight Run · West End north · left onto Studio Row';
    return 'Midnight Run · Studio Row west · stop in the marked South End curb bay';
  }
  return 'Midnight Run · rejoin the marked route to South End';
}

export function dressLordGRoute(info,sceneId){
  if(sceneId!==startScene&&sceneId!==endScene)return;
  const root=new THREE.Group();
  root.name=sceneId===startScene?'lord-g-exit65-dispatch':'lord-g-south-end-curb-drop';
  info.root.add(root);
  const gold=new THREE.MeshBasicMaterial({color:0xf2c473,toneMapped:false});
  if(sceneId===startScene){
    const apron=box(7,.075,14,material('#47484a',{roughness:.96}),[-8.5,.0755,48]);
    apron.name=LORD_G_RUN.bayTag;root.add(apron);
    info.grounds.push({minX:-12,maxX:-5,minZ:41,maxZ:55,top:.113,tag:LORD_G_RUN.bayTag});
    // This small apron stops short of the travel lane. No motorway
    // collision, junction, existing lane, speed, or spawn is replaced.
    root.add(box(.09,.01,11,gold,[-11.7,.122,48]));
  }else{
    for(const z of [park.z-1,park.z+1])root.add(box(5.7,.009,.085,gold,[park.x,.048,z]));
    for(const x of [park.x-2.8,park.x+2.8])root.add(box(.085,.009,2,gold,[x,.048,park.z]));
    const ring=new THREE.Mesh(new THREE.RingGeometry(.44,.53,18),gold);
    ring.rotation.x=-Math.PI/2;ring.position.set(drop.x,.232,drop.z);root.add(ring);
    const sign=new THREE.Mesh(new THREE.PlaneGeometry(1.8,.63),
      readableSignMaterial('SOUTH END\nMASTER DROP',{bg:'#222f34',fg:'#ffd78f',width:320,height:128}));
    sign.position.set(drop.x,1.48,drop.z-.58);root.add(sign,box(.065,1.33,.065,gold,[drop.x,.87,drop.z-.58]));
  }
}
