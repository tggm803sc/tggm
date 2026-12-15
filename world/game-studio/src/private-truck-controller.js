import {claimStudioRole,createControllerPadClient} from '../../src/world/game/private-controller-client.mjs';
const $=s=>document.querySelector(s);
const claim=$('#claim'),join=$('#join'),drive=$('#drive'),status=$('#truck'),pad=createControllerPadClient();
let paired=false,busy=false,claiming=false,joining=false,action='neutral',pointer=null,viewAt=0,haveView=false,epoch=0;
function neutral(){pointer=null;action='neutral';}
function disconnect(label){
  paired=false;haveView=false;epoch++;neutral();pad.clear();drive.disabled=true;join.hidden=false;status.textContent=label;
}
claim.onsubmit=async e=>{
  e.preventDefault();if(claiming)return;claiming=true;
  const input=claim.elements.code,code=input.value.trim();input.value='';
  try{await claimStudioRole(code,'pad');claim.hidden=true;join.hidden=false;status.textContent='Controller approved. Enter the game pairing code.';}
  catch{status.textContent='Claim code is invalid or has expired.';}
  finally{claiming=false;}
};
join.onsubmit=async e=>{
  e.preventDefault();if(paired||joining)return;joining=true;
  const input=join.elements.code,code=input.value.trim();input.value='';
  const run=epoch;
  try{
    const pair=await pad.join(code);
    if(run!==epoch||pair.mode!=='vehicle'){pad.clear();return;}
    paired=true;join.hidden=true;viewAt=0;status.textContent='Waiting for live truck data.';
  }catch{status.textContent='Pairing denied or expired.';}
  finally{joining=false;}
};
async function tick(){
  if(!paired||busy)return;busy=true;const run=epoch;
  try{
    if(document.hidden){neutral();drive.disabled=true;haveView=false;await pad.send('neutral');return;}
    if(Date.now()-viewAt>=230){
      viewAt=Date.now();const frame=await pad.view();
      if(run!==epoch)return;
      haveView=!!frame;
      drive.disabled=!haveView;
      if(!frame){neutral();status.textContent='Truck feed paused. Driving off.';return;}
      status.textContent='Truck · X '+frame.x+' · Z '+frame.z+' · '+frame.heading+'° · '+frame.speed+' m/s';
    }
    if(haveView)await pad.send(action);
  }catch(error){
    if(run!==epoch)return;
    if(error.code==='controller_feed_paused'){
      haveView=false;neutral();drive.disabled=true;status.textContent='Truck feed paused. Driving off.';
    }else if(error.code!=='controller_busy')disconnect('Private connection ended. Ask the game host to pair again.');
  }finally{busy=false;}
}
for(const button of drive.querySelectorAll('[data-action]')){
  button.onpointerdown=e=>{
    if(drive.disabled||pointer!==null)return;
    e.preventDefault();pointer=e.pointerId;action=button.dataset.action;
    button.setPointerCapture?.(e.pointerId);void tick();
  };
  const release=e=>{if(e.pointerId===pointer){neutral();void tick();}};
  button.onpointerup=release;button.onpointercancel=release;button.onlostpointercapture=release;
}
$('#leave').onclick=()=>{neutral();void tick();disconnect('Controller disconnected.');};
document.addEventListener('visibilitychange',()=>{if(document.hidden){neutral();void tick();}});
window.addEventListener('pagehide',()=>disconnect('Controller disconnected.'));
setInterval(()=>void tick(),125);
