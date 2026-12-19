import { Group, Mesh, MeshBasicMaterial, PerspectiveCamera, RingGeometry } from 'three';
import { createEngine } from './engine.js';
import { buildNeighbourhood } from './chester.js';
import { mountCouchDriving } from './couch-driving-view.js';
import { COUCH_DRIVE_LANES } from './couch-driving.js';
import { createPlayerIdentityFigure, loadPlayerIdentity } from './player-identity.js';
import { buildSurfaceIndex, groundAt, stepFoot } from './foot-physics.js';
import { assignCouchSeats, couchInputFrame, couchPadList, sampleCouchSeat, COUCH_STARTS, COUCH_MARKS } from './couch-controls.js';
import { COOP_OUTFITS } from './coop-profile.mjs';
import './couch-session.css';

const MARK_RADIUS=1.55;
const COLORS=['#ffbc73','#84dcf2','#badf89','#f4a4d4'];
const WALK=3.4;
const KEY_CODES=new Set(['KeyW','KeyA','KeyS','KeyD','KeyE','ArrowLeft','ArrowRight']);
const WALK_HELP='Walking: WASD / Left–Right to look / E to check in. Controller: left stick / right stick to look / X to check in. Start or Esc returns to the title.';
const DRIVE_HELP='Driving: W accelerates, A/D steer, S brakes then reverses, Space brakes only. Controller: RT accelerates, left stick steers, LT brakes then reverses, LB brakes only. Start or Esc returns to the title.';

export function couchGround(world){
  return {colliders:world.colliders,surfaces:buildSurfaceIndex(world.grounds),bounds:world.bounds,floorY:0};
}
export function initialCouchFeet(world,point){
  const g=groundAt(world.surfaces,point.x,point.z);
  if(!g)return null;
  const probe=stepFoot({...point,y:g.top,grounded:true},{dirX:0,dirZ:0,speed:0},world);
  return probe.grounded&&!probe.depenetrated?probe:null;
}
export function couchWalk(feet,input,world,yaw,delta){
  const sin=Math.sin(yaw),cos=Math.cos(yaw);
  const moved=stepFoot(feet,{dirX:input.x*cos+input.z*sin,dirZ:input.z*cos-input.x*sin,
    speed:WALK},world,delta);
  if(world.bounds){
    moved.x=Math.max(world.bounds.minX,Math.min(world.bounds.maxX,moved.x));
    moved.z=Math.max(world.bounds.minZ,Math.min(world.bounds.maxZ,moved.z));
  }
  return moved;
}

function dom(doc,tag,cls,copy){
  const node=doc.createElement(tag);
  if(cls)node.className=cls;
  if(copy)node.textContent=copy;
  return node;
}

function ring(scene,color,radius,thickness){
  const mesh=new Mesh(new RingGeometry(radius-thickness,radius,36),new MeshBasicMaterial({color,depthWrite:false}));
  mesh.rotation.x=-Math.PI/2;
  scene.add(mesh);
  return mesh;
}

/**
 * A dedicated couch session deliberately has no save or live-city callbacks.
 * City construction, licensed figure, renderer and capsule are the native
 * World implementations. The optional online rooms stay in the solo HUD.
 */
