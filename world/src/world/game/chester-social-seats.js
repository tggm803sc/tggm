import { chesterCrewHangoutSpec } from '../chester-crew.js';
/** Small public Chester seating stops. Solid furniture and authored bodies;
 * no new walk-in diner, dialogue interface, pathfinding layer, or save state. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createAuthoredFigure } from './characters.js';
import { beginFurnitureSeat, requestFurnitureStand, advanceFurnitureSeat, furnitureSeatPose } from './furniture-seating.js';

const FLOOR=.027, FOOT=.39, CHAIR_HEIGHT=.46, LOOK_SECONDS=3.6;
const point=(x,z)=>({x,z,y:FLOOR});
const bounds=(id,x,z,w,d,h)=>({tag:id,minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,minY:0,maxY:h});
const fitPoint=(p,solids,r=FOOT)=>!solids.some(b=>b.maxY!==0&&(b.minY??0)<1.66&&
  p.x+r>b.minX&&p.x-r<b.maxX&&p.z+r>b.minZ&&p.z-r<b.maxZ);
const guard=(n,a,b)=>Math.max(a,Math.min(b,n));

function socialSite(id,label,kind,x,z,hours,outfits) {
  const present = (id.endsWith('bench')?[-1]:[-1,1]).map((side,index)=>{
    const park=kind==='bench',distance=park?0:1.06;
    const tag=id+'-seat-'+index;
    const sx=x+side*distance;
    const approach=point(sx,z-(park?.92:1.0));
    const start=point(sx+side*(park?1.18:.65),z-(park?2.72:2.95));
    return {tag,start,approach,outfit:outfits[index],seat:{
      x:sx,z,y:FLOOR+CHAIR_HEIGHT,heading:park?Math.PI:side*Math.PI/-2,
      approachX:approach.x,approachZ:approach.z,colliderTag:tag,
    }};
  });
  const colliders=present.map(row=>bounds(row.tag,row.seat.x,row.seat.z,kind==='bench'?1.58:.65,.54,1.05));
  if(kind!=='bench')colliders.push(bounds(id+'-table',x,z,.86,.85,.78));
  return {id,label,kind,x,z,hours,present,colliders};
}

export const CHESTER_SOCIAL_SITES=Object.freeze([
  socialSite('counter-booth','Chester Counter outdoor booth','booth',-9.25,21.65,[6,14],['female-suit','male-suit']),
  socialSite('market-patio','Chester market patio table','patio',24.55,23.1,[9,20],['male-hoodie','female-punk']),
  socialSite('park-bench','Chester Park bench','bench',67.65,35.95,[8,19],['male-hoodie']),
  socialSite('saluda-okafor-porch-bench','West End · Okafor porch walk','bench',-59.3,56.6,[8,16],['female-suit']),
  socialSite('saluda-doyle-porch-bench','West End · Doyle porch walk','bench',77.4,56.6,[16,22],['male-hoodie']),
]);

function onRoad(point,roads,buffer=0) {
  return roads.some(({from,to,width})=>{
    if(!from||!to||!Number.isFinite(width))return false;
    const dx=to.x-from.x,dz=to.z-from.z,ll=dx*dx+dz*dz;
    const t=ll?guard(((point.x-from.x)*dx+(point.z-from.z)*dz)/ll,0,1):0;
    return Math.hypot(point.x-from.x-dx*t,point.z-from.z-dz*t)<width/2+buffer;
  });
}
export function chesterSocialSiteFits(site,colliders,roads) {
  for(const solid of site.colliders){
    for(const x of [solid.minX,(solid.minX+solid.maxX)/2,solid.maxX]){
      for(const z of [solid.minZ,(solid.minZ+solid.maxZ)/2,solid.maxZ]){
        const p={x,z};
        if(onRoad(p,roads,.35)||!fitPoint(p,colliders,.21))return false;
      }
    }
  }
  const easePose=(a,b,t)=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
  for(const row of site.present)for(let tick=0;tick<=12;tick++){
    const t=tick/12;
    const p=easePose(row.start,row.approach,t);
    if(onRoad(p,roads,.39)||!fitPoint(p,[...colliders,...site.colliders],FOOT))return false;
    const crouch=easePose(row.approach,row.seat,t);
    if(onRoad(crouch,roads,.39)||!fitPoint(crouch,[...colliders,...site.colliders].filter(b=>b.tag!==row.tag),.24))return false;
  }
  return true;
}

export const chesterSocialOpen=(site,hour)=>Number.isFinite(hour)&&hour>=site.hours[0]&&hour<site.hours[1];
export function createChesterSeatActor(site,index) {
  const slot=site.present[index];
  return {site,slot,index,x:slot.start.x,z:slot.start.z,y:FLOOR,heading:0,
    phase:'waiting',timer:index*.8+.4,seat:null,sittings:0};
}
function walkTo(actor,target,dt,viewer) {
  const dx=target.x-actor.x,dz=target.z-actor.z,len=Math.hypot(dx,dz);
  const fraction=Math.min(1,1.15*dt/Math.max(.00001,len));
  const x=actor.x+dx*fraction,z=actor.z+dz*fraction;
  // Jordan may stand in the path. Wait rather than stepping through him or
  // rerouting into the roadway; one sidestep by Jordan frees the approach.
  if (viewer&&Math.hypot(viewer.x-x,viewer.z-z)<.66&&
    Math.hypot(viewer.x-x,viewer.z-z)<=Math.hypot(viewer.x-actor.x,viewer.z-actor.z))return false;
  if(len>.00001)actor.heading=Math.atan2(dx,dz);
  actor.x=x;actor.z=z;
  return fraction===1;
}
export function advanceChesterSeatActor(actor,delta,{hour=12,ready=true,viewer=null}={}) {
  const dt=guard(Number(delta)||0,0,.1);
  if(!dt)return actor;
  const active=ready&&chesterSocialOpen(actor.site,hour);
  const {start,approach,seat}=actor.slot;
  if(actor.phase==='waiting'||actor.phase==='break'){
    if(active){
      actor.timer=Math.max(0,actor.timer-dt);
      if(actor.timer===0)actor.phase='arriving';
    }
  }else if(actor.phase==='arriving'){
    if(!active){actor.phase='leaving';return actor;}
    if(walkTo(actor,approach,dt,viewer)){
      actor.seat=beginFurnitureSeat(seat,actor);
      actor.phase='sitting-down';
    }
  }else if(actor.phase==='sitting-down'){
    if(!active){actor.seat=requestFurnitureStand(actor.seat);actor.phase='standing-up';return actor;}
    actor.seat=advanceFurnitureSeat(actor.seat,dt);
    if(actor.seat.phase==='seated'){
      actor.phase='seated';actor.sittings++;
      actor.timer=actor.site.kind==='bench'?18.75:28.5-actor.index*.75;
    }
  }else if(actor.phase==='seated'){
    actor.timer=Math.max(0,actor.timer-dt);
    if(!active||actor.timer===0){
      actor.seat=requestFurnitureStand(actor.seat);
      actor.phase='standing-up';
    }
  }else if(actor.phase==='standing-up'){
    // Don't back a posed body into Jordan at the escape point, but always
    // resume once he steps aside.
    if(!viewer||Math.hypot(viewer.x-approach.x,viewer.z-approach.z)>=.62){
      actor.seat=advanceFurnitureSeat(actor.seat,dt);
      if(!actor.seat)actor.phase='leaving';
    }
  }else if(actor.phase==='leaving'){
    if(walkTo(actor,start,dt,viewer)){actor.phase='break';actor.timer=9+actor.index*.7;}
  }
  return actor;
}

export function chesterTableConversation(left,right,elapsed) {
  if(left?.phase!=='seated'||right?.phase!=='seated')return null;
  const paragraph=Math.floor(elapsed/LOOK_SECONDS);
  return paragraph%4===3?null:paragraph%2;
}

// One mesh per material for each stop. Seats remain present even outside
// service hours; no lights or moving prop meshes are added.
const palette={
  steel:'#343c3e', wood:'#8f6242', pale:'#b4a28b', vinyl:'#83372f',
  dark:'#412622', top:'#e0c2a0', green:'#36595c', brass:'#b18e50', cream:'#ede3cf',
};
function mountFurniture(site,root) {
  const group=new THREE.Group();
  group.name='chester-social-'+site.id;
  root.add(group);
  const bins=new Map();
  const add=(name,w,h,d,x,y,z)=>{
    if(!bins.has(name))bins.set(name,[]);
    bins.get(name).push(new THREE.BoxGeometry(w,h,d).translate(x,y,z));
  };
  const {x,z,kind,present}=site;
  add('pale',kind==='bench'?2.6:3.85,.052,2.55,x,.001,z-.37);
  // Market's existing public sidewalk ends at z=19.62, and this original
  // patio slab starts at z=21.455. Connect the visible surfaces in the same
  // pale material batch. No ground, collider, seat, or actor route change:
  // the existing .12 m sidewalk step and terrain grade remain untouched.
  if(site.id==='market-patio'){
    const minX=22.625,maxX=25.025,minZ=19.62,maxZ=21.455;
    add('pale',maxX-minX,.052,maxZ-minZ,(minX+maxX)/2,.001,(minZ+maxZ)/2);
  }
  for(const {seat} of present){
    const {x:sx,z:sz}=seat;
    if(kind==='bench'){
      for(let k=0;k<4;k++)add('wood',1.58,.061,.1,sx,FLOOR+.425,sz-.2+k*.112);
      for(let k=0;k<3;k++)add('wood',1.58,.086,.078,sx,FLOOR+.68+k*.091,sz+.24);
      for(const end of [-1,1]){
        add('steel',.13,.81,.13,sx+end*.64,FLOOR+.39,sz+.23);
        add('steel',.13,.41,.13,sx+end*.64,FLOOR+.2,sz-.18);
        add('steel',.11,.075,.44,sx+end*.64,FLOOR+.62,sz+.015);
      }
      continue;
    }
    const side=Math.sign(sx-x),booth=kind==='booth';
    if(booth) {
      add('dark',.58,.35,.5,sx,FLOOR+.177,sz);
      add('vinyl',.65,.12,.54,sx,FLOOR+.40,sz);
      add('vinyl',.112,.50,.50,sx+side*.264,FLOOR+.67,sz);
      for(const seam of [-.13,0,.13])add('dark',.014,.375,.013,sx+side*.206,FLOOR+.687,sz+seam);
    } else {
      add('wood',.52,.083,.52,sx,FLOOR+.42,sz);
      for(const end of [-1,1])for(const front of [-1,1]){
        add('steel',.055,.41,.055,sx+front*.20,FLOOR+.203,sz+end*.20);
      }
      for(const end of [-1,1])add('steel',.064,.477,.064,sx+side*.213,FLOOR+.65,sz+end*.217);
      for(let slat=0;slat<3;slat++)add('wood',.064,.074,.49,sx+side*.215,FLOOR+.675+.085*slat,sz);
    }
  }
  if(kind!=='bench'){
    add('top',.86,.071,.85,x,FLOOR+.746,z);
    add('steel',.11,.70,.11,x,FLOOR+.35,z);
    add('steel',.56,.065,.54,x,FLOOR+.036,z);
    for(const side of [-1,1]){
      add('cream',.102,.085,.102,x+.26*side,FLOOR+.826,z+.18*side);
      add('dark',.056,.012,.064,x+.26*side,FLOOR+.871,z+.18*side);
    }
    if(kind==='patio'){
      add('steel',.058,2.31,.058,x,FLOOR+1.16,z);
      // Keep the umbrella open above eye level; overlapping inlaid slices
      // provide a small rounded canopy while the ground remains walkable.
      const shape=new THREE.ConeGeometry(1.34,.29,12).translate(x,FLOOR+2.32,z);
      bins.set('green',[shape]);
      add('brass',.095,.073,.095,x,FLOOR+2.503,z);
    }
  }
  for(const [key,parts] of bins){
    const geometry=mergeGeometries(parts);
    for(const part of parts)part.dispose();
    if(!geometry)continue;
    const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:palette[key],roughness:.78}));
    mesh.name=group.name+'-'+key;
    mesh.receiveShadow=true;
    group.add(mesh);
  }
}

// Solve anatomically in world space. A quaternion offset authored for the
// driver's upper leg produces sideways knees on some ambient outfits because
// the modular rest axes differ. A planted ankle and forward knee avoid that.
export function solveChesterSeatKnee(hip,ankle,forward,thigh,shin,target=new THREE.Vector3()){
  const to=ankle.clone().sub(hip);
  const actual=Math.max(.0001,to.length());
  const length=guard(actual,Math.abs(thigh-shin)+.0001,thigh+shin-.0001);
  const direction=to.multiplyScalar(1/actual);
  const along=(thigh*thigh-shin*shin+length*length)/(2*length);
  const elbow=Math.sqrt(Math.max(0,thigh*thigh-along*along));
  const bend=forward.clone().addScaledVector(direction,-forward.dot(direction)).normalize();
  return target.copy(hip).addScaledVector(direction,along).addScaledVector(bend,elbow);
}
const UNIT_QUAT=new THREE.Quaternion();
function aimVector(joint,before,after,mix,work){
  if(before.lengthSq()<.5||after.lengthSq()<.5)return;
  const rotation=work.q1.setFromUnitVectors(before,after);
  const world=joint.getWorldQuaternion(work.q2);
  const parent=joint.parent?joint.parent.getWorldQuaternion(work.q3):UNIT_QUAT;
  rotation.multiply(world).premultiply(parent.invert());
  joint.quaternion.slerp(rotation,mix);
  joint.updateWorldMatrix(true,true);
}
function plantLegs(rig,pose){
  const forward=rig.forward.set(Math.sin(pose.heading),0,Math.cos(pose.heading));
  for(const leg of rig.legs){
    const hip=leg.hip.getWorldPosition(rig.hipPosition);
    // Lateral stance stays inherited from the skeleton's pelvis width.
    const ankle=rig.ankle.copy(hip).addScaledVector(forward,.48);
    ankle.y=FLOOR+leg.standingAnkle;
    solveChesterSeatKnee(hip,ankle,forward,leg.thigh,leg.shin,rig.knee);
    const work=rig.work;
    aimVector(leg.hip,leg.knee.getWorldPosition(work.a).sub(hip).normalize(),
      work.b.copy(rig.knee).sub(hip).normalize(),pose.weight,work);

    const knee=leg.knee.getWorldPosition(work.c);
    // The shared rig is IK-like even in the exported GLB. FootL/FootR
    // hang from Root, not their knees; rotating a shin alone distorts
    // skin all the way to the old standing ankle. Plant that independent
    // foot as well as aiming each visible limb segment.
    aimVector(leg.knee,work.a.copy(leg.lowerAxis).applyQuaternion(leg.knee.getWorldQuaternion(work.q2)),
      work.b.copy(ankle).sub(knee).normalize(),pose.weight,work);
    if(leg.foot.parent){
      const local=leg.foot.parent.worldToLocal(work.a.copy(ankle));
      leg.foot.position.lerp(local,pose.weight);
      leg.foot.updateWorldMatrix(true,true);
    }
  }
}
function fitFigure(actor,dt,activity){
  const {figure,rig}=actor;
  if(!figure||!rig)return;
  for(const node of rig.nodes){
    node.bone.quaternion.copy(node.base);
    if(node.translation)node.bone.position.copy(node.translation);
  }
  const seat=actor.seat;
  const moving=actor.phase==='arriving'||actor.phase==='leaving';
  const role=moving?'walk':'idle';
  figure.setRole(role,{fade:seat?.phase==='sitting-down'?.29:.18});
  figure.mixer.update(dt);
  for(const node of rig.nodes){
    node.base.copy(node.bone.quaternion);
    if(node.translation)node.translation.copy(node.bone.position);
  }
  let x=actor.x,y=actor.y,z=actor.z,heading=actor.heading,pose=null;
  if(seat){
    pose=furnitureSeatPose(seat,rig.standingY,.079);
    ({x,z,heading}=pose);
    figure.lod.position.set(x,y,z);
    figure.lod.rotation.y=heading;
    figure.lod.updateMatrixWorld(true);
    y+=pose.pelvisY-rig.hip.getWorldPosition(rig.vector).y;
    if(activity){
      const t=activity.age;
      const pulse=.5-.5*Math.cos(t*7.1);
      const gesture=activity.speaking?.04+.07*pulse:.025+.041*Math.sin(t*3);
      if(rig.head)rig.head.rotateX(gesture);
      if(rig.chest)rig.chest.rotateY(activity.speaking?.038*Math.sin(t*4.6):.016*Math.sin(t*2.2));
      if(rig.arm&&activity.speaking){rig.arm.rotateX(-.10-.27*pulse);rig.arm.rotateZ(.08*pulse);}
    }
  }
  figure.lod.position.set(x,y,z);
  const yaw=figure.lod.rotation.y;
  figure.lod.rotation.y=seat?heading:yaw+Math.atan2(Math.sin(heading-yaw),Math.cos(heading-yaw))*Math.min(1,dt*8);
  figure.lod.updateMatrixWorld(true);
  if(pose)plantLegs(rig,pose);
  actor.hipY=rig.hip.getWorldPosition(rig.vector).y;
  actor.footY=rig.legs.map(leg=>leg.foot.getWorldPosition(rig.vector).y);
  actor.render={x,y,z,heading:figure.lod.rotation.y};
}

export function buildChesterSocialSeats({root,colliders,roads,load,mobile}){
  const venues=CHESTER_SOCIAL_SITES.filter(site=>chesterSocialSiteFits(site,colliders,roads))
    .map(site=>({site,age:0,speaker:null,actors:site.present.map((_,index)=>createChesterSeatActor(site,index))}));
  const people=new THREE.Group();people.name='chester-seated-pedestrians';root.add(people);
  for(const {site} of venues){
    mountFurniture(site,root);
    colliders.push(...site.colliders);
  }
  let disposed=false,reserved=null;
  function loadFigure(actor){
    if(!load||actor.figure||actor.pending||actor.failed||disposed)return;
    actor.pending=true;
    Promise.resolve().then(()=>load(actor.slot.outfit)).then(base=>{
      if(disposed||!base)return;
      const figure=createAuthoredFigure({resource:base,role:'idle',proxySeed:91+actor.index});
      figure.lod.name='chester-social-person-'+actor.slot.tag;
      figure.lod.autoUpdate=false;
      for(const level of figure.lod.levels)level.object.visible=level.object===figure.model;
      figure.lod.visible=false;
      figure.lod.position.set(actor.x,FLOOR,actor.z);
      figure.mixer.update(0);
      figure.lod.updateMatrixWorld(true);
      const byName=(...names)=>names.map(name=>figure.model.getObjectByName(name)).find(Boolean);
      const vector=new THREE.Vector3();
      const legs=['L','R'].map(side=>{
        const hip=byName('UpperLeg'+side),knee=byName('LowerLeg'+side),foot=byName('Foot'+side);
        if(!hip||!knee||!foot)return null;
        const world=node=>node.getWorldPosition(new THREE.Vector3());
        const upper=world(hip),lower=world(knee),ankle=world(foot);
        const lowerAxis=ankle.clone().sub(lower).normalize().applyQuaternion(knee.getWorldQuaternion(new THREE.Quaternion()).invert());
        return {hip,knee,foot,lowerAxis,thigh:upper.distanceTo(lower),
          shin:lower.distanceTo(ankle),standingAnkle:Math.max(.023,ankle.y-FLOOR)};
      }).filter(Boolean);
      const hip=legs[0]?.hip;
      if(legs.length!==2){actor.failed=true;figure.dispose();return;}
      const standingY=hip.getWorldPosition(vector).y-FLOOR;
      const head=byName('Head'),chest=byName('Chest','Body'),arm=byName('UpperArmR');
      const bodyParts=legs.flatMap(leg=>[leg.hip,leg.knee,leg.foot]);
      const nodes=[head,chest,arm,...bodyParts].filter(Boolean).map(bone=>({bone,base:bone.quaternion.clone(),
        translation:legs.some(leg=>leg.foot===bone)?bone.position.clone():null,
      }));
      actor.figure=figure;
      actor.rig={hip,standingY,vector,head,chest,arm,nodes,legs,
        forward:new THREE.Vector3(),hipPosition:new THREE.Vector3(),ankle:new THREE.Vector3(),
        knee:new THREE.Vector3(),
        work:{a:new THREE.Vector3(),b:new THREE.Vector3(),c:new THREE.Vector3(),
          q1:new THREE.Quaternion(),q2:new THREE.Quaternion(),q3:new THREE.Quaternion()},
      };
      people.add(figure.lod);
    }).catch(()=>{actor.failed=true;}).finally(()=>{actor.pending=false;});
  }
  return {
    reserveHangout(kind){reserved=chesterCrewHangoutSpec(kind===true?'chester':kind)?.site||null;},
    hangoutSeatClear(kind='chester'){
      const venue=venues.find(row=>row.site.id===chesterCrewHangoutSpec(kind)?.site);
      return !!venue&&!venue.actors.some(actor=>actor.figure&&actor.seat);
    },
    hangoutSite(kind='chester'){
      const spec=chesterCrewHangoutSpec(kind);
      const site=venues.find(row=>row.site.id===spec?.site)?.site;
      const [player,guest]=site?.present||[];
      if(!player||!guest)return null;
      return {id:site.id,label:spec.label,x:site.x,z:site.z,seatLabel:spec.seatLabel,
        seat:{...player.seat,id:spec.seatId,label:spec.seatLabel,kind:'sit'},
        guestStart:{...guest.start},guestApproach:{...guest.approach},guestSeat:{...guest.seat}};
    },
    update(dt,{focus,viewer,hour=12}){
      if(disposed)return 0;
      const nearest=venues.map(venue=>({venue,distance:Math.hypot(focus.x-venue.site.x,focus.z-venue.site.z)}))
        .filter(row=>row.distance<(mobile?23:33)).sort((a,b)=>a.distance-b.distance).slice(0,mobile?1:2);
      const visible=new Set(nearest.map(row=>row.venue));
      let rendered=0;
      for(const venue of venues){
        const nearby=visible.has(venue);
        const open=chesterSocialOpen(venue.site,hour);
        const held=reserved===venue.site.id;
        for(const actor of venue.actors){
          if(nearby&&open)loadFigure(actor);
          advanceChesterSeatActor(actor,dt,{hour,viewer,ready:nearby&&!held&&(!!actor.figure||!load)});
        }
        const [first,second]=venue.actors;
        venue.age=first?.phase==='seated'&&second?.phase==='seated'?venue.age+dt:0;
        venue.speaker=chesterTableConversation(first,second,venue.age);
        for(const actor of venue.actors){
          if(!actor.figure)continue;
          const on=nearby&&((open&&!held)||!['waiting','break'].includes(actor.phase));
          actor.figure.lod.visible=on;
          if(!on)continue;
          rendered++;
          const activity=venue.age?{age:venue.age,speaking:venue.speaker===actor.index}:null;
          fitFigure(actor,dt,activity);
        }
      }
      return rendered;
    },
    snapshot:()=>venues.flatMap(({site,actors,speaker})=>actors.map(actor=>({
      site:site.id,label:site.label,index:actor.index,phase:actor.phase,
      speaker:actor.index===speaker,sittings:actor.sittings,
      x:actor.render?.x??actor.x,z:actor.render?.z??actor.z,hipY:actor.hipY,footY:actor.footY,
      heading:actor.render?.heading??actor.heading,visible:!!actor.figure?.lod.visible,authored:!!actor.figure,
    }))),
    dispose(){
      disposed=true;
      for(const {actors} of venues)for(const actor of actors)actor.figure?.dispose();
      people.removeFromParent();
    },
  };
}
