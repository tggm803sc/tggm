/** Review-only original environment geometry. Callers own the scene and disposal. */
import * as THREE from 'three';
import { HARBOR } from './charleston-layout.js';
import { pbr } from '../game/street-kit.js';

const palette={
 asphalt:0x3d4145, concrete:0xc8c2b1, paint:0xe9dbc1, brick:0x8d5141, stucco:0xddd0b3,
 glass:0x496571, metal:0x3a4647, timber:0x876f52, water:0x497c86, coping:0xa79e83, green:0x557753,
 roof:0x4a5352, trim:0xf2dac0, white:0xf5ead8, blue:0x597984,
};
// Reuse the existing CC0 project texture pool; no added asset payload.
const surfaceMaterials={asphalt:'asphalt',concrete:'concrete',brick:'brick',timber:'wood'};
export function harborBoxGeometry(w,h,d){
 const g=new THREE.BoxGeometry(w,h,d),uv=g.attributes.uv,n=g.attributes.normal;
 // BoxGeometry's face UVs follow each face's own axes. Scale by metres
 // so adjacent short and long surfaces don't stretch one image across a block.
 for(let i=0;i<uv.count;i++){
  const sx=Math.abs(n.getX(i))>.5?d:w;
  const sy=Math.abs(n.getY(i))>.5?d:h;
  uv.setXY(i,uv.getX(i)*sx/2,uv.getY(i)*sy/2);
 }
 uv.needsUpdate=true;
 return g;
}
// Original deterministic, seamless static surface detail. No downloaded image,
// animation loop, planar reflection, or additional geometry.
export function harborWaterHeight(u,v){
 const t=2*Math.PI;
 return .55*Math.sin(t*(2*u+5*v))+.24*Math.sin(t*(5*u-3*v)+.8)+.13*Math.sin(t*(9*u+11*v)+1.4);
}
function waterTextures(){
 const size=128,rgba=new Uint8Array(size*size*4),normal=new Uint8Array(rgba.length);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=x/size,v=y/size,i=(y*size+x)*4,h=harborWaterHeight(u,v);
  const dx=(harborWaterHeight(u+1/size,v)-harborWaterHeight(u-1/size,v))*2.7;
  const dy=(harborWaterHeight(u,v+1/size)-harborWaterHeight(u,v-1/size))*2.7;
  const len=Math.hypot(dx,dy,1),shade=Math.round(224+14*h);
  rgba.set([shade,shade,shade,255],i);
  normal.set([Math.round(127.5*(1-dx/len)),Math.round(127.5*(1-dy/len)),Math.round(127.5*(1+1/len)),255],i);
 }
 const make=(data,name)=>{
  const tex=new THREE.DataTexture(data,size,size);
  tex.name=name;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.repeat.set(.24,.18);tex.magFilter=THREE.LinearFilter;
  tex.minFilter=THREE.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;
  return tex;
 };
 const map=make(rgba,'harbor-water-procedural-color');map.colorSpace=THREE.SRGBColorSpace;
 return [map,make(normal,'harbor-water-procedural-normal')];
}
// Small original color texture: foliage speckle, not a photographed leaf atlas.
function foliageTexture(){
 const size=64, bytes=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=(y*size+x)*4;
  const h=((Math.imul(x+1,374761393)^Math.imul(y+1,668265263))>>>0)%101;
  const v=Math.round(160+h*.8);
  bytes.set([v,v,v,255],i);
 }
 const tex=new THREE.DataTexture(bytes,size,size);tex.name='harbor-foliage-procedural-color';
 tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
 tex.magFilter=THREE.LinearFilter;tex.minFilter=THREE.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;
 return tex;
}
// Atlas rectangles are measured from Poly Haven island_tree_03 leaf sheets.
// Geometry is original; the actual CC0 review textures are caller-provided.
export function harborLeafCardGeometry(){
 const uvBoxes=[[0,0,155,528],[160,0,350,420],[356,0,503,390],[516,0,688,405],[694,0,855,435],[0,595,197,1024],[207,580,378,1024],[418,610,590,1024]];
 const vertices=[],uvs=[],indices=[],q=new THREE.Quaternion(),e=new THREE.Euler();
 for(let i=0;i<70;i++){
  const a=i*2.399963, y=1-2*(i+.5)/70,rad=1.55*Math.cbrt((i%17+.6)/17);
  const x=Math.cos(a)*Math.sqrt(1-y*y)*rad,z=Math.sin(a)*Math.sqrt(1-y*y)*rad;
  const w=.32+(i%5)*.027,h=.68+(i%7)*.014;
  const [u0,v0,u1,v1]=uvBoxes[i%uvBoxes.length].map(n=>n/1024);
  q.setFromEuler(e.set(i*1.618,a,i*.737));
  const base=vertices.length/3;
  for(const [px,py,u,v] of [[-w/2,-h/2,u0,1-v1],[w/2,-h/2,u1,1-v1],[w/2,h/2,u1,1-v0],[-w/2,h/2,u0,1-v0]]){
   const p=new THREE.Vector3(px,py,0).applyQuaternion(q);vertices.push(p.x+x,p.y+y*rad,p.z+z);uvs.push(u,v);
  }
  indices.push(base,base+1,base+2,base,base+2,base+3);
 }
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
 g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
 g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();return g;
}
export function buildCharlestonHarborReview({surfaceDetail=true,waterDetail=surfaceDetail,landscapeDetail=true,photoAssets=null,wallDetail=false,paverAssets=null}={}){
 const paverDetail=Boolean(surfaceDetail&&paverAssets?.color?.isTexture&&paverAssets?.normal?.isTexture&&paverAssets?.rough?.isTexture);
 const photoLandscape=Boolean(surfaceDetail&&landscapeDetail&&photoAssets?.leafColor?.isTexture&&photoAssets?.leafAlpha?.isTexture&&photoAssets?.grassColor?.isTexture);
 const root=new THREE.Group();root.name=HARBOR.id;
 root.userData={reviewOnly:true,unlock:false,layout:HARBOR.id,surfaceDetail,waterDetail,landscapeDetail,photoLandscape,wallDetail:Boolean(surfaceDetail&&wallDetail),paverDetail};
 const materials=new Map(),geometries=new Map(),ownedTextures=[];
 function mat(k){
  if(!materials.has(k)){
   const key=surfaceDetail&&(k==='stucco'&&wallDetail?'concreteWall':surfaceMaterials[k]);
   const material=k==='leaf'?new THREE.MeshStandardMaterial({color:0xffffff,map:photoAssets.leafColor,alphaMap:photoAssets.leafAlpha,alphaTest:.45,side:THREE.DoubleSide,roughness:.9}):key?pbr(key,[1,1],{color:k==='stucco'?0xe9e0d0:0xffffff,roughness:1,metalness:0,normalScale:.45,anisotropy:2,ao:false}):new THREE.MeshStandardMaterial({color:palette[k]??0xffffff,roughness:k==='water'?.32:k==='glass'?.34:.84,metalness:k==='metal'?.25:0});
   if(k==='pavers'&&paverDetail){
    material.color.set(0xffffff);material.map=paverAssets.color;material.normalMap=paverAssets.normal;material.roughnessMap=paverAssets.rough;
    material.roughness=1;material.normalScale.set(.45,.45);
   }
   if(k==='water'&&waterDetail){
    const [color,normal]=waterTextures();ownedTextures.push(color,normal);
    material.map=color;material.normalMap=normal;material.normalScale.set(.26,.26);material.roughness=.64;
   }
   if(k==='green'&&landscapeDetail){
    material.color.set(0xffffff);
    if(photoLandscape)material.map=photoAssets.grassColor;
    else if(surfaceDetail){material.map=foliageTexture();ownedTextures.push(material.map)}
   }
   materials.set(k,material);
  }
  return materials.get(k);
 }
 function box(name,x,y,z,w,h,d,k,angle=0){
  const key=[w,h,d].join('/');if(!geometries.has(key))geometries.set(key,harborBoxGeometry(w,h,d));
  const mesh=new THREE.Mesh(geometries.get(key),mat(k));mesh.name=name;mesh.position.set(x,y+h/2,z);mesh.rotation.y=angle;root.add(mesh);return mesh;
 }
 function cylinder(name,x,y,z,r,h,k,segments=12){
  const key='c/'+[r,h,segments].join('/');if(!geometries.has(key))geometries.set(key,new THREE.CylinderGeometry(r,r,h,segments));
  const mesh=new THREE.Mesh(geometries.get(key),mat(k));mesh.name=name;mesh.position.set(x,y+h/2,z);root.add(mesh);return mesh;
 }
 function surface(name,r,y,h,k){return box(name,r.x,y,r.z,r.width,h,r.depth,k);}
 // All window sides use the same instanced geometry. The outward normal is
 // derived from the face rotation; no window is floating across a walkway.
 function opening(name,x,z,y,angle){
  const nx=Math.sin(angle),nz=Math.cos(angle);
  const piece=(suffix,offset,dy,w,h,d,k)=>box(name+'-'+suffix,x+nx*offset,y+dy,z+nz*offset,w,h,d,k,angle);
  piece('frame',.065,0,2.2,1.75,.11,'trim');
  piece('glass',.135,.12,1.9,1.48,.10,'glass');
  piece('mullion',.195,.10,.075,1.5,.06,'metal');
  piece('transom',.197,1.08,1.9,.065,.065,'metal');
 }

 // Local review land and abstract tidal basin; no copyrighted reference assets.
 box('land',0,-.25,-14.5,152,.25,57,'concrete');
 box('tidal-harbor',0,-.18,40.5,152,.08,53,'water');
 surface('arrival-street',HARBOR.road,.01,.12,'asphalt');
 surface('parking-zone',HARBOR.parking,.02,.1,'asphalt');
 surface('pedestrian-promenade',HARBOR.promenade,.03,.23,paverDetail?'pavers':'concrete');
 surface('timber-pier',HARBOR.pier,.03,.28,'timber');
 for(let x=-62;x<=62;x+=8)box('lane-marking',x,.135,-27,3,.012,.13,'paint');
 for(let x=-44;x<=-18;x+=3)box('parking-stripe',x,.125,-16,.10,.012,5.6,'paint');
 // Low curb and timber planking give close views recognizable scale.
 for(let x=-65;x<=65;x+=2)if(x<23||x>37)box('seawall-cap',x,.15,13.7,1.98,.19,.5,paverDetail?'concrete':'coping');
 for(let z=13.2;z<52;z+=.9)box('pier-plank',30,.31,z,11.9,.035,.86,'timber');
 for(let x=-64;x<=64;x+=4){
  if(x>=24&&x<=36)continue; // public pier opening, no gate or invisible fence
  cylinder('shore-rail-post',x,.33,13.25,.08,1.05,'metal');
  if(x<20||x>36)box('shore-rail',x+1.95,1.15,13.25,3.9,.07,.07,'metal');
 }
 for(let z=15;z<=51;z+=3.75)for(const x of [24.2,35.8])cylinder('pier-railing-post',x,.33,z,.07,1.02,'metal');
 for(const x of [24.2,35.8])box('pier-handrail',x,1.24,32,.07,.08,38,'metal');
 for(const b of HARBOR.blocked.slice(0,3)){
  const h=b.id==='warehouse'?6.5:8.2, style=b.id==='market-brick'?'brick':'stucco';
  box(b.id,b.x,0,b.z,b.width,h,b.depth,style);
  box(b.id+'-cornice',b.x,h,b.z,b.width+.35,.3,b.depth+.35,'trim');
  box(b.id+'-roof',b.x,h+.3,b.z,b.width+.2,.25,b.depth+.2,'roof');
  const facadeZ=b.z+b.depth/2;
  const bays=Math.floor(b.width/3.2);
  for(let n=0;n<bays;n++){
   const x=b.x+(n-(bays-1)/2)*3.2;
   for(const y of [1.0,4.75]){
    if(y===1.0&&Math.abs(x-b.x)<2.15)continue; // no window across the entry
    opening('front-window',x,facadeZ,y,0);
   }
   opening('rear-window',x,b.z-b.depth/2,4.75,Math.PI);
  }
  const sideBays=Math.floor(b.depth/3.2);
  for(const side of [-1,1])for(let n=0;n<sideBays;n++){
   const z=b.z+(n-(sideBays-1)/2)*3.2;
   for(const y of [1,4.75])opening('side-window',b.x+side*b.width/2,z,y,side*Math.PI/2);
  }
  box('entrance-frame',b.x,0,facadeZ+.065,2.05,2.5,.13,'trim');
  box('entrance',b.x,.06,facadeZ+.18,1.65,2.34,.16,'glass');
  box('entrance-handle',b.x+.61,.94,facadeZ+.29,.075,.34,.06,'metal');
  box('awning',b.x,2.6,facadeZ+.65,b.width*.55,.17,1.4,'blue');
 }
 // Original event pavilion is separated from the contact point and walk line.
 for(const x of [26,34])for(const z of [47,51])cylinder('pavilion-post',x,.345,z,.14,3.5,'metal');
 box('event-roof',30,3.85,49,9.5,.25,6.5,'roof');
 box('event-sign-panel',30,2.7,46.05,4.2,.7,.14,'trim');
 // Repeat bounded detail assets; no additional dynamic lights or gameplay hooks.
 for(const x of [-60,-36,-12,12,48,60]){
  cylinder('lamp-pole',x,.26,3.2,.075,3.4,'metal');
  box('lamp-head',x,3.55,3.2,.52,.18,.29,'metal');
  box('bench-seat',x+1.7,.60,8.6,1.65,.13,.43,'timber');
  box('bench-back',x+1.7,.73,8.78,1.65,.43,.13,'timber');
  for(const dx of [-.63,.63])box('bench-leg',x+1.7+dx,.26,8.6,.1,.34,.32,'metal');
 }
 for(const [tree,x] of [-66,-55,-6,12,66].entries()){
  const z=landscapeDetail?1.4:0;
  const trunk=cylinder('tree-trunk',x,0,z,.21,3.4,'timber');
  const key='tree-canopy';if(!geometries.has(key))geometries.set(key,photoLandscape?harborLeafCardGeometry():new THREE.IcosahedronGeometry(1.65,1));
  const geo=geometries.get(key);
  if(!landscapeDetail){
   const mesh=new THREE.Mesh(geo,mat('green'));mesh.name='street-tree-canopy';mesh.position.set(x,3.75,z);mesh.scale.set(1,.9,1);root.add(mesh);
   continue;
  }
  trunk.scale.set(.84,1,.84);trunk.userData.tint=0x806c58;
  // Low planted area stays entirely before the promenade's z=2 edge.
  const bed=box('tree-planting-bed',x,.012,z,2.6,.05,1.1,'green');bed.userData.tint=photoLandscape?0xffffff:0x78945e;
  for(let i=0;i<3;i++){
   const a=tree*.79+i*2.094;
   const branch=cylinder('tree-branch',x,0,z,.21,3.4,'timber');
   branch.scale.set(.25,.48,.25);branch.position.set(x+Math.cos(a)*.35,3.25,z+Math.sin(a)*.35);
   branch.rotation.set(Math.sin(a)*.6,0,-Math.cos(a)*.6);branch.userData.tint=0x6a5b48;
  }
  // Same shared icosahedron, multiple asymmetric, instanced colored clusters.
  for(let i=0;i<7;i++){
   const a=tree*.79+i*2.399,r=i===0?0:.64+((i*3)%5)*.09;
   const size=i===0?.68:.42+((i*5)%4)*.07;
   const mesh=new THREE.Mesh(geo,mat(photoLandscape?'leaf':'green'));mesh.name='street-tree-canopy';
   mesh.position.set(x+Math.cos(a)*r,3.87+(i===0?.6:Math.sin(i*1.6)*.37),z+Math.sin(a)*r);
   mesh.scale.set(size*(1+(i%3)*.10),size*.82,size*(1+(i%2)*.10));
   mesh.rotation.set(i*.3,a,i*.19);mesh.userData.tint=(photoLandscape?[0xe4edce,0xffffff,0xd4e3ba]:[0x3c633a,0x567a3d,0x294d2d])[(tree+i)%3];
   root.add(mesh);
  }
 }
 // A few low-contrast lines, not animated reflections or another postprocess.
 for(let n=0;n<18;n++)box('harbor-ripple',-65+(n*43%130),-.09,22+(n*17%42),3.4,.012,.065,'blue');
 // Batch static instances by shared geometry and material, keeping transforms
 // and semantic names for an eventual exact-runtime integration review.
 root.updateMatrixWorld(true);
 const groups=new Map();
 for(const mesh of [...root.children]){
  const key=mesh.geometry.uuid+'/'+mesh.material.uuid;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(mesh);
 }
 root.clear();
 for(const group of groups.values()){
  const first=group[0];
  const instances=new THREE.InstancedMesh(first.geometry,first.material,group.length);
  instances.name='harbor-batch:'+first.name;
  instances.userData.semanticNames=group.map(mesh=>mesh.name);
  const tinted=group.some(mesh=>mesh.userData.tint!==undefined);
  group.forEach((mesh,i)=>{instances.setMatrixAt(i,mesh.matrix);if(tinted)instances.setColorAt(i,new THREE.Color(mesh.userData.tint??0xffffff));});
  if(instances.instanceColor)instances.instanceColor.needsUpdate=true;
  instances.instanceMatrix.needsUpdate=true;
  instances.computeBoundingBox();instances.computeBoundingSphere();
  root.add(instances);
 }
 return {root,layout:HARBOR,dispose(){for(const g of geometries.values())g.dispose();for(const m of materials.values())m.dispose();for(const t of ownedTextures)t.dispose();root.clear();}};
}
