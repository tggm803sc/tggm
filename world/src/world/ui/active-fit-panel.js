import { createActiveFitMotion } from '../game/active-fit-motion.js';
import { createActiveFitWorkout, advanceActiveFitWorkout, activeFitWorkoutView,
  setActiveFitPaused, recordActiveFitInput, activeFitButtonKind } from '../life/active-fit-workout.js';

const make=(tag,text,klass)=>{
 const el=document.createElement(tag);if(text!=null)el.textContent=text;if(klass)el.className=klass;return el;
};
const button=(label,action)=>{
 const el=make('button',label);el.type='button';el.addEventListener('click',action);return el;
};
const css=`
.active-fit-panel{max-width:min(40rem,94vw);max-height:89dvh;overflow:auto;box-sizing:border-box;background:#10192d;color:#f4f8ff;border:1px solid #526b94;border-radius:1rem;padding:1rem;font:inherit}
.active-fit-panel::backdrop{background:#090e19dd}.active-fit-panel header,.active-fit-panel .af-actions{display:flex;align-items:center;gap:.55rem;flex-wrap:wrap;justify-content:space-between}
.active-fit-panel h2,.active-fit-panel h3,.active-fit-panel p{margin:.45rem 0}.active-fit-panel section{margin:.75rem 0;padding:.7rem;background:#1a263d;border-radius:.6rem}
.active-fit-panel button{padding:.55rem .8rem;min-height:44px;color:#f7fbff;background:#293e63;border:1px solid #7893bd;border-radius:.4rem;font:inherit;cursor:pointer}
.active-fit-panel button:disabled{opacity:.65;cursor:default}.active-fit-panel button:focus-visible{outline:3px solid #ffc783;outline-offset:2px}
.active-fit-panel ul{margin:0;padding-left:1.1rem}.active-fit-panel li{padding:.28rem 0}.active-fit-panel .af-beat{display:block;box-sizing:border-box;margin:.55rem auto;width:8rem;height:8rem;border-radius:50%;padding:.45rem;background:conic-gradient(#7fe7c6 var(--af-beat,0%),#33486d 0)}
.active-fit-panel .af-beat span{display:grid;place-items:center;border-radius:50%;height:100%;background:#17243d}.active-fit-panel .af-beat[data-hit=true] span{background:#205046}
`;

/** The host may inject a motion factory. It is never constructed or started
 * unless the player explicitly presses the camera button. */
