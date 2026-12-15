import { createControllerHostClient,createControllerPadClient } from './private-controller-client.mjs';
import { attachPairedWorldController } from './controller.js';

// A private authenticated host may mount this panel explicitly. The official
// static game does not call this function or start a phone handoff.
export function mountPrivateController(root,role,{intervalMs=100,readVehicle=null}={}){
  if(!root?.ownerDocument||!['host','pad'].includes(role))throw TypeError('Private controller mount');
  const doc=root.ownerDocument;
  const panel=doc.createElement('section');
  const status=doc.createElement('p');
  status.setAttribute('role','status');
  panel.append(status);root.append(panel);
  const button=(label,press)=>{
    const b=doc.createElement('button');b.type='button';b.textContent=label;panel.append(b);
    if(press)b.onclick=press;
    return b;
  };
  const span=Number.isFinite(intervalMs)?Math.max(85,Math.min(150,intervalMs)):100;
  let destroyed=false, timer=null;
  function clear(){if(timer!==null)clearInterval(timer);timer=null;}
  if(role==='host'){
    const vehicle=typeof readVehicle==='function';
    const host=createControllerHostClient({vehicle});
    const display=doc.createElement('output');
    display.setAttribute('aria-label','Private pairing code');panel.append(display);
    let detach=null, running=false, ticking=false, publishedAt=0;
    async function stop(){
      running=false;publishedAt=0;clear();detach?.();detach=null;display.textContent='';
      try{await host.stop();status.textContent='Phone controller stopped.';}
      catch{status.textContent='Phone controller disconnected.';}
    }
    button('Start phone pairing',async()=>{
      if(running||destroyed)return;
      running=true;
      try{
        const pair=await host.start();
        if(destroyed||!running){await stop();return;}
        display.textContent=pair.code;
        status.textContent='Enter this one-use code on your signed-in phone.';
        detach=attachPairedWorldController(()=>doc.hidden||(vehicle&&(!running||Date.now()-publishedAt>450||!readVehicle()))?null:host.sample());
        timer=setInterval(async()=>{
          if(ticking||!running)return;
          ticking=true;
          try{
            if(vehicle&&doc.hidden){await stop();return;}
            if(await host.poll()){
              if(!running)return;
              display.textContent='';
              if(!vehicle){status.textContent='Phone controller connected.';return;}
              if(Date.now()-publishedAt>=250){
                const frame=readVehicle();
                if(frame&&await host.publish(frame)&&running)publishedAt=Date.now();
              }
              status.textContent=Date.now()-publishedAt<=450?'Truck sharing active.':'Truck feed paused.';
            }
          }catch{await stop();}
          finally{ticking=false;}
        },span);
      }catch{running=false;status.textContent='Private pairing unavailable.';}
    });
    button('Stop phone controller',()=>void stop());
    return ()=>{destroyed=true;void stop();panel.remove();};
  }
  const client=createControllerPadClient();
  const code=doc.createElement('input');
  code.setAttribute('aria-label','Private pairing code');code.maxLength=20;code.autocomplete='off';code.spellcheck=false;
  panel.append(code);
  const live=doc.createElement('output');
  live.setAttribute('aria-label','Truck readout');panel.append(live);
  let direction='neutral', pulse=false, joined=false, pending=false, activePointer=null;
  let vehicle=false, feedReady=false, lastView=0;
  function neutral(){direction='neutral';activePointer=null;}
  async function send(){
    if(!joined||pending||destroyed)return;
    pending=true;
    try{
      if(vehicle && Date.now()-lastView>=125){
        lastView=Date.now();
        const frame=doc.hidden?null:await client.view();
        feedReady=!!frame;
        live.textContent=frame?'Truck · X '+frame.x+' · Z '+frame.z+' · heading '+frame.heading+'° · speed '+frame.speed+' m/s':'Truck feed paused';
        if(!feedReady){neutral();pulse=false;return;}
      }
      if(vehicle&&!feedReady)return;
      const sentPulse=pulse&&!doc.hidden;
      pulse=false;
      await client.send(doc.hidden?'neutral':direction,vehicle?false:sentPulse);
    }catch(error){
      if(error.code==='controller_feed_paused'){
        feedReady=false;neutral();pulse=false;live.textContent='Truck feed paused';
      }else if(error.code!=='controller_busy'){
        clear();neutral();joined=false;pulse=false;client.clear();
        status.textContent='Controller disconnected. Ask the host for a new code.';
      }
    }finally{pending=false;}
  }
  button('Join phone controller',async()=>{
    if(joined||destroyed)return;
    const value=code.value.trim().toLowerCase();code.value='';
    try{
      const pair=await client.join(value);
      vehicle=pair.mode==='vehicle';feedReady=false;lastView=0;
      driveLeft.hidden=!vehicle;driveRight.hidden=!vehicle;interact.hidden=vehicle;
      if(destroyed){client.clear();return;}
      joined=true;status.textContent='Phone controller connected.';
      timer=setInterval(()=>void send(),span);
    }catch{status.textContent='Pairing denied or expired.';}
  });
  const controlButton=(label,control)=>{
    const target=button(label,null);
    target.style.touchAction='none';
    target.onpointerdown=event=>{
      if(!joined||activePointer!==null||(vehicle&&!feedReady))return;
      event.preventDefault();activePointer=event.pointerId;direction=control;
      target.setPointerCapture?.(event.pointerId);void send();
    };
    const release=event=>{if(event.pointerId===activePointer){neutral();void send();}};
    target.onpointerup=release;target.onpointercancel=release;target.onlostpointercapture=release;
    return target;
  };
  for(const [label,control] of [['Up','north'],['Left','west'],['Down','south'],['Right','east']])controlButton(label,control);
  const driveLeft=controlButton('Drive left','northwest');
  const driveRight=controlButton('Drive right','northeast');
  driveLeft.hidden=driveRight.hidden=true;
  const interact=button('Interact',()=>{if(joined&&!vehicle){pulse=true;void send();}});
  const visible=()=>{if(doc.hidden){neutral();pulse=false;void send();}};
  doc.addEventListener('visibilitychange',visible);
  return ()=>{destroyed=true;clear();client.clear();doc.removeEventListener('visibilitychange',visible);panel.remove();};
}
