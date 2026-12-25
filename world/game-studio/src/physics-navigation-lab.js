/** Studio-only rendering adapter. No career, filesystem, storage, network,
 * mission or world mutations. The laboratory opens only on explicit click. */
import * as THREE from 'three';
import { buildPassageDoor } from '../../src/world/game/door-system.js';
import { FOOT } from '../../src/world/game/foot-physics.js';
import { LAB_SOLIDS,LAB_SURFACES,DOOR,START,GOAL,DT,makeLab,startDiagnostic,tickDiagnostic,diagnosticReceipt } from './physics-navigation-domain.js';
import './physics-navigation-lab.css';

function node(tag,copy,attributes={}){
 const n=document.createElement(tag);
 if(copy!==undefined)n.textContent=copy;
 for(const [key,value] of Object.entries(attributes))n.setAttribute(key,value);
 return n;
}
function button(label,handler){
 const n=node('button',label,{type:'button',class:'button secondary'});
 n.addEventListener('click',handler);return n;
}
function material(color){return new THREE.MeshStandardMaterial({color,roughness:.78});}
function makeBox(scene,b,color,height=b.maxY){
 const mesh=new THREE.Mesh(new THREE.BoxGeometry(b.maxX-b.minX,height,b.maxZ-b.minZ),material(color));
 mesh.position.set((b.minX+b.maxX)/2,height/2,(b.minZ+b.maxZ)/2);mesh.name=b.tag;scene.add(mesh);return mesh;
}
function dispose(root){
 const gs=new Set(),ms=new Set();
 root.traverse(n=>{if(n.geometry)gs.add(n.geometry);if(n.material)for(const m of [].concat(n.material))ms.add(m);});
 gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());
}
export function openPhysicsNavigationLab(){
 if(document.querySelector('#tgg-physics-navigation-dialog'))return;
 const dialog=node('dialog',undefined,{id:'tgg-physics-navigation-dialog','aria-label':'Disposable physics and navigation lab',class:'tgg-physics-navigation-dialog'});
 const header=node('div',undefined,{class:'tgg-physics-nav-header'});
 header.append(node('h2','TGG Physics & Navigation Lab'),button('Close lab',()=>dialog.close()));
 dialog.append(header,node('p','Actual World capsule, gravity, grounded surface probe, solid door leaf and collision-checked interaction path solver. Original diagnostic room only. No career, map, or native Unreal changes.',{class:'note'}));
 const controls=node('div',undefined,{class:'tgg-physics-nav-controls'}),readout=node('p','Preparing local renderer…',{role:'status','aria-label':'Physics navigation status'});
 const receipt=node('pre','',{class:'tgg-physics-nav-receipt','aria-label':'Physics navigation receipt'});
 const viewport=node('div',undefined,{class:'tgg-physics-nav-viewport'});
 const legend=node('p','Gold capsule: walker · Teal disc: destination · Pale blue: planned route · Slate: solid walls · Orange: obstacle · Green: raised ground',{class:'note'});
 dialog.append(controls,viewport,legend,readout,receipt); document.body.append(dialog);
 let renderer,frame=0,closed=false,playing=false,last=0,acc=0,resize,scene,routeLine=null,state=makeLab(false);
 let door,walker,draw,updateControls,renderRoute;
 function cleanup(){
  if(closed)return;closed=true;playing=false;cancelAnimationFrame(frame);
  resize?.disconnect();document.removeEventListener('visibilitychange',hide);
  if(scene)dispose(scene);
  if(renderer){renderer.dispose();renderer.forceContextLoss();}
  dialog.remove();
 }
 function hide(){if(document.hidden&&playing){playing=false;cancelAnimationFrame(frame);frame=0;updateControls?.();}}
 dialog.addEventListener('close',cleanup,{once:true});document.addEventListener('visibilitychange',hide);
 dialog.showModal();
 try{
  renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));
  renderer.setClearColor('#111923');renderer.domElement.setAttribute('aria-label','Live 3D diagnostic scene');
  viewport.append(renderer.domElement);
  scene=new THREE.Scene();const camera=new THREE.PerspectiveCamera(43,1,.1,75);
  camera.position.set(0,16,15);camera.lookAt(0,0,0);
  const sun=new THREE.DirectionalLight(0xffffff,2.1);sun.position.set(-5,12,8);
  scene.add(sun,new THREE.HemisphereLight(0xd5e8ff,0x595443,2.0));
  for(const s of LAB_SURFACES){
   const height=s.top||.07;
   const m=new THREE.Mesh(new THREE.BoxGeometry(s.maxX-s.minX,height,s.maxZ-s.minZ),material(s.top?'#3a7663':'#4c5966'));
   m.position.set((s.minX+s.maxX)/2,s.top-height/2,(s.minZ+s.maxZ)/2);scene.add(m);
  }
  const grid=new THREE.GridHelper(13.6,34,0x99aabb,0x586d7f); grid.scale.z=7.6/13.6;grid.position.y=.008;scene.add(grid);
  LAB_SOLIDS.forEach(b=>makeBox(scene,b,b.tag==='workbench'?'#e4a054':'#526f8b'));
  door=buildPassageDoor({...DOOR,x:DOOR.hingeX,z:DOOR.hingeZ,open:0,color:'#d0ae79'});
  scene.add(door.group);
  const target=new THREE.Mesh(new THREE.CylinderGeometry(.48,.48,.045,32),material('#31c5a7'));
  target.position.set(GOAL.x,.245,GOAL.z);scene.add(target);
  const initial=new THREE.Mesh(new THREE.CylinderGeometry(.48,.48,.025,32),material('#c5a661'));
  initial.position.set(START.x,.02,START.z);scene.add(initial);
  walker=new THREE.Mesh(new THREE.CapsuleGeometry(FOOT.radius,FOOT.height-2*FOOT.radius,8,16),material('#f1cb67'));
  scene.add(walker);
  let dimensions='';
  draw=()=>{
   const width=Math.max(1,viewport.clientWidth),height=Math.max(1,viewport.clientHeight),k=width+':'+height;
   if(k!==dimensions){dimensions=k;renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();}
   walker.position.set(state.walker.x,state.walker.y+FOOT.height/2,state.walker.z);
   renderer.render(scene,camera);renderer.domElement.dataset.drawCalls=String(renderer.info.render.calls);
  };
  renderRoute=()=>{
   if(routeLine){scene.remove(routeLine);dispose(routeLine);routeLine=null;}
   if(state.path.length){
    const points=[START,...state.path].map(p=>new THREE.Vector3(p.x,p.x>=3.7?.26:.045,p.z));
    routeLine=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:0x9ed8ff}));scene.add(routeLine);
   }
  };
  const doorBtn=button('Open door',()=>{
   state=makeLab(!state.open);door.setOpen(state.open?1:0);renderRoute();refresh();
  });
  const routeBtn=button('Plan & walk route',()=>begin('route'));
  const directBtn=button('Try straight walk',()=>begin('direct'));
  const dropBtn=button('Run gravity drop',()=>begin('drop'));
  const pauseBtn=button('Pause',()=>{
   if(playing){playing=false;cancelAnimationFrame(frame);frame=0;refresh();}
   else if(state.status==='running')play();
  });
  const stepBtn=button('Step one tick',()=>{if(!playing&&state.status==='running'){state=tickDiagnostic(state);refresh();}});
  const resetBtn=button('Reset fixture',()=>{stop();state=makeLab(state.open);renderRoute();refresh();});
  function stop(){playing=false;cancelAnimationFrame(frame);frame=0;acc=0;}
  function begin(mode){stop();state=startDiagnostic(state.open,mode);renderRoute();refresh();if(state.status==='running')play();}
  updateControls=()=>{
   doorBtn.textContent=state.open?'Close door':'Open door';
   doorBtn.disabled=state.status==='running';
   pauseBtn.disabled=state.status!=='running';pauseBtn.textContent=playing?'Pause':'Resume';
   stepBtn.disabled=playing||state.status!=='running';
   routeBtn.disabled=directBtn.disabled=dropBtn.disabled=playing;
  };
  function refresh(){
   readout.textContent=state.status.toUpperCase()+' · '+state.reason;
   receipt.textContent=JSON.stringify(diagnosticReceipt(state),null,2);
   updateControls();draw();
  }
  function iterate(now){
   if(!playing||closed)return;
   acc+=Math.min(.1,Math.max(0,(now-last)/1000));last=now;
   let count=0;
   while(acc>=DT&&state.status==='running'&&count++<6){state=tickDiagnostic(state);acc-=DT;}
   if(state.status!=='running')stop();
   refresh();if(playing)frame=requestAnimationFrame(iterate);
  }
  function play(){playing=true;acc=0;last=performance.now();refresh();frame=requestAnimationFrame(iterate);}
  controls.append(doorBtn,routeBtn,directBtn,dropBtn,pauseBtn,stepBtn,resetBtn);
  resize=new ResizeObserver(()=>draw());resize.observe(viewport);
  renderRoute();refresh();
 }catch(err){
  if(scene)dispose(scene);if(renderer){renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();}
  renderer=undefined;scene=undefined;
  readout.textContent='3D diagnostic unavailable: '+err.message;
 }
}
export function mountPhysicsNavigationLab(){
 const anchor=document.querySelector('[aria-labelledby="production-workspaces"]');
 if(!anchor||document.getElementById('tgg-physics-navigation'))return;
 const section=node('section',undefined,{id:'tgg-physics-navigation',class:'panel','aria-labelledby':'tgg-physics-navigation-title'});
 section.append(node('h2','TGG Physics & Navigation Lab',{id:'tgg-physics-navigation-title'}),
  node('p','Review collision, walkable surfaces, door clearance, navigation and falling in a reusable in-memory scene driven by the existing TGG World solver. Runtime and native certification remain separate.'),
  button('Open disposable physics lab',openPhysicsNavigationLab));
 anchor.after(section);
 const nav=document.querySelector('.sidebar nav');
 if(nav)nav.append(node('a','⌖ Physics & navigation',{href:'#tgg-physics-navigation'}));
}
mountPhysicsNavigationLab();
