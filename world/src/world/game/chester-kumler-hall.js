/** Original interpretive 3D scene, not an invitation to visit/enter the real property.
 * National Register 83002190, sections 7–8 (SCDAH / National Park Service):
 * https://www.nationalregister.sc.gov/chester/S10817712013/index.htm
 * https://npgallery.nps.gov/GetAsset/5ab02344-5ba4-4cd3-ba09-92df1f9682f8
 */
import * as THREE from 'three';
import { box,material,mergeGroupByMaterial,signBoard } from './meshes.js';
import { chesterFinish,projectChesterUV } from './chester-residential-materials.js';

export const CHESTER_KUMLER_SCENE='scene-chester-kumler-hall';
export const CHESTER_KUMLER_SITE=Object.freeze({x:304,z:-26});
export const CHESTER_KUMLER_DOOR=Object.freeze({x:304,z:-15.55,heading:0,radius:1.38});
export const CHESTER_KUMLER_STORIES=Object.freeze([
  {id:'history',x:3.83,z:-1.48,radius:1.32,label:'Read the Brainerd Institute history display',
    text:'Brainerd Institute grew out of education for freedpeople after the Civil War. It served generations of Black students in Chester, offering classical, technical and teacher training.'},
  {id:'dorm',x:-4.07,z:-3.02,radius:1.32,label:'Read the Kumler Hall dormitory display',
    text:'Kumler Hall was built around 1916 as a boys’ dormitory. Its long hallway linked rooms on each side and a central stair. This furnished room is a virtual interpretation.'},
]);
const finishes={
  brick:material('#d4a58d',{map:chesterFinish('brick'),roughness:.91}),
  grout:material('#cdbda0',{map:chesterFinish('limestone'),roughness:.91}),
  roof:material('#8b8580',{map:chesterFinish('shingles'),roughness:.96}),
  glass:material('#47676a',{metalness:.12,roughness:.33}),
  wood:material('#625547',{roughness:.77}),
  cream:material('#e0d5b9',{roughness:.89}),
  path:material('#c0b08f',{map:chesterFinish('concrete'),roughness:.99}),
  ground:material('#b4aa82',{map:chesterFinish('grass'),roughness:1}),
  plaster:material('#ded2b7',{roughness:.99}),
  metal:material('#393e39',{metalness:.21,roughness:.84}),
  desk:material('#916643',{roughness:.81}),
  blanket:material('#79918c',{roughness:.94}),
  linen:material('#d7c9b1',{roughness:.97}),
  warm:material('#fff0c4',{emissive:'#edb874',emissiveIntensity:.66,roughness:.9}),
};
const shell=(tag,x,z,w,d,y=0,top=9)=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,minY:y,maxY:top,tag});
const surface=(tag,x,z,w,d,top)=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,top,y:top,tag});
function shapes(group){
  function cube(key,w,h,d,x,y,z,yaw=0){
    const mesh=box(w,h,d,finishes[key],[x,y,z]);
    mesh.rotation.y=yaw;
    if(finishes[key].map)projectChesterUV(mesh.geometry,key==='brick'?1.0:key==='ground'?4.4:1.6);
    group.add(mesh);return mesh;
  }
  function hip(w,d,ridge,h,bottom,x,z,kind='roof'){
    const coords=[[-w/2,0,d/2],[w/2,0,d/2],[w/2,0,-d/2],[-w/2,0,-d/2],[0,h,ridge/2],[0,h,-ridge/2]];
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(coords.flat(),3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(new Array(coords.length*2).fill(0),2));
    geometry.setIndex([0,1,4,1,2,5,1,5,4,2,3,5,3,0,4,3,4,5]);
    const flat=geometry.toNonIndexed();geometry.dispose();flat.computeVertexNormals();
    const mesh=new THREE.Mesh(flat,finishes[kind]);
    projectChesterUV(mesh.geometry,2.2);mesh.position.set(x,bottom,z);group.add(mesh);return mesh;
  }
  return {cube,hip};
}
function windowBay(cube,{x,z,y,heading=0,w=1.15,h=1.76}){
  function part(k,wide,tall,depth,u,v,push){
    return cube(k,wide,tall,depth,x+u*Math.cos(heading)+push*Math.sin(heading),y+v,z-u*Math.sin(heading)+push*Math.cos(heading),heading);
  }
  part('grout',w+.24,h+.15,.20,0,0,.09);
  part('wood',w,h,.07,0,0,.217);
  part('glass',w-.16,h-.16,.017,0,0,.261);
  part('cream',.057,h-.12,.034,0,0,.279);
  part('cream',w-.11,.065,.035,0,0,.283);
  part('grout',w+.27,.10,.28,0,-h/2,.132);
}
function board(parent,name,title,detail,x,y,z,w,h,heading=0){
  const sign=typeof document==='undefined'? new THREE.Mesh(new THREE.PlaneGeometry(w,h),finishes.wood)
    : signBoard(title,detail,{width:w,height:h,color:'#e2c486',background:'#28352d'});
  sign.name=name;sign.position.set(x,y,z);sign.rotation.y=heading;
  sign.userData.inscription=[title,detail].join('\n');parent.add(sign);
}
const shifted=(r,x,z)=>({...r,minX:r.minX+x,maxX:r.maxX+x,minZ:r.minZ+z,maxZ:r.maxZ+z});
export function buildChesterKumlerExterior(){
  const root=new THREE.Group();root.name='chester-kumler-hall-exterior';
  const architecture=new THREE.Group();architecture.position.set(CHESTER_KUMLER_SITE.x,0,CHESTER_KUMLER_SITE.z);
  const trim=new THREE.Group(),signs=new THREE.Group();architecture.add(trim,signs);root.add(architecture);
  const {cube,hip}=shapes(trim);
  cube('ground',17.2,.20,21.6,0,-.102,-.50);
  cube('path',2.04,.098,8.40,0,.046,13.69);
  cube('grout',13.50,.62,17.40,0,.316,-.95);
  cube('brick',13.32,6.50,17.22,0,3.77,-.95);
  cube('wood',13.8,.16,17.72,0,7.04,-.95);
  hip(13.92,17.82,8.3,3.18,7.12,0,-.95);
  for(const z of [-4.25,1.85]){
    cube('brick',.85,2.44,.96,1.38,10.12,z);
    cube('grout',1.05,.19,1.14,1.38,11.32,z);
  }
  // Street-facing south porch with four masonry piers and a one-story hipped roof.
  cube('grout',13.89,.12,3.90,0,.060,9.38);
  cube('path',4.0,.08,.74,0,.050,11.35);
  cube('wood',13.94,.15,3.98,0,3.19,9.37);
  // Ridge parallel to the front facade, unlike the long main roof.
  const porch=hip(4.12,14.14,10.7,.95,0,0,0);porch.rotation.y=Math.PI/2;porch.position.set(0,3.26,9.34);
  for(const x of [-5.8,-2.25,2.25,5.8]){
    cube('brick',.48,3.04,.58,x,1.66,10.82);
    cube('grout',.65,.15,.73,x,3.09,10.82);
    cube('grout',.62,.12,.70,x,.18,10.82);
  }
  for(const x of [-4.55,4.55])windowBay(cube,{x,z:7.66,y:2.07});
  for(const x of [-4.55,0,4.55])windowBay(cube,{x,z:7.66,y:5.32});
  for(const side of [-1,1])for(const z of [-7.91,-4.42,-.93,2.56,6.05]){
    windowBay(cube,{x:side*6.66,z,y:2.14,heading:side*Math.PI/2});
    windowBay(cube,{x:side*6.66,z,y:5.26,heading:side*Math.PI/2});
    windowBay(cube,{x:side*6.682,z,y:.35,h:.36,w:.89,heading:side*Math.PI/2});
  }
  cube('wood',1.78,2.45,.18,0,1.53,7.72);
  cube('glass',1.48,.29,.029,0,2.54,7.826);
  for(const x of [-.45,.45]){
    cube('desk',.72,1.91,.071,x,1.25,7.842);
    cube('metal',.09,.13,.10,x*.3,1.33,7.900);
  }
  cube('wood',1.55,2.3,.16,0,1.50,-9.62);
  cube('grout',3.04,.24,1.99,0,.125,-10.05);
  const rear=hip(2.24,3.1,1.5,.62,0,0,0);rear.rotation.y=Math.PI/2;rear.position.set(0,2.94,-9.99);
  for(const x of [-1.27,1.27])cube('brick',.29,2.74,.32,x,1.59,-10.66);
  board(signs,'chester-kumler-entry-sign','KUMLER HALL','Brainerd Institute · c. 1916',0,3.15,11.39,3.72,.73);
  const markerX=-3.16,markerZ=13.0;
  cube('metal',.12,1.18,.12,markerX,0.66,markerZ);
  board(signs,'chester-kumler-campus-marker','BRAINERD INSTITUTE','Chester’s Black educational heritage',markerX,1.46,markerZ+.051,2.44,.64);
  mergeGroupByMaterial(trim);
  const {x,z}=CHESTER_KUMLER_SITE;
  const colliders=[shell('kumler-hall-shell',0,-.95,13.60,17.50,0,11.45),
    ...[-5.8,-2.25,2.25,5.8].map(px=>shell('kumler-porch-pier',px,10.82,.48,.58,.1,3.2)),
    shell('kumler-campus-marker',markerX,markerZ,.20,.20,0,1.78),
  ].map(row=>shifted(row,x,z));
  const grounds=[surface('kumler-campus-green',0,-.5,17.20,21.60,0),
    surface('kumler-campus-path',0,13.69,2.04,8.40,.095),
    surface('kumler-porch',0,9.38,13.89,3.90,.12),surface('kumler-porch-step',0,11.35,4,.74,.090),
  ].map(row=>shifted(row,x,z));
  const clearings=[{minX:x-8.6,maxX:x+8.6,minZ:z-11.3,maxZ:z+17.9}];
  return {root,colliders,grounds,clearings,door:CHESTER_KUMLER_DOOR,buildings:[{x,z,w:13.6,d:17.6,label:'Kumler Hall · Brainerd Institute'}],
    zones:[{x:CHESTER_KUMLER_DOOR.x,z:CHESTER_KUMLER_DOOR.z,r:CHESTER_KUMLER_DOOR.radius,label:'Kumler Hall · Brainerd Institute'}]};
}
export function buildChesterKumlerInterior(){
  const root=new THREE.Group(),decor=new THREE.Group(),signs=new THREE.Group(),colliders=[];
  root.name=CHESTER_KUMLER_SCENE;root.add(decor,signs);const {cube}=shapes(decor);
  const bounds={minX:-6.42,maxX:6.42,minZ:-8.33,maxZ:8.33};
  function p(key,w,h,d,x,y,z,tag){
    cube(key,w,h,d,x,y,z);
    if(tag)colliders.push(shell(tag,x,z,w,d,y-h/2,y+h/2));
  }
  p('desk',13.0,.17,16.8,0,-.085,0);
  p('plaster',13.0,.15,16.8,0,3.47,0);
  for(const side of [-1,1]){
    p('plaster',.19,3.41,16.78,side*6.45,1.705,0,'kumler-room-wall');
    p('wood',.08,.16,16.7,side*6.34,.10,0);
    for(const [z,len] of [[6.56,3.64],[2.68,1.60],[-2.26,2.46],[-6.40,3.95]]){
      p('plaster',.16,3.42,len,side*1.44,1.71,z,'kumler-hall-partition');
    }
    p('plaster',4.90,3.42,.16,side*3.9,1.71,.24,'kumler-room-division');
    p('plaster',5.20,3.42,.16,side*3.91,1.71,8.35,'kumler-front-wall');
    for(const z of [-6.98,-5.23,1.62,3.78,6.11]){
      windowBay(cube,{x:side*6.353,z,y:1.91,heading:-side*Math.PI/2,w:1.1,h:1.4});
    }
  }
  p('plaster',12.95,3.42,.18,0,1.71,-8.37,'kumler-rear-wall');
  p('wood',2.42,.46,.20,0,3.12,8.35);p('wood',.15,2.9,.20,-1.25,1.45,8.36);
  p('wood',.15,2.9,.20,1.25,1.45,8.36);
  for(let i=0;i<13;i++)p('wood',2.61,.014,1.05,0,.012,7.65-i*1.15);
  // A central one-flight stair is displayed behind the ground-floor access rail.
  for(let i=0;i<13;i++)p('wood',2.51,.17*(i+1),.33,0,.085*(i+1),-5.93-i*.168);
  p('metal',2.72,.14,.10,0,1.00,-5.68,'kumler-stair-interpretation-rail');
  colliders.push(shell('kumler-stair-interpretation',0,-7.12,2.72,2.86,0,3.36));
  for(const x of [-5.08,-3.10]) {
    p('metal',1.09,.33,2.04,x,.238,-5.31,'kumler-dorm-bed');
    p('linen',1.02,.19,1.97,x,.466,-5.31);
    p('blanket',1.05,.055,1.35,x,.58,-5.08);
    p('linen',.76,.11,.36,x,.59,-5.99);
    p('wood',1.12,.75,.104,x,.47,-6.32);
  }
  p('desk',2.37,.85,.61,-4.64,.44,-7.73,'kumler-dorm-chest');
  p('desk',4.20,.75,.87,4.04,.39,-6.24,'kumler-classroom-desk');
  for(const x of [2.87,4.13,5.35]){
    p('wood',.52,.49,.54,x,.255,-4.98,'kumler-classroom-stool');
    p('linen',.50,.038,.36,x,.79,-6.16);
  }
  p('desk',.93,.83,3.73,5.74,.434,4.02,'kumler-museum-case');
  p('glass',.82,.30,3.58,5.74,1.0,4.02);
  for(const z of [-3.65,0,3.65,6.56]){
    p('metal',.26,.48,.26,0,3.13,z);
    p('warm',.45,.12,.45,0,2.91,z);
  }
  board(signs,'kumler-classroom-display','BRAINERD INSTITUTE','Education for freedpeople and generations of Black students',6.22,2.19,-2.12,3.16,1.00,-Math.PI/2);
  board(signs,'kumler-dorm-display','THE DORMITORY','Circa 1916 · Virtual ground-floor interpretation',-6.20,2.15,-2.92,2.83,.83,Math.PI/2);
  board(signs,'kumler-stair-display','CENTRAL STAIR','Upstairs and basement not part of this virtual tour',0,1.74,-5.60,2.36,.62);
  board(signs,'kumler-exit-display','EXIT TO CHESTER','Kumler Hall · Brainerd Institute',0,3.10,8.22,2.31,.48,Math.PI);
  mergeGroupByMaterial(decor);
  root.add(new THREE.HemisphereLight('#ffebce','#786859',.85));
  const door={x:0,z:7.38,radius:1.15};
  const spawn={x:0,z:5.89,heading:Math.PI};
  return {root,bounds,colliders,grounds:[surface('kumler-original-wood-floor',0,0,12.85,16.68,0)],spawn,freeRoamSpawn:spawn,
    indoor:true,ceiling:3.40,npcs:[],chesterKumlerInterior:{door,stories:CHESTER_KUMLER_STORIES,label:'Kumler Hall'}};
}
