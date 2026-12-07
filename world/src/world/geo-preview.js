import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {createGeoRuntime} from './game/geo-runtime.js';
const scene=new THREE.Scene();scene.background=new THREE.Color(0xa5bacb);scene.fog=new THREE.Fog(0xa5bacb,400,1200);
const camera=new THREE.PerspectiveCamera(55,innerWidth/innerHeight,1,2000);camera.position.set(90,120,150);
const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setSize(innerWidth,innerHeight);document.body.append(renderer.domElement);
const controls=new OrbitControls(camera,renderer.domElement);controls.maxDistance=350;controls.maxPolarAngle=Math.PI*.48;
scene.add(new THREE.HemisphereLight(0xeaf5ff,0x686052,2));const sun=new THREE.DirectionalLight(0xffebcf,2);sun.position.set(100,200,80);scene.add(sun);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(20000,20000),new THREE.MeshStandardMaterial({color:0x69796a}));ground.rotation.x=-Math.PI/2;scene.add(ground);
const runtime=createGeoRuntime({quality:innerWidth<700?'mobile':'desktop',loadTile:t=>{const x=t.x*256,z=t.z*256,roads=[{id:'n',lanes:2,points:[[x+128,z],[x+128,z+256]]},{id:'e',lanes:2,points:[[x,z+128],[x+256,z+128]]}],buildings=[];for(let i=0;i<4;i++)for(let j=0;j<4;j++){const a=x+12+i*64,b=z+12+j*64;buildings.push({id:i+':'+j,height:8+Math.abs((t.x*13+t.z*7+i*11+j*3)%40),rings:[[[a,b],[a+36,b],[a+36,b+36],[a,b+36],[a,b]]]});}return {roads,buildings,provenance:{source:'TGG synthetic preview'}};}});
scene.add(runtime.root);let x=0,z=0;const status=document.querySelector('#status');
function move(dx,dz){x+=dx;z+=dz;camera.position.x+=dx;camera.position.z+=dz;controls.target.set(x,0,z);const r=runtime.update(x,z);status.textContent='Tile '+r.center+' · '+r.resident.length+' loaded';}
for(const [id,dx,dz] of [['north',0,-32],['south',0,32],['west',-32,0],['east',32,0]])document.getElementById(id).onclick=()=>move(dx,dz);
addEventListener('keydown',e=>{const d={w:[0,-16],s:[0,16],a:[-16,0],d:[16,0],ArrowUp:[0,-16],ArrowDown:[0,16],ArrowLeft:[-16,0],ArrowRight:[16,0]}[e.key];if(d){e.preventDefault();move(...d);}});
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});move(0,0);renderer.setAnimationLoop(()=>{controls.update();renderer.render(scene,camera);});
