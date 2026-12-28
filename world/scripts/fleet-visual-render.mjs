// Test-only actual render, same authored geometry, camera, light and asset.
import * as THREE from 'three';
import {RGBELoader} from 'three/addons/loaders/RGBELoader.js';
import {buildChesterNpcVehicle as previous,CHESTER_FLEET_SPECS as orig} from '../qa/original-chester-traffic-fleet.js';
import {buildChesterNpcVehicle as current,CHESTER_FLEET_SPECS as next} from '../src/world/game/chester-traffic-fleet.js';
const scene=new THREE.Scene();scene.background=new THREE.Color('#20262f');
const renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
renderer.setSize(960,640);renderer.setPixelRatio(1);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1;
document.getElementById('host').appendChild(renderer.domElement);
const hdr=await new RGBELoader().loadAsync('/src/world/assets/2026/sky_day_1k.hdr');
hdr.mapping=THREE.EquirectangularReflectionMapping;scene.environment=hdr;
scene.add(new THREE.HemisphereLight(0xd8e9ff,0x514237,1.35));
const sun=new THREE.DirectionalLight(0xffeddb,2.1);sun.position.set(6,8,4);scene.add(sun);
const floor=new THREE.Mesh(new THREE.PlaneGeometry(30,30),new THREE.MeshStandardMaterial({color:'#4d5054',roughness:.88}));floor.rotation.x=-Math.PI/2;floor.position.y=-.004;scene.add(floor);
const camera=new THREE.PerspectiveCamera(39,1.5,.1,100);let active=null;
window.renderFleet=(kind,side,view)=>{
 if(active)scene.remove(active);
 const spec=orig[kind];if(JSON.stringify(spec)!==JSON.stringify(next[kind]))throw Error('dimension parity');
 active=(side==='before'?previous:current)({kind});scene.add(active);
 if(view==='three-quarter'){camera.position.set(5.8,3.1,6.6);camera.lookAt(0,.75,0)}else{camera.position.set(5.2,1.1,1.7);camera.lookAt(0,.55,0)}
 camera.updateMatrixWorld(true);
 // Equal cold and warm submissions, no runtime asset/material changes.
 // First encounter with the HDR may lazily generate PMREM in Three r160.
 const submissions=[];
 for(let i=0;i<3;i++){
  renderer.render(scene,camera);
  submissions.push({calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,contextLost:renderer.getContext().isContextLost()});
 }
 let sourceCalls=1,sourceTriangles=2; // The one authored review floor plane.
 active.traverse(o=>{if(o.isMesh){sourceCalls++;sourceTriangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3}});
 const warm=submissions[2];
 return {camera:camera.position.toArray(),quaternion:camera.quaternion.toArray(),...warm,submissions,expected:{calls:sourceCalls,triangles:sourceTriangles}};
};window.fleetReady=true;
