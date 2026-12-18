/** Collision-resolved world foley. These events do not change gameplay,
 * saves, movement, the shot model, or radio playback. */
const durations=Object.freeze({
  'foot-grass':.19,'foot-hardwood':.20,'foot-tile':.235,'foot-asphalt':.18,
  'turbo-blowoff':.41,'fridge-open':.33,'stove-sizzle':.64,'basketball-swish':.30,
});
const actionMinimumGap=Object.freeze({'fridge-open':.3,'stove-sizzle':.68,'basketball-swish':.14});
export const FOLEY_SAMPLE_RATE=24000;
export const FOLEY_VOICES=6;
export const FOLEY_KINDS=Object.freeze(Object.keys(durations));
export const isWorldFoley=kind=>typeof kind==='string'&&Object.hasOwn(durations,kind);
const bound=(n,min,max)=>Math.max(min,Math.min(max,n));
const num=(n,fallback=0)=>Number.isFinite(n)?n:fallback;
const string=value=>typeof value==='string'?value.toLowerCase().slice(0,128):'';
const material=(value)=>{
  if(/\b(?:tile|ceramic|marble|bathroom|ensuite|kitchen|laundry|utility)\b/.test(value))return 'foot-tile';
  if(/\b(?:hardwood|wood|plank|laminate|porch|bedroom|living|hall|hallway|parquet)\b/.test(value))return 'foot-hardwood';
  if(/\b(?:grass|lawn|sod|garden|soil|yard)\b/.test(value))return 'foot-grass';
  if(/\b(?:asphalt|concrete|road|street|curb|driveway|sidewalk|paved|pavement|cement|garage|parking)\b/.test(value))return 'foot-asphalt';
  return null;
};
export function footstepKind(surface,region){
  const source=surface?.surface||surface;
  const raw=[source?.material,source?.kind,source?.tag,typeof source==='string'?source:null];
  for(const value of raw){
    const found=material(string(value).replaceAll('_','-'));
    if(found)return found;
  }
  return material(string(region?.id||region).replaceAll('_','-'));
}
const defaultNow=()=>typeof globalThis.performance?.now==='function'?globalThis.performance.now()/1000:Date.now()/1000;
export function createWorldFoley(emit,{now=defaultNow}={}){
  let walked=0, side=0, turn=0, charged=0, sinceBoost=1, priorThrottle=0, turboCooldown=0;
  const actions=new Map();
  const play=(kind,options)=>{emit?.(kind,options);return kind;};
  function step({delta,distance,speed,grounded,surface,region,pan=0,active=true}={}){
    const dt=num(delta), stride=num(distance), velocity=num(speed);
    const kind=active&&grounded&&velocity>.17?footstepKind(surface,region):null;
    // Resets on a spawn/correction, a fall, or an unrouted material. A
    // stationary held direction cannot make a sound while blocked by a wall.
    if(!kind||dt<=0||dt>.18||stride>Math.max(.50,(velocity+1.8)*dt*1.45)){
      walked=0;return null;
    }
    if(stride<=.001)return null;
    const spacing=.58+bound(velocity,0,7)*.17;
    walked+=stride;
    if(walked<spacing)return null;
    walked%=spacing;
    side++;
    return play(kind,{
      pan:bound(num(pan)+(side%2?.075:-.075),-1,1),
      gain:.64+bound(velocity/7,0,1)*.30,
      variation:side%2,
    });
  }
  function turbo({delta,boosting,throttle,speed,active=true,pan=0}={}){
    const dt=num(delta), drive=bound(num(throttle),0,1);
    if(!active||dt<=0||dt>.18||num(speed)<2){
      charged=0;sinceBoost=1;priorThrottle=0;turboCooldown=0;return null;
    }
    turboCooldown=Math.max(0,turboCooldown-dt);
    if(boosting===true&&drive>=.45){
      charged=Math.min(.45,charged+dt);sinceBoost=0;
    }else{
      sinceBoost+=dt;
      if(sinceBoost>.22)charged=0;
    }
    const lift=priorThrottle>=.48&&drive<.29;
    priorThrottle=drive;
    if(!lift||charged<.105||sinceBoost>.22||turboCooldown>0)return null;
    const gain=.72+charged*.42;
    charged=0;sinceBoost=1;turboCooldown=.55;
    return play('turbo-blowoff',{pan:bound(num(pan),-1,1),gain,variation:(++turn)%2});
  }
  function interaction(kind,{id,pan=0,gain=1,time}={}){
    if(!Object.hasOwn(actionMinimumGap,kind))return null;
    const stamp=Number.isFinite(time)?time:now();
    if(!Number.isFinite(stamp))return null;
    const ref=typeof id==='string'||typeof id==='number'?String(id).slice(0,96):null;
    const last=actions.get(kind);
    if(last&&stamp>=last.stamp&&(stamp-last.stamp<actionMinimumGap[kind]||
        (ref&&ref===last.id&&stamp-last.stamp<2)))return null;
    if(Number.isFinite(gain)&&gain<=0)return null;
    actions.set(kind,{stamp,id:ref});
    return play(kind,{pan:bound(num(pan),-1,1),gain:bound(num(gain,1),0,1.4),variation:(++turn)%2});
  }
  return {step,turbo,interaction,reset(){
    walked=0;side=turn=0;charged=priorThrottle=turboCooldown=0;sinceBoost=1;actions.clear();
  }};
}

