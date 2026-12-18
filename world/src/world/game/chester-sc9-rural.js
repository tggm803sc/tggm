import { PALMETTO_BAY, PALMETTO_PRICE } from './palmetto-pump.js';
import * as THREE from 'three';
import { buildPalmettoMarket } from './roadside-food.js';
import { box, material, readableSignMaterial } from './meshes.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { chesterFinish } from './chester-residential-materials.js';
import { CHESTER_SC9_POINTS,SC9_ENTRY_X,SC9_EXIT_X,SC9_WIDTH,sc9LanePoints,sc9PointAt } from '../life/chester-sc9-route.js';
import { chesterPlantGeometry } from './chester-vegetation.js';
import { buildChesterNpcVehicle } from './chester-traffic-fleet.js';

const color=(value,pattern=null)=>material(value,{roughness:.92,map:pattern?chesterFinish(pattern):null});
const grass=color('#a7b38e','grass'), gravel=color('#989085','aggregate');
const frame=color('#485052'), siding=color('#dbd3b4','clapboard'), brick=color('#ba957d','brick');
const roof=color('#6f6d69','shingles'), glass=color('#38565d');
const edge=new THREE.MeshBasicMaterial({color:'#e5dfc8',toneMapped:false});
const stripe=new THREE.MeshBasicMaterial({color:'#e8bf59',toneMapped:false});

