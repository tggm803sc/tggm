import { createActiveFitMotion } from '../game/active-fit-motion.js';
export function mountActiveFitRaceHud({onPause,onWithdraw,onCadence,onWater,onMotion}) {
  const bar=document.createElement('aside');
  bar.setAttribute('aria-label','Active Fit race');
  bar.style.cssText='position:fixed;z-index:45;top:54px;left:50%;transform:translateX(-50%);width:min(560px,96vw);max-height:36vh;overflow:auto;box-sizing:border-box;background:#071b21ee;color:#eafdf6;border:1px solid #63dec9;border-radius:12px;padding:8px 10px;font:600 clamp(11px,2vw,15px) system-ui';
  const title=document.createElement('strong'), stats=document.createElement('div'), route=document.createElement('div'), notice=document.createElement('small');
  notice.textContent='Camera off · optional local motion, no audio or recording.';
  const actions=document.createElement('div');actions.style.cssText='display:flex;gap:6px;flex-wrap:wrap;margin-top:7px';
  function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;
    b.style.cssText='background:#14383d;color:#f1fff7;border:1px solid #48938e;border-radius:6px;padding:6px;font:inherit';
    b.addEventListener('click',fn);actions.append(b);return b;}
  button('Run / pedal pulse',e=>{onCadence();e.currentTarget.blur();});
  const water=button('Water',e=>{onWater();e.currentTarget.blur();});
  const camera=button('Enable camera',e=>{
    if(motion.getStatus().state!=='off')motion.stop('user-off');else void motion.start(e);
    e.currentTarget.blur();
  });
  button('Pause and save',onPause);button('Withdraw',onWithdraw);
  const motion=createActiveFitMotion({onGesture:({gesture})=>{if(gesture==='jogging')onMotion();},onStatus:({state})=>{
    camera.textContent=state==='off'?'Enable camera':'Stop camera';
    notice.textContent=state==='active'?'Camera active locally. Stand centered and still briefly, then jog to pace; steer with game controls.':
      state==='requesting'?'Waiting for camera permission…':'Camera off · keyboard, controller and pulse button work.';
  }});
  motion.setExercise('jogging');
  bar.append(title,stats,route,actions,notice);document.body.append(bar);
  let prior='';
  return {cameraOff(){if(motion.getStatus().state!=='off')motion.stop('game-paused');},render(v){
    const clock=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');
    const data=(v.distance/1000).toFixed(2)+' / '+(v.total/1000).toFixed(2)+' km · '+clock(v.elapsed)+
      ' · '+(v.paceSecondsPerKm?clock(v.paceSecondsPerKm)+'/km':'Pace —')+' · Water '+Math.round(v.hydration)+'%';
    const hint=v.offCourse?'Off route · return to the marked line':'Mile '+(v.mile+1)+' · next turn '+Math.round(v.nextDistance)+' m';
    const key=v.name+'|'+v.bib+'|'+data+'|'+hint;
    if(prior!==key){prior=key;title.textContent=v.name+' · Bib '+v.bib;stats.textContent=data;route.textContent=hint;}
    water.disabled=!v.canDrink;
  },close(){motion.stop('race-exit');bar.remove();}};
}
