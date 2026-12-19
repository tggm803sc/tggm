import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { chesterFinish, projectChesterUV } from './chester-residential-materials.js';
import { pbr } from './street-kit.js';
import { readableSignMaterial } from './meshes.js';
import { sc9PointAt, SC9_WIDTH } from '../life/chester-sc9-route.js';

const lots = Object.freeze([
  { id:'west-plaza', label:'COCHRAN COMMONS', detail:'MARKET  ·  PHARMACY  ·  COFFEE', x:716,z:39,w:33,d:11,side:-1, shops:4, brick:'#9b5846',trim:'#d6c5a5',awn:'#40594e' },
  { id:'south-plaza', label:'PALMETTO CROSSING', detail:'LOCAL SHOPS  ·  SOUTH LOT', x:747,z:109,w:35,d:12,side:1, shops:4, brick:'#836152',trim:'#d0b38b',awn:'#8e473f' },
  { id:'motors-bays', label:'TGG MOTORS YARD', detail:'SERVICE BAYS 01 02 03', x:909,z:40,w:26,d:13,side:-1, shops:3, garage:true, brick:'#765b51',trim:'#b7b6a6',awn:'#405867' },
  { id:'east-plaza', label:'LANCASTER PLAZA', detail:'SUPPLY  ·  GROCER  ·  LOCAL SHOPS', x:887,z:115,w:37,d:12,side:1, shops:4, brick:'#a46b54',trim:'#c7b191',awn:'#515b72' },
]);

const rect=(x,z,w,d)=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});
const intersections=(a,b, margin=0)=>a.minX<b.maxX+margin&&a.maxX>b.minX-margin&&a.minZ<b.maxZ+margin&&a.maxZ>b.minZ-margin;
const reservedGarageReturn={minX:680,maxX:950,minZ:8,maxZ:15};
const fixtureColours=['#50565d','#eddbc5','#264a64','#a94e4e','#424043'];

function createBatches(root, mobile) {
  const groups=new Map();
  const geo=new THREE.BoxGeometry(1,1,1);
  function add(name,mat,color,x,y,z,w,h,d,rotation=0) {
    const key=name+'|'+mat;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push({color,x,y,z,w,h,d,rotation});
  }
  function finish() {
    let total=0;
    const pose=new THREE.Object3D();
    const shade=new THREE.Color();
    for(const [key,rows] of groups) {
      const [name,kind]=key.split('|');
      if(kind==='wall'){
        // One static wall draw as before. Build UVs in metres before baking so
        // a 35 m facade doesn't stretch the same brick tile used by a pier.
        const parts=rows.map(p=>{
          const g=new THREE.BoxGeometry(p.w,p.h,p.d);
          projectChesterUV(g,1.64,.88);
          g.rotateY(p.rotation).translate(p.x,p.y,p.z);
          const rgba=new Float32Array(g.attributes.position.count*3);
          shade.set(p.color);
          for(let i=0;i<rgba.length;i+=3)shade.toArray(rgba,i);
          g.setAttribute('color',new THREE.BufferAttribute(rgba,3));
          return g;
        });
        const material=pbr('brick',[1,1],{
          roughness:.89,normalScale:.44,metalness:0,anisotropy:mobile?1:2,ao:!mobile,
        });
        material.vertexColors=true;
        material.map??=chesterFinish('brick');
        const baked=mergeGeometries(parts);
        parts.forEach(g=>g.dispose());
        const mesh=new THREE.Mesh(baked,material);
        mesh.name=name;
        mesh.geometry.computeBoundingSphere();
        root.add(mesh);total+=rows.length;
        continue;
      }
      const material=kind==='light'?new THREE.MeshBasicMaterial({toneMapped:false}):
        new THREE.MeshStandardMaterial({roughness:kind==='glass'?.32:kind==='metal'?.52:.89,metalness:kind==='metal'?.24:0});
      const mesh=new THREE.InstancedMesh(geo,material,rows.length);
      mesh.name=name;
      rows.forEach((p,i)=>{
        pose.position.set(p.x,p.y,p.z);pose.rotation.y=p.rotation;pose.scale.set(p.w,p.h,p.d);pose.updateMatrix();
        mesh.setMatrixAt(i,pose.matrix);mesh.setColorAt(i,shade.set(p.color));
      });
      mesh.computeBoundingSphere();root.add(mesh);total+=rows.length;
    }
    return {drawBatches:groups.size,boxInstances:total};
  }
  return {add,finish};
}