function band(lo,hi,y,first=0,last=CHESTER_SC9_POINTS.length){
  const a=sc9LanePoints(lo).slice(first,last), b=sc9LanePoints(hi).slice(first,last);
  const p=[], uv=[], ids=[];
  a.forEach((left,i)=>{
    for(const q of [left,b[i]]){p.push(q.x,y,q.z);uv.push(q.x/5,q.z/5);}
    if(i){let v=i*2;ids.push(v-2,v-1,v,v-1,v+1,v);}
  });
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(ids);g.computeVertexNormals();return g;
}
function groupMesh(parent,name,mat,parts){
  const geo=parts.length===1?parts[0]:mergeGeometries(parts);
  if(parts.length>1)parts.forEach(p=>p.dispose());
  const mesh=new THREE.Mesh(geo,mat);mesh.name=name;mesh.receiveShadow=true;parent.add(mesh);return mesh;
}
function plaque(root,name,label,x,y,z,w,h,yaw=0,bg='#245438'){
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),readableSignMaterial(label,{bg,width:512,height:160}));
  mesh.name=name;mesh.userData.tggSignText=label;mesh.position.set(x,y,z);mesh.rotation.y=yaw;
  root.add(mesh);
}
function trees(parent,points,kind){
  const geometry=chesterPlantGeometry(kind,{distant:true});
  const leaves=new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:1});
  const mesh=new THREE.InstancedMesh(geometry,leaves,points.length),o=new THREE.Object3D();
  for(let i=0;i<points.length;i++){
    const [x,z,h]=points[i];
    o.position.set(x,0,z);o.scale.set(h*.82,h,h*.82);o.rotation.y=i*.81;o.updateMatrix();mesh.setMatrixAt(i,o.matrix);
  }
  mesh.computeBoundingSphere();mesh.name='sc9-rural-'+kind;parent.add(mesh);
}
export function buildChesterRuralApproach(roadMat,{clearings=[]}={}){
  const root=new THREE.Group();root.name='chester-sc9-rural-approach';
  const half=SC9_WIDTH*.5;
  groupMesh(root,'sc9-rural-asphalt',roadMat,[band(-half,half,.06)]);
  groupMesh(root,'sc9-rural-verge',grass,[band(-165,165,-.028)]);
  groupMesh(root,'sc9-rural-shoulders',gravel,[band(-half-1.8,-half,.03),band(half,half+1.8,.03)]);
  const white=[band(-half+.28,-half+.41,.075),band(half-.41,half-.28,.075)];
  groupMesh(root,'sc9-rural-road-edges',edge,white);
  groupMesh(root,'sc9-rural-centre-line',stripe,[band(-.19,-.09,.075),band(.09,.19,.075)]);
  const colliders=[], grounds=[], buildings=[], milestones=[], roadsideFood=[];
  const parts=new Map();
  function prop(m,w,h,d,x,y,z,yaw=0){
    const geo=new THREE.BoxGeometry(w,h,d).rotateY(yaw).translate(x,y,z);
    if(!parts.has(m))parts.set(m,[]);
    parts.get(m).push(geo);
  }
  for(let i=1;i<CHESTER_SC9_POINTS.length;i++){
    const a=CHESTER_SC9_POINTS[i-1],b=CHESTER_SC9_POINTS[i];
    for(let n=0,steps=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/7);n<=steps;n++){
      const t=n/steps,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;
      grounds.push({minX:x-4,maxX:x+4,minZ:z-6,maxZ:z+6,top:.06,y:.06,tag:'sc9-rural-pavement'});
    }
  }
  for(const [offset,side,name] of [
    [202,-1,'CAROLINA PRODUCE'],[475,1,'PIEDMONT FARM SUPPLY'],
    [612,1,'PALMETTO FUEL & GO'],[743,-1,'LANCASTER SERVICE'],[1018,1,'TGG SPECTRUM INTERNET'],
    [1092,-1,'EXIT 65 TIRE & MARKET'],
  ]){
    const p=sc9PointAt(SC9_ENTRY_X+offset);
    const x=p.x,z=p.z+side*22;
    const storefront=name.startsWith('TGG');
    const fuel=name==='PALMETTO FUEL & GO';
    const h=3.7,w=15,d=8;
    if(!fuel) prop(storefront?brick:siding,w,h,d,x,h*.5,z);
    prop(roof,w+.55,.28,d+.55,x,h+.13,z);
    prop(gravel,24,.075,10,x,.022,z-side*6.8);
    const front=z-side*(d*.5+.065),yaw=side>0?Math.PI:0;
    prop(frame,w*.72,.9,.17,x,2.92,front);
    for(const k of [-1,1])prop(glass,3.0,1.22,.094,x+k*4,1.86,front-side*.12);
    plaque(root,'sc9-frontage-sign-'+offset,name,x,2.91,front-side*.102,10,.72,yaw,storefront?'#263d61':'#3d4b3b');
    if(!fuel) colliders.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,minY:0,maxY:h,tag:'sc9-rural-store'});
    else {
      const market=buildPalmettoMarket(root,{x,z,side});
      colliders.push(...market.colliders); grounds.push(...market.grounds);
      roadsideFood.push(...market.points);
      // Give the car a paved turnoff onto both ends of the existing forecourt.
      for(const dx of [-9.1,9.1]){
        const laneZ=p.z+side*8.1;
        prop(gravel,4.4,.082,9.7,x+dx,.043,laneZ);
        grounds.push({minX:x+dx-2.2,maxX:x+dx+2.2,minZ:laneZ-4.85,maxZ:laneZ+4.85,top:.084,y:.084,tag:'palmetto-entry'});
      }
      grounds.push({minX:x-11.5,maxX:x+11.5,minZ:z-side*9-6,maxZ:z-side*9+6,top:.057,y:.057,tag:'palmetto-forecourt'});
    }
    buildings.push({x,z,w,d,label:name});
    if(fuel){
      // Keep the pumps and all four canopy pillars on the forecourt,
      // outside the signed shoulder and separate from the through lanes.
      const forecourt=z-side*9;
      const red=color('#a53f32'), pump=color('#c8c8b8'), screen=color('#334c53');
      // The owned car pulls into a level, marked bay from the shoulder.
      grounds.push({minX:x-11.5,maxX:x+11.5,minZ:forecourt-8.25,maxZ:forecourt+6,top:.058,y:.058,tag:'palmetto-forecourt'});
      prop(gravel,23,.07,14.25,x,.023,forecourt-1.125);
      for(const dz of [-1.3,1.3]) prop(edge,5.5,.015,.11,PALMETTO_BAY.x,.067,PALMETTO_BAY.z+dz);
      plaque(root,'palmetto-game-pump',`REGULAR · $${PALMETTO_PRICE} / GAL`,x,1.16,forecourt-.34,1.0,.27,Math.PI,'#28373a');

      prop(frame,16,0.26,5.8,x,3.85,forecourt);
      prop(red,16.1,.34,.16,x,3.68,forecourt-side*2.95);
      for(const dx of [-6,6]){
        for(const dz of [-2,2]){
          prop(frame,.28,3.75,.28,x+dx,1.86,forecourt+dz);
          colliders.push({minX:x+dx-.14,maxX:x+dx+.14,minZ:forecourt+dz-.14,maxZ:forecourt+dz+.14,maxY:3.75,tag:'sc9-fuel-canopy-post'});
        }
      }
      for(const dx of [-3.5,0,3.5]){
        prop(pump,.75,1.5,.53,x+dx,.76,forecourt);
        prop(screen,.46,.28,.10,x+dx,1.16,forecourt-side*.30);
        colliders.push({minX:x+dx-.38,maxX:x+dx+.38,minZ:forecourt-.27,maxZ:forecourt+.27,maxY:1.5,tag:'sc9-fuel-pump'});
      }
      const hose = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x+.31,1.24,forecourt-.16),
        new THREE.Vector3(x+.56,.46,forecourt-.18),
        new THREE.Vector3(x+.41,.34,forecourt-.35),
        new THREE.Vector3(x+.31,.91,forecourt-.46),
      ]);
      if(!parts.has(frame))parts.set(frame,[]);
      parts.get(frame).push(new THREE.TubeGeometry(hose,11,.028,5,false));
      prop(red,.10,.28,.13,x+.31,.96,forecourt-.46,.32);
      plaque(root,'sc9-fuel-canopy-sign','PALMETTO FUEL & GO',x,3.68,forecourt-side*3.05,8,.55,yaw,'#84382e');
      prop(frame,.15,2.8,.16,x-11,1.4,forecourt);
      plaque(root,'sc9-fuel-totem','GAS · MARKET',x-11,2.75,forecourt-side*.10,2.3,.68,yaw,'#84382e');
    }
    if(storefront){
      const van=buildChesterNpcVehicle({kind:'van',color:'#e1e4d9'});
      van.name='tgg-spectrum-internet-service-van';van.position.set(x+7,.075,z-side*7.9);van.rotation.y=Math.PI/2;
      plaque(van,'tgg-spectrum-van-panel','TGG SPECTRUM\nINTERNET',1.04,1.55,-.6,2.40,.53,Math.PI/2,'#263d61');
      root.add(van);colliders.push({minX:x+4.5,maxX:x+9.5,minZ:z-side*7.9-1,maxZ:z-side*7.9+1,minY:0,maxY:2.3,tag:'sc9-parked-service-van'});
    }
  }
  for(const [x,miles] of [[266,10],[510,8],[736,6],[962,4],[1190,2]]){
    const p=sc9PointAt(x),z=p.z-8;
    prop(frame,.12,1.8,.12,x,.9,z);
    plaque(root,'sc9-distance-'+miles,'SC-9 EAST\nEXIT 65 · '+miles+' MI',x,1.84,z,1.65,.63,-Math.PI/2);
    milestones.push({x,z:p.z,label:'Lancaster Hwy · Exit 65'});
  }
  for(const [mat,list] of parts)groupMesh(root,'sc9-rural-details',mat,list);
  for(let base=SC9_ENTRY_X+50;base<SC9_EXIT_X-92;base+=180){
    const oaks=[],pines=[];
    for(let n=0;n<34;n++){
      const x=base+n*5.3;
      if(x>SC9_EXIT_X-92)break;
      const p=sc9PointAt(x),side=n%2===0?1:-1;
      const z=p.z+side*(36+17*(1+Math.sin(n*4.61)));
      const crown=5; // leave space for full branch/foliage envelope
      if(clearings.some(a=>x+crown>=a.minX&&x-crown<=a.maxX&&z+crown>=a.minZ&&z-crown<=a.maxZ))continue;
      (n%3===0?oaks:pines).push([x,z,5.4+Math.sin(n*2.37)*2.2]);
    }
    trees(root,oaks,'oak');trees(root,pines,'pine');
  }
  return {root,grounds,colliders,buildings,milestones,roadsideFood};
}
