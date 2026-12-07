import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildVehicleMesh } from '../world/game/vehicle-builder.js';
import { listProfiles } from '../world/game/vehicle-geometry.js';
const $=id=>document.getElementById(id);
const status=s=>{$('status').textContent=s;};
const renderer=new THREE.WebGLRenderer({canvas:$('canvas'),antialias:true});
renderer.toneMapping=THREE.ACESFilmicToneMapping;
const scene=new THREE.Scene();
const pmrem=new THREE.PMREMGenerator(renderer);
const room=new RoomEnvironment();
const env=pmrem.fromScene(room);
scene.environment=env.texture;room.dispose();pmrem.dispose();
const camera=new THREE.PerspectiveCamera(50,1,.03,100);
const controls=new OrbitControls(camera,renderer.domElement);
const sun=new THREE.DirectionalLight(0xffffff,2);sun.position.set(5,10,5);scene.add(sun,new THREE.AmbientLight(0xffffff,.5));
const ground=new THREE.Mesh(new THREE.PlaneGeometry(30,30),new THREE.MeshStandardMaterial({color:0x303840,roughness:.8}));ground.rotation.x=-Math.PI/2;ground.position.y=-.01;scene.add(ground);
let current,helper,box,wheels=[],busy=false;
const ids=listProfiles();
for(const id of ids){const o=document.createElement('option');o.value=id;o.textContent=id;$('vehicle').append(o);}
function dispose(root){const gs=new Set(),ms=new Set();root.traverse(o=>{if(o.geometry)gs.add(o.geometry);for(const m of [].concat(o.material||[]))ms.add(m);});gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());root.removeFromParent();}
function paint(){current.traverse(o=>{if(o.userData.paintable)o.material.color.set($('paint').value);});}
function frame(){const size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3()),d=Math.max(size.x,size.y,size.z)*1.7;const v=$('view').value;const offsets={orbit:[d*.8,d*.55,d*.8],front:[0,d*.3,d],rear:[0,d*.3,-d],side:[d,d*.25,0],top:[0,d,.01]};controls.enabled=v!=='cockpit';if(v==='cockpit'){const p=current.userData.profile;camera.position.set(p.cabin==='bike'?0:-p.width*.2,p.height*.68,-p.length*.04);controls.target.set(camera.position.x,camera.position.y,p.length);camera.lookAt(controls.target);}else{controls.target.copy(center);camera.position.copy(center).add(new THREE.Vector3(...offsets[v]||offsets.orbit));controls.update();}controls.saveState();}
function load(id){if(!ids.includes(id))throw Error('Unknown vehicle');if(current)dispose(current);if(helper)dispose(helper);current=buildVehicleMesh(id);wheels=[];current.traverse(o=>{if(o.isMesh&&o.material?.isMeshPhysicalMaterial&&o.name!=='windshield')o.userData.paintable=true;if(o.name==='wheel')wheels.push({o,q:o.quaternion.clone()});});scene.add(current);paint();box=new THREE.Box3().setFromObject(current);helper=new THREE.Box3Helper(box,0x80efae);helper.visible=$('collision').checked;scene.add(helper);frame();status('Prototype ready: '+id);}
function manifest(){let meshes=0,triangles=0,vertices=0;const materials=new Set(),targets=[];current.traverse(o=>{if(o.isMesh){meshes++;const g=o.geometry;vertices+=g.attributes.position.count;triangles+=(g.index?.count||g.attributes.position.count)/3;[].concat(o.material).forEach(m=>materials.add(m.uuid));}if(o.name==='wheel'||o.name==='steering')targets.push(o.name);});return {schema:1,quality:'experimental',id:current.userData.id,units:'meters',dimensions:box.getSize(new THREE.Vector3()).toArray(),collision:{type:'preview-aabb',min:box.min.toArray(),max:box.max.toArray()},meshes,triangles,vertices,materials:materials.size,animationTargets:targets,paint:$('paint').value};}
function download(data,name,type){const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
async function exportAsset(binary){if(busy)return;busy=true;const id=current.userData.id;const model=current.clone(true);try{status('Exporting and checking reimport…');const data=await new GLTFExporter().parseAsync(model,{binary});const payload=binary?data:JSON.stringify(data);const imported=await new GLTFLoader().parseAsync(payload,'');const b=new THREE.Box3().setFromObject(imported.scene);if(b.isEmpty())throw Error('Empty exported asset');dispose(imported.scene);download(payload,id+(binary?'.glb':'.gltf'),binary?'model/gltf-binary':'model/gltf+json');status('Export reimport check passed: '+id);}catch(e){status('Export failed: '+e.message);}finally{busy=false;}}
function lighting(){const mode=$('lighting').value;sun.intensity=mode==='night'?.25:mode==='showroom'?3:2;scene.background=new THREE.Color(mode==='night'?0x080c16:mode==='showroom'?0x30363c:0x687989);}
function resize(){const w=$('viewport').clientWidth,h=$('viewport').clientHeight;if(!w||!h)return;renderer.setPixelRatio(Math.min(devicePixelRatio,$('quality').value==='mobile'?1:2));renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
$('vehicle').onchange=()=>{if(!busy)load($('vehicle').value);else $('vehicle').value=current.userData.id;};$('paint').oninput=()=>{if(!busy)paint();};$('view').onchange=frame;$('reset').onclick=()=>{$('view').value='orbit';frame();};$('lighting').onchange=lighting;$('quality').onchange=resize;$('collision').onchange=()=>{helper.visible=$('collision').checked;};$('export').onclick=()=>exportAsset(true);$('gltf').onclick=()=>exportAsset(false);$('manifest').onclick=()=>download(JSON.stringify(manifest(),null,2),current.userData.id+'.manifest.json','application/json');
const key='tgg.vehicle-studio.v1';$('save').onclick=()=>{try{localStorage.setItem(key,JSON.stringify({id:current.userData.id,paint:$('paint').value,lighting:$('lighting').value,quality:$('quality').value}));status('Configuration saved');}catch(e){status(e.message);}};$('restore').onclick=()=>{if(busy)return;try{const c=JSON.parse(localStorage.getItem(key));if(!c||!ids.includes(c.id)||!/^#[0-9a-f]{6}$/i.test(c.paint))throw Error('No valid configuration');$('vehicle').value=c.id;$('paint').value=c.paint;if(['day','night','showroom'].includes(c.lighting))$('lighting').value=c.lighting;if(['desktop','mobile'].includes(c.quality))$('quality').value=c.quality;load(c.id);lighting();resize();}catch(e){status(e.message);}};
load(ids[0]);lighting();resize();new ResizeObserver(resize).observe($('viewport'));
let last=performance.now(),angle=0,report=0;renderer.setAnimationLoop(now=>{const dt=Math.min(.1,(now-last)/1000);last=now;if($('animate').checked)angle+=dt*4;else angle=0;for(const {o,q} of wheels)o.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),angle));if(controls.enabled)controls.update();renderer.render(scene,camera);if(now-report>500){report=now;const m=manifest();$('stats').textContent=JSON.stringify({...m,drawCalls:renderer.info.render.calls,frameIntervalMs:Math.round(dt*1000)},null,2);}});
