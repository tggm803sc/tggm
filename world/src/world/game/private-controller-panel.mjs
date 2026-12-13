import { createControllerHostClient,createControllerPadClient } from './private-controller-client.mjs';
import { attachPairedWorldController } from './controller.js';

// A private authenticated host may mount this panel explicitly. The official
// static game does not call this function or start a phone handoff.
export function mountPrivateController(root,role,{intervalMs=100}={}){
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
    const host=createControllerHostClient();
    const display=doc.createElement('output');
    display.setAttribute('aria-label','Private pairing code');panel.append(display);
    let detach=null, running=false;
    async function stop(){
      running=false;clear();detach?.();detach=null;display.textContent='';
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
        detach=attachPairedWorldController(()=>doc.hidden?null:host.sample());
        timer=setInterval(async()=>{
          try{
            if(await host.poll()){display.textContent='';status.textContent='Phone controller connected.';}
          }catch{await stop();}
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
  let direction='neutral', pulse=false, joined=false, pending=false, activePointer=null;
  function neutral(){direction='neutral';activePointer=null;}
  async function send(){
    if(!joined||pending||destroyed)return;
    pending=true;
    const sentPulse=pulse&&!doc.hidden;
    pulse=false;
    try{
      await client.send(doc.hidden?'neutral':direction,sentPulse);
    }catch(error){
      if(error.code!=='controller_busy'){
        clear();neutral();joined=false;pulse=false;client.clear();
        status.textContent='Controller disconnected. Ask the host for a new code.';
      }
    }finally{pending=false;}
  }
  button('Join phone controller',async()=>{
    if(joined||destroyed)return;
    const value=code.value.trim().toLowerCase();code.value='';
    try{
      await client.join(value);
      if(destroyed){client.clear();return;}
      joined=true;status.textContent='Phone controller connected.';
      timer=setInterval(()=>void send(),span);
    }catch{status.textContent='Pairing denied or expired.';}
  });
  for(const [label,control] of [['Up','north'],['Left','west'],['Down','south'],['Right','east']]){
    const target=button(label,null);
    target.style.touchAction='none';
    target.onpointerdown=event=>{
      if(!joined||activePointer!==null)return;
      event.preventDefault();activePointer=event.pointerId;direction=control;
      target.setPointerCapture?.(event.pointerId);void send();
    };
    const release=event=>{if(event.pointerId===activePointer){neutral();void send();}};
    target.onpointerup=release;target.onpointercancel=release;target.onlostpointercapture=release;
  }
  button('Interact',()=>{if(joined){pulse=true;void send();}});
  const visible=()=>{if(doc.hidden){neutral();pulse=false;void send();}};
  doc.addEventListener('visibilitychange',visible);
  return ()=>{destroyed=true;clear();client.clear();doc.removeEventListener('visibilitychange',visible);panel.remove();};
}
