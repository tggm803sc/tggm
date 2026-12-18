import * as THREE from 'three';
import { HOUSES, chesterResidentialLot } from '../life/neighborhood.js';
import { CHESTER_COURT, streetballCourtPerimeter } from './streetball-venues.js';
import { chesterFinish } from './chester-residential-materials.js';
import { chesterPlantGeometry } from './chester-vegetation.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(.5, .5, 1, 7);
const MAT = Object.fromEntries([
  ['walls','clapboard'], ['brick','brick'], ['roof','shingles'],
  ['ground','concrete'], ['trim',null], ['glazing',null],
].map(([type, finish])=>[type,new THREE.MeshStandardMaterial({
  color:0xffffff, roughness:type==='glazing'?.27:.91, metalness:type==='glazing'?.11:0,
  ...(finish?{map:chesterFinish(finish)}:{}),
})]));
const FENCE_MATERIAL = new THREE.LineBasicMaterial({color:0x858881, transparent:true, opacity:.67});
const GRASS_MATERIAL = new THREE.MeshStandardMaterial({color:0x81916b,map:chesterFinish('grass'),roughness:1});
const PLANT_MATERIAL = new THREE.MeshStandardMaterial({vertexColors:true,roughness:1});
const COLOR_WALLS = [0xb8bba5,0xe1d5b9,0xbcb5a7,0x989fae,0xcba38d];
const COLOR_DOORS = [0x403b36,0x464b33,0x394151,0x74483b,0x3b5548];
const HOUSE_W = 8.4, HOUSE_D = 8.5;
const HOUSE_H = 3.3, PORCH_D = 2.15, YARD_CLEAR = 6.8;
const COURT = streetballCourtPerimeter(CHESTER_COURT.id, .42);
const PARCEL_KEEP = [
  ...HOUSES.filter(row=>!row.player).map(row=>chesterResidentialLot(row).lot),
  {minX:-17,maxX:18,minZ:-43,maxZ:8},
  {minX:-86,maxX:92,minZ:14,maxZ:55}, // market, bus stops, approach aisles, and ball court
];
const aabb = (x,z,w,d,tag='',height)=>({
  minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,
  ...(height===undefined?{}:{minY:0,maxY:height}),tag,
});
const inside = (p,r,pad=0)=>p.x>=r.minX-pad&&p.x<=r.maxX+pad&&p.z>=r.minZ-pad&&p.z<=r.maxZ+pad;
const overlap = (a,b,pad=0)=>a.minX<b.maxX+pad&&a.maxX>b.minX-pad&&a.minZ<b.maxZ+pad&&a.maxZ>b.minZ-pad;
const samples = rect=>[rect.minX, (rect.minX+rect.maxX)/2, rect.maxX]
  .flatMap(x=>[rect.minZ,(rect.minZ+rect.maxZ)/2,rect.maxZ].map(z=>({x,z})));
