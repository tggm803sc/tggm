export const COUCH_STARTS=Object.freeze([{x:44.9,z:34.85},{x:46.2,z:34.85},{x:47.7,z:34.85},{x:49.3,z:34.85}].map(Object.freeze));
export const COUCH_MARKS=Object.freeze([
  {x:46.4,z:31.4,label:'Court-side check-in'}, {x:42,z:39.25,label:'Park walk finish'},
].map(Object.freeze));
const MAX_PLAYERS=4;
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const finite=n=>Number.isFinite(n)?n:0;

export function couchPadList(navigatorRef=globalThis.navigator){
  try{
    const pads=new Map();
    for(const pad of navigatorRef?.getGamepads?.()??[]){
      if(pad?.connected===true&&pad.mapping==='standard'&&Number.isInteger(pad.index)&&pad.index>=0&&typeof pad.id==='string')
        pads.set(pad.index,pad);
    }
    return [...pads.values()].sort((a,b)=>a.index-b.index);
  }catch{return [];}
}

export function assignCouchSeats({count,keyboard,pads}){
  if(!Number.isInteger(count)||count<2||count>MAX_PLAYERS)return {ok:false,reason:'Choose two to four players.'};
  const controllers=pads.slice(0,count-Number(Boolean(keyboard)));
  if(controllers.length+Number(Boolean(keyboard))!==count)return {ok:false,reason:'Connect another standard controller.'};
  return {ok:true,seats:[...(keyboard?[{kind:'keyboard'}]:[]),...controllers.map(pad=>({kind:'pad',index:pad.index,id:pad.id}))]};
}

function deadband(x,z,threshold=.17){
  const l=Math.hypot(finite(x),finite(z));
  if(l<=threshold)return [0,0];
  const scale=clamp((l-threshold)/(1-threshold),0,1)/l;
  return [finite(x)*scale,finite(z)*scale];
}

export function sampleCouchSeat(seat,pads,keys){
  if(seat.kind==='keyboard'){
    const x=+keys.has('KeyD')-+keys.has('KeyA'), z=+keys.has('KeyS')-+keys.has('KeyW');
    const scale=1/Math.max(1,Math.hypot(x,z));
    return {connected:true,x:x*scale,z:z*scale,look:+keys.has('ArrowRight')-+keys.has('ArrowLeft'),act:keys.has('KeyE')};
  }
  const pad=pads.find(candidate=>candidate.index===seat.index&&candidate.id===seat.id);
  if(!pad)return {connected:false,x:0,z:0,look:0,act:false};
  const [x,z]=deadband(pad.axes?.[0],pad.axes?.[1]);
  const [look]=deadband(pad.axes?.[2],0);
  return {connected:true,x,z,look,act:pad.buttons?.[2]?.pressed===true};
}

/** A disconnected/hidden pad must go neutral before it can move or interact. */
export function couchInputFrame(latch,input,allowed){
  const neutral=!(input.x||input.z||input.look||input.act||input.forward||input.reverse||input.brake);
  let armed=latch?.armed===true;
  if(!allowed||!input.connected)armed=false;
  else if(neutral)armed=true;
  const act=armed&&input.act&&latch?.held!==true;
  return {armed,held:input.act===true,input:armed?{...input,act}:{...input,x:0,z:0,look:0,act:false,forward:0,reverse:0,brake:0}};
}

/** Local practice controls use the same immutable seat binding as walkers. */
export function sampleCouchDriveSeat(seat,pads,keys){
  const neutral={connected:false,x:0,z:0,look:0,act:false,forward:0,reverse:0,brake:0};
  if(seat.kind==='keyboard')return {...neutral,connected:true,
    x:+keys.has('KeyD')-+keys.has('KeyA'),forward:+keys.has('KeyW'),reverse:+keys.has('KeyS'),brake:+keys.has('Space')};
  const pad=pads.find(candidate=>candidate.index===seat.index&&candidate.id===seat.id);
  if(!pad)return neutral;
  const [steer]=deadband(pad.axes?.[0],0);
  const trigger=index=>{
    const value=clamp(finite(pad.buttons?.[index]?.value),0,1);
    if(value>.07)return value;
    return pad.buttons?.[index]?.pressed===true?1:0;
  };
  return {...neutral,connected:true,x:steer,forward:trigger(7),reverse:trigger(6),brake:trigger(4)};
}
