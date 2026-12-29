/** Original lived-in furnishing details for the EXISTING Chester house.
 * Props occupy already-blocked support footprints (or are skipped); they
 * never create independent floor obstacles, alter anchors, or modify saves.
 * Geometry is locally authored and batched once with a small shared palette.
 */
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {FAMILY_COFFEE_TABLE,FAMILY_COFFEE_OWNER} from '../life/family-fixtures.js';
const makeMat=(color,roughness=.8,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
const SIZE=Object.freeze([
 {id:'jordan-nightstand-journal',room:'bedroom',support:'nightstand',x:-7.75,y:.55,z:-5.78,recipe:'journal'},
 {id:'jordan-studio-media-stack',room:'bedroom',support:'desk-rear-storage',x:-4.52,y:.73,z:-6.64,recipe:'media'},
 {id:'family-bath-vanity-soap',room:'bathroom',support:'sink',x:-5.95,y:.85,z:1.12,recipe:'soap'},
 {id:'family-bath-tissue',room:'bathroom',support:'toilet',x:-8.45,y:.75,z:1.18,recipe:'tissue'},
 {id:'family-hall-mail-tray',room:'hall',support:'hall-console',x:2.67,y:.926,z:-2.65,recipe:'mail'},
 {id:'family-living-mug',room:'living',support:'coffee-table',x:FAMILY_COFFEE_TABLE.x-.43,y:.40,z:FAMILY_COFFEE_TABLE.z+.05,recipe:'mug'},
 {id:'family-dining-centerpiece',room:'dining',support:'table',x:6.04,y:.74,z:5.04,recipe:'centerpiece'},
 {id:'family-kitchen-fruit-bowl',room:'kitchen',support:'counter',x:8.74,y:.98,z:6.55,recipe:'fruit'},
 {id:'parents-dresser-organizer',room:'parents-bedroom',support:'parents-dresser',x:8.48,y:.82,z:-4.40,recipe:'organizer'},
 {id:'sister-bedroom-journal',room:'sister-bedroom',support:'sister-dresser',x:-1.49,y:.855,z:-10.19,recipe:'journal'},
 {id:'parents-ensuite-toiletries',room:'parents-ensuite',support:'ensuite-vanity',x:6.57,y:.825,z:-9.52,recipe:'soap'},
 {id:'family-laundry-basket',room:'utility',support:'shelving',x:8.20,y:.795,z:-1.25,recipe:'basket'},
 {id:'family-laundry-detergent',room:'utility',support:'shelving',x:8.20,y:.275,z:-2.42,recipe:'detergent'},
 {id:'family-garage-work-tray',room:'garage',support:'garage-workbench',x:10.80,y:.9325,z:-2.03,recipe:'tools'},
 {id:'family-garage-care-bottles',room:'garage',support:'garage-tool-chest',x:13.78,y:.9655,z:-2.09,recipe:'care'},
]);
export const FAMILY_FURNISHING_DETAILS=Object.freeze(SIZE.map(Object.freeze));
export function buildFamilyFurnishingDetails(root,colliders){
 const m={ink:makeMat('#292d31'),linen:makeMat('#e8ddc5'),teal:makeMat('#406d6a'),wood:makeMat('#805c3e'),rust:makeMat('#b66943'),metal:makeMat('#8b9da2',.37,.58),green:makeMat('#6d8752'),paper:makeMat('#f2e9d5')};
 const output=new THREE.Group();output.name='family-lived-in-detail-batch';root.add(output);
 const rows=[],skipped=[];
 function part(g,geom,mat,x,y,z){
  const mesh=new THREE.Mesh(geom,mat);mesh.position.set(x,y,z);mesh.castShadow=false;mesh.receiveShadow=true;g.add(mesh);return mesh;
 }
 const cub=(g,w,h,d,mat,x,y,z,r=.005)=>part(g,new RoundedBoxGeometry(w,h,d,1,Math.min(r,w/3,h/3,d/3)),mat,x,y,z);
 const cyl=(g,rt,rb,h,mat,x,y,z,n=12)=>part(g,new THREE.CylinderGeometry(rt,rb,h,n),mat,x,y,z);
 const ring=(g,r,t,mat,x,y,z)=>part(g,new THREE.TorusGeometry(r,t,5,14),mat,x,y,z);
 const globe=(g,r,mat,x,y,z)=>part(g,new THREE.SphereGeometry(r,10,7),mat,x,y,z);
 function book(g,w,d,y,x,z,color){
  cub(g,w,.016,d,m[color],x,y+.008,z);cub(g,w*.91,.018,d*.88,m.paper,x,y+.025,z);
  cub(g,w,.006,d,m[color],x,y+.037,z);cub(g,.015,.028,d,m[color],x-w*.46,y+.02,z);
 }
 const bottle=(g,x,z,h,r,color='teal')=>{
  cyl(g,r*.85,r,h*.72,m[color],x,h*.36,z);cyl(g,r*.58,r*.85,h*.13,m[color],x,h*.785,z);
  cyl(g,r*.38,r*.38,h*.15,m.ink,x,h*.925,z);
  cub(g,r*.9,h*.20,.002,m.paper,x,h*.40,z+r*.96);
 };
 const tray=(g,w,d,h,color='wood')=>{
  cub(g,w,.012,d,m[color],0,.006,0);
  for(const x of [-w*.47,w*.47])cub(g,w*.06,h,d,m[color],x,h*.5+.012,0);
  for(const z of [-d*.46,d*.46])cub(g,w,h,d*.06,m[color],0,h*.5+.012,z);
 };
 const recipes={
  journal(g){book(g,.105,.13,0,0,0,'teal');cub(g,.075,.009,.011,m.metal,0,.047,.028);},
  media(g){book(g,.23,.16,0,0,0,'ink');book(g,.20,.14,.041,.01,0,'rust');book(g,.17,.12,.082,-.02,.005,'teal');},
  soap(g){bottle(g,0,0,.135,.028);cub(g,.052,.013,.021,m.metal,.012,.138,0);},
  tissue(g){const roll=cyl(g,.044,.044,.095,m.linen,0,.046,0);roll.rotation.z=Math.PI/2;const hole=cyl(g,.014,.014,.096,m.wood,0,.046,0);hole.rotation.z=Math.PI/2;},
  mail(g){tray(g,.22,.26,.032);cub(g,.12,.007,.18,m.paper,0,.026,-.015);cub(g,.09,.006,.13,m.linen,.025,.034,.02);},
  mug(g){const coaster=cyl(g,.076,.076,.008,m.wood,0,.004,0);cyl(g,.052,.046,.095,m.teal,0,.055,0);
   cyl(g,.042,.042,.004,m.ink,0,.103,0);ring(g,.026,.007,m.teal,.054,.062,0);},
  centerpiece(g){cub(g,.18,.012,.23,m.linen,0,.006,0);cyl(g,.062,.043,.11,m.teal,0,.067,0);cyl(g,.044,.062,.05,m.teal,0,.147,0);
   for(let i=0;i<4;i++){const a=i*2.40;const stem=cyl(g,.004,.004,.15+i*.012,m.green,Math.cos(a)*.018,.23,Math.sin(a)*.018);stem.rotation.z=(i-1.5)*.14;globe(g,.027,m.rust,Math.cos(a)*.034,.30+i*.010,Math.sin(a)*.034);}},
  fruit(g){cyl(g,.104,.055,.044,m.linen,0,.022,0);
   for(const [x,z,c] of [[-.048,0,'rust'],[.042,.022,'green'],[.018,-.043,'rust']])globe(g,.041,m[c],x,.069,z);},
  organizer(g){tray(g,.30,.21,.045);book(g,.12,.14,.014,-.07,0,'rust');cub(g,.12,.075,.14,m.teal,.075,.056,0,.018);cub(g,.13,.018,.15,m.wood,.075,.100,0);},
  basket(g){tray(g,.29,.31,.15);for(let y=.041;y<.15;y+=.04){for(const x of [-.142,.142])cub(g,.009,.018,.29,m.linen,x,y,0);for(const z of [-.15,.15])cub(g,.27,.018,.009,m.linen,0,y,z);}cub(g,.21,.04,.22,m.teal,0,.14,0,.02);},
  detergent(g){bottle(g,-.078,-.01,.23,.052,'teal');bottle(g,.078,.02,.19,.042,'rust');},
  tools(g){tray(g,.42,.24,.045,'ink');for(let i=0;i<5;i++)cyl(g,.025+i*.002,.025+i*.002,.054,m.metal,-.15+i*.072,.04,0,8);cub(g,.29,.019,.026,m.rust,0,.035,.074);},
  care(g){bottle(g,-.10,0,.23,.063,'rust');bottle(g,.10,0,.19,.052,'teal');},
 };
 for(const p of FAMILY_FURNISHING_DETAILS){
  const g=new THREE.Group();g.name='family-furnish-'+p.id;g.position.set(p.x,p.y,p.z);
  recipes[p.recipe](g);output.add(g);g.updateWorldMatrix(true,true);
  const bounds=new THREE.Box3().setFromObject(g);
  // Test in house-local coordinates, even when root later moves in Chester.
  const localMin=root.worldToLocal(bounds.min.clone()),localMax=root.worldToLocal(bounds.max.clone());
  const support=colliders.find(c=>c.tag===p.support&&localMin.x>=c.minX-1e-4&&localMax.x<=c.maxX+1e-4&&localMin.z>=c.minZ-1e-4&&localMax.z<=c.maxZ+1e-4);
  if(!support||localMin.y<p.y-.018){output.remove(g);g.traverse(n=>n.geometry?.dispose());skipped.push(p.id);continue;}
  rows.push({id:p.id,room:p.room,support:p.support,meshCount:g.children.length,
   bounds:{minX:localMin.x,maxX:localMax.x,minY:localMin.y,maxY:localMax.y,minZ:localMin.z,maxZ:localMax.z}});
 }
 // Merge per-prop mesh colors into one original static draw. This deliberately
 // trades individual accessory roughness for the existing mobile draw budget.
 output.updateMatrixWorld(true);
 const geoms=[],sources=[],fixtureRanges=[];let vertexCount=0;
 output.traverse(mesh=>{
  if(!mesh.isMesh)return;
  const geometry=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();
  geometry.applyMatrix4(mesh.matrixWorld);
  const count=geometry.getAttribute('position').count;
  if(mesh.parent.name==='family-furnish-family-living-mug')fixtureRanges.push({owner:FAMILY_COFFEE_OWNER,start:vertexCount,count});
  vertexCount+=count;const colors=new Float32Array(count*3),color=mesh.material.color;
  for(let i=0;i<count;i++){colors[i*3]=color.r;colors[i*3+1]=color.g;colors[i*3+2]=color.b;}
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));geoms.push(geometry);sources.push(mesh);
 });
 let batching={before:sources.length,after:sources.length,merged:0};
 if(geoms.length){
  const geometry=mergeGeometries(geoms,false);
  if(geometry){
   const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.73,metalness:.07}));
   mesh.name='family-furnishing-vertex-batch';mesh.receiveShadow=true;
   if(fixtureRanges.length){mesh.userData.fixtureRanges=fixtureRanges;output.getObjectByName('family-furnish-family-living-mug').userData.fixtureOwner=FAMILY_COFFEE_OWNER;}
   for(const source of sources){source.removeFromParent();source.geometry.dispose();}
   output.add(mesh);batching={before:sources.length,after:1,merged:sources.length};
  }
  geoms.forEach(g=>g.dispose());
 }
 return {rows,skipped,batching};
}
