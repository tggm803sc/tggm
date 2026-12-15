import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const MAX_GLB_BYTES = 8 * 1024 * 1024;
const require = (yes, reason) => { if (!yes) throw new Error(reason); };

export function inspectPreviewGlb(bytes) {
  require(bytes instanceof ArrayBuffer && bytes.byteLength >= 20 && bytes.byteLength <= MAX_GLB_BYTES, 'Choose a GLB up to 8 MiB.');
  const v = new DataView(bytes), size = bytes.byteLength;
  require(v.getUint32(0,true) === 0x46546c67 && v.getUint32(4,true) === 2 && v.getUint32(8,true) === size, 'Expected a complete GLB v2 model.');
  const length=v.getUint32(12,true), end=20+length;
  require(length <= 512*1024 && length % 4 === 0 && end+8<=size && v.getUint32(16,true)===0x4e4f534a, 'Invalid GLB metadata.');
  const binary=v.getUint32(end,true);
  require(v.getUint32(end+4,true)===0x004e4942 && end+8+binary===size, 'Only a single embedded geometry buffer is accepted.');
  const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(bytes,20,length)));
  require(data?.asset?.version==='2.0' && data.buffers?.length===1 && Number.isInteger(data.buffers[0].byteLength) && data.buffers[0].byteLength >= 1 && data.buffers[0].byteLength <= binary, 'Invalid embedded geometry.');
  const scan=[data];
  while(scan.length){
    const obj=scan.pop();
    for(const [key,value] of Object.entries(obj)){
      require(!['uri','extensions','extensionsUsed','extensionsRequired','extras'].includes(key), 'Only local, unextended GLB models are supported.');
      if(value && typeof value==='object') scan.push(value);
    }
  }
  for(const k of ['textures','images','animations','skins','cameras']) require(!data[k]?.length, 'Use a static GLB with colors only (no textures or animations).');
  const nodes=data.nodes ?? [], meshes=data.meshes ?? [], accessors=data.accessors ?? [];
  require(nodes.length<=128 && meshes.length>0 && meshes.length<=64 && accessors.length<=512 && data.scenes?.length===1, 'This model exceeds the preview scene limits.');
  require(accessors.every(a=>!a.sparse && Number.isInteger(a.count) && a.count>0 && a.count<=160000), 'Geometry exceeds the preview limits.');
  let budget=0;
  const counts=Array(meshes.length).fill(0);
  for(const n of nodes)if(n.mesh!==undefined){require(Number.isInteger(n.mesh)&&!!meshes[n.mesh],'Invalid node mesh.');counts[n.mesh]++;}
  for(const [mi,mesh] of meshes.entries()){
    require(mesh.primitives?.length>0 && mesh.primitives.length<=32, 'Too many mesh primitives.');
    for(const p of mesh.primitives){
      require((p.mode??4)===4 && !p.targets?.length && accessors[p.attributes?.POSITION]?.type==='VEC3', 'Use static triangle meshes.');
      for(const i of [...Object.values(p.attributes), ...(p.indices===undefined?[]:[p.indices])]){
        require(Number.isInteger(i) && !!accessors[i], 'Invalid mesh accessor.');
        budget+=accessors[i].count*Math.max(1,counts[mi]);
      }
    }
  }
  require(budget<=320000, 'Geometry exceeds the preview limits.');
  const seen=new Set();
  const visit=(i,depth)=>{
    require(Number.isInteger(i) && nodes[i] && !seen.has(i) && depth<=24, 'Invalid or overly deep scene hierarchy.');
    seen.add(i);
    for(const child of nodes[i].children??[])visit(child,depth+1);
  };
  for(const root of data.scenes[0].nodes??[])visit(root,0);
  require(seen.size===nodes.length && seen.size>0, 'Invalid scene hierarchy.');
}

export function disposeStudioGlb(root) {
  const geometry=new Set(),materials=new Set();
  root?.traverse(n=>{
    if(n.geometry) geometry.add(n.geometry);
    for(const m of [].concat(n.material??[]))materials.add(m);
  });
  for(const g of geometry)g.dispose();
  for(const m of materials)m.dispose();
}

export async function loadStudioGlb(bytes) {
  inspectPreviewGlb(bytes);
  const manager=new THREE.LoadingManager();
  manager.setURLModifier(()=>{throw new Error('External model resources are blocked.');});
  return (await new GLTFLoader(manager).parseAsync(bytes,'')).scene;
}