export function mountCouchCrew(container,{onExit}={}){
  const doc=container.ownerDocument,win=doc.defaultView;
  const stopEvents=new AbortController();
  const events={signal:stopEvents.signal};
  const screen=dom(doc,'section','w-screen w-couch');
  screen.setAttribute('aria-label','Couch Crew');
  screen.dataset.phase='setup';
  const intro=dom(doc,'div','w-couch-setup');
  intro.append(dom(doc,'h1','','Chester Couch Crew'),
    dom(doc,'p','','Share one screen with an independent view for every player. No career save or network room is used.'));
  const form=dom(doc,'form','w-couch-form');
  const mode=dom(doc,'select');
  for(const [value,label] of [['walking','Chester Crew Walk (2–4)'],['driving','Chester Driving Practice (2)']]){
    const option=dom(doc,'option','',label);option.value=value;mode.append(option);
  }
  const modeLabel=dom(doc,'label','','Mode ');
  modeLabel.append(mode);
  const count=dom(doc,'select');
  count.id='tgg-couch-count';
  for(const n of [2,3,4]){
    const option=dom(doc,'option','',String(n)+' players');
    option.value=String(n);count.append(option);
  }
  const countLabel=dom(doc,'label','','Seats ');
  countLabel.append(count);
  const keyboard=dom(doc,'input');keyboard.type='checkbox';keyboard.checked=true;
  const keyboardLabel=dom(doc,'label');
  keyboardLabel.append(keyboard,doc.createTextNode(' Player 1 uses keyboard'));
  const status=dom(doc,'p','w-couch-status');
  status.setAttribute('role','status');
  const start=dom(doc,'button','w-btn primary','Start Couch Crew');
  start.type='submit';
  const help=dom(doc,'p','w-couch-fine',WALK_HELP);
  form.append(modeLabel,countLabel,keyboardLabel,start);
  intro.append(form,status,help);
  const exit=dom(doc,'button','w-btn w-couch-exit','Back to title');exit.type='button';
  const canvasHost=dom(doc,'div','w-couch-canvas');
  const hud=dom(doc,'div','w-couch-hud');
  const panels=dom(doc,'div','w-couch-players');
  const shared=dom(doc,'div','w-couch-shared');
  const overall=dom(doc,'strong');
  const next=dom(doc,'span');
  shared.setAttribute('aria-live','polite');
  shared.append(overall,next);
  hud.append(panels,shared);
  intro.append(exit);
  screen.append(canvasHost,hud,intro);
  container.append(screen);

  let engine=null,world=null,physics=null,markRing=null,timer=null,driving=null;
  let startupError=null;
  let active=false,destroyed=false,started=false;
  let players=[],stage=0,hidden=doc.hidden;
  const keys=new Set();
  let allowKeys=false;
  const listen=(target,type,callback)=>target.addEventListener(type,callback,events);

  function showSetup(message){
    const pads=couchPadList(win.navigator);
    const driveMode=mode.value==='driving';
    count.disabled=driveMode||started;mode.disabled=started;keyboard.disabled=started;
    countLabel.hidden=driveMode;
    help.textContent=driveMode?DRIVE_HELP:WALK_HELP;
    const seats=driveMode?2:Number(count.value);
    const plan=assignCouchSeats({count:seats,keyboard:keyboard.checked,pads});
    start.disabled=started||!plan.ok;
    const needed=seats-Number(keyboard.checked);
    const line=message??startupError??(started?'Loading the Chester practice area…':
      `${pads.length} standard controller${pads.length===1?'':'s'} connected · ${needed} needed`);
    if(status.textContent!==line)status.textContent=line;
    return plan;
  }
  function disposeRing(surface){
    if(!surface)return;
    surface.geometry.dispose();surface.material.dispose();surface.removeFromParent();
  }
  function stopViewport(){
    active=false;
    keys.clear();
    players.forEach(player=>{player.figure.dispose();disposeRing(player.badge);player.anchor.removeFromParent();});
    players=[];
    driving?.destroy();driving=null;
    if(engine){
      disposeRing(markRing);
      world?.geo?.dispose?.();
      if(world?.root){world.root.removeFromParent();engine.disposeScene(world.root);}
      engine.stop();
    }
    engine=null;world=null;physics=null;markRing=null;
  }
  function destroy(){
    if(destroyed)return;
    destroyed=true;
    stopEvents.abort();
    win.clearInterval(timer);
    stopViewport();
    screen.remove();
  }
  function leave(){
    destroy();
    onExit?.();
  }
  listen(exit,'click',leave);
  listen(win,'keydown',event=>{
    if(event.key==='Escape'){
      if(event.defaultPrevented)return;
      event.preventDefault();
      leave();return;
    }
    if(!active||!allowKeys||(!KEY_CODES.has(event.code)&&!(driving&&event.code==='Space'))||event.ctrlKey||event.metaKey||event.altKey)return;
    keys.add(event.code);event.preventDefault();
  });
  listen(win,'keyup',event=>{keys.delete(event.code);});
  const disarm=()=>{keys.clear();driving?.disarm();players.forEach(player=>{player.latch={armed:false,held:false};});};
  listen(win,'blur',()=>{hidden=true;disarm();});
  listen(win,'focus',()=>{hidden=doc.hidden;});
  listen(doc,'visibilitychange',()=>{hidden=doc.hidden||!doc.hasFocus();if(hidden)disarm();});

  function syncStage(){
    const stop=COUCH_MARKS[stage];
    if(!stop){
      overall.textContent='Crew loop complete';
      next.textContent='Every player checked in. Nothing was added to a career.';
      markRing.visible=false;
      return;
    }
    const standing=COUCH_MARKS.length-1===stage?'Finish':'Meet up';
    overall.textContent=`${standing} · ${stop.label}`;
    next.textContent='Bring every player to the gold circle. Press X or E to check in.';
    const g=groundAt(physics.surfaces,stop.x,stop.z);
    markRing.position.set(stop.x,(g?.top??0)+.033,stop.z);
  }

  function update({delta}){
    if(!active)return;
    const pads=couchPadList(win.navigator);
    if(driving){
      driving.tick(delta,pads,keys,!hidden);
      canvasHost.dataset.renderedSeats='2';
      return;
    }
    for(const player of players){
      const raw=sampleCouchSeat(player.source,pads,keys);
      player.latch=couchInputFrame(player.latch,raw,!hidden);
      const input=player.latch.input;
      player.yaw+=input.look*delta*2;
      const previous=player.feet;
      player.feet=couchWalk(previous,input,physics,player.yaw,delta);
      const dx=player.feet.x-previous.x,dz=player.feet.z-previous.z;
      const moving=Math.hypot(dx,dz)>.006;
      if(moving)player.anchor.rotation.y=Math.atan2(dx,dz);
      player.anchor.position.set(player.feet.x,player.feet.y,player.feet.z);
      player.figure.setRole(moving?'walk':'idle');
      player.figure.mixer.update(delta);
      const view=player.camera;
      view.position.set(player.feet.x+Math.sin(player.yaw)*4.8,player.feet.y+3.1,player.feet.z+Math.cos(player.yaw)*4.8);
      view.lookAt(player.feet.x,player.feet.y+.95,player.feet.z);
      const point=COUCH_MARKS[stage];
      const near=point&&player.feet.grounded&&Math.hypot(player.feet.x-point.x,player.feet.z-point.z)<=MARK_RADIUS;
      if(input.act&&near)player.checked=true;
      const caption=!input.connected?'Reconnect original controller':!player.latch.armed?'Release controls to resume':
        player.checked?'Checked in':near?(player.source.kind==='keyboard'?'E · Check in':'X · Check in'):'Find gold circle';
      if(player.detail.textContent!==caption)player.detail.textContent=caption;
    }
    if(stage<COUCH_MARKS.length&&players.every(player=>player.checked)){
      stage++;
      if(stage<COUCH_MARKS.length)players.forEach(player=>{player.checked=false;});
      syncStage();
    }
    // A bounded static Chester instance. Animate the native court background;
    // this does not enter a basketball match or operate a career street event.
    world.streetballCourtLife?.update?.(delta,players[0].feet);
    canvasHost.dataset.renderedSeats=String(players.length);
  }

  function playerCard(i,source,name){
    const card=dom(doc,'div','w-couch-player');
    card.style.setProperty('--couch-player',COLORS[i]);
    const input=source.kind==='keyboard'?'Keyboard':'Controller '+(source.index+1);
    card.append(dom(doc,'b','',name?`Player ${i+1} · ${name} · ${input}`:`Player ${i+1} · ${input}`));
    const detail=dom(doc,'span');
    card.append(detail);
    panels.append(card);
    return detail;
  }

  async function launch(ev){
    ev.preventDefault();
    if(started)return;
    startupError=null;
    const plan=showSetup();
    if(!plan.ok)return;
    const driveMode=mode.value==='driving';
    started=true;
    showSetup();
    try{
      const resource=driveMode?null:await loadPlayerIdentity({mobile:true});
      if(destroyed)return;
      if(!driveMode&&!resource)throw new Error('Player rig unavailable.');
      engine=createEngine({container:canvasHost,profile:'mobile-low',timeOfDay:'day',onFrame:update,
        couchCameras:()=>driving?driving.view():players.map(player=>player.camera)});
      world=buildNeighbourhood({settings:engine.settings,includeStackhouse:false});
      engine.scene.add(world.root);
      engine.setSceneId?.('scene-neighborhood');
      allowKeys=plan.seats.some(source=>source.kind==='keyboard');
      const reference=engine.camera;
      if(driveMode){
        const details=plan.seats.map((source,i)=>playerCard(i,source,COUCH_DRIVE_LANES[i].title));
        driving=mountCouchDriving({engine,world,seats:plan.seats,playerLine:(i,line)=>{details[i].textContent=line;}});
        overall.textContent='Chester Motors Yard · Two practice lanes';
        next.textContent='Stay inside your marked lane. W / RT accelerates, S / LT brakes then reverses. No career stakes.';
      }else{
        physics=couchGround(world);
        markRing=ring(engine.scene,'#ffcf68',MARK_RADIUS,.10);
        for(const [i,source] of plan.seats.entries()){
          const feet=initialCouchFeet(physics,COUCH_STARTS[i]);
          if(!feet)throw new Error('The Chester starting ground is unavailable.');
          const figure=createPlayerIdentityFigure({resource,avatar:{outfit:COOP_OUTFITS[i%COOP_OUTFITS.length].id,
            streetballGear:{jacketColor:COLORS[i]}},proxySeed:i+3});
          let skinned=0;
          figure.model.traverse(n=>{if(n.isSkinnedMesh)skinned++;if(n.isMesh)n.castShadow=false;});
          if(!skinned){figure.dispose();throw new Error('An approved player model is unavailable.');}
          const anchor=new Group();
          anchor.name='couch-player-'+(i+1);
          anchor.position.set(feet.x,feet.y,feet.z);
          anchor.add(figure.model);
          const badge=ring(anchor,COLORS[i],.57,.045);
          badge.position.y=.028;
          engine.scene.add(anchor);
          const camera=i===0?reference:new PerspectiveCamera(58,1,.1,reference.far);
          const detail=playerCard(i,source);
          players.push({source,feet,figure,anchor,badge,camera,detail,latch:{armed:false,held:false},yaw:0,checked:false,skinned});
        }
        stage=0;
        syncStage();
      }
      active=true;
      screen.dataset.seats=String(plan.seats.length);
      screen.dataset.mode=mode.value;
      screen.dataset.phase='playing';
      screen.append(exit);
      engine.resize();
      engine.renderer.domElement.tabIndex=0;
      engine.renderer.domElement.setAttribute('aria-label','Independent split-screen Chester camera views');
      engine.renderer.domElement.focus();
    }catch(error){
      if(destroyed)return;
      stopViewport();
      panels.replaceChildren();
      started=false;
      startupError=error?.message||'Couch Crew could not start.';
      showSetup();
    }
  }
  listen(form,'submit',launch);
  [keyboard,count,mode].forEach(field=>listen(field,'change',()=>{startupError=null;showSetup();}));
  timer=win.setInterval(()=>{if(!started)showSetup();},500);
  showSetup();
  start.focus();
  if(import.meta.env?.VITE_TGG_FAMILY_HOUSE_QA==='1'){
    screen.couchSnapshot=()=>({
      stage, active, passes:engine?.renderInfo?.calls??0, driving:driving?.snapshot()??null,
      players:players.map(({source,feet,camera,skinned,checked})=>({source:source.kind,index:source.index,x:feet.x,z:feet.z,
        grounded:feet.grounded,checked,skinned,camera:camera.position.toArray(),view:camera.uuid})),
    });
  }
  return {destroy,get playing(){return active;}};
}
