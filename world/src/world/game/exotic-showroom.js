import * as THREE from 'three';
import { canPurchase, vehiclePrice } from '../dealership.js';
import { EXOTIC_STYLE_OPTIONS, normalizeExoticCarStyle } from '../exotic-style.js';
import { buildVehicle } from './vehicle-factory.js';
import { applyExoticCarStyle } from './exotic-car-style.js';
import './exotic-showroom.css';

const model='sonata-gt';
const currency=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
const options=axis=>EXOTIC_STYLE_OPTIONS[axis].map(({id,label})=>`<option value="${id}">${label}</option>`).join('');
const ownedCar=save=>save?.world?.garage?.vehicles?.find?.(({id})=>id===model);

function disposePreview(scene){
  const geometry=new Set(),materials=new Set(),ownedTextures=new Set();
  scene.traverse(node=>{
    if(node.geometry)geometry.add(node.geometry);
    for(const m of [].concat(node.material||[])){
      materials.add(m);
      // The coupe uses a few cached cockpit textures shared with Live Mode.
      // Only the showroom's own underglow data map belongs to this preview.
      if(node.name==='sonata-underbody-glow'&&m.map)ownedTextures.add(m.map);
    }
  });
  geometry.forEach(item=>item.dispose());
  materials.forEach(item=>item.dispose());
  ownedTextures.forEach(item=>item.dispose());
}

function makePreview(stage,caption,{mobile,style,paint,rim}){
  const view=stage.ownerDocument.defaultView;
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(0x0e141d);
  const renderer=new THREE.WebGLRenderer({antialias:!mobile,powerPreference:mobile?'low-power':'default'});
  let car,observer,raf=0,closed=false,yaw=.72,pointer=null;
  const camera=new THREE.PerspectiveCamera(37,1,.08,32);
  const ambient=new THREE.HemisphereLight(0xe5f3ff,0x585660,2.5);
  const key=new THREE.DirectionalLight(0xffe3cc,3.4);
  key.position.set(-3,5,3);
  const edge=new THREE.DirectionalLight(0x72c5ff,2.9);
  edge.position.set(4,2,-3);
  scene.add(ambient,key,edge);
  const stageTop=new THREE.Mesh(new THREE.CircleGeometry(4.2,48),new THREE.MeshStandardMaterial({color:0x242b37,roughness:.59}));
  stageTop.rotation.x=-Math.PI/2;
  scene.add(stageTop);
  const ring=new THREE.Mesh(new THREE.RingGeometry(3.67,3.69,64),new THREE.MeshBasicMaterial({color:0x77adbc,transparent:true,opacity:.6,toneMapped:false}));
  ring.rotation.x=-Math.PI/2;
  ring.position.y=.008;
  scene.add(ring);

  function draw(){
    raf=0;
    if(closed)return;
    const bounds=stage.getBoundingClientRect();
    if(!bounds.width||!bounds.height)return;
    const assetAspect=bounds.width/bounds.height;
    const px=Math.max(.5,Math.min(mobile?1:1.3,(mobile?504:1000)/bounds.width,(mobile?330:580)/bounds.height));
    const w=Math.max(1,Math.round(bounds.width*px)),h=Math.max(1,Math.round(bounds.height*px));
    if(renderer.domElement.width!==w||renderer.domElement.height!==h)renderer.setSize(w,h,false);
    camera.aspect=assetAspect;
    camera.updateProjectionMatrix();
    const radius=assetAspect<1.32?9.15:7.85;
    camera.position.set(Math.sin(yaw)*radius,2.95,Math.cos(yaw)*radius);
    camera.lookAt(0,.61,0);
    renderer.render(scene,camera);
  }

  function dirty(){
    if(!closed&&!raf)raf=view.requestAnimationFrame(draw);
  }

  const abort=new AbortController();
  const listen=(type,fn)=>renderer.domElement.addEventListener(type,fn,{signal:abort.signal});

  function destroy(){
    if(closed)return;
    closed=true;
    abort.abort();
    observer?.disconnect();
    if(raf)view.cancelAnimationFrame(raf);
    disposePreview(scene);
    renderer.dispose();
    renderer.domElement.remove();
    renderer.forceContextLoss();
  }

  try{
    car=buildVehicle(model,{paint,rim});
    applyExoticCarStyle(car,style);
    scene.add(car);
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.04;
    renderer.domElement.setAttribute('aria-hidden','true');
    stage.prepend(renderer.domElement);
    listen('pointerdown',e=>{
      if(e.button!==0||pointer)return;
      pointer={id:e.pointerId,x:e.clientX};
      try{renderer.domElement.setPointerCapture(e.pointerId);}catch{/* fallback release on leave */}
    });
    listen('pointermove',e=>{
      if(pointer?.id!==e.pointerId)return;
      yaw+=(e.clientX-pointer.x)*.009;
      pointer.x=e.clientX;
      dirty();
    });
    const release=e=>{if(pointer?.id===e.pointerId)pointer=null;};
    for(const action of ['pointerup','pointercancel','lostpointercapture','pointerleave'])listen(action,release);
    listen('webglcontextlost',e=>{
      e.preventDefault();
      caption.textContent='3D preview disconnected. Styles and purchases still work.';
    });
    listen('webglcontextrestored',()=>{
      caption.textContent='Drag the car or use the rotation buttons.';
      dirty();
    });
    if(view.ResizeObserver){
      observer=new view.ResizeObserver(dirty);
      observer.observe(stage);
    }
    dirty();
  }catch(error){
    destroy();
    throw error;
  }
  return {
    update(value){applyExoticCarStyle(car,value);dirty();},
    rotate(amount){yaw+=amount;dirty();},
    destroy,
  };
}

