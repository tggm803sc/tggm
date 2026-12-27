/** Architectural infill along the existing, compressed downtown road graph.
 * Places authored shop shells on vacant setbacks, not surveyed properties.
 * Keep the authored courthouse and business entrance walkways clear. */
import * as THREE from 'three';
import { readableSignMaterial } from './meshes.js';
import { buildChesterNpcVehicle } from './chester-traffic-fleet.js';
import { chesterFinish, projectChesterUV } from './chester-residential-materials.js';
import { CHESTER_DOWNTOWN_BOUNDS,planChesterDowntown } from '../geo/chester-downtown.js';
import { infillOverlapsRoad } from '../geo/chester-downtown-infill.js';

const HISTORIC_CLEAR=Object.freeze([
  {minX:-225,maxX:-194,minZ:-185,maxZ:-158},
  {minX:-103,maxX:-69,minZ:-174,maxZ:-146},
]);
const STREETS=new Set(['Main Street','Gadsden Street']);
const overlap=(a,b,margin=0)=>a.minX<b.maxX+margin&&a.maxX>b.minX-margin&&a.minZ<b.maxZ+margin&&a.maxZ>b.minZ-margin;
function placement(road, along, side, offset, width, depth){
  const length=Math.hypot(road.to.x-road.from.x,road.to.z-road.from.z);
  const tx=(road.to.x-road.from.x)/length,tz=(road.to.z-road.from.z)/length;
  const x=road.from.x+tx*along-tz*side*offset,z=road.from.z+tz*along+tx*side*offset;
  // Local +Z faces the street. Local X is the direction along the storefront.
  const yaw=Math.atan2(tz*side,-tx*side),hw=(Math.abs(tx)*width+Math.abs(tz)*depth)/2,
    hd=(Math.abs(tz)*width+Math.abs(tx)*depth)/2;
  return {x,z,yaw,width,depth,bounds:{minX:x-hw,maxX:x+hw,minZ:z-hd,maxZ:z+hd}};
}

export function planChesterArchitectureDowntown({roads=planChesterDowntown(),colliders=[],keepClear=[],mobile=false}={}){
  const rows=[],walks=[],lamps=[],parked=[];
  const protectedLots=[...HISTORIC_CLEAR,...keepClear,...colliders];
  const inBounds=o=>o.minX>=CHESTER_DOWNTOWN_BOUNDS.minX&&o.maxX<=CHESTER_DOWNTOWN_BOUNDS.maxX&&
    o.minZ>=CHESTER_DOWNTOWN_BOUNDS.minZ&&o.maxZ<=CHESTER_DOWNTOWN_BOUNDS.maxZ;
  const open=(o,other=protectedLots,pad=.12)=>inBounds(o)&&!other.some(b=>overlap(o,b,pad));
  const streets=roads.filter(r=>STREETS.has(r.label));
  for(const road of streets){
    const extent=Math.hypot(road.to.x-road.from.x,road.to.z-road.from.z);
    if(extent<12.7)continue;
    for(const side of [-1,1]){
      const main=road.label==='Main Street';
      const width=main?5.9:7.25,depth=main?5.75:6.8;
      const begin=4+width/2,end=extent-4-width/2;
      // Main curves sharply around the town square; choose the shallowest
      // legal setback for each proposed bay rather than painting over the
      // junction protections. The long Gadsden blocks remain on one setback.
      for(let offset=begin;offset<=end+.01;offset+=width+.13){
        for(const setback of (main?[12.2,15,17,20]:[road.width/2+6.05+depth/2,road.width/2+8.45+depth/2])){
          const lot=placement(road,offset,side,setback,width,depth);
          const role=placement(road,offset,side,setback-.52,width+.22,depth+1.12);
          if(!open(role.bounds,[...protectedLots,...rows.map(b=>b.envelope)],.06)||
            roads.some(r=>infillOverlapsRoad(role.bounds,r)))continue;
          rows.push({...lot,envelope:role.bounds,street:road.label,
            kind:rows.length%4===2?'limestone':'brick',height:6.0+(rows.length%4)*.42});
          const walkOffset=setback-depth/2-1.99,walkDepth=Math.min(3.65,walkOffset-road.width/2-1.9);
          for(let dx=-width/2+.51;dx<=width/2-.5;dx+=1){
            const tile=placement(road,offset+dx,side,walkOffset,.99,walkDepth);
            if(open(tile.bounds)&&!roads.some(r=>r!==road&&infillOverlapsRoad(tile.bounds,r)))walks.push(tile);
          }
          break;
        }
      }
      // Parallel curb parking on the separate paved bay, never on Main or
      // Gadsden itself. Check corners and intersections before placing cars.
      if(extent>24&&parked.length<(mobile?5:9)){
        for(const offset of [extent*.42,extent*.64]){
          const bay=placement(road,offset,side,road.width/2+2.47,5.05,2.28);
          const clearBounds=[...protectedLots,...parked.map(b=>b.bounds)];
          if(!open(bay.bounds,clearBounds,.15)||roads.some(r=>r!==road&&infillOverlapsRoad(bay.bounds,r)))continue;
          parked.push(bay);break;
        }
      }
      if(extent>18&&lamps.length<(mobile?12:20)){
        const lamp=placement(road,extent*.5,side,road.width/2+3.94,.55,.55);
        if(open(lamp.bounds,[...protectedLots,...parked.map(p=>p.bounds)],.12)&&
          !roads.some(r=>r!==road&&infillOverlapsRoad(lamp.bounds,r)))lamps.push(lamp);
      }
    }
  }
  // Keep the Studio walk-up on Gadsden. The chosen facade faces a genuine
  // paved path; the reserved point cannot land in another shell or lamp.
  const studio=rows.find(row=>{
    if(row.street!=='Gadsden Street')return false;
    const reach=row.depth/2+1.3;
    const x=row.x+Math.sin(row.yaw)*reach,z=row.z+Math.cos(row.yaw)*reach;
    return open({minX:x-.55,maxX:x+.55,minZ:z-.55,maxZ:z+.55},
      [...protectedLots,...parked.map(p=>p.bounds),...lamps.map(p=>p.bounds),
        ...rows.filter(b=>b!==row).map(b=>b.bounds)])&&
      !roads.some(r=>infillOverlapsRoad({minX:x,minZ:z,maxX:x,maxZ:z},r));
  });
  const studioDoor=studio?{
    x:studio.x+Math.sin(studio.yaw)*(studio.depth/2+1.3),
    z:studio.z+Math.cos(studio.yaw)*(studio.depth/2+1.3),
    radius:1.15,heading:studio.yaw+Math.PI,
  }:null;
  return {rows,walks,lamps,parked,studio,studioDoor};
}

