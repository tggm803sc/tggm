import * as THREE from 'three';
import { CHESTER_PRACTICE_BADGE } from '../life/chester-rehearsal.js';
import { installStudioRoomMixer } from './studio.js';
import { box, material, mergeGroupByMaterial, objectiveRing, signBoard } from './meshes.js';

export const CHESTER_ARCH_RECORDS='scene-chester-second-spin';
export const CHESTER_ARCH_STUDIO='scene-chester-studio-808-annex';
export const CHESTER_RECORDS_DOOR=Object.freeze({x:37.8,z:18.43,radius:1.35,heading:Math.PI});
export const CHESTER_RECORD_CRATES=Object.freeze([
  {id:'saluda',label:'Saluda Soul · gospel and soul',note:'Organ, handclaps, and a long fade. Ask for the B-side.'},
  {id:'heat',label:'Cochran After Hours · drum breaks',note:'The quiet break is halfway through, just before the bass comes back.'},
  {id:'carolina',label:'Carolina Night Shift · regional hip-hop',note:'A hand-labeled pressing catalogued by the clerk behind the counter.'},
]);
// Match the TGG chart draft’s fictional career-stream milestones; this display
// never creates a certification receipt, payout, or changes a track.
export function chesterAnnexEarnedPlaques(tracks=[]) {
  return tracks.filter(row=>row?.status==='released'&&Number.isSafeInteger(row.revenue?.streams)&&row.revenue.streams>=100_000)
    .map(row=>({id:row.id,title:String(row.title||'Career release').slice(0,28),streams:row.revenue.streams,
      tier:row.revenue.streams>=1_000_000?'Platinum':'Gold'}))
    .sort((a,b)=>b.streams-a.streams||a.title.localeCompare(b.title)).slice(0,3);
}

function mountAnnexPlaques(root,tracks){
  const wall=new THREE.Group();wall.name='chester-annex-career-plaques';
  wall.position.set(-5.22,2.06,-1.18);wall.rotation.y=Math.PI/2;
  const qualified=chesterAnnexEarnedPlaques(tracks);
  if(!qualified.length){
    wall.add(signBoard('CAREER RECORDS','Gold 100K · Platinum 1M streams',{width:2.4,height:.50,color:'#d5b88a'}));
  }
  qualified.forEach(({title,tier},i)=>{
    const x=(i-(qualified.length-1)*.5)*1.19;
    const color=tier==='Platinum'?'#d9e4ee':'#f3c762';
    wall.add(box(.98,.75,.053,material('#362b2a',{roughness:.64}),[x,0,.012]));
    const disc=new THREE.Mesh(new THREE.CircleGeometry(.20,24),material(color,{metalness:.55,roughness:.31}));
    disc.position.set(x,.103,.046);disc.name='chester-annex-plaque-'+tier.toLowerCase();wall.add(disc);
    const label=signBoard(tier.toUpperCase(),title,{width:.89,height:.27,color});
    label.position.set(x,-.225,.052);wall.add(label);
  });
  root.add(wall);
  return qualified;
}

function marker(root,at){
  const ring=objectiveRing(.43);
  ring.position.set(at.x,.025,at.z);root.add(ring);
}
function roomSurface(bounds){return {...bounds,y:0,top:0,tag:'chester-walk-in-floor'};}

