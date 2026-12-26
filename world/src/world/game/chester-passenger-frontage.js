/** Original Chester passenger frontage finish. Decorative material/landscape
 * detail on the existing TGG compressed station path, not a surveyed site.
 * Batches keep mobile rendering bounded. All solid additions are outside the
 * established foot route, boarding pad and rail/road footprints. */
import * as THREE from 'three';
import { chesterFinish } from './chester-residential-materials.js';
import { readableSignMaterial } from './meshes.js';

export function buildChesterPassengerFrontage({offsetZ=0,low=false}={}){
 const group=new THREE.Group();group.name='chester-passenger-frontage-detail';
 const boxGeo=new THREE.BoxGeometry(1,1,1),leafGeo=new THREE.IcosahedronGeometry(1,low?0:1);
 const mats={
   limestone:new THREE.MeshStandardMaterial({color:'#b7aea0',map:chesterFinish('limestone'),roughness:.94}),
   timber:new THREE.MeshStandardMaterial({color:'#6f4f36',roughness:.68}),
   steel:new THREE.MeshStandardMaterial({color:'#34474b',metalness:.45,roughness:.38}),
   brass:new THREE.MeshStandardMaterial({color:'#cbb681',metalness:.36,roughness:.45}),
   grass:new THREE.MeshStandardMaterial({color:'#91a16e',map:chesterFinish('grass'),roughness:1}),
   mulch:new THREE.MeshStandardMaterial({color:'#564332',roughness:.98}),
   foliage:new THREE.MeshStandardMaterial({color:'#688247',roughness:1,vertexColors:false}),
   caps:new THREE.MeshStandardMaterial({color:'#857a6b',roughness:.9}),
 };
 const rows=new Map(),colliders=[],grounds=[];
 const emit=(key,x,y,z,w,h,d,ry=0,g=boxGeo)=>{
   const id=key+(g===leafGeo?'-leaf':'');if(!rows.has(id))rows.set(id,{key,g,items:[]});
   rows.get(id).items.push([x,y,z,w,h,d,ry]);
 };
 const solid=(tag,x,z,w,d,h)=>colliders.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2+offsetZ,maxZ:z+d/2+offsetZ,minY:0,maxY:h,tag:'chester-passenger-frontage-'+tag});
 // Low stone border outside the existing paved north/south approach.
 for(const x of [-231.76,-229.24])emit('limestone',x,.032,65.0,.10,.056,18.6);
 // Touch the actual eastward paved Springsteen run without crossing the
 // platform approach, existing bus stop or vehicle lane.
 emit('limestone',-203.65,.052,73.14,50.9,.039,.085);
 // Original small tactile-pattern pavers at the junction; purely visual.
 for(let i=0;i<(low?4:6);i++)for(let j=0;j<3;j++){
   emit('brass',-231.12+i*.25,.074,73.86+j*.21,.075,.008,.075);
 }
 // Trim the existing platform canopy exactly within its original roof
 // envelope, with understated brass fascia and structural ribs.
 for(const x of [-229.66,-227.34])emit('brass',x,2.40,50.6,.07,.07,4.48);
 for(const z of [48.37,52.83])emit('steel',-228.5,2.32,z,2.40,.13,.07);
 for(const z of (low?[49.4,51.8]:[49.15,50.1,51.1,52.03]))emit('steel',-228.5,2.27,z,2.28,.08,.085);
 for(const z of [48.6,52.6])emit('brass',-229.4,.22,z,.14,.17,.14);
 // A contiguous, genuinely walkable waiting apron covers the old grey
 // gap under the benches and meets the existing path at its exact .07 top.
 const waiting={minX:-235.95,maxX:-231.66,minZ:58.45,maxZ:72.25,top:.07};
 const verge={minX:-238.30,maxX:-235.95,minZ:58.45,maxZ:72.25,top:.025};
 for(const [tag,b,m] of [['waiting-apron',waiting,'limestone'],['graded-verge',verge,'grass']]){
   const n=9;for(let i=0;i<n;i++){
     const span=(b.maxZ-b.minZ)/n;
     emit(m,(b.minX+b.maxX)/2,b.top-.028,b.minZ+(i+.5)*span,b.maxX-b.minX,.056,span);
   }
   grounds.push({...b,minZ:b.minZ+offsetZ,maxZ:b.maxZ+offsetZ,y:b.top,tag:'chester-passenger-frontage-'+tag});
 }
 // Two original waiting benches face the main path, never the rail edge.
 for(const [i,z] of [60.8,68.05].entries()){
   const x=-233.35;
   emit('limestone',x,.028,z,1.08,.055,2.17);
   for(const dz of [-.62,.62])emit('steel',x,.25,z+dz,.43,.50,.10);
   for(let j=0;j<3;j++)emit('timber',x-.19+j*.16,.51,z,.145,.085,1.66);
   for(let j=0;j<3;j++)emit('timber',x-.26,.69+j*.13,z,.083,.11,1.66);
   solid('bench-'+i,x-.06,z,.71,1.78,1.05);
 }
 // One small bin in the waiting pocket (not on the main 2.4m walk).
 const bx=-233.1,bz=64.35;
 emit('steel',bx,.43,bz,.45,.86,.45);emit('brass',bx,.85,bz,.48,.08,.48);
 emit('caps',bx,.90,bz,.32,.025,.28);solid('bin',bx,bz,.48,.48,.92);
 // Low original landscape islands, no fake real-landmark assertions.
 const beds=[
   [-235,59.0,1.65,2.25],[-235,65.1,1.65,2.3],[-235,71.0,1.65,2.0],
   [-226.85,66.7,1.25,2.7],[-226.85,71.1,1.25,2.25],
   [-187.5,71.95,2.2,1.05],[-202.5,71.95,2.2,1.05],[-217.5,71.95,2.2,1.05],
 ];
 for(const [i,[x,z,w,d]] of beds.entries()){
   emit('limestone',x,.085,z,w,.17,d);emit('mulch',x,.17,z,w-.14,.028,d-.14);
   const n=low?2:4;
   for(let j=0;j<n;j++){
      const v=(j/(n-1)-.5);
      const dx=w>=d?v*w*.55:Math.sin(j*2.3+i)*.20;
      const dz=d>w?v*d*.55:Math.sin(j*2.3+i)*.18;
      const a=.28+((i+j)%3)*.045;
      emit('foliage',x+dx,.34+a*.28,z+dz,a*1.45,a*1.02,a*1.24,j*.87,leafGeo);
   }
   solid('planter-'+i,x,z,w,d,.66);
 }
 // Signs are original TGG station context, never a real itinerary.
 const signs=[
   {name:'chester-platform-entry-fascia',copy:'CHESTER  ·  PLATFORM 1',x:-228.5,y:2.25,z:52.89,w:2.16,h:.29,yaw:0},
   {name:'chester-saluda-walk-wayfinding',copy:'TGG  ·  CHESTER DEPOT  ←\nSPRINGSTEEN WALK',x:-186.35,y:1.45,z:72.05,w:1.82,h:.62,yaw:Math.PI/2,pole:true},
 ];
 for(const q of signs){
   if(q.pole){emit('steel',q.x,.67,q.z,.13,1.34,.13);solid('saluda-sign',q.x,q.z,.15,.15,2.0);}
   const sign=new THREE.Mesh(new THREE.PlaneGeometry(q.w,q.h),readableSignMaterial(q.copy,{width:768,height:200,bg:'#203c43',fg:'#f7e2b3'}));
   sign.name=q.name;sign.userData.tggSignText=q.copy;sign.position.set(q.x,q.y,q.z);sign.rotation.y=q.yaw;group.add(sign);
 }
 const dummy=new THREE.Object3D();
 for(const [name,{key,g,items}] of rows){
   const mesh=new THREE.InstancedMesh(g,mats[key],items.length);mesh.name='chester-passenger-frontage-'+name;
   for(const [i,[x,y,z,w,h,d,ry]] of items.entries()){
     dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(0,ry,0);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
     if(key==='foliage')mesh.setColorAt(i,new THREE.Color(['#8ba45c','#607f46','#a1a66a'][i%3]));
   }
   mesh.computeBoundingSphere();mesh.receiveShadow=true;group.add(mesh);
 }
 return {root:group,colliders,grounds,batchCount:rows.size,signCount:signs.length};
}
