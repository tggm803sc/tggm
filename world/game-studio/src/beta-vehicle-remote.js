import { claimStudioRole, createControllerHostClient } from '../../src/world/game/private-controller-client.mjs';

const actions=Object.freeze({north:'w',south:'s',northwest:'wa',northeast:'wd'});
const allowedOrigin=url=>(url.protocol==='http:'&&url.hostname==='127.0.0.1')
  || (url.protocol==='https:'&&url.hostname.endsWith('.ts.net'));

// Optional same-origin private relay. An ordinary static preview has no authenticated
// endpoint; it cannot establish a pair. No alternate endpoint or credentials are accepted.
export function mountStudioVehicleRemote(root,{read,drive,cancelInput,
  hasTruckHandoff=()=>false,location=globalThis.location,client=createControllerHostClient({vehicle:true}),now=Date.now}={}){
  if(!root||!allowedOrigin(new URL(location.href)))return {stop(){},syncReadiness(){}};
  const doc=root.ownerDocument;
  const section=doc.createElement('section');
  section.setAttribute('aria-label','Private truck remote');
  const status=doc.createElement('p');
  status.setAttribute('role','status');
  status.textContent='Remote off. Start only from the disposable truck after handoff.';
  const start=doc.createElement('button');
  start.type='button';start.textContent='Start private truck pairing';
  const take=doc.createElement('button');
  take.type='button';take.textContent='Stop private truck remote';take.disabled=true;
  const code=doc.createElement('output');
  code.setAttribute('aria-label','Private truck pairing code');
  const claim=doc.createElement('input');
  claim.type='password';claim.autocomplete='off';claim.maxLength=32;
  claim.setAttribute('aria-label','Disposable game claim code');
  const authorize=doc.createElement('button');
  authorize.type='button';authorize.textContent='Verify one-time game code';
  authorize.onclick=async()=>{
    const value=claim.value.trim();claim.value='';authorize.disabled=true;
    try {await claimStudioRole(value,'host');status.textContent='Private game session approved. You can now start truck pairing.';}
    catch {status.textContent='Code unavailable or expired. Remote stays off.';}
    finally{authorize.disabled=false;}
  };
  section.append(claim,authorize,start,take,status,code);root.append(section);

  let timer=null,busy=false,wants=false,epoch=0,stopping=false,started=false;
  let producedAt=0,sentMotion=false,lastReadiness=null;
  function pairingReadiness(){
    if(doc.hidden)return {ready:false,message:'Keep the disposable game visible and hand over controls again.'};
    if(read())return {ready:true,message:'Live truck update received. Ready to pair.'};
    if(hasTruckHandoff())return {ready:false,message:'Waiting for a fresh game update. Pairing is paused.'};
    return {ready:false,message:'Hand over controls while seated in the disposable truck first.'};
  }
  function syncReadiness({announce=true}={}){
    const state=pairingReadiness();
    start.disabled=wants||busy||stopping||!state.ready;
    if(announce&&!wants&&!busy&&!stopping&&state.message!==lastReadiness)status.textContent=state.message;
    lastReadiness=state.message;
    return state;
  }
  function neutral(){
    if(sentMotion){sentMotion=false;cancelInput();}
  }
  async function stop({label='Private truck remote off.'}={}){
    const wasStarted=started;
    wants=false;started=false;epoch++;producedAt=0;
    clearInterval(timer);timer=null;neutral();code.textContent='';take.disabled=true;
    status.textContent=label;
    if(wasStarted){
      stopping=true;
      try{await client.stop();}catch{/* local input is already stopped */}
      finally{stopping=false;}
    }
    syncReadiness({announce:false});
  }

  async function tick(){
    if(!wants||busy)return;
    if(doc.hidden||!read()){
      await stop({label:'Game feed lost. Start a new pairing to resume.'});return;
    }
    busy=true;
    const run=epoch;
    try{
      const paired=await client.poll();
      if(run!==epoch||!wants)return;
      if(!paired){neutral();return;}
      code.textContent='';
      if(now()-producedAt>=225){
        const frame=read();
        if(!frame){await stop();return;}
        if(await client.publish(frame)&&run===epoch)producedAt=now();
      }
      if(run!==epoch||!wants)return;
      const sample=client.sample();
      if(!read()||doc.hidden||now()-producedAt>400){neutral();return;}
      const action=actions[sample.direction];
      if(action){drive(action);sentMotion=true;}else neutral();
      status.textContent='Private truck remote active.';
    }catch{
      if(run===epoch)await stop({label:'Private truck connection lost. Start a new pairing.'});
    }finally{
      busy=false;syncReadiness({announce:false});
    }
  }
  start.onclick=async()=>{
    if(wants||busy||stopping)return;
    const readiness=syncReadiness();
    if(!readiness.ready){status.textContent=readiness.message;return;}
    wants=true;busy=true;start.disabled=true;take.disabled=false;
    const run=++epoch;
    try{
      const info=await client.start();
      if(run!==epoch||!wants||doc.hidden||!read()){
        await client.stop().catch(()=>{});
        if(run===epoch)await stop();
        return;
      }
      started=true;code.textContent=info.code;
      status.textContent='Pair on the authenticated private controller page.';
      timer=setInterval(()=>void tick(),125);
    }catch{
      if(run===epoch)await stop({label:'Private relay unavailable. No driving was enabled.'});
    }finally{
      busy=false;syncReadiness({announce:false});
    }
  };
  take.onclick=()=>void stop();
  syncReadiness();
  return {stop,syncReadiness};
}