const unitBox=new THREE.BoxGeometry(1,1,1);
const shellBox=unitBox.clone();
// In the scaled wall instance, preserve the 3 courses horizontally and
// 6 vertically per metre-size repeat rather than one stamp per building.
projectChesterUV(shellBox,1/5,1/10);
const walkBox=unitBox.clone();
projectChesterUV(walkBox,1/2);
const mats={
  brick:new THREE.MeshStandardMaterial({map:chesterFinish('brick'),roughness:.89}),
  limestone:new THREE.MeshStandardMaterial({map:chesterFinish('limestone'),roughness:.92}),
  paving:new THREE.MeshStandardMaterial({map:chesterFinish('brick'),roughness:.95}),
  metal:new THREE.MeshStandardMaterial({roughness:.76}),
  glass:new THREE.MeshStandardMaterial({roughness:.33,metalness:.19}),
  lamp:new THREE.MeshStandardMaterial({color:'#fff2c1',emissive:'#d79a4d',emissiveIntensity:.22}),
};
function dress(root,plans){
  const bins=Object.fromEntries(Object.keys(mats).map(k=>[k,[]]));
  const part=(kind,p,w,h,d,x,y,z,color,yaw=0,pitch=0)=>bins[kind].push({p,w,h,d,x,y,z,color,yaw,pitch});
  const limestone=['#d1c0a7','#ddc9ac','#b8a991'],brick=['#a26553','#914a3e','#ad7160'];
  for(const [i,row] of plans.rows.entries()){
    const {width:w,depth:d,height:h}=row,f=d/2,scale=w/7.25;
    const wall=(row.kind==='brick'?brick:limestone)[i%3],trim=row.kind==='brick'?'#cab99e':'#a28a72';
    part(row.kind,row,w,h,d,0,h/2,0,wall);
    part('metal',row,w+.2,.22,d+.2,0,h+.02,0,trim);
    part('metal',row,w+.1,.17,.2,0,h-.43,f+.07,trim);
    part('metal',row,w+.12,.19,.24,0,3.04,f+.088,trim);
    part('metal',row,w+.12,.19,.18,0,.19,f+.06,'#938478');
    for(const x of [-2.34*scale,0,2.34*scale]){
      part('metal',row,1.46,1.85,.13,x,4.47,f+.057,trim);
      part('glass',row,1.22,1.56,.06,x,4.47,f+.145,'#496269');
      part('metal',row,.058,1.59,.082,x,4.47,f+.183,trim);
      part('metal',row,1.51,.10,.25,x,3.65,f+.14,trim);
    }
    for(const x of [-2.07*scale,2.07*scale]){
      part('metal',row,2.25,2.02,.14,x,1.47,f+.065,'#453c36');
      part('glass',row,2.05,1.80,.073,x,1.47,f+.15,i%2?'#547078':'#506465');
      part('glass',row,1.8,.19,.014,x,2.06,f+.194,'#8aa2a0');
      part('metal',row,.06,1.8,.05,x,1.47,f+.2,'#694b3b');
    }
    // Local original Annex glazing: add only five non-solid sash rails to the
    // existing metal instance batch. No new draw, material, map, collider or door.
    if(row===plans.studio){
      for(const x of [-2.34*scale,0,2.34*scale])
        part('metal',row,1.22,.058,.076,x,4.47,f+.185,trim);
      for(const x of [-2.07*scale,2.07*scale])
        part('metal',row,2.05,.052,.058,x,1.95,f+.201,'#694b3b');
    }
    part('metal',row,1.42,2.28,.16,0,1.14,f+.07,'#514234');
    part('glass',row,1.14,1.92,.051,0,1.11,f+.178,'#42636b');
    part('metal',row,.067,.06,.11,.41,1.0,f+.205,'#b79565');
    const canvas=['#536852','#a37745','#75463b','#466176'][i%4];
    part('metal',row,w-.74,.12,1.02,0,2.85,f+.51,canvas,0,.21);
    part('metal',row,w-.74,.18,.1,0,2.65,f+1.02,canvas);
    for(const x of [-w*.37,w*.37])part('metal',row,.075,.071,1.0,x,2.67,f+.53,'#453d35');
  }
  for(const row of plans.walks)part('paving',row,row.width,.08,row.depth,0,.033,0,'#b48a6e');
  for(const row of plans.parked){
    part('metal',row,row.width,.058,row.depth,0,.021,0,'#747772');
    for(const sign of [-1,1])part('metal',row,.075,.01,2.13,sign*(row.width/2-.13),.057,0,'#c9ba9a');
  }
  for(const row of plans.lamps){
    part('metal',row,.38,.12,.38,0,.06,0,'#393c35');
    part('metal',row,.114,2.92,.114,0,1.53,0,'#353e35');
    part('metal',row,.36,.14,.33,0,3.08,0,'#354038');
    part('lamp',row,.23,.29,.23,0,3.18,0,'#fff2c1');
    part('metal',row,.34,.09,.31,0,3.36,0,'#354038');
  }
  const basis=new THREE.Object3D(),object=new THREE.Object3D(),m=new THREE.Matrix4();
  for(const [kind,parts] of Object.entries(bins)){
    if(!parts.length)continue;
    const geometry=kind==='brick'||kind==='limestone'?shellBox:kind==='paving'?walkBox:unitBox;
    const inst=new THREE.InstancedMesh(geometry,mats[kind],parts.length);
    inst.name='chester-downtown-architecture-'+kind;
    inst.receiveShadow=true;
    parts.forEach(({p,w,h,d,x,y,z,color,yaw,pitch},i)=>{
      basis.position.set(p.x,0,p.z);basis.rotation.y=p.yaw;basis.updateMatrix();
      object.position.set(x,y,z);object.rotation.set(pitch,yaw,0);object.scale.set(w,h,d);object.updateMatrix();
      m.multiplyMatrices(basis.matrix,object.matrix);inst.setMatrixAt(i,m);inst.setColorAt(i,new THREE.Color(color));
    });
    inst.computeBoundingSphere();root.add(inst);
  }
}

