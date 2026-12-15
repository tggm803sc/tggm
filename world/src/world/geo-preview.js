import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import {createGeoScene} from './game/geo-renderer.js';
import {captureMapPng,exportMapGlb} from './game/tgg-map-render-export.js';
import {buildChesterPackage,TGG_LOTS,TGG_BUILDINGS} from './game/tgg-chester-map.js';
import {moveCapsule} from './game/foot-physics.js';
import {importGeoWorld} from './game/geo-world.js';
import * as THREE from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {createGeoRuntime} from './game/geo-runtime.js';
const scene=new THREE.Scene();scene.background=new THREE.Color(0xa5bacb);scene.fog=new THREE.Fog(0xa5bacb,400,1200);
const camera=new THREE.PerspectiveCamera(55,innerWidth/innerHeight,1,2000);camera.position.set(90,120,150);
const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setSize(innerWidth,innerHeight);document.body.append(renderer.domElement);
const controls=new OrbitControls(camera,renderer.domElement);controls.maxDistance=350;controls.maxPolarAngle=Math.PI*.48;
scene.add(new THREE.HemisphereLight(0xeaf5ff,0x686052,2));const sun=new THREE.DirectionalLight(0xffebcf,2);sun.position.set(100,200,80);scene.add(sun);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(20000,20000),new THREE.MeshStandardMaterial({color:0x69796a}));ground.rotation.x=-Math.PI/2;scene.add(ground);
let runtime=createGeoRuntime({quality:innerWidth<700?'mobile':'desktop',loadTile:t=>{const x=t.x*256,z=t.z*256,roads=[{id:'n',lanes:2,points:[[x+128,z],[x+128,z+256]]},{id:'e',lanes:2,points:[[x,z+128],[x+256,z+128]]}],buildings=[];for(let i=0;i<4;i++)for(let j=0;j<4;j++){const a=x+12+i*64,b=z+12+j*64;buildings.push({id:i+':'+j,height:8+Math.abs((t.x*13+t.z*7+i*11+j*3)%40),rings:[[[a,b],[a+36,b],[a+36,b+36],[a,b+36],[a,b]]]});}return {roads,buildings,provenance:{source:'TGG synthetic preview'}};}});
scene.add(runtime.root);let x=0,z=0;
const player=new THREE.Group();const body=new THREE.Mesh(new THREE.CapsuleGeometry(.28,.85,4,8),new THREE.MeshStandardMaterial({color:0x294e69}));body.position.y=.75;const head=new THREE.Mesh(new THREE.SphereGeometry(.22,12,8),new THREE.MeshStandardMaterial({color:0x94694d}));head.position.y=1.55;player.add(body,head);scene.add(player);
const keys=new Set();const clock=new THREE.Clock();const status=document.querySelector('#status');
function move(dx,dz,reset=false){const boxes=[];runtime.root.traverse(o=>{if(o.isMesh&&o.name.startsWith('building:')){const b=new THREE.Box3().setFromObject(o);boxes.push({minX:b.min.x,maxX:b.max.x,minZ:b.min.z,maxZ:b.max.z,minY:b.min.y,maxY:b.max.y});}});const next=reset?{x:x+dx,z:z+dz}:moveCapsule({x,y:0,z},dx,dz,boxes);camera.position.x+=next.x-x;camera.position.z+=next.z-z;if(next.x!==x||next.z!==z)player.rotation.y=Math.atan2(next.x-x,next.z-z);x=next.x;z=next.z;player.position.set(x,0,z);controls.target.set(x,0,z);const r=runtime.update(x,z);status.textContent='Tile '+r.center+' · '+r.resident.length+' loaded';}
for(const [id,dx,dz] of [['north',0,-32],['south',0,32],['west',-32,0],['east',32,0]])document.getElementById(id).onclick=()=>move(dx/16,dz/16);
addEventListener('keydown',e=>{if(e.target instanceof HTMLInputElement)return;const k=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){e.preventDefault();keys.add(k);}});addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));addEventListener('blur',()=>keys.clear());
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});move(0,0);renderer.setAnimationLoop(()=>{const dt=Math.min(clock.getDelta(),.05);const dx=Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft')),dz=Number(keys.has('s')||keys.has('arrowdown'))-Number(keys.has('w')||keys.has('arrowup'));const len=Math.hypot(dx,dz);if(len)move(dx/len*5*dt,dz/len*5*dt);controls.update();renderer.render(scene,camera);});

const panel=document.querySelector('header');
const result=document.getElementById('tgg-map-result'), lot=document.getElementById('tgg-map-lot'), building=document.getElementById('tgg-map-building');
for(const row of TGG_LOTS)lot.add(new Option(row.label,row.id));
for(const row of TGG_BUILDINGS)building.add(new Option(row.label,row.id));
const placements=new Map([['northwest','shop'],['northeast','home'],['southeast','studio']]);
let inChester=false;
function showDistrict(data,spawnX,spawnZ){
 const next=createGeoRuntime({quality:innerWidth<700?'mobile':'desktop',loadTile:t=>t.x===0&&t.z===0?data:{roads:[],buildings:[],provenance:data.provenance}});
 try { next.update(spawnX,spawnZ); } catch(error) { next.dispose(); throw error; }
 runtime.dispose();scene.remove(runtime.root);runtime=next;scene.add(runtime.root);move(spawnX-x,spawnZ-z,true);
}
function showChester(nextPlacements,message,viewLot=null){
 try{
  const pack=buildChesterPackage(nextPlacements),data=importGeoWorld(pack.collection,pack);
  showDistrict(data,viewLot?.x??128,viewLot?.z??128);
  placements.clear();for(const entry of nextPlacements)placements.set(...entry);
  inChester=true; result.textContent=message+' · '+data.buildings.length+' buildings.';
 }catch(error){result.textContent='Could not render Chester: '+error.message;}
}
function openChester(){showChester(new Map(placements),'Original Chester block opened');}
document.getElementById('tgg-map-open').onclick=openChester;
for(const [button,remove] of [['tgg-map-place',false],['tgg-map-remove',true]]){
 document.getElementById(button).onclick=()=>{
  const chosen=TGG_LOTS.find(item=>item.id===lot.value),style=TGG_BUILDINGS.find(item=>item.id===building.value);
  if(!chosen||(!remove&&!style))return;
  const next=new Map(placements);
  if(remove)next.delete(chosen.id);else next.set(chosen.id,style.id);
  showChester(next,remove?'Cleared '+chosen.label:'Placed '+style.label+' on '+chosen.label,{x:chosen.x,z:128});
 };
}
document.getElementById('tgg-map-export').onclick=()=>{
 if(!inChester){result.textContent='Open the original Chester block first.';return;}
 const p=buildChesterPackage(placements), url=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='tgg-chester.geojson';a.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
 result.textContent='Exported TGG Chester map. Import this file in Real City Lab to reopen it.';
};
function downloadMapAsset(blob,name){
 const url=URL.createObjectURL(blob), a=document.createElement('a');
 a.href=url; a.download=name; document.body.append(a); a.click(); a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),5000);
}
for(const [id,working,label,make] of [
 ['tgg-map-render','Rendering current camera…','PNG rendered',()=>captureMapPng(renderer,scene,camera)],
 ['tgg-map-model','Exporting Chester meshes…','3D model exported',async()=>{
  const p=buildChesterPackage(placements);
  return exportMapGlb(importGeoWorld(p.collection,p),district=>createGeoScene(district,{attachBuildingGlazing:true}),new GLTFExporter());
 }],
]){
 const button=document.getElementById(id);
 button.onclick=async()=>{
  if(!inChester){result.textContent='Open the original Chester block first.';return;}
  button.disabled=true;result.textContent=working;
  try{const asset=await make();downloadMapAsset(asset.blob,asset.filename);result.textContent=label+': '+asset.filename;}
  catch(error){result.textContent='Export failed: '+error.message;}
  finally{button.disabled=false;}
 };
}
const input=document.createElement('input');input.type='file';input.accept='.json,.geojson';input.setAttribute('aria-label','Import geographic dataset');panel.append(input);
const note=document.createElement('p');note.textContent='Import a licensed GeoJSON package with origin, source, license, version and collection fields.';panel.append(note);
input.onchange=async()=>{try{const file=input.files[0];if(!file)return;if(file.size>10000000)throw Error('Dataset exceeds 10 MB preview limit');const p=JSON.parse(await file.text());const data=importGeoWorld(p.collection,p);if(!data.roads.length&&!data.buildings.length)throw Error('No supported features');if(data.roads.length+data.buildings.length>5000)throw Error('Preview limited to 5000 features');showDistrict(data,0,0);inChester=false;result.textContent='Imported map is read-only. Open Chester to edit the original block.';note.textContent='Imported static district: '+data.provenance.source+' · '+data.provenance.license+' · '+data.roads.length+' roads · '+data.buildings.length+' buildings · '+data.rejected.length+' rejected. Not live map data.';}catch(e){note.textContent='Import failed: '+e.message;}finally{input.value='';}};
openChester();