export function mountLocalModelPreview(host,{placeInGame,clearInGame}={}) {
  host.innerHTML=`<h3>TGG 3D Renderer Maker</h3>
  <p>Open a local GLB up to 8 MiB. Preview it and place it on the floor grid. This disposable room does not change TGG World or your save.</p>
  <label>Local GLB model <input type="file" accept=".glb,model/gltf-binary"></label>
  <button type="button" data-place disabled>Place on preview floor</button>
  <button type="button" data-rotate disabled>Rotate 90°</button>
  <button type="button" data-clear disabled>Clear preview room</button>
  <button type="button" data-place-game disabled>Place in Chester test room</button>
  <button type="button" data-clear-game disabled>Remove from Chester test room</button>
  <p role="status">Choose a model to start.</p><div data-canvas></div>`;
  const input=host.querySelector('input'), place=host.querySelector('[data-place]'), rotate=host.querySelector('[data-rotate]'), clear=host.querySelector('[data-clear]'), status=host.querySelector('[role=status]');
  const gamePlace=host.querySelector('[data-place-game]'),gameClear=host.querySelector('[data-clear-game]');
  let renderer,scene,camera,model,modelBytes,revision=0,gameBusy=false,gamePlaced=false;
  const syncGame=()=>{gamePlace.disabled=!modelBytes||typeof placeInGame!=='function'||gameBusy;gameClear.disabled=!gamePlaced||typeof clearInGame!=='function'||gameBusy;};
  async function actGame(placing){
    if((placing?gamePlace:gameClear).disabled)return;
    gameBusy=true;syncGame();
    try{
      if(placing){await placeInGame(modelBytes.slice(0));gamePlaced=true;status.textContent='Model placed in the Chester test room.';}
      else {await clearInGame();gamePlaced=false;status.textContent='Model removed from the Chester test room.';}
    }catch(e){status.textContent=e?.message??'The Chester test room is unavailable.';}
    finally{gameBusy=false;syncGame();}
  }
  gamePlace.onclick=()=>void actGame(true);gameClear.onclick=()=>void actGame(false);
  function resetModel(){if(model){scene.remove(model);disposeStudioGlb(model);model=null;}place.disabled=rotate.disabled=true;modelBytes=null;syncGame();}
  function draw(){renderer?.render(scene,camera);}
  function setup(){
    if(renderer)return;
    renderer=new THREE.WebGLRenderer({antialias:true});
    renderer.setSize(640,360);
    renderer.domElement.style.cssText='display:block;max-width:100%;height:auto;border-radius:8px';
    renderer.domElement.setAttribute('aria-label','Disposable 3D preview room');
    host.querySelector('[data-canvas]').append(renderer.domElement);
    scene=new THREE.Scene();scene.background=new THREE.Color(0x1b293a);
    camera=new THREE.PerspectiveCamera(38,640/360,.05,80);
    camera.position.set(6,4,8);camera.lookAt(0,1,0);
    scene.add(new THREE.GridHelper(12,24,0x9aafd0,0x506580),new THREE.HemisphereLight(0xffffff,0x647083,2.5));
    const light=new THREE.DirectionalLight(0xffffff,2);light.position.set(5,8,3);scene.add(light);
  }
  input.onchange=async()=>{
    const file=input.files[0], token=++revision;
    if(!file)return;
    let parsed;
    try{
      require(/\.glb$/i.test(file.name) && file.size<=MAX_GLB_BYTES,'Choose a local .glb up to 8 MiB.');
      const bytes=await file.arrayBuffer();parsed=await loadStudioGlb(bytes);
      if(token!==revision){disposeStudioGlb(parsed);return;}
      const box=new THREE.Box3().setFromObject(parsed),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
      const span=Math.max(size.x,size.y,size.z);
      require(Number.isFinite(span)&&span>.00001&&Number.isFinite(center.x)&&Number.isFinite(center.z)&&Number.isFinite(box.min.y),'Model has no usable geometry.');
      setup();resetModel();
      const origin=new THREE.Group();origin.add(parsed);parsed.position.sub(new THREE.Vector3(center.x,box.min.y,center.z));
      model=new THREE.Group();model.add(origin);model.scale.setScalar(Math.min(1,3/span));model.position.y=.35;
      scene.add(model);parsed=null;modelBytes=bytes;syncGame();
      place.disabled=rotate.disabled=clear.disabled=false;
      status.textContent='Model preview ready. Place it on the floor or rotate it.';
      draw();
    }catch(error){disposeStudioGlb(parsed);if(token===revision)status.textContent=error?.message??'Could not load this model.';}
  };
  place.onclick=()=>{if(model){model.position.y=0;status.textContent='Model placed on the disposable preview floor.';place.disabled=true;draw();}};
  rotate.onclick=()=>{if(model){model.rotation.y+=Math.PI/2;draw();}};
  clear.onclick=()=>{++revision;resetModel();clear.disabled=true;input.value='';status.textContent='Preview room cleared.';draw();};
  window.addEventListener('pagehide',event=>{if(!event.persisted){++revision;resetModel();disposeStudioGlb(scene);renderer?.dispose();renderer?.forceContextLoss();}},{once:true});
}