export function buildChesterArchitectureDowntown(options={}){
  const plan=planChesterArchitectureDowntown(options);
  const root=new THREE.Group();root.name='chester-downtown-architecture';
  dress(root,plan);
  if(plan.studio){
    const shop=plan.studio;
    const label='STUDIO 808 • CHESTER ANNEX';
    const sign=new THREE.Mesh(new THREE.PlaneGeometry(5.35,.64),
      readableSignMaterial(label,{bg:'#2d4544',fg:'#f8dfac',width:512,height:80}));
    sign.name='chester-studio-808-annex-sign';sign.userData.tggSignText=label;
    sign.rotation.y=shop.yaw;
    sign.position.set(shop.x+Math.sin(shop.yaw)*(shop.depth/2+.218),3.25,
      shop.z+Math.cos(shop.yaw)*(shop.depth/2+.218));
    root.add(sign);
  }
  for(const [i,p] of plan.parked.entries()){
    const car=buildChesterNpcVehicle({kind:'saloon',color:['#695143','#456067','#8c8e88'][i%3]});
    car.name='chester-historic-curb-car';car.position.set(p.x,.054,p.z);car.rotation.y=p.yaw+Math.PI/2;root.add(car);
  }
  return {root,plan,studioDoor:plan.studioDoor,colliders:[
    ...plan.rows.map(b=>({...b.bounds,minY:0,maxY:b.height,tag:'chester-historic-shop-shell'})),
    ...plan.parked.map(b=>({...b.bounds,minY:0,maxY:1.65,tag:'chester-historic-parked-car'})),
    ...plan.lamps.map(b=>({...b.bounds,minY:0,maxY:3.4,tag:'chester-historic-vintage-lamp'})),
  ]};
}
