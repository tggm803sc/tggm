import * as THREE from 'three';
import {buildFamilyHome} from '../../src/world/game/family-home.js';
import {makeFurnitureVisual} from '../../src/world/game/apartment-furniture.js';
import {FAMILY_BUILD_UNIT} from '../../src/world/life/furniture-room.js';
import {FOOT} from '../../src/world/game/foot-physics.js';
import {findMomStudioReview} from './mom-studio-art-review-domain.js';
import {CREATOR_STORAGE,DEFAULT_PROMPT,newCreatorProject,validateCreatorProject,creatorCommand,compileCreatorScene,createCreatorPlay,tickCreatorPlay,creatorPlayReceipt,creatorChecklist} from './creator-studio-domain.js';
const node=(tag,txt,attrs={})=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);return n;};
const button=(txt,fn)=>{const b=node('button',txt,{type:'button',class:'button secondary'});b.addEventListener('click',fn);return b;};
function input(label,tag,attr={}){const n=node(tag,undefined,attr),wrap=node('label',label);wrap.append(n);return [wrap,n];}
function dispose(root){const g=new Set(),m=new Set();root?.traverse(x=>{if(x.geometry)g.add(x.geometry);for(const a of [].concat(x.material||[]))m.add(a);});g.forEach(x=>x.dispose());m.forEach(x=>x.dispose());}
function download(data){const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=node('a',undefined,{href:u,download:'tgg-creator-project.json'});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);}
export function mountCreatorStudio(root=document){
 const host=root.getElementById('tgg-art-lab')||root.getElementById('world-workstation');if(!host||root.getElementById('tgg-creator-studio'))return;
 const section=node('section',undefined,{id:'tgg-creator-studio',class:'panel'});
 section.append(node('h2','TGG Creator Studio'),node('p','Make a local creator project in the existing Chester Family House scene, add original TGG props with our bounded prompt compiler, define supported game rules, test in 3D and export a review draft. No remote scripts or public publish.'),button('Open TGG Creator Studio',openCreatorStudio));
 host.after(section);
 const nav=root.querySelector('.sidebar nav');if(nav)nav.append(node('a','◇ Creator Studio',{href:'#tgg-creator-studio'}));
}
export function openCreatorStudio(){
 if(document.getElementById('tgg-creator-dialog'))return;
 const dialog=node('dialog',undefined,{id:'tgg-creator-dialog','aria-label':'TGG Creator Studio',class:'panel'});Object.assign(dialog.style,{width:'min(1200px,96vw)',maxHeight:'93vh',overflow:'auto',background:'#141b23',color:'#e9e5db',border:'1px solid #a18b56',borderRadius:'12px'});
 const toolbar=node('div',undefined,{class:'top-actions'}), viewport=node('div',undefined,{'aria-label':'Creator 3D viewport'});Object.assign(viewport.style,{height:'min(440px,50vh)',minHeight:'270px',background:'#17222c'});
 const status=node('p','Loading...',{'role':'status','aria-label':'Creator status'}),proof=node('pre','',{'aria-label':'Creator playtest receipt'}),check=node('ul',undefined,{'aria-label':'Creator publish checklist'});proof.style.whiteSpace='pre-wrap';
 const fields=node('div',undefined,{class:'form-grid'});const [a,title]=input('Project title','input',{maxlength:'70'}),[b,prompt]=input('Original catalog prompt','input',{maxlength:'240',placeholder:DEFAULT_PROMPT}),[c,objective]=input('Objective','select'),[d,seconds]=input('Time limit (seconds)','input',{type:'number',min:'10',max:'90'}),[e,speed]=input('Walk speed','select');
 for(const [value,label]of [['reach','Reach kitchen marker'],['checkpoint','Visit checkpoint then kitchen marker']])objective.append(node('option',label,{value}));
 for(const v of [1.5,2,2.75])speed.append(node('option',v+' m/s',{value:String(v)}));
 fields.append(a,b,c,d,e);
 const [im,manifest]=input('Creator project JSON (import / export)','textarea',{rows:'5','aria-label':'Creator project JSON'});
 dialog.append(node('h2','TGG Creator Studio · Edit / Play / Stop'),node('p','Detached original Chester scene. Gold capsule is a collision QA avatar, not final character art. Only allowed rule templates and catalog props. Save is local creator metadata, not a career save.'),toolbar,fields,status,viewport,check,proof,im);
 document.body.append(dialog);dialog.showModal();
 let renderer,scene,home,plan,camera,props,walker,checkpoint,goal,line,resize,frame=0,closed=false,project=newCreatorProject(),compiled=null,play=null,receipt=null,guided=false,last=0,acc=0,mode='edit',keys=new Set(),pressed=null;
 const say=s=>{status.textContent=s;};
 const close=()=>{if(closed)return;closed=true;cancelAnimationFrame(frame);resize?.disconnect();window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur);document.removeEventListener('visibilitychange',hide);dispose(scene);renderer?.dispose();renderer?.forceContextLoss();dialog.remove();};
 dialog.addEventListener('close',close,{once:true});
 toolbar.append(button('Close Creator Studio',()=>dialog.close()));
 function draw(){if(!renderer||closed)return;const w=Math.max(200,viewport.clientWidth),h=Math.max(230,viewport.clientHeight);if(renderer.domElement.width!==Math.round(w*renderer.getPixelRatio())||renderer.domElement.height!==Math.round(h*renderer.getPixelRatio())){renderer.setSize(w,h,false);renderer.domElement.style.width=w+'px';renderer.domElement.style.height=h+'px';camera.aspect=w/h;camera.updateProjectionMatrix();}renderer.render(scene,camera);renderer.domElement.dataset.drawCalls=String(renderer.info.render.calls);renderer.domElement.dataset.mode=mode;renderer.domElement.dataset.props=String(compiled?.items?.length||0);}
 function syncFields(){title.value=project.title;prompt.value=project.prompt;objective.value=project.rules.objective;seconds.value=String(project.rules.seconds);speed.value=String(project.rules.speed);manifest.value=JSON.stringify(project,null,2);}
 function checklist(){check.replaceChildren(...creatorChecklist(compiled,receipt).map(g=>node('li',(g.pass?'PASS':'HOLD')+' · '+g.label)));proof.textContent=receipt?JSON.stringify(receipt,null,2):'No playtest receipt for this revision.';}
 function stop(){cancelAnimationFrame(frame);frame=0;guided=false;keys.clear();pressed=null;mode='edit';play=null;if(compiled)walker.position.set(compiled.start.x,FOOT.height/2,compiled.start.z);setControls();draw();}
 function rebuild(next){const candidate=compileCreatorScene(next,home,plan);if(!candidate.ok){say('Draft held: '+candidate.reason);return false;}
  stop();receipt=null;project=candidate.project;compiled=candidate;dispose(props);props.clear();
  for(const item of compiled.items)props.add(makeFurnitureVisual(item,FAMILY_BUILD_UNIT));
  checkpoint.position.set(compiled.checkpoint.x,.035,compiled.checkpoint.z);goal.position.set(compiled.goal.x,.035,compiled.goal.z);
  if(line){scene.remove(line);dispose(line);}
  line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([compiled.start,...compiled.path].map(p=>new THREE.Vector3(p.x,.065,p.z))),new THREE.LineBasicMaterial({color:0x78dec5}));scene.add(line);
  walker.position.set(compiled.start.x,FOOT.height/2,compiled.start.z);syncFields();checklist();setControls();draw();say('EDIT · validated '+compiled.items.length+' original props · '+compiled.routeMetres+' m clear authored route.');return true;
 }
 function apply(){let next=project;for(const cmd of [{type:'rename',value:title.value.trim()},{type:'scene-prompt',value:prompt.value.trim()},{type:'rules',value:{objective:objective.value,seconds:Number(seconds.value),speed:Number(speed.value)}}]){const r=creatorCommand(next,cmd);if(!r.ok){say('Draft held: '+r.reason);return;}next=r.project;}rebuild(next);}
 function openSaved(){try{const data=localStorage.getItem(CREATOR_STORAGE);if(!data){say('No local creator draft saved.');return;}const v=validateCreatorProject(data);if(!v.ok){say('Draft held: '+v.reason);return;}rebuild(v.project);}catch{say('Local creator storage unavailable.');}}
 function down(ev){if(mode!=='play'||/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)||ev.ctrlKey||ev.metaKey)return;const k=ev.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){keys.add(k);guided=false;ev.preventDefault();}}
 function up(ev){keys.delete(ev.key.toLowerCase());}
 function blur(){keys.clear();pressed=null;}
 function hide(){if(document.hidden&&mode==='play'){stop();say('STOP · visibility lost; no session progress retained.');}}
 let editButtons=[],playButton,guidedButton,stopButton,saveButton,exportButton;
 function setControls(){if(!playButton)return;for(const n of [...editButtons,title,prompt,objective,seconds,speed,manifest])n.disabled=mode==='play';saveButton.disabled=exportButton.disabled=mode==='play'||!compiled;playButton.disabled=mode==='play'||!compiled;guidedButton.disabled=mode!=='play';stopButton.disabled=mode!=='play';}
 function begin(){if(!compiled||mode==='play')return;receipt=null;play=createCreatorPlay(compiled);mode='play';last=performance.now();acc=0;setControls();checklist();say('PLAY · use WASD, arrow keys, direction buttons or guided QA path.');frame=requestAnimationFrame(loop);}
 function loop(now){if(closed||mode!=='play'||!play||play.status!=='running')return;acc+=Math.max(0,Math.min(.12,(now-last)/1000));last=now;let n=0;
  while(acc>=1/60&&play.status==='running'&&n++<8){const has=(...k)=>k.some(x=>keys.has(x))||k.includes(pressed);play=tickCreatorPlay(compiled,play,{x:Number(has('d','arrowright'))-Number(has('a','arrowleft')),z:Number(has('s','arrowdown'))-Number(has('w','arrowup'))},guided);acc-=1/60;}
  walker.position.set(play.walker.x,play.walker.y+FOOT.height/2,play.walker.z);draw();
  receipt=creatorPlayReceipt(compiled,play);checklist();say('PLAY · '+receipt.elapsedSeconds+'s · checkpoint '+(receipt.checkpointReached?'reached':'pending')+' · '+receipt.status.toUpperCase());
  if(play.status==='running')frame=requestAnimationFrame(loop);else{mode='edit';keys.clear();pressed=null;guided=false;setControls();draw();say('TEST '+receipt.status.toUpperCase()+' · '+receipt.travelMetres+' m · '+receipt.overlaps+' overlaps. Edit or Play again.');}
 }
 try{
  home=buildFamilyHome({settings:{dynamicLights:0,quality:'low',mobile:true},includeThresholdView:false});plan=findMomStudioReview(home);if(!plan.ok)throw Error(plan.reason);
  scene=new THREE.Scene();scene.add(home.root,new THREE.HemisphereLight(0xdbe7f2,0x655443,2));home.root.traverse(n=>{if(/^(family-build-ceiling|stackhouse-residential-roof|apartment-ceiling-unit-2b)$/.test(n.name))n.visible=false;});
  const sun=new THREE.DirectionalLight(0xffffff,2);sun.position.set(-4,12,7);scene.add(sun);props=new THREE.Group();scene.add(props);
  camera=new THREE.PerspectiveCamera(44,1,.1,120);camera.position.set(6,12,13);camera.lookAt(0,.4,4.4);
  renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));renderer.setClearColor('#17222c');renderer.domElement.setAttribute('aria-label','Original Chester Creator scene');viewport.append(renderer.domElement);
  walker=new THREE.Mesh(new THREE.CapsuleGeometry(FOOT.radius,FOOT.height-2*FOOT.radius,5,12),new THREE.MeshStandardMaterial({color:0xe4ba68}));scene.add(walker);
  const disc=color=>new THREE.Mesh(new THREE.CylinderGeometry(.45,.45,.035,24),new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.12}));checkpoint=disc(0x83baff);goal=disc(0x50d4a3);scene.add(checkpoint,goal);
  editButtons=[button('New project',()=>rebuild(newCreatorProject())),button('Open saved draft',openSaved),button('Use example props',()=>{prompt.value=DEFAULT_PROMPT;say('Example prepared. Apply edits to validate.');}),button('Apply edits',apply),button('Import validated JSON',()=>{const v=validateCreatorProject(manifest.value);if(!v.ok){say('Draft held: '+v.reason);return;}rebuild(v.project);})];
  saveButton=button('Save creator draft locally',()=>{try{localStorage.setItem(CREATOR_STORAGE,JSON.stringify(project));say('Creator draft saved locally, separate from career.');}catch{say('Local storage unavailable; export JSON instead.');}});
  exportButton=button('Export project JSON',()=>{download(project);say('Detached project JSON exported. Public publish is disabled.');});
  playButton=button('Play disposable scene',begin);guidedButton=button('Guide QA route',()=>{if(mode==='play'){guided=true;keys.clear();say('PLAY · guided path using existing World solver.');}});
  stopButton=button('Stop & return to Edit',()=>{receipt=null;stop();checklist();say('STOP · test progress discarded; creator project retained.');});
  toolbar.append(...editButtons,saveButton,exportButton,playButton,guidedButton,stopButton);
  const nav=node('div',undefined,{class:'top-actions','aria-label':'Creator play directions'});
  for(const [k,l]of [['w','North'],['a','West'],['s','South'],['d','East']]){const b=button(l,()=>{});b.addEventListener('pointerdown',e=>{if(mode==='play'){guided=false;pressed=k;b.setPointerCapture(e.pointerId);}});for(const evt of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(evt,()=>{pressed=null;});nav.append(b);}
  viewport.after(nav);resize=new ResizeObserver(draw);resize.observe(viewport);window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',blur);document.addEventListener('visibilitychange',hide);rebuild(project);
 }catch(e){say('Creator preview held: '+e.message);renderer?.dispose();}
}