function recordsRoom(){
  const root=new THREE.Group(),structure=new THREE.Group(),colliders=[];
  root.name=CHESTER_ARCH_RECORDS;root.add(structure);
  const bounds={minX:-5.3,maxX:5.3,minZ:-5.7,maxZ:5.58};
  const wall=material('#9e7763',{roughness:.96}), plaster=material('#dfc9a5',{roughness:.9});
  const wood=material('#684b3a',{roughness:.86}), trim=material('#342e3d',{roughness:.77});
  const glass=material('#567479',{roughness:.28}), steel=material('#908179',{roughness:.46});
  const tile=material('#827363',{roughness:.89}), floor=material('#a89377',{roughness:.93});
  const light=material('#f1cab0',{emissive:'#ffbe76',emissiveIntensity:.9});
  const colors=['#855555','#c39463','#514971','#526c71','#d5b78a','#343842'].map(v=>material(v,{roughness:.75}));
  function piece(w,h,d,m,x,y,z,tag){
    structure.add(box(w,h,d,m,[x,y,z]));
    if(tag)colliders.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,minY:y-h/2,maxY:y+h/2,tag});
  }
  piece(11,.18,11.6,floor,0,-.09,0);
  piece(11,.17,11.6,plaster,0,3.50,0);
  for(const side of [-1,1]){
    piece(.22,3.4,11.5,wall,side*5.4,1.7,0,'records-wall');
    piece(4.05,3.4,.22,wall,side*3.35,1.7,5.66,'records-jamb');
    piece(2.35,1.34,.04,glass,side*3.25,1.59,5.530);
    piece(.08,1.45,.06,trim,side*3.25,1.59,5.51);
  }
  piece(10.8,3.4,.22,wall,0,1.7,-5.7,'records-wall');
  piece(2.65,.66,.22,trim,0,3.07,5.66);
  for(let i=0;i<22;i++)piece(2.6,.012,.48,i%2?floor:tile,0,.009,5.52-.50*i);
  for(const x of [-3.45,3.45]){
    for(const z of [-.6,-3.15]){
      piece(1.4,1.0,1.56,wood,x,.50,z,'records-crate');
      piece(1.52,.10,1.63,trim,x,1.026,z);
      for(let i=0;i<7;i++)piece(1.08,.35,.085,colors[(i+(x>0?2:0)+Math.round(-z))%colors.length],x,1.20,z-.57+i*.17);
    }
  }
  piece(2.1,1.03,.68,wood,-3.6,.515,3.68,'records-counter');
  piece(2.22,.075,.76,trim,-3.6,1.06,3.68);
  piece(.41,.095,.29,steel,-3.77,1.13,3.67);
  for(const x of [-3.6,0,3.6]){
    piece(.08,.34,.08,trim,x,3.21,-1.6);
    piece(.83,.11,.54,light,x,3.006,-1.6);
  }
  piece(.64,.9,1.28,wood,4.22,.45,1.61,'records-practice-desk');
  piece(.72,.08,1.35,trim,4.22,.94,1.61);
  for(let i=0;i<8;i++)piece(.09,.043,.10,colors[i%colors.length],4.08+Math.floor(i/4)*.15,1.005,1.27+i%4*.17);
  mergeGroupByMaterial(structure);
  const earned=signBoard(CHESTER_PRACTICE_BADGE.toUpperCase(),'Second Spin Records',{width:1.33,height:.42,color:'#e0b377',background:'#3b2036'});
  earned.position.set(5.23,1.94,1.61);earned.rotation.y=-Math.PI/2;
  earned.name='chester-sign-second-spin-practice-earned';earned.visible=false;root.add(earned);
  const sign=signBoard('SECOND SPIN RECORDS','Chester · used vinyl and local pressings',{width:6.8,height:1.10,color:'#765165'});
  sign.position.set(0,2.63,-5.54);root.add(sign);
  const door={x:0,z:5.04,radius:1.1};
  const activity={x:0,z:-2.5,radius:1.28};
  const service={x:-3.6,z:2.66,radius:1.12};
  const practice={x:3.12,z:1.65,radius:.79};
  for(const point of [door,activity,service,practice])marker(root,point);
  return {root,bounds,colliders,grounds:[roomSurface(bounds)],indoor:true,ceiling:3.4,npcs:[],
    chesterArchitectureInterior:{door,activity,service,practice,id:'records',label:'Second Spin Records'},
    spawn:{x:0,z:3.38,heading:Math.PI},freeRoamSpawn:{x:0,z:3.38,heading:Math.PI}};
}