export function openActiveFitPanel({races=[],fitness={},onFindRace,onEquip,onWorkoutComplete,onClose,createMotion=createActiveFitMotion}={}){
 const previous=document.activeElement;
 const dialog=make('dialog',null,'active-fit-panel');
 const title=make('h2','TGG Active Fit');title.id='active-fit-dialog-title';
 dialog.setAttribute('aria-labelledby',title.id);
 const style=make('style',css), header=make('header'), exit=button('Close',finish);
 header.append(title,exit);dialog.append(style,header);
 const trainer=make('section'), workoutTitle=make('h3','Guided intervals');
 const clock=make('p'), stats=make('p'), announcement=make('p');
 announcement.setAttribute('role','status');
 const ring=button('',()=>tap('beat','touch'));ring.className='af-beat';ring.append(make('span','Tap / A'));
 ring.setAttribute('aria-label','Tap on the workout beat');
 const start=button('Start workout',activate), pause=button('Pause',togglePause);
 const controls=make('div',null,'af-actions');controls.append(start,pause);
 trainer.append(workoutTitle,make('p','Warm up, sprint, shadowbox, then stretch. Use the beat button, Space or Xbox A. Xbox X, Y and B match jab, cross and dodge cues.'),ring,clock,stats,announcement,controls);
 const privacy=make('section');
 privacy.append(make('h3','Optional camera motion'),make('p','Camera is off by default. Optional motion cues are processed on this device, not recorded or uploaded. Standard controls work without camera access.'));
 let motion=null,motionLive=false,motionPending=false;
 const motionState=make('p','Camera off');motionState.setAttribute('role','status');
 const cam=button('Enable camera motion',toggleMotion);cam.disabled=!createMotion;
 privacy.append(cam,motionState);
 dialog.append(trainer,privacy);

 const racePanel=make('section'),raceList=make('ul');racePanel.append(make('h3','Race board'),raceList);
 for(const race of races){
  if(!race?.id)continue;
  const li=make('li');
  li.append(make('span',[race.label||race.name||race.id,race.district,race.distance].filter(Boolean).join(' · ')+' '),
    button('Find route',()=>{const id=race.id;finish();onFindRace?.(id);}));
  raceList.append(li);
 }
 if(!raceList.childElementCount)racePanel.append(make('p','No race routes are available here.'));
 const locker=make('section'),outfits=make('ul');locker.append(make('h3','Workout outfits'),outfits);
 const outfitsSource=Array.isArray(fitness)?fitness:fitness.outfits||[];
 let equipped=fitness.equippedOutfitId||outfitsSource.find(row=>row.equipped)?.id;
 function listOutfits(){
  outfits.replaceChildren();
  for(const outfit of outfitsSource){
   if(!outfit?.id)continue;
   const li=make('li');
   const choose=button(equipped===outfit.id?'Equipped':outfit.locked?'Locked':'Equip',()=>{
    const result=onEquip?.(outfit.id);
    if(result!==false && result?.ok!==false){equipped=outfit.id;listOutfits();}
   });
   choose.disabled=Boolean(outfit.locked)||equipped===outfit.id;
   li.append(make('span',(outfit.label||outfit.name||outfit.id)+' '),choose);
   outfits.append(li);
  }
 }
 listOutfits();
 if(!outfits.childElementCount)locker.append(make('p','No outfits are available yet.'));
 dialog.append(racePanel,locker);
 let state=createActiveFitWorkout(), running=false, countdown=0, previousFrame=null;
 let closed=false, combo=0, bestCombo=0, lastHit=-2, frame=0, previousPhase=null, lastCountdown=null;
 const padHeld=new Map();
 function activate(){
  state=createActiveFitWorkout();running=true;countdown=3;combo=0;bestCombo=0;lastHit=-2;
  previousFrame=null;previousPhase=null;lastCountdown=null;
  show();
 }
 function togglePause(){
  if(!running)return;
  state=setActiveFitPaused(state,!state.paused);previousFrame=null;padHeld.clear();
  if(state.paused)stopMotion();
  announcement.textContent=state.paused?'Workout paused.':'Workout resumed.';
  show();
 }
 function tap(kind,source){
  if(!running||state.paused||countdown>0||document.hidden)return;
  const next=recordActiveFitInput(state,{kind,source});
  if(next!==state){
   const at=next.lastInput.at;
   combo=at-lastHit<=state.beatSeconds*1.6?combo+1:1;
   bestCombo=Math.max(combo,bestCombo);
   lastHit=at;state=next;
  }
 }
 function show(){
  const info=activeFitWorkoutView(state);
  const n=Math.ceil(countdown);
  ring.disabled=!running||state.paused||countdown>0;
  ring.dataset.hit=String(state.elapsed-lastHit<.17);
  ring.style.setProperty('--af-beat',Math.max(0,Math.min(100,100*(1-(info.nextBeatIn??0)/state.beatSeconds)))+'%');
  pause.disabled=!running;
  pause.textContent=state.paused?'Resume':'Pause';
  start.disabled=running;
  start.textContent=info.complete?'Start again':'Start workout';
  clock.textContent=!running&&!info.complete?'Ready when you are.':info.complete?'Workout complete.':
   countdown>0?`Starting in ${n}`:`${info.phase.label} · ${Math.ceil(info.secondsLeft)}s · Cue: ${info.expectedKind}`;
  stats.textContent=`Estimated game zone: ${info.effortZone} · Beats: ${info.beatsHit} · Combo: ${combo} · Hype: ${bestCombo} · Game energy: ${info.illustrativeGameEnergy}`;
  if(countdown>0&&n!==lastCountdown){lastCountdown=n;announcement.textContent=`Starting in ${n}.`;}
  if(running&&countdown<=0&&previousPhase!==info.phaseIndex){previousPhase=info.phaseIndex;announcement.textContent=info.phase.label+'.';}
 }
 function pollPads(){
  const pads=globalThis.navigator?.getGamepads?.()||[];
  const seen=new Set();
  for(const pad of pads){
   if(!pad?.connected)continue;
   seen.add(pad.index);
   const old=padHeld.get(pad.index);
   const current=pad.buttons.slice(0,4).map(b=>b.pressed);
   // Connecting or resuming with a held button must not score.
   if(old)current.forEach((down,i)=>{if(down&&!old[i])tap(activeFitButtonKind(i),'controller');});
   padHeld.set(pad.index,current);
  }
  for(const id of padHeld.keys())if(!seen.has(id))padHeld.delete(id);
 }
 function tick(now){
  if(closed)return;
  const dt=previousFrame===null?0:Math.min(.25,(now-previousFrame)/1000);
  previousFrame=now;
  if(running&&!state.paused&&!document.hidden){
   if(countdown>0)countdown=Math.max(0,countdown-dt);
   else state=advanceActiveFitWorkout(state,dt);
   pollPads();
   if(state.elapsed-lastHit>state.beatSeconds*1.8)combo=0;
   const info=activeFitWorkoutView(state);
   if(info.complete){
    running=false;stopMotion();announcement.textContent='Workout complete.';
    const phaseHits=state.hits.reduce((counts,hit)=>{counts[hit.phaseIndex]++;return counts;},[0,0,0,0]);
    onWorkoutComplete?.({...info,phaseHits,combo:bestCombo,hype:bestCombo});
   }
   show();
  }
  frame=requestAnimationFrame(tick);
 }
 function visibility(){
  previousFrame=null;padHeld.clear();
  if(document.hidden && running){state=setActiveFitPaused(state,true);stopMotion();announcement.textContent='Paused while the game is hidden.';show();}
 }
 function keys(event){
  if(event.repeat)return;
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();finish();return;}
  if(event.key===' '&&event.target?.tagName!=='BUTTON'){
   event.preventDefault();event.stopPropagation();tap('beat','keyboard');
  }
 }
 function stopMotion(){
  motion?.stop?.('off');motionLive=false;motionPending=false;
  cam.textContent='Enable camera motion';motionState.textContent='Camera off';
 }
 async function toggleMotion(event){
  if(motionLive||motionPending){stopMotion();return;}
  if(!createMotion||document.hidden||closed||event?.isTrusted!==true)return;
  motion??=createMotion({
   onGesture({gesture}={}){
    if(!motionLive)return;
    const phase=activeFitWorkoutView(state).phase.id;
    const allowed={
     'warm-up':['arm-raise','jumping-jack'],cardio:['jogging','squat','jumping-jack'],
     shadowboxing:['shadowbox'],cooldown:['arm-raise'],
    };
    if(allowed[phase]?.includes(gesture))tap('beat','motion');
   },
   onStatus({state:status}={}){
    if(closed)return;
    if(status==='active'){motionState.textContent='Camera on · local motion cues';}
   },
  });
  motionLive=true;motionPending=true;
  cam.textContent='Stop camera motion';motionState.textContent='Requesting camera permission…';
  try{
   const active=await motion.start(event);
   if(closed||document.hidden||!motionLive){motion.stop?.('off');return;}
   motionPending=false;
   if(active===false||active?.ok===false){stopMotion();motionState.textContent='Camera unavailable. Tap, keyboard, and controller still work.';return;}
   motionState.textContent='Camera on · local motion cues';
  }catch{
   stopMotion();motionState.textContent='Camera unavailable. Tap, keyboard, and controller still work.';
  }
 }
 function finish(){
  if(closed)return;
  closed=true;stopMotion();cancelAnimationFrame(frame);
  document.removeEventListener('visibilitychange',visibility);
  dialog.removeEventListener('keydown',keys);
  if(dialog.open)dialog.close();
  dialog.remove();if(previous?.isConnected)previous.focus();
  onClose?.();
 }
 dialog.addEventListener('cancel',event=>{event.preventDefault();finish();});
 dialog.addEventListener('close',finish);
 dialog.addEventListener('keydown',keys);
 document.addEventListener('visibilitychange',visibility);
 document.body.append(dialog);
 dialog.showModal();exit.focus();show();
 frame=requestAnimationFrame(tick);
 return {close:finish,element:dialog};
}
