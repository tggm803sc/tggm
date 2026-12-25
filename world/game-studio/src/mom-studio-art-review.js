import * as THREE from 'three';
import {buildFamilyHome} from '../../src/world/game/family-home.js';
import {FOOT} from '../../src/world/game/foot-physics.js';
import {findMomStudioReview,makeArtSwap,artReceipt,ART_SOURCE} from './mom-studio-art-review-domain.js';
const make=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const btn=(text,fn)=>{const b=make('button',text);b.type='button';b.className='button secondary';b.addEventListener('click',fn);return b;};
const material=color=>new THREE.MeshStandardMaterial({color,roughness:.82});
const download=(name,data)=>{const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=make('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);};
export function mountMomStudioArtReview(root=document){
 const host=root.getElementById('tgg-terrain-material-lab')||root.getElementById('world-workstation')||root.querySelector('[aria-labelledby="production-workspaces"]');
 if(!host||root.getElementById('tgg-art-lab'))return;
 const section=make('section');section.id='tgg-art-lab';section.className='panel';
 section.append(make('h2','TGG Art Lab · Mom Studio scale review'),make('p','Graybox first, real asset second. Use the original Chester Family House floor and canonical collision, then inspect an existing TGG booth in the same envelope. This is a proposed home-studio corner, not a claim the current house already contains a separate Mom studio.'),
  btn('Open Mom Studio Art Lab',openMomStudioArtReview));
 host.after(section);
}
export function openMomStudioArtReview(){
 if(document.getElementById('tgg-mom-studio-art-dialog'))return;
 const dialog=make('dialog');dialog.id='tgg-mom-studio-art-dialog';dialog.setAttribute('aria-label','Mom Studio Art Lab');dialog.className='panel';
 Object.assign(dialog.style,{width:'min(1160px,96vw)',maxHeight:'92vh',overflow:'auto',background:'#141b23',color:'#e9e5db',border:'1px solid #9b8149',borderRadius:'12px'});
 const status=make('p','Preparing actual Family House review…');status.setAttribute('role','status');status.setAttribute('aria-label','Art review status');
 const proof=make('pre');proof.setAttribute('aria-label','Art review receipt');Object.assign(proof.style,{maxHeight:'240px',overflow:'auto',whiteSpace:'pre-wrap'});
 const viewport=make('div');viewport.setAttribute('aria-label','Art review viewport');Object.assign(viewport.style,{height:'min(480px,56vh)',minHeight:'280px',background:'#1e2933'});
 dialog.append(make('h2','Mom Studio Art Lab'),make('p','Existing living-area furnishing pocket. Graybox envelope and metre grid first; no room is renamed, removed or saved. The review uses the real TGG capsule solver, not native gameplay or a new physical recording booth.'),status,viewport);
 const controls=make('div');controls.className='top-actions';dialog.append(controls,proof);
 document.body.append(dialog);dialog.showModal();
 let renderer,scene,frame=0,closed=false,resize,plan,swap,home,mode='gray',line,walker,camera,animStart=0,activeSamples=null,gray,art,angles=.7;
 const setStatus=s=>{status.textContent=s;};
 const close=()=>{if(closed)return;closed=true;cancelAnimationFrame(frame);resize?.disconnect();if(scene){const geos=new Set(),mats=new Set();scene.traverse(n=>{if(n.geometry)geos.add(n.geometry);for(const m of [].concat(n.material||[]))mats.add(m);});geos.forEach(x=>x.dispose());mats.forEach(x=>x.dispose());}renderer?.dispose();renderer?.forceContextLoss();dialog.remove();};
 dialog.addEventListener('close',close,{once:true});
 controls.append(btn('Close Art Lab',()=>dialog.close()));
 try{
  home=buildFamilyHome({settings:{dynamicLights:0,quality:'low',mobile:true},includeThresholdView:false});
  plan=findMomStudioReview(home);
  if(!plan.ok){setStatus(plan.reason);return;}
  renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));renderer.setClearColor('#1a2531');
  renderer.domElement.setAttribute('aria-label','Actual 3D graybox and booth reference preview');viewport.append(renderer.domElement);
  scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(43,1,.1,100);scene.add(new THREE.HemisphereLight(0xdbe7f1,0x655241,2.1));
  const sun=new THREE.DirectionalLight(0xffffff,2);sun.position.set(-4,12,7);scene.add(sun);
  gray=new THREE.Group();art=new THREE.Group();scene.add(gray,art);
  function cube(parent,b,mat,h){
   const mesh=new THREE.Mesh(new THREE.BoxGeometry(b.maxX-b.minX,h,b.maxZ-b.minZ),mat);
   mesh.position.set((b.maxX+b.minX)/2,h/2,(b.maxZ+b.minZ)/2);parent.add(mesh);
  }
  const wall=material('#667582'),prop=material('#859399'),gold=material('#d5b062');
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(18,12),material('#424d55'));floor.rotation.x=-Math.PI/2;floor.position.set(0,-.025,2);gray.add(floor);
  const grid=new THREE.GridHelper(18,18,0xc2aa73,0x566169);grid.position.set(0,.008,2);gray.add(grid);
  for(const b of home.colliders){if(b.maxX<-9||b.minX>9||b.maxZ<-2||b.minZ>7.4)continue;
   const h=Math.max(.05,Math.min(.85,b.maxY??(b.tag==='wall'?1:.75)));
   cube(gray,b,b.tag==='wall'?wall:prop,h);
  }
  cube(gray,plan.bounds,gold,plan.dimensions.height);
  // Original furnished home scene for the final reference, no separate art copy.
  home.root.traverse(n=>{if(/^(family-build-ceiling|stackhouse-residential-roof|apartment-ceiling-unit-2b)$/.test(n.name))n.visible=false;});
  art.add(home.root);art.visible=false;
  const marker=new THREE.Mesh(new THREE.CapsuleGeometry(FOOT.radius,FOOT.height-2*FOOT.radius,6,14),material('#76e0bf'));walker=marker;scene.add(marker);
  function showLine(samples){
   if(line){line.removeFromParent();line.geometry.dispose();line.material.dispose();}
   const pts=samples.map(p=>new THREE.Vector3(p.x,p.y+.05,p.z));line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:0x75e8cc}));scene.add(line);
  }
  function placeMarker(sample){marker.position.set(sample.x,sample.y+FOOT.height/2,sample.z);}
  function setCamera(){const target={x:-1.5,z:4.5};camera.position.set(target.x+Math.sin(angles)*13,mode==='gray'?13:9,target.z+Math.cos(angles)*13);camera.lookAt(target.x,.6,target.z);}
  function draw(){if(closed)return;renderer.render(scene,camera);renderer.domElement.dataset.drawCalls=String(renderer.info.render.calls);renderer.domElement.dataset.mode=mode;}
  function size(){const w=Math.max(300,viewport.clientWidth||700),h=Math.max(280,viewport.clientHeight||420);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();draw();}
  resize=new ResizeObserver(size);resize.observe(viewport);setCamera();placeMarker(plan.grayReceipt.samples[0]);showLine(plan.grayReceipt.samples);size();
  function cancelReplay(){cancelAnimationFrame(frame);activeSamples=null;frame=0;}
  function play(samples,label){cancelReplay();activeSamples=samples;animStart=performance.now();showLine(samples);setStatus('Replaying verified real capsule samples: '+label+'.');
   const tick=now=>{if(closed||!activeSamples)return;const i=Math.min(activeSamples.length-1,Math.floor((now-animStart)*.12));placeMarker(activeSamples[i]);draw();
    if(i===activeSamples.length-1){activeSamples=null;frame=0;setStatus('Verified capsule replay complete: '+label+'. No navigation or save changed.');}else frame=requestAnimationFrame(tick);};frame=requestAnimationFrame(tick);}
  function setMode(next){cancelReplay();mode=next;gray.visible=next==='gray';art.visible=next==='art';setCamera();draw();}
  const swapButton=btn('Inspect original booth swap',()=>{
   if(!swap){swap=makeArtSwap(plan);if(!swap.ok){setStatus(swap.reason);return;}art.add(swap.model);}
   setMode('art');const r=artReceipt(plan,swap);proof.textContent=JSON.stringify(r.receipt,null,2);setStatus('Original TGG booth fit verified at existing asset scale; graybox collision envelope unchanged.');
  });
  const exportButton=btn('Export Art Lab review JSON',()=>{const r=artReceipt(plan,swap);if(!r.ok){setStatus(r.reason);return;}download('tgg-mom-studio-art-review.json',r.receipt);setStatus('Scoped review receipt exported. No game changes.');});
  controls.append(btn('Show graybox',()=>{setMode('gray');setStatus('Graybox envelope: existing furnishing-zone and canonical collision only.');}),swapButton,
   btn('Replay protected living route',()=>play(plan.grayReceipt.samples,'living room to kitchen')),
   btn('Replay booth approach',()=>play(plan.approachReceipt.samples,'front of proposed booth')),
   btn('Orbit Art Lab',()=>{angles+=.4;setCamera();draw();}),exportButton);
  proof.textContent=JSON.stringify({scope:'graybox-first-detached-review',proposedPocket:plan.zoneLabel,dimensionsMetres:plan.dimensions,
   worldFootHeight:FOOT.height,worldFootRadius:FOOT.radius,protectedRouteMetres:plan.grayReceipt.travelMetres,collisionSamples:plan.grayReceipt.collisionSamples,overlapSamples:plan.grayReceipt.overlaps,
   boothApproachMetres:plan.approachReceipt.travelMetres,source:ART_SOURCE,careerWrites:0},null,2);
  setStatus('Graybox route verified: '+plan.zoneLabel+' · '+plan.grayReceipt.travelMetres+' m protected route · '+plan.grayReceipt.collisionSamples+' samples · zero overlaps. Inspect original booth swap next.');
 }catch(e){setStatus('Art review held: '+e.message);renderer?.dispose();}
}
