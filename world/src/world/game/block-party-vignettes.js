/** Game-only street activity. Fixed, authored side pockets never replace routes,
 * the playground, the existing pickup games or the #924 reactive crowd. */
import * as THREE from 'three';
import { createCrowd } from './crowd-figures.js';

const makeSpots = (rows) => Object.freeze(rows.map(row => Object.freeze({
  id:row[0], kind:row[1], x:row[2], z:row[3], width:row[4], depth:row[5],
})));
export const BLOCK_PARTY_SPOTS = Object.freeze({
  'scene-neighborhood':makeSpots([
    ['chester-park-skate','skate',68.1,30,7,3.6],
    ['chester-main-cookout','food',24.75,25.75,6.4,3.25],
    ['chester-park-dance','dance',39.5,30,4.8,4.4],
  ]),
  'scene-district':makeSpots([
    ['studio-row-boombox','dance',-107,-112,4.7,2.7],
    ['uptown-late-night-line','food',108,-111,6.4,3.25],
    ['uptown-hoods-up','cars',119,-111,6.4,3.25],
    ['west-end-rail-jam','skate',-75,39.5,4.8,3.25],
    ['uptown-gym-sideline','gym',79,-112,4,3],
  ]),
});
const palette={
  ink:'#24222f', teal:'#42757c', tealLight:'#83a8aa', gold:'#dea978',
  cream:'#d4cabc', tire:'#252830', glass:'#566974', green:'#547273',
  pink:'#e596dc',
};
const boxGeometry = () => new THREE.BoxGeometry();
const cylinderGeometry = () => new THREE.CylinderGeometry(.5,.5,1,12);
const north = Math.PI;
const MAX_STATES = { mobile:1, desktop:2 };
const RADIUS = { mobile:46, desktop:74 };
const REACTION_RADIUS=18;
const REASONS=new Set(['drift','dunk','spar','performance']);
const range=(value,low,high)=>Math.min(high,Math.max(low,value));

const boxesOverlap = (x,z,w,d,b) => b && [b.minX,b.maxX,b.minZ,b.maxZ].every(Number.isFinite) &&
  (b.maxY == null || b.maxY > .19) && (b.minY == null || b.minY < 2.4) &&
  x+w/2>b.minX && x-w/2<b.maxX && z+d/2>b.minZ && z-d/2<b.maxZ;

/**
 * Decide whether the authored recess is available. Don't shift into the
 * carriageway or another attraction if a future map change fills that recess.
 */
export function canPlaceBlockParty(spot, colliders=[], grounds=[]) {
  const overlaps=(box)=>boxesOverlap(spot.x,spot.z,spot.width,spot.depth,box);
  return !!spot && !colliders.some(overlaps) && !grounds.some(surface=>
    /road|streetball-(floor|path)/i.test(surface.kind || surface.tag || '') && overlaps(surface));
}

export function blockPartyPose(kind, i, time, reduced=false) {
  const t=reduced?0:time;
  if(kind==='dance'){
    const angle=i*2.06 + Math.sin(t*.92+i)*.21;
    return {x:1.35*Math.sin(angle), z:.85*Math.cos(angle), heading:angle+north,
      lift:reduced?0:Math.max(0,Math.sin(t*6.2+i))*.075};
  }
  if(kind==='skate'){
    const angle=t*.72 + i*Math.PI;
    const dx=2.26*Math.cos(angle), dz=.8*Math.sin(angle);
    return {x:2.26*Math.sin(angle),z:-.80*Math.cos(angle),
      heading:Math.atan2(dx,dz),lift:.115+(reduced?0:Math.max(0,Math.sin(t*3+i)-.61)*.20)};
  }
  if(kind==='food'){
    const angle=t*.30+i*1.25;
    return {x:-1.25+i*.82+Math.sin(angle)*.03,z:.48+(i%2)*.5,
      heading:north+Math.sin(angle)*.08,lift:0};
  }
  if(kind==='gym'){
    return {x:-.7+i*.66,z:.60+(i%2)*.30,heading:Math.PI/2+Math.sin(t+i)*.08,
      lift:reduced?0:Math.max(0,Math.sin(t*3+i)-.8)*.07};
  }
  return {x:-2.5+i*.95,z:.67+(i%2)*.42,heading:north+Math.sin(t*1.18+i)*.17,
    lift:reduced?0:Math.max(0,Math.sin(t*3+i)-.8)*.07};
}

function mat(color, lit=false){
  return new THREE.MeshStandardMaterial({color,roughness:.81,metalness:.05,
    emissive:lit?color:0,emissiveIntensity:lit?.28:0});
}

