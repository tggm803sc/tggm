import { sc9PointAt, SC9_ENTRY_X } from '../life/chester-sc9-route.js';
import { advanceMeteredFuel, beginMeteredFuel, PUMP_PRICE_CENTS_PER_GALLON } from '../garage-metered-fuel.js';

const center = sc9PointAt(SC9_ENTRY_X+612);
export const PALMETTO_PUMP = Object.freeze({x:center.x,z:center.z+13});
export const PALMETTO_PRICE = (PUMP_PRICE_CENTS_PER_GALLON / 100).toFixed(2);
export const PALMETTO_BAY = Object.freeze({x:center.x,z:center.z+9.5});
export function nearPalmettoPump({player,vehicle,vehicleId,save}={}) {
  return Boolean(player && vehicle && save?.world?.garage?.vehicles?.some(car=>car.id===vehicleId) &&
    Math.hypot(player.x-PALMETTO_PUMP.x,player.z-(PALMETTO_PUMP.z-1.15))<1.8 &&
    Math.abs(vehicle.x-PALMETTO_BAY.x)<2 && Math.abs(vehicle.z-PALMETTO_BAY.z)<1.5 &&
    Math.abs(vehicle.speed??0)<.6);
}
export function openPalmettoPump({save,vehicleId,onCommit,onClose}={}) {
  const make=(name,value)=>{const el=document.createElement(name);if(value)el.textContent=value;return el;};
  const dialog=make('dialog');dialog.className='s4-court';
  const heading=make('h2','Palmetto Fuel & Go');heading.id='palmetto-pump-title';dialog.setAttribute('aria-labelledby',heading.id);
  const price=make('p',`Regular · $${PALMETTO_PRICE} / gallon · game cash`);
  const status=make('p');status.setAttribute('role','status');
  const display=make('p');display.dataset.palmettoMeter='';
  const start=make('button','Attach nozzle & dispense'), stop=make('button','Stop & pay'), cancel=make('button','Cancel — no charge');
  const quote=beginMeteredFuel(save,vehicleId);
  let meter=quote.session;
  let running=false, done=false, frame=0, lastAt=0;
  const render=()=>{const {gallons=0,cost=0}=meter || {};
    display.textContent=`${gallons.toFixed(2)} gal · $${cost.toFixed(2)}`;
    stop.disabled=!meter?.steps||done;};
  const tick=now=>{if(!running)return;if(lastAt)meter=advanceMeteredFuel(meter,(now-lastAt)/1000);
    lastAt=now;
    render();
    if(meter.status !== 'active'){running=false;status.textContent='Pump stopped at the tank or wallet limit. Pay or cancel.';}
    else frame=requestAnimationFrame(tick);
  };
  start.disabled=!quote.ok;
  status.textContent=quote.ok?'Attach the nozzle to start the meter.':quote.reason;
  start.onclick=()=>{if(start.disabled)return;start.disabled=true;running=true;status.textContent='Nozzle attached · dispensing';frame=requestAnimationFrame(tick);};
  stop.onclick=()=>{if(done||!meter?.steps)return;running=false;cancelAnimationFrame(frame);
    const outcome=onCommit?.(meter);
    if(!outcome?.ok){status.textContent=outcome?.reason||'Could not save. Retry payment or cancel.';return;}
    done=true;render();status.textContent='Payment complete · nozzle returned.';cancel.textContent='Close';};
  cancel.onclick=()=>dialog.close();
  dialog.addEventListener('keydown',event=>event.stopPropagation());
  dialog.addEventListener('keyup',event=>event.stopPropagation());
  dialog.addEventListener('close',()=>{running=false;cancelAnimationFrame(frame);dialog.remove();onClose?.();},{once:true});
  dialog.append(heading,price,display,status,start,stop,cancel);document.body.append(dialog);render();dialog.showModal();
  return () => {if(dialog.open)dialog.close();};
}
