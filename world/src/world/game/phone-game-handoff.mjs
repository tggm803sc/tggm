import { createControllerHostClient } from './private-controller-client.mjs';
const keys=new Map([['north','w'],['south','s'],['west','a'],['east','d']]);
const MAX_REMOTE_MS=5*60*1000;
const PULSE=140;

// Only the disposable game surface. The client uses the existing private,
// authenticated game controller relay. This code never captures Android's OS.
export function createPhoneGameHandoff({ client, allowed, capture, show, move,
  act, now=Date.now, changed=()=>{} }) {
  let status='off', generation=0, stopAt=0, ready=false, stream=null, release=()=>{}, busy=false, starting=false;
  const state=()=>({status,starting});
  function update(value,code=null){status=value;changed({status,code,starting});}
  function clear(){release();release=()=>{};}
  function stop(){
    generation++;ready=false;stopAt=0;clear();
    if(stream){for(const track of stream.getTracks())track.stop();stream=null;show(null);}
    update('off');
    // Release on the phone is synchronous and independent of the server.
    void Promise.resolve(client.stop()).catch(()=>{});
  }
  async function start(confirmed){
    if(confirmed!==true||!allowed()||status!=='off'||starting)return false;
    const epoch=++generation;starting=true;update('starting');
    try{
      stream=capture();
      if(!stream?.getVideoTracks?.().length)throw Error('Game-only view is unavailable.');
      for(const track of stream.getVideoTracks())track.addEventListener?.('ended',()=>{if(epoch===generation)stop();},{once:true});
      show(stream);
      const p=await client.start();
      if(epoch!==generation||!allowed()) {stop();return false;}
      if(typeof p?.code!=='string'||!/^[a-f0-9]{20}$/.test(p.code)||!Number.isFinite(p.expiresAt)||p.expiresAt<=now()){
        stop();return false;
      }
      stopAt=Math.min(p.expiresAt,now()+60000);
      update('pairing',p.code);return true;
    }catch{if(epoch===generation)stop();return false;}
    finally{starting=false;}
  }
  async function tick(){
    if(!['pairing','active'].includes(status)||busy)return;
    if(!allowed()||now()>=stopAt){stop();return;}
    const epoch=generation;busy=true;
    try {
      const paired=await client.poll();
      if(epoch!==generation)return;
      if(!allowed()||now()>=stopAt){stop();return;}
      if(!paired){
        if(ready)stop();
        return;
      }
      if(!ready){ready=true;stopAt=now()+MAX_REMOTE_MS;update('active');}
      const input=client.sample();
      clear();
      if(keys.has(input.direction))release=move(keys.get(input.direction),PULSE)??(()=>{});
      if(input.interact===true)act();
    } catch {if(epoch===generation)stop();}
    finally{busy=false;}
  }
  return Object.freeze({start,tick,stop,state});
}

export function mountDisposablePhoneRemote({canvas,session,armed}) {
  if(!canvas||!window.isSecureContext||!navigator.userAgent.includes('Android')||
     typeof canvas.captureStream!=='function')return ()=>{};
  const wrap=document.createElement('section');
  wrap.setAttribute('aria-label','TGG Phone Remote');
  wrap.style.cssText='position:fixed;z-index:90;top:max(3rem,env(safe-area-inset-top));left:.5rem;max-width:16rem;padding:.5rem;background:#182234;color:#fff;border-radius:.6rem';
  const start=document.createElement('button'),stopButton=document.createElement('button');
  start.type=stopButton.type='button';
  start.textContent='Allow private TGG game control';
  stopButton.textContent='Stop phone remote';stopButton.disabled=true;
  const notice=document.createElement('p');notice.setAttribute('role','status');
  notice.textContent='Off · game only; no Android screen or keyboard access.';
  const video=document.createElement('video');
  video.autoplay=true;video.muted=true;video.playsInline=true;video.hidden=true;
  video.style.cssText='display:block;width:8rem;height:auto';
  wrap.append(start,stopButton,notice,video);document.body.append(wrap);
  const client=createControllerHostClient();
  const allowed=()=>armed()&&document.visibilityState==='visible'&&!document.querySelector('dialog[open]')&&
    session.betaReadout().scene==='scene-family-home'&&session.betaReadout().mode==='foot';
  const app=createPhoneGameHandoff({
    client,allowed,capture:()=>canvas.captureStream(8),
    show:stream=>{video.hidden=!stream;video.style.display=stream?'block':'none';video.srcObject=stream;},
    move:(key,ms)=>session.betaMove(key,ms),act:()=>session.tapInteract(),
    changed:({status,code})=>{
      start.disabled=status!=='off';stopButton.disabled=status==='off';
      notice.textContent=status==='pairing'?'Private pairing code: '+code+' · game preview is local only.'
        :status==='active'?'Private game control active. Tap Stop to take back control.'
        :status==='starting'?'Requesting a private game-only pair…':'Off · game only; no Android screen or keyboard access.';
    },
  });
  start.onclick=event=>void app.start(event.isTrusted);
  stopButton.onclick=()=>app.stop();
  const visibility=()=>{if(document.hidden)app.stop();};
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('pagehide',app.stop);
  const timer=setInterval(()=>void app.tick(),150);
  return Object.assign(()=>{clearInterval(timer);window.removeEventListener('pagehide',app.stop);
    document.removeEventListener('visibilitychange',visibility);app.stop();wrap.remove();},{stop:app.stop});
}