// Fixed scenery is submitted once per paint family, regardless of prop detail.
function makeProps(group, kind, mobile) {
  const materials=new Map(), batches = new Map();
  const boxes=boxGeometry(), circles=cylinderGeometry();
  const add=(shape,color,p,s,rx=0,ry=0,rz=0,lit=false)=>{
    const key=[shape,color,lit].join('|');
    if(!batches.has(key)) batches.set(key,{geometry:shape==='cylinder'?circles:boxes,
      material:materials.get(color)||mat(palette[color],lit),poses:[]});
    const batch=batches.get(key);materials.set(color,batch.material);
    batch.poses.push([p,s,rx,ry,rz]);
  };
  const box=(color,...args)=>add('box',color,...args);
  const round=(color,...args)=>add('cylinder',color,...args);
  const moving=[];
  const strip=(x,y,z,width,lit=false)=>box(lit?'pink':'gold',[x,y,z],[width,.027,.055],0,0,0,lit);
  const wheel=(x,y,z)=>round('tire',[x,y,z],[.45,.20,.45],0,0,Math.PI/2);
  if(kind==='dance'){
    box('ink',[0,.38,-.84],[.93,.43,.29]);
    box('tealLight',[0,.65,-.84],[.40,.085,.055]);
    for (const x of [-.30,.3]) {
      round('teal',[x,.37,-.67],[.27,.029,.27],Math.PI/2);
      round('tire',[x,.37,-.645],[.115,.022,.115],Math.PI/2);
    }
    strip(0,.022,.05,2.3,true);
  } else if(kind==='skate'){
    strip(0,.035,.37,3.15);
    for (const x of [-1.43,1.43]) box('teal',[x,.32,.37],[.055,.63,.062]);
    box('teal',[0,.62,.37],[3.1,.055,.060]);
    for(let i=0;i<(mobile?1:2);i++){
      const board=new THREE.Group();
      board.name='block-party-skate-deck';
      const deck=new THREE.Mesh(boxes,mat(palette[i?'gold':'teal']));deck.scale.set(.29,.045,.76);deck.position.y=.092;board.add(deck);
      const hanger=new THREE.InstancedMesh(circles,mat(palette.tire),4);
      const a=new THREE.Object3D();
      for(let w=0;w<4;w++){a.position.set(w<2?-.145:.145,.047,w%2?-.24:.24);
        a.rotation.z=Math.PI/2;a.scale.set(.076,.05,.076);a.updateMatrix();hanger.setMatrixAt(w,a.matrix);}
      board.add(hanger);group.add(board);moving.push(board);
    }
  } else if(kind==='food'){
    box('teal',[0,.78,-.91],[4.05,1.2,.95]);
    box('cream',[.35,1.34,-.91],[3.26,1.16,.93]);
    box('green',[-1.60,1.33,-.87],[.82,.53,.85],.09);
    box('glass',[-1.65,1.42,-.365],[.61,.29,.026]);
    box('ink',[.57,1.38,-.42],[1.54,.44,.027]);
    box('gold',[.57,1.11,-.29],[1.85,.069,.35]);
    box('tealLight',[.57,1.75,-.385],[1.83,.071,.47],.18);
    strip(.57,1.81,-.387,1.85,true);
    for(const x of [-1.52,1.30]) wheel(x,.365,-.43);
  } else if(kind==='gym'){
    box('teal',[0,.35,-.75],[2.76,.10,.36]);
    for(const x of [-1.06,1.06])box('ink',[x,.18,-.75],[.08,.34,.35]);
    strip(0,.027,-.38,2.75);
  } else {
    for(const idx of (mobile?[0]:[0,1])){
      const x=idx===0?-1.60:1.54;
      const color=idx===0?'teal':'gold';
      box(color,[x,.54,-.88],[2.45,.45,1.03]);
      box('glass',[x+.27,.90,-.88],[1.0,.31,.88],0,0,.09);
      box('ink',[x-.73,.783,-.88],[.74,.026,.71]);
      box(color,[x-.66,1.025,-.88],[.84,.038,.81],0,0,-.54);
      strip(x,.18,-.33,1.89,true);
      for(const dx of [-.79,.79]) wheel(x+dx,.35,-.42);
    }
  }
  const tmp=new THREE.Object3D();
  for(const batch of batches.values()){
    const mesh=new THREE.InstancedMesh(batch.geometry,batch.material,batch.poses.length);
    batch.poses.forEach(([p,s,rx,ry,rz],i)=>{tmp.position.set(...p);tmp.scale.set(...s);
      tmp.rotation.set(rx,ry,rz);tmp.updateMatrix();mesh.setMatrixAt(i,tmp.matrix);});
    mesh.computeBoundingSphere();group.add(mesh);
  }
  return moving;
}