/** Modal inspection only: live movement remains owned by the surrounding session. */
export function openExoticShowroom({container,save,onAction,onClose,profile}={}){
  const doc=container?.ownerDocument??globalThis.document;
  if(!doc||doc.querySelector('.w-exotic-showroom'))return null;
  const dialog=doc.createElement('dialog');
  dialog.className='w-exotic-showroom';
  dialog.setAttribute('aria-labelledby','w-exotic-title');
  dialog.innerHTML=`
    <header class="w-exotic-header">
      <div><small>TGG MOTORS <span> / </span> UPTOWN</small><h2 id="w-exotic-title">Exotic Showroom</h2></div>
      <button type="button" data-exotic-close autofocus>Close</button>
    </header>
    <div class="w-exotic-layout">
      <section class="w-exotic-display" aria-label="Sonata GT preview">
        <div class="w-exotic-stage" data-exotic-stage>
          <div class="w-exotic-badge">01 <span> / </span> FEATURED MODEL</div>
        </div>
        <div class="w-exotic-turn">
          <p data-exotic-caption>Drag the car or use the rotation buttons.</p>
          <div><button type="button" data-exotic-left aria-label="Rotate car left">↶</button>
          <button type="button" data-exotic-right aria-label="Rotate car right">↷</button></div>
        </div>
      </section>
      <section class="w-exotic-options" aria-label="Sonata GT purchase and style">
        <p class="w-exotic-meta">PROCEDURAL PERFORMANCE COUPE</p>
        <h3>Sonata GT</h3>
        <p data-exotic-price></p>
        <fieldset>
          <legend>Design your build</legend>
          <label>Body wrap <select data-exotic-wrap>${options('wrap')}</select></label>
          <label>Underbody neon <select data-exotic-neon>${options('neon')}</select></label>
          <label>Wheel camber <select data-exotic-camber>${options('camber')}</select></label>
        </fieldset>
        <p class="w-exotic-note">Preview any style. Cosmetic changes do not change driving physics.</p>
        <div class="w-exotic-actions">
          <button type="button" data-exotic-buy>Buy Sonata GT</button>
          <button type="button" data-exotic-save>Save finish</button>
        </div>
        <p role="status" aria-live="polite" data-exotic-status></p>
      </section>
    </div>`;
  const $=query=>dialog.querySelector(query);
  const inputs=Object.fromEntries(['wrap','neon','camber'].map(axis=>[axis,$(`[data-exotic-${axis}]`)]));
  const closeButton=$('[data-exotic-close]'), buy=$('[data-exotic-buy]'), apply=$('[data-exotic-save]');
  const caption=$('[data-exotic-caption]'), stage=$('[data-exotic-stage]'), status=$('[data-exotic-status]');
  const left=$('[data-exotic-left]'),right=$('[data-exotic-right]');
  const focus=doc.activeElement;
  const abort=new AbortController();
  const listen=(el,event,fn)=>el.addEventListener(event,fn,{signal:abort.signal});
  const read=()=>normalizeExoticCarStyle(Object.fromEntries(Object.entries(inputs).map(([axis,node])=>[axis,node.value])));
  const value=normalizeExoticCarStyle(ownedCar(save)?.exoticStyle);
  Object.entries(inputs).forEach(([axis,node])=>{node.value=value[axis];});
  let currentSave=save,preview=null,closed=false,pending=false;

  function displayQuote(){
    const vehicle=ownedCar(currentSave);
    const quote=canPurchase(currentSave,model);
    const price=vehiclePrice(model);
    $('[data-exotic-price]').textContent=vehicle?'Owned · available in Garage':
      price!==null?`${currency.format(price)} in career cash`:'Not currently available for purchase';
    buy.hidden=!!vehicle;
    buy.disabled=pending||!quote.ok;
    buy.title=quote.ok?'':quote.reason||'Purchase unavailable';
    apply.hidden=!vehicle;
    apply.disabled=pending||!vehicle;
    if(!vehicle&&!quote.ok&&!status.textContent)status.textContent=quote.reason;
  }
  async function action(kind){
    if(pending||closed)return;
    pending=true;
    displayQuote();
    try{
      const result=await onAction?.(kind,{id:model,...(kind==='styleExotic'?{style:read()}:{})});
      if(closed)return;
      if(result?.ok&&result.save)currentSave=result.save;
      status.textContent=result?.ok?(result.line||'Saved to your career.'):
        (result?.reason||'That change could not be saved.');
    }catch{
      if(!closed)status.textContent='That change could not be saved.';
    }finally{
      pending=false;
      if(!closed)displayQuote();
    }
  }
  function cleanup(){
    if(closed)return;
    closed=true;
    abort.abort();
    preview?.destroy();
    dialog.remove();
    if(focus?.isConnected)focus.focus?.({preventScroll:true});
    onClose?.();
  }
  const close=()=>{
    if(dialog.open)dialog.close();
    cleanup();
  };
  listen(closeButton,'click',close);
  listen(dialog,'close',cleanup);
  listen(dialog,'cancel',(e)=>{e.preventDefault();close();});
  listen(left,'click',()=>preview?.rotate(-Math.PI/8));
  listen(right,'click',()=>preview?.rotate(Math.PI/8));
  listen(buy,'click',()=>{void action('buyExotic');});
  listen(apply,'click',()=>{void action('styleExotic');});
  Object.values(inputs).forEach(node=>listen(node,'change',()=>preview?.update(read())));

  (container??doc.body).append(dialog);
  try{
    dialog.showModal();
    displayQuote();
    const platform=doc.defaultView;
    const mobile=(profile??currentSave?.settings?.profile)==='mobile-low'||platform.matchMedia?.('(pointer: coarse)').matches;
    const {paint,rim}=ownedCar(currentSave)||{};
    preview=makePreview(stage,caption,{mobile,style:value,paint,rim});
  }catch{
    if(!dialog.open){cleanup();return null;}
    left.disabled=right.disabled=true;
    caption.textContent='3D preview unavailable here. Style choices and purchases still work.';
  }
  return {close,refresh(next){if(next)currentSave=next;displayQuote();},dialog};
}
