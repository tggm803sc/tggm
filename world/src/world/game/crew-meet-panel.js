import * as THREE from 'three';
import { crewMeetBoard, crewMeetCoursePose, crewMeetOffers, readCrewMeetBackup, stageCrewMeetRace, startCrewMeetRun, tickCrewMeetRun } from '../crew-night-meets.js';
import { speedKmh } from '../driving.js';
import { buildChesterNpcVehicle } from './chester-traffic-fleet.js';
import { buildVehicle } from './vehicle-factory.js';

const money = value => '$'+value.toLocaleString('en-US');
const bindings={w:'gas',arrowup:'gas',s:'brake',arrowdown:'brake',a:'left',arrowleft:'left',d:'right',arrowright:'right',' ':'drift'};
const padInput=()=>[...(navigator.getGamepads?.()||[])].find(p=>p?.connected&&p.mapping==='standard');
const typeForCar=id=>({pickup:'pickup','muscle-car':'cruiser','luxury-sedan':'suv'})[id]||'sedan';
export function openCrewMeetPanel({spot,getSave,canStage=()=>true,onSettle,onClose,onRaceView,protectedRide,mobile=false,reduced=false}={}) {
  if (!spot || document.querySelector('.w-night-meet')) return null;
  const panel=document.createElement('dialog');
  panel.className='w-night-meet';
  panel.setAttribute('aria-labelledby','w-night-meet-name');
  panel.innerHTML=`
    <header><div><small>TGG NIGHT MEETS · CLOSED COURSES</small><h2 id="w-night-meet-name"></h2></div>
    <button type="button" data-close>Back to street</button></header>
    <section data-lot><p>Pick a tuned rival. Cash and pink slips are career-only.</p>
    <div data-cards></div><div data-options>
      <label>Course <select data-mode><option value="drag">Drag</option><option value="circuit">Circuit</option></select></label>
      <label>Stake <select data-stake></select></label>
      <button type="button" data-refresh>Next rivals</button>
    </div><details><summary>Recent race results</summary><ol data-board></ol></details>
    <p data-status role="status" aria-live="polite"></p><button type="button" data-backup hidden>Download pre-race backup</button>
    <button type="button" data-review>Review exact stake</button>
    <div data-confirm-box hidden><p data-confirm-text></p><button type="button" data-confirm>Back up career &amp; race</button>
    <button type="button" data-cancel>Cancel</button></div></section>
    <section data-race hidden>
      <div data-view><div data-speed></div><div data-go></div><div data-marker></div></div>
      <div data-controls aria-label="Drive this closed course">
        <button data-key="left" aria-label="Steer left">◀</button><button data-key="right" aria-label="Steer right">▶</button>
        <button data-key="brake">Brake</button><button data-key="gas">Gas</button><button data-key="drift">Handbrake</button>
      </div>
      <small>WASD / arrows · Space handbrake · Xbox triggers and left stick</small>
      <p data-receipt hidden role="status"></p><button data-return hidden>Back to the meet</button>
    </section>`;
  const $=s=>panel.querySelector(s);
  const lot=$('[data-lot]'), cards=$('[data-cards]'), stake=$('[data-stake]'), mode=$('[data-mode]');
  const box=$('[data-confirm-box]'), status=$('[data-status]'), race=$('[data-race]'), stage=$('[data-view]');
  const review=$('[data-review]'), confirm=$('[data-confirm]'), receipt=$('[data-receipt]');
  const resetReview=()=>{box.hidden=true;};
  const abort=new AbortController();
  const on=(target,name,fn,extra={})=>target.addEventListener(name,fn,{...extra,signal:abort.signal});
  const active=new Set(), touch=new Map();
  let offers=[], page=0, selected=0, snapshot=null, current=null, raf=0, last=0, padPrev=[];
  let dead=false;
  $('#w-night-meet-name').textContent=spot.label;
  function refreshBoard() {
    const board=$('[data-board]');board.replaceChildren();
    for (const row of crewMeetBoard(getSave())) {
      const li=document.createElement('li');
      li.textContent=row.rival+' · #'+row.rank+' · '+row.mode+' · '+row.outcome;
      board.append(li);
    }
    if (!board.children.length) {
      const li=document.createElement('li');
      li.textContent='No completed rounds yet.';board.append(li);
    }
  }
  function refreshSelection() {
    resetReview();
    const rival=offers[selected];
    [...cards.children].forEach((button,i)=>button.setAttribute('aria-pressed',String(i===selected)));
    stake.replaceChildren();
    const option=(value,label,disabled=false)=>{
      const o=document.createElement('option');o.value=value;o.textContent=label;o.disabled=disabled;stake.append(o);
    };
    if (!rival) return;
    option('exhibition','Free exhibition');
    option('cash',money(rival.stake)+' in-game cash',!rival.cashAvailable);
    for(const car of rival.pinkStakes)option('pink:'+car.id,'Pink slip: '+car.name);
    status.textContent='Race '+rival.name+' in a free exhibition or with an eligible stake.';
  }
  function refresh() {
    offers=crewMeetOffers(getSave(),spot.id,page,protectedRide);
    selected=0;
    cards.replaceChildren();
    for (const [i,rival] of offers.entries()) {
      const button=document.createElement('button');button.type='button';button.className='meet-rival';
      const chip=document.createElement('i');chip.style.backgroundColor=rival.paint;
      const name=document.createElement('strong');name.textContent=rival.name;
      const line=document.createElement('small');line.textContent='#'+rival.rank+' · '+rival.carName+' · '+rival.plate;
      const tune=document.createElement('small');tune.textContent=rival.tune;
      button.append(chip,name,line,tune);
      // Delegated click avoids retaining detached rival cards as new pages load.
      button.dataset.rival=String(i);
      cards.append(button);
    }
    refreshSelection();refreshBoard();
    try { $('[data-backup]').hidden=!readCrewMeetBackup(getSave(),window.localStorage); } catch {}
  }
  on(cards,'click',event=>{
    const button=event.target.closest('button[data-rival]');
    if(button&&cards.contains(button)){selected=Number(button.dataset.rival);refreshSelection();}
  });
  on($('[data-refresh]'),'click',()=>{page+=1;refresh();});
  on(stake,'change',resetReview);on(mode,'change',resetReview);
  on(review,'click',()=>{
    const rival=offers[selected], choice=stake.value;
    if(!rival||!choice)return;
    const car=rival.pinkStakes.find(row=>choice==='pink:'+row.id);
    snapshot={ meetId:spot.id,mode:mode.value,rivalId:rival.id,page,stakeKind:car?'pink':choice==='cash'?'cash':'exhibition',stakeId:car?.id,confirmed:true };
    $('[data-confirm-text]').textContent=car?
      'Win '+rival.carName+' or lose '+car.name+'. Your current and career vehicles are protected.':
      choice==='cash'?'Win or lose '+money(rival.stake)+' in-game cash. Closing before a result does not charge you.':
        'Race this rival without risking cash or a car.';
    confirm.textContent=choice==='exhibition'?'Start exhibition':'Back up career & race';
    box.hidden=false;confirm.focus();
  });
  on($('[data-cancel]'),'click',()=>{resetReview();review.focus();});
  on($('[data-backup]'),'click',()=>{
    let raw;
    try { raw=readCrewMeetBackup(getSave(),window.localStorage); } catch { return; }
    if(!raw)return;
    const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));
    const a=document.createElement('a');
    a.href=url;a.download='tgg-crew-meet-career-backup.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  });

  function finishStage() {
    if(current){current.stage.dispose();current=null;onRaceView?.(false);}
    touch.clear();active.clear();
  }
  const close=()=>{
    if(dead)return;
    dead=true;cancelAnimationFrame(raf);abort.abort();finishStage();
    panel.close();panel.remove();onClose?.();
  };
  on($('[data-close]'),'click',close);
  on(panel,'cancel',event=>{event.preventDefault();close();});
  on($('[data-return]'),'click',()=>{
    const pageAfter=page;
    finishStage();race.hidden=true;lot.hidden=false;page=pageAfter;refresh();cards.firstChild?.focus();
  });
  on(confirm,'click',()=>{
    if(box.hidden||!snapshot)return;
    if(!canStage()){status.textContent='This meet is closed or the career is busy. No stake was placed.';resetReview();return;}
    let storage;
    try { storage=window.localStorage; } catch { /* no wager if off */ }
    // Probe WebGL before making a backup or presenting any outcome.
    let view=null;
    try { view=new THREE.WebGLRenderer({antialias:false,powerPreference:'low-power'}); }
    catch { status.textContent='3D racing is unavailable on this browser. No stake was placed.';return; }
    const entry=stageCrewMeetRace(getSave(),snapshot,{storage,protectedRide});
    if(!entry.ok){view.dispose();view.forceContextLoss();status.textContent=entry.reason;resetReview();return;}
    try {
      current={run:startCrewMeetRun(entry.ticket),stage:makeCourse(view,stage,entry.ticket,{mobile,reduced})};
    } catch {
      view.dispose();view.forceContextLoss();view.domElement.remove();
      status.textContent='Course failed to load. No stake was placed.';resetReview();return;
    }
    status.textContent='';lot.hidden=true;race.hidden=false;receipt.hidden=true;
    onRaceView?.(true);
    $('[data-return]').hidden=true;$('[data-close]').focus();
  });
  for(const button of race.querySelectorAll('button[data-key]')) {
    const clear=event=>touch.delete(event.pointerId);
    on(button,'pointerdown',event=>{
      touch.set(event.pointerId,button.dataset.key);button.setPointerCapture?.(event.pointerId);
    });
    for(const event of ['pointerup','pointercancel','lostpointercapture'])on(button,event,clear);
  }
  for(const event of ['keydown','keyup'])on(window,event,e=>{
    const key=e.key.toLowerCase(), action=bindings[key];
    if(!current||!action)return;
    if(e.target=== $('[data-close]')&&e.key===' '&&current.settled)return;
    e.preventDefault();e.stopImmediatePropagation();
    if(event==='keydown')active.add(action);else active.delete(action);
  },{capture:true});
  on(window,'blur',()=>{active.clear();touch.clear();});
  const held=k=>active.has(k)||[...touch.values()].includes(k);
  function padNav(pad) {
    const pressed=i=>!!pad?.buttons?.[i]?.pressed;
    const pulse=i=>pressed(i)&&!padPrev[i];
    // Directional arrows remain available in the meet selection, even on a
    // page without the game's optional controller layer enabled.
    if(pulse(1)){close();return;}
    if(!current||current.settled) {
      const dirs=[12,13,14,15];
      const next=dirs.find(i=>pulse(i));
      if(next!==undefined){
        const choices=[...panel.querySelectorAll('button,select,summary')].filter(el=>!el.disabled&&el.getClientRects().length);
        if(choices.length){
          const i=choices.indexOf(document.activeElement);
          choices[(i+([12,14].includes(next)?-1:1)+choices.length)%choices.length]?.focus();
        }
      }
      if(pulse(0)||pulse(2)) {
        const focus=document.activeElement;
        if(focus?.tagName==='SELECT'){
          focus.selectedIndex=(focus.selectedIndex+1)%focus.options.length;
          if(focus.selectedOptions[0]?.disabled)focus.selectedIndex=(focus.selectedIndex+1)%focus.options.length;
          focus.dispatchEvent(new Event('change',{bubbles:true}));
        } else focus?.click?.();
      }
    }
    padPrev=Array.from({length:16},(_,i)=>pressed(i));
  }
  function frame(now) {
    if(dead)return;
    const dt=last?Math.min(.05,(now-last)/1000):0;last=now;
    const pad=padInput();panel.classList.toggle('has-gamepad',!!pad);padNav(pad);
    if(dead)return;
    if(current){
      const axis=pad?.axes?.[0]||0;
      if(!current.settled&&!document.hidden){
        current.run=tickCrewMeetRun(current.run,{
          throttle:Math.max(Number(held('gas')),pad?.buttons?.[7]?.value||0),
          brake:Math.max(Number(held('brake')),pad?.buttons?.[6]?.value||0),
          steer:held('left')?-1:held('right')?1:Math.abs(axis)>.15?axis:0,
          handbrake:held('drift')||pad?.buttons?.[5]?.pressed===true,
        },dt);
        if(['finished','timed-out'].includes(current.run.phase)){
          const result=onSettle?.(current.run);
          const row=result?.result;
          current.settled=true;receipt.hidden=false;$('[data-return]').hidden=false;
          receipt.textContent=result?.ok&&row?
            'Round '+row.outcome+(row.cashDelta?' · '+(row.cashDelta>0?'+':'−')+money(Math.abs(row.cashDelta)):'')+'.':
            result?.reason||'Could not save the result. Your career was not charged.';
          $('[data-return]').focus();
        }
      }
      current.stage.draw(current.run);
      $('[data-speed]').textContent=speedKmh(current.run.vehicle)+' km/h';
      $('[data-go]').textContent=current.run.phase==='countdown'?String(Math.ceil(current.run.countdown)):'';
      $('[data-marker]').textContent=current.run.offCourse?'Rejoin the course':
        'Gate '+Math.min(current.run.next,current.run.ticket.track.points.length-1)+' / '+(current.run.ticket.track.points.length-1);
    }
    raf=requestAnimationFrame(frame);
  }
  (document.body||document.documentElement).append(panel);panel.showModal();
  refresh();cards.firstChild?.focus();
  const pad=padInput();padPrev=Array.from({length:16},(_,i)=>!!pad?.buttons?.[i]?.pressed);
  raf=requestAnimationFrame(frame);
  return {close};
}