export function mountBlockPartyVignettes({ root,sceneId,settings={},colliders=[],grounds=[] }={}) {
  if(!root || !BLOCK_PARTY_SPOTS[sceneId])return null;
  const mobile=!!settings.mobile || settings.detail==='low';
  let lowBudget=mobile;
  const group=new THREE.Group();group.name='block-party-vignettes';root.add(group);
  const spots=BLOCK_PARTY_SPOTS[sceneId].filter(spot=>canPlaceBlockParty(spot,colliders,grounds));
  const states=spots.map((spot,index)=>{
    const content=new THREE.Group();content.name=spot.id;content.visible=false;group.add(content);
    const floor=grounds.reduce((y,s)=>s.minX<=spot.x&&s.maxX>=spot.x&&s.minZ<=spot.z&&s.maxZ>=spot.z&&
      Number.isFinite(s.top)&&s.top<.75?Math.max(y,s.top):y,0);
    content.position.set(spot.x,floor+.044,spot.z);
    const pad=new THREE.Mesh(new THREE.BoxGeometry(spot.width,.04,spot.depth),mat(palette.glass));
    pad.name=spot.id+'-pad';pad.position.y=-.026;pad.receiveShadow=true;content.add(pad);
    const count=spot.kind==='skate'?(mobile?1:2):mobile?2:3;
    const people=createCrowd({count,seed:221+index*31});
    people.addTo(content);
    return {spot,content,people,moving:makeProps(content,spot.kind,mobile),count,visible:false};
  });
  // One short reaction slot, two tiny shared handles, no accumulative event
  // list and no camera/recording access. Phones are just geometry.
  const phoneMaterial=new THREE.MeshStandardMaterial({color:'#292632',roughness:.56});
  const screenMaterial=new THREE.MeshStandardMaterial({color:'#90dafc',roughness:.50,
    emissive:'#4dbde8',emissiveIntensity:.48});
  const phone=new THREE.Group();phone.name='block-party-npc-phone';
  const body=new THREE.Mesh(new THREE.BoxGeometry(.083,.153,.018),phoneMaterial);
  const display=new THREE.Mesh(new THREE.BoxGeometry(.069,.125,.006),screenMaterial);
  display.position.z=-.012;phone.add(body,display);phone.visible=false;group.add(phone);
  let elapsed=0,pending=Infinity,ticks=0,reaction=null;
  function react({kind,x,z,strength=1}={}) {
    if(!REASONS.has(kind)||!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(strength))return false;
    let match=null,best=REACTION_RADIUS;
    for(const candidate of states){
      const distance=Math.hypot(candidate.spot.x-x,candidate.spot.z-z);
      if(distance<=best){best=distance;match=candidate;}
    }
    if(!match)return false;
    if(reaction?.left>0 && reaction.kind===kind && reaction.state===match)return true;
    reaction={state:match,kind,x,z,left:2.5+range(strength,0,1)*.85,clock:0,
      amplitude:.08+range(strength,0,1)*.065,film:true};
    pending=Infinity;
    return true;
  }
  function update(delta,focus={}) {
    const {x,z,reducedMotion=false,mobile:currentMobile}=focus;
    if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(delta)||delta<0) return;
    if(typeof currentMobile==='boolean' && currentMobile!==lowBudget){
      lowBudget=currentMobile;
      pending=Infinity;
    }
    const tier=lowBudget?'mobile':'desktop';
    if (!reducedMotion) elapsed+=Math.min(delta,.25);
    if(reaction){
      reaction.left-=Math.min(delta,.25);
      reaction.clock+=Math.min(delta,.25);
      if(reaction.left<=0)reaction=null;
    }
    pending+=delta;
    if(pending<(lowBudget?.10:1/18))return;
    pending=0;phone.visible=false;
    const chosen=states.map((state)=>({state,d:Math.hypot(state.spot.x-x,state.spot.z-z)}))
      .filter(item=>item.d<=RADIUS[tier]).sort((a,b)=>a.d-b.d).slice(0,MAX_STATES[tier]).map(item=>item.state);
    for(const state of states){
      const active=chosen.includes(state);
      state.visible=state.content.visible=active;
      if(!active)continue;
      const t=elapsed;
      const count=lowBudget?Math.min(state.count,state.spot.kind==='skate'?1:2):state.count;
      for(let i=0;i<count;i++){
        const pose=blockPartyPose(state.spot.kind,i,t,reducedMotion);
        if(reaction?.state===state){
          pose.heading=Math.atan2(reaction.x-state.spot.x-pose.x,reaction.z-state.spot.z-pose.z);
          if(!reducedMotion)pose.lift+=Math.max(0,Math.sin(reaction.clock*8+i)) * reaction.amplitude;
          if(i===0 && reaction.film){
            // Facing the event; phone held just ahead of the face.
            phone.position.set(state.spot.x+pose.x+Math.sin(pose.heading)*.23,
              state.content.position.y+1.53+pose.lift,state.spot.z+pose.z+Math.cos(pose.heading)*.23);
            phone.rotation.y=pose.heading;
            phone.visible=true;
          }
        }
        state.people.place(i,pose);
        if(state.moving[i]){
          state.moving[i].position.set(pose.x,Math.max(0,pose.lift-.115),pose.z);
          state.moving[i].rotation.y=pose.heading;
        }
      }
      for(let i=count;i<state.moving.length;i++)state.moving[i].visible=false;
      for(let i=0;i<Math.min(count,state.moving.length);i++)state.moving[i].visible=true;
      state.people.setVisible(count);state.people.flush();
      state.submitted=count;
    }
    ticks++;
  }
  return {
    root:group, update, react,
    snapshot:()=>({ticks,elapsed,mobile:lowBudget,visible:states.filter(s=>s.visible).map(s=>s.spot.id),
      placed:states.map(s=>s.spot.id),
      reaction:reaction?{site:reaction.state.spot.id,kind:reaction.kind,film:phone.visible}:null,
      submittedPeople:states.reduce((n,s)=>n+(s.visible?s.submitted:0),0)}),
  };
}
