import * as THREE from 'three';
import { SC9_ENTRY_X, sc9PointAt } from '../life/chester-sc9-route.js';
import { readableSignMaterial } from './meshes.js';

const rural=[
  [102,-1,'Pine Needle Diner','diner'],
  [270,1,'Chester Feed & Seed','barn'],
  [426,-1,'White Oak Farm','barn'], // west of Cochran's shopfronts and both paved connections
  [819,1,'Lancaster Tire & Auto','shop'],
  [1010,-1,'Catawba Freight Exchange','park'],
];
const interstate=[
  [402,1,'Piedmont Equipment','shop'],
  [548,1,'Catawba Industrial Park','park'],
  [675,-1,'Crossroads Diner','diner'],
  [784,1,'State Line Logistics','park'],
  [926,-1,'Queen City Trade Center','park'],
];
const palette={diner:['#d6b582','#313e43','#d55048'],barn:['#8c4739','#525551','#b99c78'],
  shop:['#b3a08b','#4b5558','#62827e'],park:['#a9ada8','#39474d','#ab9e78']};
const toNormal=(x,z)=>{const l=Math.hypot(x,z);return {x:x/l,z:z/l};};

/** Setback is measured perpendicular to the same authored SC-9 centreline.
 * I-77 puts these parcels beyond the main, service and transition decks. */
export function planCorridorRoadsideLandmarks(area){
  if(area==='sc9')return rural.map(([metres,side,label,kind])=>{
    const at=SC9_ENTRY_X+metres,p=sc9PointAt(at),before=sc9PointAt(at-2),after=sc9PointAt(at+2);
    const normal=toNormal(-(after.z-before.z),after.x-before.x);
    const distance=kind==='park'?54:42;
    return {area,label,kind,side,station:at,x:p.x+side*normal.x*distance,z:p.z+side*normal.z*distance,
      facing:Math.atan2(-side*normal.x,-side*normal.z),setback:distance};
  });
  if(area==='i77')return interstate.map(([z,side,label,kind])=>({
    area,label,kind,side,station:z,x:side===1?88:-82,z,
    facing:side===1?-Math.PI/2:Math.PI/2,setback:side===1?55:81,
  }));
  return [];
}
const boxGeometry=new THREE.BoxGeometry(1,1,1);
const roofGeometry=new THREE.CylinderGeometry(1,1,1,3,1,false,Math.PI/2);
roofGeometry.rotateZ(Math.PI/2);
const boxMaterial=new THREE.MeshStandardMaterial({roughness:.87});
const wireMaterial=new THREE.LineBasicMaterial({color:'#4d4c48'});
const colors=new Map();
function addBatch(parent,rows,geometry,name){
  if(!rows.length)return;
  const mesh=new THREE.InstancedMesh(geometry,boxMaterial,rows.length);
  mesh.name=name;
  const pose=new THREE.Object3D();
  rows.forEach(([x,y,z,w,h,d,hex],n)=>{
    pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.updateMatrix();mesh.setMatrixAt(n,pose.matrix);
    if(!colors.has(hex))colors.set(hex,new THREE.Color(hex));
    mesh.setColorAt(n,colors.get(hex));
  });
  mesh.computeBoundingSphere();
  parent.add(mesh);
}
function face(parent,name,x,y,z,w,h){
  const board=new THREE.Mesh(new THREE.PlaneGeometry(w,h),readableSignMaterial(name,
    {bg:'#253c42',fg:'#fff2d8',width:384,height:96}));
  board.position.set(x,y,z);board.name='roadside-sign';
  parent.add(board);
}
function buildSite(parent,site,mobile){
  const group=new THREE.Group();
  group.name='roadside-'+site.kind+'-'+site.station;
  group.position.set(site.x,0,site.z);group.rotation.y=site.facing;
  parent.add(group);
  const [body,roof,accent]=palette[site.kind], rows=[],roofs=[];
  const add=(...row)=>rows.push(row);
  const width=site.kind==='park'?17:site.kind==='barn'?12:14, depth=site.kind==='park'?13:9;
  const height=site.kind==='park'?5:site.kind==='barn'?4.5:3.8;
  const front=depth*.5;
  add(0,-.035,0,width+10,.1,depth+9,'#8e8a7e');
  add(0,height/2,0,width,height,depth,body);
  add(0,.18,front+.38,width+1,.28,.7,'#b6ada0');
  if(site.kind==='barn') roofs.push([0,height+.55,0,width+.5,1.5,depth*.65,roof]);
  else add(0,height,.0,width+.72,.28,depth+.6,roof);
  if(site.kind==='park'||site.kind==='shop'){
    for(let i=0;i<(site.kind==='park'?3:2);i++){
      const x=(i-1)*3.5;
      add(x,1.33,front+.05,2.55,2.65,.1,'#4d6267');
      if(!mobile)for(let j=1;j<=4;j++)add(x,j*.53,front+.105,2.4,.035,.035,'#a3b1af');
    }
  }else{
    for(const x of [-3,3])add(x,1.55,front+.06,2.05,1.44,.12,'#52706c');
    add(0,1.09,front+.06,1.15,2.15,.11,'#495350');
    if(site.kind==='diner')add(0,2.56,front+.73,width*.68,.22,1.52,accent);
  }
  add(0,height-.44,front+.06,width*.76,.72,.17,accent);
  face(group,site.label,0,height-.44,front+.16,width*.70,.57);
  if(site.kind==='barn'||site.kind==='park'){
    const billboardX=width/2+2.6;
    for(const x of [billboardX-1.35,billboardX+1.35])add(x,1.82,front,.13,3.64,.13,'#5b5b48');
    add(billboardX,3.6,front,3.8,1.14,.13,roof);
    face(group,site.kind==='barn'?'LOCAL PRODUCE':'WAREHOUSE DISTRICT',billboardX,3.6,front+.08,3.5,.9);
  }
  const lines=[];
  if(site.kind!=='diner'){
    const reach=mobile?2:3;
    for(let i=0;i<reach;i++){
      const x=-width/2-4-i*9,z=-2;
      add(x,2.75,z,.17,5.5,.17,'#6b5944');
      add(x,5.25,z,1.3,.12,.12,'#766956');
      if(i>0)for(const offset of [-.48,.48])
        lines.push(x+offset,5.27,z,x+offset+4.5,4.95,z,x+offset+4.5,4.95,z,x+offset+9,5.27,z);
    }
  }
  addBatch(group,rows,boxGeometry,'roadside-structure-instances');
  addBatch(group,roofs,roofGeometry,'roadside-roof-instances');
  if(lines.length){
    const geometry=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(lines,3));
    group.add(new THREE.LineSegments(geometry,wireMaterial));
  }
  group.userData.roadsideSite=site;
  return group;
}

export function mountCorridorRoadsideLandmarks(root,{area,mobile=false}={}){
  const group=new THREE.Group();group.name='highway-roadside-landmarks-'+area;root.add(group);
  const sites=planCorridorRoadsideLandmarks(area);
  const groups=sites.map(site=>buildSite(group,site,mobile));
  const enter=mobile?255:390,leave=enter+45;
  return {group,stats:{sites:sites.length,drawCalls:groups.reduce((n,g)=>n+g.children.length,0)},
    update(focus){
      if(!Number.isFinite(focus?.x)||!Number.isFinite(focus?.z))return;
      groups.forEach(g=>{const radius=g.visible?leave:enter;
        g.visible=(g.position.x-focus.x)**2+(g.position.z-focus.z)**2<=radius**2;});
    },
  };
}
