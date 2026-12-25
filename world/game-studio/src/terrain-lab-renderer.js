import * as THREE from 'three';
import {pbrMaterial} from '../../src/world/reality/pbr-materials.js';
import {GRID,CELLS,STEP_METRES,TERRAIN_SWATCHES,validateTerrainDraft,newTerrainDraft} from './terrain-lab-domain.js';
const materialIndex=new Map(TERRAIN_SWATCHES.map((s,i)=>[s.id,i]));
/** One persistent indexed geometry, at most five material draw groups.
 * Heights update in place; painting repacks index groups only on edits. */
export function createTerrainGeometry(){
 const g=new THREE.BufferGeometry(),positions=new Float32Array(GRID*GRID*3),uv=new Float32Array(GRID*GRID*2);
 for(let z=0;z<GRID;z++)for(let x=0;x<GRID;x++){
  const i=z*GRID+x;positions[i*3]=(x-CELLS/2)*STEP_METRES;positions[i*3+2]=(z-CELLS/2)*STEP_METRES;uv[i*2]=x/CELLS;uv[i*2+1]=z/CELLS;
 }
 g.setAttribute('position',new THREE.BufferAttribute(positions,3));g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
 g.setIndex(new THREE.BufferAttribute(new Uint16Array(CELLS*CELLS*6),1));return g;
}
export function updateTerrainGeometry(g,draft){
 if(!validateTerrainDraft(draft).ok)throw Error('Invalid terrain geometry draft.');
 const pos=g.getAttribute('position');for(let i=0;i<draft.heightsCm.length;i++)pos.array[i*3+1]=draft.heightsCm[i]/100;pos.needsUpdate=true;
 const groups=Array.from({length:TERRAIN_SWATCHES.length},()=>[]);
 for(let z=0;z<CELLS;z++)for(let x=0;x<CELLS;x++){
  const a=z*GRID+x,b=a+1,c=a+GRID,d=c+1;
  groups[materialIndex.get(draft.swatches[z*CELLS+x])].push(a,c,b,b,c,d);
 }
 const index=g.getIndex();let offset=0;g.clearGroups();
 for(let i=0;i<groups.length;i++)if(groups[i].length){index.array.set(groups[i],offset);g.addGroup(offset,groups[i].length,i);offset+=groups[i].length;}
 index.needsUpdate=true;g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
 return g;
}
export function createTerrainPreview(container,onBrush){
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(48,1,.1,150),renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});
 renderer.setPixelRatio(Math.min(1.5,window.devicePixelRatio||1));renderer.outputColorSpace=THREE.SRGBColorSpace;
 renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;container.append(renderer.domElement);
 renderer.domElement.setAttribute('aria-label','Interactive 3D terrain preview');
 const geometry=updateTerrainGeometry(createTerrainGeometry(),newTerrainDraft()),materials=TERRAIN_SWATCHES.map(s=>pbrMaterial(s.pbr));
 const mesh=new THREE.Mesh(geometry,materials);mesh.name='TGG isolated 32m terrain';scene.add(mesh);
 const hemisphere=new THREE.HemisphereLight(0xb8d7fc,0x594631,2.2),sun=new THREE.DirectionalLight(0xffecd0,2);sun.position.set(-17,32,12);scene.add(hemisphere,sun);
 const grid=new THREE.GridHelper(32,32,0xb0a99b,0x697575);grid.position.y=-2.03;scene.add(grid);
 const rainData=new Float32Array(96*6),rainGeo=new THREE.BufferGeometry();rainGeo.setAttribute('position',new THREE.BufferAttribute(rainData,3));
 const rainMat=new THREE.LineBasicMaterial({color:0xb9dcff,transparent:true,opacity:.6}),rain=new THREE.LineSegments(rainGeo,rainMat);scene.add(rain);rain.visible=false;
 const drops=Array.from({length:96},(_,i)=>({x:((i*113)%321)/10-16,z:((i*71+17)%321)/10-16,y:((i*29)%131)/10-2.5}));
 let closed=false,frame=0,angle=.70,weather='clear',last=0,draws=0;
 function draw(){if(closed)return;renderer.render(scene,camera);draws++;}
 function positionCamera(){camera.position.set(Math.sin(angle)*34,27,Math.cos(angle)*34);camera.lookAt(0,1.2,0);}
 const size=()=>{const width=Math.max(240,container.clientWidth||640),height=Math.max(250,container.clientHeight||420);renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();draw();};
 const resize=new ResizeObserver(size);resize.observe(container);positionCamera();size();
 const ray=new THREE.Raycaster();
 function point(event){if(closed)return;const b=renderer.domElement.getBoundingClientRect();ray.setFromCamera({x:(event.clientX-b.left)/b.width*2-1,y:-(event.clientY-b.top)/b.height*2+1},camera);
  const hit=ray.intersectObject(mesh,false)[0];if(hit)onBrush(Math.max(0,Math.min(CELLS,Math.round(hit.point.x+CELLS/2))),Math.max(0,Math.min(CELLS,Math.round(hit.point.z+CELLS/2))));}
 renderer.domElement.addEventListener('pointerdown',point);
 function tick(now){if(closed||weather!=='rain'){frame=0;return;}const dt=last?Math.min(.05,(now-last)/1000):0;last=now;
  for(let i=0;i<drops.length;i++){const d=drops[i];d.y-=dt*8;if(d.y<-2.5)d.y=12;const j=i*6;rainData.set([d.x,d.y,d.z,d.x+.04,d.y-.55,d.z+.08],j);}
  rainGeo.getAttribute('position').needsUpdate=true;draw();frame=requestAnimationFrame(tick);
 }
 function update(draft){
  if(closed)return;updateTerrainGeometry(geometry,draft);weather=draft.weather;
  const state=draft.lighting;
  scene.background=new THREE.Color(state==='night'?'#141d32':state==='sunset'?'#b97d62':'#a8c7de');
  hemisphere.color.set(state==='night'?'#6576b0':state==='sunset'?'#ffc28b':'#b8d7fc');hemisphere.intensity=state==='night'?.8:1.9;
  sun.color.set(state==='night'?'#8dafef':state==='sunset'?'#ff9d5a':'#ffecd0');sun.intensity=state==='night'?.65:state==='sunset'?2.7:2.1;
  sun.position.set(-17,state==='sunset'?8:32,12);
  scene.fog=weather==='fog'?new THREE.Fog(scene.background,12,54):weather==='rain'?new THREE.Fog(scene.background,24,70):null;
  rain.visible=weather==='rain';
  if(weather==='rain'&&!frame){last=0;frame=requestAnimationFrame(tick);}else if(weather!=='rain'&&frame){cancelAnimationFrame(frame);frame=0;}
  draw();
 }
 async function exportGlb(){if(closed)throw Error('Terrain preview closed.');const {GLTFExporter}=await import('three/addons/exporters/GLTFExporter.js');return await new GLTFExporter().parseAsync(mesh,{binary:true,onlyVisible:true});}
 function dispose(){if(closed)return;closed=true;resize.disconnect();if(frame)cancelAnimationFrame(frame);renderer.domElement.removeEventListener('pointerdown',point);
  geometry.dispose();materials.forEach(m=>m.dispose());rainGeo.dispose();rainMat.dispose();grid.geometry.dispose();grid.material.dispose();renderer.dispose();renderer.domElement.remove();}
 return {update,orbit(delta){angle+=delta;positionCamera();draw();},exportGlb,dispose,stats(){return{vertices:geometry.getAttribute('position').count,triangles:geometry.getIndex().count/3,materialGroups:geometry.groups.length,draws,webgl:renderer.getContext().getParameter(renderer.getContext().VERSION)};}};
}