export function buildChesterArchitectureBypass(roadMat,{mobile=false,colliders: existing=[],grounds: existingGrounds=[]}={}) {
  const root=new THREE.Group();
  root.name='chester-bypass-commercial-architecture';
  const grounds=[],colliders=[],buildings=[],landmarks=[],clearings=[];
  const accepted=[];
  const batch=createBatches(root,mobile);
  const part=(mat,color,x,y,z,w,h,d,angle)=>batch.add('chester-bypass-infill-'+mat,mat,color,x,y,z,w,h,d,angle);
  const groundMat=roadMat||new THREE.MeshStandardMaterial({color:'#45484a',roughness:.93});
  const worldRoadHeight=.073;
  function surface(tag,x,z,w,d,style='asphalt',top=worldRoadHeight) {
    if(w<=.1||d<=.1)return;
    if(style==='asphalt'){
      const m=new THREE.Mesh(new THREE.BoxGeometry(w,.048,d),groundMat);
      m.name=tag;m.position.set(x,top-.024,z);root.add(m);
    }else part(style,style==='sidewalk'?'#b4a790':'#857866',x,top-.018,z,w,.036,d);
    grounds.push({...rect(x,z,w,d),tag,top,y:top});
  }
  function solid(tag,col,x,y,z,w,h,d) {
    part('wall',col,x,y,z,w,h,d);
    colliders.push({...rect(x,z,w,d),minY:y-h/2,maxY:y+h/2,tag});
  }
  function litSign(id,label,x,y,z,w,h,side) {
    const m=readableSignMaterial(label,{fg:'#fff4dc',bg:'#233933',width:768,height:160});
    const p=new THREE.Mesh(new THREE.PlaneGeometry(w,h),m);
    p.name=id;p.position.set(x,y,z);
    p.rotation.y=side===1?Math.PI:0;
    root.add(p);
  }
  function parked(x,z,k,side) {
    const c=fixtureColours[k%fixtureColours.length];
    part('metal',c,x,.56,z,1.85,.53,3.92);
    part('glass','#324753',x,.97,z,1.59,.43,1.87);
    part('metal',c,x,1.21,z,1.58,.12,1.34);
    for(const ox of [-.91,.91])for(const oz of [-1.21,1.21])part('rubber','#242527',x+ox,.31,z+oz,.22,.55,.62);
    for(const ox of [-.61,.61])part('light','#b45142',x+ox,.59,z+side*1.96,.25,.12,.03);
    colliders.push({...rect(x,z,1.98,4.15),minY:0,maxY:1.28,tag:'chester-bypass-infill-parked-car'});
  }
  for(const lot of lots) {
    const {id,label,detail,x,z,w,d,side,garage,shops,brick,trim,awn}=lot;
    const front=z-side*d/2;
    const footprint=rect(x,z,w,d);
    const keepout=rect(x,z,w+.6,d+.7);
    if(intersections(keepout,reservedGarageReturn)||existing.some(a=>intersections(a,keepout,.4))||
      existingGrounds.some(a=>/asphalt|bypass-(?:north|south|sc9-apron)|palmetto-wash-apron/.test(a.tag||'')&&intersections(a,keepout,.4)))continue;
    accepted.push(id);clearings.push(rect(x,z-side*4,w+7,d+21));
    const originTag='chester-bypass-infill-'+id;
    buildings.push({x,z,w,d,label});
    const curb=front-side*2.45, rowCenter=front-side*7;
    surface(originTag+'-front-walk',x,front-side*1.3,w+1.9,2.6,'sidewalk',.092);
    surface(originTag+'-back-walk',x,z+side*(d*.5+1.04),w+1.9,2.0,'sidewalk');
    surface(originTag+'-parking',x,rowCenter,w+5.8,8.8);
    for(const offset of [-w/2-1.9,w/2+1.9])
      surface(originTag+'-side-pavement',x+offset,z-side*2.5,3,17,'sidewalk');
    const approachX=x-w/2+3.4;
    const pavementEdge=sc9PointAt(approachX).z+side*(SC9_WIDTH/2+.62);
    const aisleEnd=front-side*10.5;
    const reach=(aisleEnd-pavementEdge)*side;
    // Taper into existing shoulder without overlaying lane paint or a wash crossing.
    if(reach>.3 && reach<45)surface(originTag+'-approach',approachX,(aisleEnd+pavementEdge)/2,5.2,reach+.22);
    const floor=garage?4.7:4.2;
    const back=z+side*(d/2-.18);
    solid(originTag+'-back-wall',brick,x,floor/2,back,w,floor,.36);
    for(const ox of [-w/2+.2,w/2-.2])solid(originTag+'-side-wall',brick,x+ox,floor/2,z,.40,floor,d);
    part('roof','#484a45',x,floor+.08,z,w+.38,.24,d+.42);
    part('stone',trim,x,floor+.38,front-side*.02,w+.5,.43,.42);
    const unit=w/shops;
    for(let i=0;i<=shops;i++) {
      const sx=x-w/2+unit*i;
      solid(originTag+'-front-pier',brick,sx,floor/2,front,.40,floor,.55);
      part('stone',trim,sx,1.96,front-side*.27,.66,3.78,.11);
    }
    for(let i=0;i<shops;i++) {
      const sx=x-w/2+unit*(i+.5);
      if(garage) {
        surface(originTag+'-bay-'+(i+1),sx,z,unit-.5,d,'concrete',.080);
        part('metal','#626866',sx,3.74,front+side*.23,unit-.55,.33,.66);
        part('light','#f7dbaf',sx,3.63,front+side*1.55,unit*.68,.095,.19);
        for(const dx of [-unit*.235,unit*.235])part('stone','#d5b864',sx+dx,.091,z,.10,.014,d*.84);
      } else {
        solid(originTag+'-glazing-wall','#534e46',sx,1.63,front,unit-.5,3.26,.28);
        part('glass','#344a4b',sx,1.85,front-side*.17,unit-.7,1.96,.08);
        for(const dx of [-unit*.28,0,unit*.28])
          part('glass','#94b9b5',sx+dx,2.57,front-side*.221,unit*.25,.13,.022);
        part('metal',awn,sx,2.97,front-side*.59,unit-.53,.24,1.25);
        if(!mobile)for(let dx=-unit*.4;dx<unit*.4;dx+=.6)
          part('stone',trim,sx+dx,2.941,front-side*.595,.09,.25,1.26);
      }
      part('stone',trim,sx,3.52,front-side*.14,unit-.45,.21,.38);
    }
    part('light','#ffd593',x,3.17,front-side*.835,w*.84,.035,.06);
    litSign(originTag+'-fascia',label+(garage?'  ·  SERVICE':''),x,3.87,front-side*.166,w*.8,.67,side);
    for(const [lightIndex,offset] of [-w*.42,w*.42].entries()){
      const lx=x+offset;
      part('metal','#514f48',lx,1.94,curb,.125,3.85,.125);
      part('light','#ffe6b2',lx,3.80,curb,.72,.11,.34);
      if(lightIndex===0) {
        const tx=lx+(offset<0?1.73:-1.73);
        part('metal',awn,tx,1.14,curb-side*.5,.16,2.30,.16);
        part('light','#8cb8a5',tx,2.24,curb-side*.51,2.85,.60,.11);
        litSign(originTag+'-wayfinding',detail,tx,2.24,curb-side*.574,2.77,.54,side);
      }
    }
    const stallZ=rowCenter+side*1.05;
    const width=garage?4.1:3.0;
    const marks=Math.floor((w-10)/width);
    for(let i=0;i<marks;i++) {
      const sx=x-(marks-1)*width/2+i*width;
      part('paint','#d8cfb9',sx,.088,stallZ,.08,.016,3.76);
      if(i>1&&i%3===0&&(!mobile||i<5)&&!garage)parked(sx+width/2,stallZ,i,side);
    }
    landmarks.push({id:originTag,label,x,z:front-side*.82,r:2.1});
  }
  // Tie the east public sidewalk to the west Motors bay sidewalk only.
  // Derive both end edges from the walk surfaces actually mounted; never
  // bridge across the drive lanes or extend a walking slab into a missing lot.
  const publicWalk=existingGrounds.find(g=>g.tag==='chester-continuous-walk'&&
    g.minX>=879&&g.maxX<=885&&g.minZ<=37.2&&g.maxZ>=38.8);
  const motorsWalk=grounds.find(g=>g.tag==='chester-bypass-infill-motors-bays-side-pavement'&&
    g.maxX<896&&g.minZ<=37.2&&g.maxZ>=38.8);
  if(publicWalk&&motorsWalk){
    const start=publicWalk.maxX,end=motorsWalk.minX,width=end-start;
    const link={minX:start,maxX:end,minZ:37.2,maxZ:38.8};
    if(width>.5&&width<14&&
       Math.abs(publicWalk.top-motorsWalk.top)<.06&&
       ![...existing,...colliders].some(g=>intersections(link,g,.20))&&
       !existingGrounds.some(g=>g!==publicWalk&&intersections(link,g))){
      surface('chester-bypass-motors-pedestrian-link',(start+end)/2,38,width,1.6,'sidewalk',
        (publicWalk.top+motorsWalk.top)/2);
      clearings.push(link);
    }
  }
  return {root,grounds,colliders,buildings,landmarks,clearings,
    stats:{...batch.finish(),lots:accepted,garageBays:accepted.includes('motors-bays')?3:0}};
}