export function buildChesterArchitectureInterior(scene,settings,{tracks=[]}={}){
  if(scene===CHESTER_ARCH_RECORDS)return recordsRoom();
  if(scene!==CHESTER_ARCH_STUDIO)return null;
  const root=new THREE.Group(),props=new THREE.Group(),colliders=[];
  root.add(props);
  const bounds={minX:-5.82,maxX:5.82,minZ:-4.85,maxZ:4.92};
  const wall=material('#40464b',{roughness:.94}), trim=material('#202327',{roughness:.85});
  const carpet=material('#354648',{roughness:.98}), wood=material('#7a5343',{roughness:.78});
  const light=material('#9bc9b9',{emissive:'#75bcad',emissiveIntensity:.55});
  const glass=material('#56757d',{roughness:.33,metalness:.1,transparent:true,opacity:.68});
  const block=(w,h,d,m,x,y,z,tag)=>{
    props.add(box(w,h,d,m,[x,y,z]));
    if(tag)colliders.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,minY:y-h/2,maxY:y+h/2,tag});
  };
  block(12,.18,10,carpet,0,-.09,0);
  block(12,.13,10,wall,0,3.43,0);
  block(12,3.4,.18,wall,0,1.7,-4.96,'annex-wall');
  for(const side of [-1,1]){
    block(.2,3.4,10,wall,side*5.91,1.7,0,'annex-wall');
    block(4.62,3.4,.2,wall,side*3.68,1.7,4.97,'annex-door-jamb');
  }
  block(4.0,.92,.7,wood,0,.46,3.4,'annex-desk');
  block(4.12,.048,.76,trim,0,.943,3.4);
  for(let i=0;i<14;i++)block(.14,.035,.45,i%4?wall:light,-1.6+i*.24,.992,3.28);
  for(const x of [-1.54,1.54]){
    block(.49,.62,.39,trim,x,1.29,3.65);
    block(.24,.24,.015,wall,x,1.27,3.447);
  }
  block(1.06,.57,.10,trim,0,1.3,3.62);
  block(.95,.48,.02,light,0,1.3,3.557);
  block(.12,2.62,2.82,glass,2.9,1.53,-3.3,'annex-booth-glass');
  // The booth has an actual standing-width entry between its acoustic panels.
  for (const x of [3.33,5.49]) block(.84,2.84,.16,wood,x,1.42,-1.89,'annex-booth-wall');
  block(1.32,.24,.16,wood,4.41,2.72,-1.89);
  block(.05,1.20,.05,trim,4.51,.64,-3.54);
  block(.23,.18,.13,trim,4.51,1.25,-3.54);
  for(const x of [-4.7,-3.7,-2.7,-1.7,1.7,2.7,3.7,4.7])
    block(.48,1.55,.12,trim,x,1.85,-4.80);
  for(const x of [-3.75,0,3.75])block(1.34,.09,.27,light,x,3.24,-.45);
  mergeGroupByMaterial(props);
  const result={root,colliders,indoor:true,ceiling:3.4};
  const door={x:0,z:4.62,radius:.80},activity={x:0,z:1.95,radius:1.12};
  const booth={x:4.42,z:-2.94,radius:.72}, beats={x:-2.72,z:1.92,radius:.82};
  const roomMixer = installStudioRoomMixer(root,{deskY:.995,deskZ:3.34,screenY:2.04,screenZ:3.73,facing:Math.PI});
  const sampler=box(.72,.13,.51,trim,[-2.72,.98,3.22]);sampler.name='chester-annex-beat-pad';root.add(sampler);
  for(let i=0;i<8;i++)root.add(box(.10,.035,.105,light,[-2.93+i%4*.14,1.065,3.11+Math.floor(i/4)*.14]));
  colliders.push({minX:-3.17,maxX:-2.27,minZ:2.88,maxZ:3.57,minY:0,maxY:1.04,tag:'annex-practice-desk'});
  root.add(box(.84,.94,.62,wood,[-2.72,.47,3.23]));
  const sign=signBoard('STUDIO 808','Chester annex · recording room',{width:5.35,height:1.02,color:'#4b8280'});
  sign.position.set(0,2.81,-4.82);result.root.add(sign);
  result.root.name=CHESTER_ARCH_STUDIO;
  for (const point of [door,activity,booth,beats]) marker(result.root,point);
  const earnedPlaques=mountAnnexPlaques(root,tracks);
  return {...result,bounds,grounds:[roomSurface(bounds)],npcs:[], roomMixer, console:activity,
    chesterArchitectureInterior:{door,activity,booth,beats,earnedPlaques,id:'studio',label:'Studio 808 Chester'},
    spawn:{x:2.55,z:3.95,heading:Math.PI},freeRoamSpawn:{x:2.55,z:3.95,heading:Math.PI}};
}