const dist = (p,a,b)=>{
  const dx=b.x-a.x,dz=b.z-a.z, t=Math.max(0, Math.min(1, ((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz);
};
const mobile = settings=>!!settings?.mobile||settings?.detail==='low'||settings?.quality==='low';
const rectToGround = (rect, top)=>({...rect,y:top,top});

function houseFrame(x,z,yaw){
  const sin=Math.sin(yaw),cos=Math.cos(yaw);
  const position=(localX,localZ)=>({x:x+cos*localX+sin*localZ,z:z-sin*localX+cos*localZ});
  const bounds=(localX,localZ,w,d,tag,h)=>{
    const p=position(localX,localZ);
    return aabb(p.x,p.z,Math.abs(cos)*w+Math.abs(sin)*d,Math.abs(sin)*w+Math.abs(cos)*d,tag,h);
  };
  return {position,bounds};
}

export function planChesterResidentialArchitecture({roads=[],keepClear=[]}={}){
  const sources=roads.filter(r=>!r.via&&Number.isFinite(r.from?.x)&&Number.isFinite(r.from?.z)&&
    Number.isFinite(r.to?.x)&&Number.isFinite(r.to?.z)&&Number.isFinite(r.width));
  const lots=[];
  const candidates=sources.filter(r=>/saluda\b|^pine avenue$|^main street$/i.test(r.label??r.name??''));
  for(const road of candidates){
    const label=road.label??road.name;
    const dx=road.to.x-road.from.x,dz=road.to.z-road.from.z,len=Math.hypot(dx,dz);
    if(len<18)continue;
    const vx=dx/len,vz=dz/len;
    const isMain=/^main street$/i.test(label)&&Math.abs(road.from.z-12)<.1;
    const isPine=/^pine avenue$/i.test(label);
    for(let along=9.3;along<len-8;along+=isMain?16.:18.3){
      for(const side of isMain?[-1]:[-1,1]){
        const anchor={x:road.from.x+vx*along,z:road.from.z+vz*along};
        if(isMain&&(anchor.x<-150||anchor.x>161||Math.abs(anchor.x)<15))continue;
        const sx=-vz*side,sz=vx*side;
        const reach=road.width/2+(isMain?34:isPine?15.1:13.3);
        const x=anchor.x+sx*reach,z=anchor.z+sz*reach,yaw=Math.atan2(-sx,-sz);
        const frame=houseFrame(x,z,yaw);
        const envelope=frame.bounds(0,.35,HOUSE_W+2.1,HOUSE_D+PORCH_D+1.4);
        if([...keepClear,...PARCEL_KEEP,...lots.map(l=>l.envelope)].some(r=>overlap(envelope,r,1.65)))continue;
        if(sources.some(r=>r!==road&&samples(envelope).some(p=>dist(p,r.from,r.to)<r.width/2+2.4)))continue;
        const driveway=reach-road.width/2-HOUSE_D/2-.7;
        const driveStart=frame.position(HOUSE_W/2+.75,HOUSE_D/2+.7);
        const driveEnd=frame.position(HOUSE_W/2+.75,HOUSE_D/2+.7+driveway+.025);
        if(keepClear.some(r=>[driveStart,driveEnd].some(p=>inside(p,r,1.4))))continue;
        const driveCenter=frame.position(HOUSE_W/2+.75,HOUSE_D/2+.7+driveway/2);
        if(PARCEL_KEEP.some(r=>[driveStart,driveCenter,driveEnd].some(p=>inside(p,r,1.4))))continue;
        if(sources.some(r=>r!==road&&[driveStart,driveCenter,driveEnd].some(p=>dist(p,r.from,r.to)<r.width/2+1.5)))continue;
        lots.push({x,z,yaw,envelope,label,yard:frame.bounds(0,0,HOUSE_W+3,HOUSE_D+7),driveway,roadEdge:driveEnd});
      }
    }
  }
  return lots;
}

function propBatch(root){
  const groups=new Map();
  function push(kind,x,y,z,sx,sy,sz,color,{yaw=0,pitch=0,roll=0,cylinder=false}={}){
    const key=kind+(cylinder?'-round':'');
    if(!groups.has(key))groups.set(key,{kind,geo:cylinder?CYLINDER:BOX,props:[]});
    groups.get(key).props.push({x,y,z,sx,sy,sz,color,yaw,pitch,roll});
  }
  function finish(){
    for(const [key,{kind,geo,props}] of groups){
      const mesh=new THREE.InstancedMesh(geo,MAT[kind],props.length);
      mesh.name='chester-architecture-'+key;
      mesh.receiveShadow=true;
      const dummy=new THREE.Object3D(), paint=new THREE.Color();
      props.forEach((p,i)=>{
        dummy.position.set(p.x,p.y,p.z);dummy.scale.set(p.sx,p.sy,p.sz);
        dummy.rotation.set(p.pitch,p.yaw,p.roll,'YXZ');dummy.updateMatrix();
        mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,paint.set(p.color));
      });
      mesh.computeBoundingSphere();mesh.instanceMatrix.needsUpdate=true;
      root.add(mesh);
    }
  }
  return {push,finish};
}

function plantBatch(root,rows,settings,name){
  for(const species of ['oak','pine']){
    const instances=rows.filter(row=>row.species===species);
    if(!instances.length)continue;
    const geo=chesterPlantGeometry(species,{distant:mobile(settings)});
    const mesh=new THREE.InstancedMesh(geo,PLANT_MATERIAL,instances.length);
    mesh.name=name+'-'+species;
    const t=new THREE.Object3D();
    instances.forEach(({x,z,size,yaw},i)=>{
      t.position.set(x,.015,z);t.scale.set(size*.89,size,size*.89);t.rotation.y=yaw;t.updateMatrix();
      mesh.setMatrixAt(i,t.matrix);
    });
    mesh.computeBoundingSphere();mesh.instanceMatrix.needsUpdate=true;root.add(mesh);
  }
}

function encloseCourt(root, props, obstacles, settings){
  const {minX,maxX,minZ,maxZ}=COURT;
  const opening=CHESTER_COURT.x, gap=5.8;
  const lines=[];
  const panels=[
    [minX,minZ,opening-gap/2,minZ],[opening+gap/2,minZ,maxX,minZ],
    [minX,maxZ,maxX,maxZ],[minX,minZ,minX,maxZ],[maxX,minZ,maxX,maxZ],
  ];
  for(const [ax,az,bx,bz] of panels){
    const d=Math.hypot(bx-ax,bz-az), roll=0, yaw=Math.atan2(ax-bx,az-bz);
    const x=(ax+bx)/2,z=(az+bz)/2;
    const add=(px,py,pz,qx,qy,qz)=>lines.push(px,py,pz,qx,qy,qz);
    for(let i=0,steps=Math.ceil(d/3.4);i<=steps;i++){
      const t=i/steps;
      props.push('trim',ax+(bx-ax)*t,1.1,az+(bz-az)*t,.12,2.2,.12,0x3a453f,{cylinder:true});
    }
    for(const y of [.18,2.05])props.push('trim',x,y,z,.06,.06,d,0x4a5253,{yaw,roll});
    for(let a=0;a<d+.1;a+=mobile(settings)?.37:.28){
      for(const dir of [-1,1]){
        const lo=Math.max(0,a-.52), hi=Math.min(d,a+.52), t=lo/d, end=hi/d;
        add(ax+(bx-ax)*t,1.09+(lo-a)*dir*1.68,az+(bz-az)*t,
          ax+(bx-ax)*end,1.09+(hi-a)*dir*1.68,az+(bz-az)*end);
      }
    }
    obstacles.push(aabb(x,z,Math.abs(ax-bx)+.13,Math.abs(az-bz)+.13,'chester-park-fence',2.12));
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(lines,3));
  const fence=new THREE.LineSegments(g,FENCE_MATERIAL);
  fence.name='chester-park-chain-link';root.add(fence);
}

export function buildChesterResidentialArchitecture({roads=[],keepClear=[],settings={}}={}){
  const root=new THREE.Group();root.name='chester-residential-architecture';
  const colliders=[],grounds=[],buildings=[],trees=[];
  const lots=planChesterResidentialArchitecture({roads,keepClear});
  const props=propBatch(root);
  lots.forEach((lot,i)=>{
    const {x,z,yaw,driveway}=lot, frame=houseFrame(x,z,yaw), f=HOUSE_D/2;
    const {position}=frame, brick=i%4===3;
    const paint=COLOR_WALLS[i%COLOR_WALLS.length], door=COLOR_DOORS[i%COLOR_DOORS.length];
    const place=(kind,lx,y,lz,w,h,d,color,rotation={})=>{
      const p=position(lx,lz);
      props.push(kind,p.x,y,p.z,w,h,d,color,{yaw,...rotation});
    };
    place(brick?'brick':'walls',0,1.79,0,HOUSE_W,HOUSE_H-.44,HOUSE_D,paint);
    place('brick',0,.224,0,HOUSE_W+.075,.445,HOUSE_D+.07,0x9e7663);
    // Layered gable roof, eave boards, a capped brick chimney and porch canopy.
    const run=HOUSE_D/2+.36, rise=1.65, pitch=Math.atan2(rise,run);
    for(const side of [-1,1]){
      place('roof',0,HOUSE_H+rise/2,side*run/2,HOUSE_W+.72,.12,Math.hypot(run,rise),0x5b5652,{pitch:side*pitch});
      place('trim',0,HOUSE_H-.045,side*run,HOUSE_W+.59,.14,.1,0xd9d7c7);
      for(const x of [-HOUSE_W/2-.27,HOUSE_W/2+.27]){
        place('trim',x,HOUSE_H+rise/2,side*run/2,.105,.14,Math.hypot(run,rise),0xd9d7c7,{pitch:side*pitch});
      }
    }
    for(let n=1;n<=(mobile(settings)?5:9);n++){
      const count=mobile(settings)?5:9;
      const hh=rise/count;
      place(brick?'brick':'walls',0,HOUSE_H+hh*(n-.5),0,HOUSE_W+.01,hh+.01,HOUSE_D*(1-(n-.4)/count),paint);
    }
    place('brick',2.62,HOUSE_H+.95,-.98,.57,2.07,.51,0x80655a);
    place('trim',2.62,HOUSE_H+2.06,-.98,.69,.14,.62,0xa6a398);
    place('ground',0,.065,f+PORCH_D/2,HOUSE_W-.4,.13,PORCH_D,0xc2b49f);
    place('roof',0,2.87,f+PORCH_D/2,HOUSE_W-.3,.12,PORCH_D+.42,0xdeceb5,{pitch:.095});
    for(const x of [-3.55,3.55]){
      place('trim',x,1.42,f+PORCH_D-.2,.13,2.63,.13,0xf0e6cf);
      place('trim',x,.58,f+PORCH_D-.2,.19,1.1,.19,0xd3cbb5);
      place('trim',x*.72,.74,f+PORCH_D-.2,1.76,.067,.084,0xdfe1cb);
    }
    for(const x of [-2.44,2.44]){
      const ww=1.48;place('trim',x,1.68,f+.035,ww+.15,1.36,.11,0xece4d0);
      place('glazing',x,1.71,f+.099,ww,1.17,.04,0x556c70);
      place('glazing',x,1.96,f+.125,ww-.055,.34,.012,0x849caa);
      place('trim',x,1.70,f+.142,.045,1.22,.019,0xece4d0);
      place('trim',x,1.71,f+.143,ww,.042,.02,0xece4d0);
      for(const s of [-1,1])place('trim',x+s*.94,1.69,f+.068,.23,1.04,.066,door);
    }
    place('trim',0,1.19,f+.055,1.23,2.36,.095,0xede4d2);
    place('trim',0,1.14,f+.108,1.02,2.16,.078,door);
    place('glazing',0,1.85,f+.154,.61,.34,.029,0x9bb8b6);
    place('trim',.36,1.09,f+.161,.064,.064,.043,0xcab387);
    place('trim',.91,2.07,f+.16,.184,.26,.164,0x5a5248);
    place('glazing',.91,2.07,f+.257,.142,.177,.025,0xc7a574);
    place('ground',0,.024,f+PORCH_D+.78,1.52,.048,1.57,0xc7b89e);
    place('ground',HOUSE_W/2+.75,.007,f+.7+driveway/2,2.7,.051,driveway+.03,0xb8b0a0);
    place('ground',HOUSE_W/2+.75,.011,f+.17,2.7,.063,1.13,0xb8b0a0);
    // Short lot fencing stays away from both the footpath and the parking slab.
    const sectionX=-HOUSE_W/2-.98,sectionZ=-1.7;
    for(const y of [.36,.73])place('trim',sectionX,y,sectionZ,.071,.061,5.1,0xc0c0a9);
    for(let k=0;k<=7;k++)place('trim',sectionX,.47,sectionZ-2.52+k*.72,.092,.94,.13,0xc0c0a9);
    colliders.push(frame.bounds(0,0,HOUSE_W,HOUSE_D,'chester-residential-house',4.99));
    colliders.push(frame.bounds(sectionX,sectionZ,.12,5.24,'chester-residential-fence',.98));
    for(const x of [-3.55,3.55])colliders.push(frame.bounds(x,f+PORCH_D-.2,.20,.20,'chester-residential-porch-post',2.83));
    grounds.push(rectToGround(frame.bounds(0,f+PORCH_D/2,HOUSE_W-.4,PORCH_D,'chester-residential-porch'),.13));
    buildings.push({x,z,w:lot.envelope.maxX-lot.envelope.minX,d:lot.envelope.maxZ-lot.envelope.minZ,
      label:lot.label+' residence'});
    const treeLoc=position(-HOUSE_W/2-2.9,-HOUSE_D/2-2.75);
    if(![...keepClear,...PARCEL_KEEP,...lots.map(l=>l.envelope)].some(r=>inside(treeLoc,r,1.1))&&
      !roads.some(r=>r.from&&r.to&&dist(treeLoc,r.from,r.to)<r.width/2+2.5)&&
      !trees.some(o=>Math.hypot(o.x-treeLoc.x,o.z-treeLoc.z)<6)){
      trees.push({...treeLoc,species:i%3===0?'pine':'oak',size:8+i%5*.65,yaw:i*1.13});
      colliders.push(aabb(treeLoc.x,treeLoc.z,.56,.56,'chester-residential-tree',8.2));
    }
    if(i%2===0){
      const lampZ=YARD_CLEAR*.86+driveway,lampX=-3.9;
      const m=position(lampX,lampZ);
      if(!keepClear.some(rect=>inside(m,rect,.4))&&!roads.some(r=>r.from&&r.to&&dist(m,r.from,r.to)<r.width/2+1.35)){
        place('trim',lampX,1.58,lampZ,.17,3.16,.17,0x303e40,{cylinder:true});
        place('glazing',lampX,3.31,lampZ,.23,.28,.23,0xd8b172);
        place('trim',lampX,3.49,lampZ,.27,.1,.27,0x303e40);
        colliders.push(aabb(m.x,m.z,.19,.19,'chester-residential-lamp',3.53));
      }
    }
  });
  encloseCourt(root,props,colliders,settings);
  plantBatch(root,trees,settings,'chester-residential-canopy');
  props.finish();
  return {root,colliders,grounds,buildings,lots,trees};
}

/** Layer the existing lake/forest scene; do not change its trails, dock, collision or activity rules. */
export function buildChesterParkForestArchitecture({trail=[],keepClear=[],settings={}}={}){
  const root=new THREE.Group(); root.name='chester-park-lakeshore-architecture';
  const trees=[],colliders=[];
  const rows=[[-105,-123,-105,-31],[102,-128,102,-27],[-84,-148,88,-148],[-84,-13,-13,-13],[33,-13,91,-13]];
  const avoid=[
    {minX:-94,maxX:93,minZ:-137,maxZ:-21},
    {minX:-14,maxX:35,minZ:-26,maxZ:20},
  ];
  const step=mobile(settings)?9.2:6.6;
  for(const [index,[x0,z0,x1,z1]] of rows.entries()){
    const dx=x1-x0,dz=z1-z0,n=Math.hypot(dx,dz), nx=-dz/n,nz=dx/n;
    for(let along=0;along<=n+.0001;along+=step){
      const t=along/n, p={x:x0+dx*t+nx*Math.sin(index+along*.27)*2.9,z:z0+dz*t+nz*Math.sin(index+along*.27)*2.9};
      if(avoid.some(r=>inside(p,r))||keepClear.some(r=>inside(p,r,.93))||
        trail.slice(1).some((b,i)=>dist(p,trail[i],b)<5.5)||trees.some(tree=>Math.hypot(tree.x-p.x,tree.z-p.z)<5))continue;
      const seed=index+Math.floor(along/step), size=7.4+(seed%6)*.75;
      trees.push({...p,size,species:seed%6===0?'oak':'pine',yaw:seed*1.78});
      colliders.push(aabb(p.x,p.z,.56,.56,'chester-state-park-wooded-shore',size));
    }
  }
  for(const rect of [{minX:-114,maxX:-96,minZ:-127,maxZ:-36},{minX:97,maxX:111,minZ:-127,maxZ:-37}]){
    const verge=new THREE.Mesh(BOX,GRASS_MATERIAL);
    verge.name='chester-park-lakeshore-forest-floor';
    verge.position.set((rect.minX+rect.maxX)/2,0,(rect.minZ+rect.maxZ)/2);
    verge.scale.set(rect.maxX-rect.minX,.018,rect.maxZ-rect.minZ);
    root.add(verge);
  }
  plantBatch(root,trees,settings,'chester-park-lakeshore-canopy');
  return {root,colliders,grounds:[],trees};
}