function makeCourse(renderer,host,ticket,{mobile,reduced}) {
  const {track,rival}=ticket;
  const scene=new THREE.Scene();
  scene.background=new THREE.Color('#1d223e');scene.fog=new THREE.Fog('#1d223e',45,175);
  const camera=new THREE.PerspectiveCamera(61,1,.15,195);
  renderer.setPixelRatio(mobile?1:Math.min(1.25,window.devicePixelRatio||1));
  host.prepend(renderer.domElement);
  renderer.domElement.setAttribute('aria-label',track.title+' 3D scene');
  scene.add(new THREE.HemisphereLight('#e0ceff','#71516b',2.5));
  const key=new THREE.DirectionalLight('#ffdbaf',2);key.position.set(-4,8,6);scene.add(key);
  const asphalt=new THREE.MeshStandardMaterial({color:'#363444',roughness:.75});
  const verge=new THREE.MeshStandardMaterial({color:'#444159',roughness:.96});
  const stripes=new THREE.MeshBasicMaterial({color:'#e69a58',toneMapped:false});
  const gateMat=new THREE.MeshBasicMaterial({color:'#90b5da',toneMapped:false});
  const signalMat=new THREE.MeshBasicMaterial({color:'#a6ffda',toneMapped:false});
  function block(w,h,d,x,y,z,m,yaw=0){
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);
    mesh.position.set(x,y,z);mesh.rotation.y=yaw;scene.add(mesh);return mesh;
  }
  block(240,.15,440,0,-.18,55,verge);
  const gates=[];
  for(const [i,p] of track.points.slice(1).entries()){
    const prev=track.points[i],dx=p.x-prev.x,dz=p.z-prev.z,l=Math.hypot(dx,dz), yaw=Math.atan2(dx,dz);
    const w=track.width;
    block(w*2,.045,l+2,(p.x+prev.x)/2,-.028,(p.z+prev.z)/2,asphalt,yaw);
    if(track.id==='circuit'){
      const fill=new THREE.Mesh(new THREE.CylinderGeometry(w,w,.04,14),asphalt);
      fill.position.set(p.x,-.028,p.z);scene.add(fill);
    }
    const posts=[];
    for(const s of [-1,1]){
      const offsetX=w*s*dz/l,offsetZ=-w*s*dx/l;
      block(.09,.013,l,(p.x+prev.x)/2+offsetX,.022,(p.z+prev.z)/2+offsetZ,stripes,yaw);
      posts.push(block(.14,2.9,.2,p.x+offsetX,1.46,p.z+offsetZ,gateMat,yaw));
    }
    gates.push(posts);
  }
  const opts={color:rival.paint};
  const player=mobile?buildChesterNpcVehicle({kind:typeForCar(ticket.vehicle),color:'#dad8eb'}):buildVehicle(ticket.vehicle);
  const rivalCar=mobile?buildChesterNpcVehicle({kind:typeForCar(rival.vehicle),...opts}):buildVehicle(rival.vehicle,{paint:rival.paint});
  scene.add(player,rivalCar);
  const position=new THREE.Vector3(),look=new THREE.Vector3(),target=new THREE.Vector3();
  let w=0,h=0,first=true,lastDrawn=null;
  return {draw(run){
    const nowW=Math.max(1,host.clientWidth),nowH=Math.max(1,host.clientHeight);
    if(w!==nowW||h!==nowH){w=nowW;h=nowH;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
    else if(lastDrawn===run)return;
    lastDrawn=run;
    const car=run.vehicle;
    player.position.set(car.x,.025,car.z);player.rotation.y=car.heading;
    const other=crewMeetCoursePose(track,Math.min(1,run.time/ticket.rivalSeconds),track.id==='drag'?2.6:1.7);
    rivalCar.position.set(other.x,.03,other.z);rivalCar.rotation.y=other.heading;
    for(const [i,posts] of gates.entries())for(const mesh of posts)mesh.material=i+1===run.next?signalMat:gateMat;
    const sin=Math.sin(car.heading),cos=Math.cos(car.heading);
    position.set(car.x-sin*7.8,4.1,car.z-cos*7.8);
    target.set(car.x+sin*11,1.08,car.z+cos*11);
    if(first||reduced){camera.position.copy(position);look.copy(target);first=false;}
    else {camera.position.lerp(position,.18);look.lerp(target,.23);}
    camera.lookAt(look);
    renderer.render(scene,camera);
  },dispose(){
    const disposed=new Set();
    scene.traverse(node=>{
      for(const resource of [node.geometry,...[].concat(node.material||[])]) {
        if(!resource||disposed.has(resource))continue;
        if(resource.isMaterial)for(const value of Object.values(resource)) {
          if(value?.isTexture&&!disposed.has(value)){disposed.add(value);value.dispose();}
        }
        disposed.add(resource);resource.dispose();
      }
    });
    renderer.domElement.remove();renderer.dispose();renderer.forceContextLoss();
  }};
}