/** Court audio follows the result, not the shot attempt/animation. */
export function pickupMadeShot(before,after,courtId='court'){
  if(!Number.isInteger(before?.home)||!Number.isInteger(before?.away)||
     !Number.isInteger(after?.home)||!Number.isInteger(after?.away))return null;
  const addedHome=after.home-before.home, addedAway=after.away-before.away;
  const team=addedHome>0&&addedAway===0?'home':addedAway>0&&addedHome===0?'away':null;
  const points=team==='home'?addedHome:addedAway;
  if(!team||points<1||points>3)return null;
  return {team,points,pan:team==='home'?.22:-.22,id:`${courtId}:${after.home}:${after.away}`};
}

const tau=Math.PI*2;
function noiseSequence(seed){
  let state=seed>>>0;
  return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return (state/4294967296)*2-1;};
}
const kick=(t,at,release)=>t<at?0:Math.exp(-(t-at)/release);
const tone=(t,hz)=>Math.sin(t*tau*hz);
const smoothPulse=(t,attack,decay)=>Math.min(1,t/attack)*Math.exp(-t/decay);
/** Original deterministic synthesis. Individual cues are pre-rendered once
 * per variation at 24 kHz, not generated from scratch in every physics tick. */
export function renderWorldFoley(kind,{rate=FOLEY_SAMPLE_RATE,variation=0}={}){
  if(!isWorldFoley(kind))return null;
  const sampleRate=bound(Math.round(num(rate,FOLEY_SAMPLE_RATE)),8000,48000);
  const seconds=durations[kind];
  const index=FOLEY_KINDS.indexOf(kind);
  const flip=num(variation)%2===0?1:.91;
  const next=noiseSequence((index+11)*17231+(flip===1?7:31));
  const samples=new Float32Array(Math.ceil(seconds*sampleRate));
  let slow=0,mid=0,control=0;
  const slowK=Math.min(.88,1050/sampleRate);
  const midK=Math.min(.92,5700/sampleRate);
  const controlK=Math.min(.9,390/sampleRate);
  for(let i=0;i<samples.length;i++){
    const t=i/sampleRate;
    const white=next();
    slow+=slowK*(white-slow);
    mid+=midK*(white-mid);
    control+=controlK*(white-control);
    const bright=white-mid, grit=mid-slow, low=slow-control;
    let v=0;
    if(kind==='foot-grass'){
      const rustle=.48*kick(t,.009,.042)+.36*kick(t,.041,.052)+.18*kick(t,.066,.050);
      v=rustle*(.67*grit+.42*bright)+.27*low*kick(t,.006,.105)+.14*tone(t,87*flip)*kick(t,0,.046);
    }else if(kind==='foot-hardwood'){
      const body=kick(t,0,.077);
      v=.44*tone(t,132*flip)*body+.17*tone(t,231*flip)*kick(t,.010,.059)+.62*grit*kick(t,0,.026)+.21*bright*kick(t,.029,.022);
    }else if(kind==='foot-tile'){
      v=.78*bright*(kick(t,.002,.018)+.32*kick(t,.034,.035))+
        .31*tone(t,635*flip)*kick(t,0,.019)+.14*tone(t,851*flip)*kick(t,.035,.028)+.30*low*kick(t,.005,.055);
    }else if(kind==='foot-asphalt'){
      v=.61*grit*kick(t,0,.057)+.55*low*kick(t,.005,.081)+.17*tone(t,103*flip)*kick(t,0,.042)+.22*bright*kick(t,.051,.024);
    }else if(kind==='turbo-blowoff'){
      const pressure=smoothPulse(t,.026,.117);
      const tail=smoothPulse(t,.038,.165);
      const pitch=(1380*t-1220*t*t)*flip;
      v=pressure*(.55*bright+.44*grit)+tail*.18*Math.sin(tau*pitch)+.12*low*kick(t,.025,.15);
    }else if(kind==='fridge-open'){
      const seal=kick(t,.028,.037);
      const pressure=smoothPulse(t,.030,.104);
      v=.59*low*pressure+.43*grit*pressure+.35*bright*seal+.21*tone(t,153*flip)*kick(t,.016,.046);
    }else if(kind==='stove-sizzle'){
      const gas=smoothPulse(t,.064,.32);
      const pop=Math.abs(white)>.973 ? white*.32 : 0;
      v=gas*(.49*bright+.38*grit+pop)+.25*low*smoothPulse(t,.038,.26);
    }else{
      const brush=smoothPulse(t,.030,.071);
      const tail=kick(t,.067,.061);
      v=brush*(.75*grit+.42*bright)+tail*(.44*bright+.22*low)+.10*tone(t,227*flip)*kick(t,.10,.033);
    }
    const edges=Math.min(1,t/.004,Math.max(0,(samples.length-1-i)/Math.ceil(sampleRate*.025)));
    samples[i]=bound(v*edges,-.95,.95);
  }
  return {samples,sampleRate};
}
