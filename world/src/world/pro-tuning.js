/** TGG Motors' simulated crank dyno and reversible, per-owned-car fitment. */
import { isVehicleType, vehicleConfig } from './game/vehicle-config.js';

const freeze = Object.freeze;
export const PRO_GEARS=freeze({stock:1, close:1.12, highway:.9});
export const PRO_SPRINGS=freeze({stock:freeze({rate:1,drop:0,grip:1}),
  touring:freeze({rate:.86,drop:.018,grip:1.02}), track:freeze({rate:1.25,drop:.032,grip:1.05})});
export const PRO_FINISHES=freeze({
  stock:null, 'midnight-metallic':freeze({name:'Midnight Alloy · Metallic',color:'#365586',metalness:.72,roughness:.27,coat:.78}),
  'orchid-pearl':freeze({name:'Orchid Flip · Pearlescent',color:'#7366c4',metalness:.48,roughness:.24,coat:.85,pearl:.7}),
  'graphite-matte':freeze({name:'Graphite Ash · Matte',color:'#42454c',metalness:.12,roughness:.74,coat:.06}),
  'signal-neon':freeze({name:'Signal Jade · Neon',color:'#167b61',metalness:.44,roughness:.28,coat:.65,neon:'#4affb5'}),
});
export const PRO_NITROUS=freeze({
  off:null, mint:freeze({name:'Mint Shot',color:'#51ffe4',seconds:2.4,gain:.15}),
  violet:freeze({name:'Violet Shot',color:'#b481ff',seconds:3.0,gain:.23}),
  amber:freeze({name:'Amber Shot',color:'#ff9b4d',seconds:3.5,gain:.32}),
});
export const STOCK_PRO_TUNE=freeze({boostPsi:0, gears:'stock',spring:'stock',rideDrop:0,camber:0,nitrous:'off',finish:'stock',engineSwap:'stock'});
const ENGINES=freeze({
  'cargo-van':[332,5400,10,3.91], 'performance-sedan':[361,6650,16,3.73],
  'compact-sedan':[193,6300,12,4.10], 'family-sedan':[286,6000,12,3.73],
  'sports-coupe':[379,7200,18,3.92], 'muscle-car':[545,6550,14,3.55],
  'luxury-sedan':[424,6500,14,3.46], suv:[420,5800,12,3.73], pickup:[510,5600,12,3.91],
  motorcycle:[112,11000,8,3.13],
  'electric-sedan':[445,10000,0,8.60],
});
// Original in-game engine packages, not real-world fitment advice. Keep the
// stock engine's curve/gear behavior exact, including existing saved tunes.
const STOCK_ENGINE=freeze({id:'stock',label:'Factory engine',description:'Original power band and redline.'});
const SWAPS=freeze({
  'tgg-forged-i4':freeze({id:'tgg-forged-i4',label:'808 Forge I4',
    description:'Lighter turbo package with later spool and a higher redline.',
    engine:freeze([276,7900,21,4.20]), torquePeak:.72, torqueWidth:.21, spool:.73}),
  'tgg-track-i6':freeze({id:'tgg-track-i6',label:'Meridian Track I6',
    description:'Broad midrange, high redline and a balanced final drive.',
    engine:freeze([455,7600,18,3.90]), torquePeak:.64, torqueWidth:.25, spool:.64}),
  'tgg-torque-v8':freeze({id:'tgg-torque-v8',label:'Carolina Torque V8',
    description:'Earlier torque for strong launches, with a lower redline.',
    engine:freeze([590,6050,10,3.54]), torquePeak:.49, torqueWidth:.26, spool:.56}),
});
const COMPATIBLE=freeze({
  'compact-sedan':freeze(['tgg-forged-i4']),
  'family-sedan':freeze(['tgg-forged-i4','tgg-track-i6']),
  'performance-sedan':freeze(['tgg-track-i6','tgg-torque-v8']),
  'luxury-sedan':freeze(['tgg-track-i6','tgg-torque-v8']),
  'sports-coupe':freeze(['tgg-forged-i4','tgg-track-i6']),
  'muscle-car':freeze(['tgg-track-i6','tgg-torque-v8']),
  'cargo-van':freeze(['tgg-torque-v8']),
  suv:freeze(['tgg-track-i6','tgg-torque-v8']),
  pickup:freeze(['tgg-torque-v8']),
});
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const own=(object,key)=>typeof key==='string'&&Object.hasOwn(object,key);
function engineSwapFor(id,fitment) {
  const choice=fitment?.engineSwap;
  return own(COMPATIBLE,id) && own(SWAPS,choice) && COMPATIBLE[id].includes(choice) ? SWAPS[choice] : null;
}
export function engineSwapOptions(id) {
  if(!own(ENGINES,id))return [];
  return [STOCK_ENGINE,...(own(COMPATIBLE,id)?COMPATIBLE[id]:[]).map(key=>{
    const {id,label,description}=SWAPS[key];
    return {id,label,description};
  })];
}
export const proEngine=(id,fitment)=>own(ENGINES,id)?engineSwapFor(id,fitment)?.engine || ENGINES[id]:null;
export const maxTurboPSI=(id,fitment)=>proEngine(id,fitment)?.[2] || 0;
export function normalizeProTune(id,value) {
  const engine=proEngine(id,value);
  if(!engine || !value || typeof value!=='object') return STOCK_PRO_TUNE;
  const allowed=(map,key,fallback)=>own(map,key)?key:fallback;
  const number=(field,max)=>clamp(Number.isFinite(value[field])?Math.round(value[field]*2)/2:0,0,max);
  return {
    boostPsi:number('boostPsi',engine[2]), gears:engine[2]?allowed(PRO_GEARS,value.gears,'stock'):'stock',
    spring:allowed(PRO_SPRINGS,value.spring,'stock'), rideDrop:number('rideDrop',35), camber:number('camber',3),
    nitrous:engine[2]?allowed(PRO_NITROUS,value.nitrous,'off'):'off',
    finish:allowed(PRO_FINISHES,value.finish,'stock'),
    engineSwap:engineSwapFor(id,value)?.id || 'stock',
  };
}
export const stockProTune = value => Object.keys(STOCK_PRO_TUNE).every(key=>
  (key==='engineSwap' ? value?.engineSwap ?? 'stock' : value?.[key])===STOCK_PRO_TUNE[key]);
const bell = (f,peak,width)=>Math.exp(-((f-peak)*(f-peak))/(2*width*width));

/** Full-throttle modeled torque curve, capped by each engine's pressure limit. */
export function proDynoPoint(id, fitment, rpm, nitrousOn=false) {
  const engine=proEngine(id,fitment);
  if(!engine)return null;
  const [peak,redline,maxPsi]=engine;
  const tune=normalizeProTune(id,fitment);
  const swap=engineSwapFor(id,tune);
  const at=clamp(Number.isFinite(rpm)?rpm:900,0,redline);
  const f=at/redline;
  const pressure=tune.boostPsi*smoothstep(.25,swap?.spool ?? .68,f)*(1-.13*smoothstep(.86,1,f));
  const shape=maxPsi ? (.48+.52*bell(f,swap?.torquePeak ?? (id==='muscle-car'?.55:.65),swap?.torqueWidth ?? .225))*(1-.16*smoothstep(.85,1,f))
    : 1-.61*smoothstep(.38,1,f);
  const nitrous=nitrousOn?PRO_NITROUS[tune.nitrous]?.gain || 0:0;
  const nm=peak*shape*(1+pressure*.027+nitrous);
  return {rpm:at,psi:pressure,nm,hp:nm*at/9549*1.34102};
}
function smoothstep(a,b,x){const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);}
export function proDynoSweep(id,fitment,{nitrous=false}={}) {
  const engine=proEngine(id,fitment);
  if(!engine)return null;
  const redline=engine[1];
  const points=Array.from({length:23},(_,i)=>proDynoPoint(id,fitment,800+i*(redline-800)/22,nitrous));
  return {points,redline,peakHp:Math.round(Math.max(...points.map(p=>p.hp))),
    peakNm:Math.round(Math.max(...points.map(p=>p.nm))),peakPsi:Math.max(...points.map(p=>p.psi))};
}

/** Crank RPM from wheel speed, final drive and the closest usable auto gear. */
export function gearboxTelemetry(id,fitment,speed,roadCap=vehicleConfig(id).tuning.maxSpeed) {
  const engine=proEngine(id,fitment);
  if(!engine)return null;
  const tune=normalizeProTune(id,fitment),[,redline,maxPsi,finalDrive]=engine;
  const gears=maxPsi?[3.32,2.14,1.52,1.16,.91,.72]:[1];
  const wheelRpm=Math.min(Math.abs(speed),roadCap*1.5)/(2*Math.PI*vehicleConfig(id).dimensions.wheelRadius)*60;
  const gear=gears.findIndex(r=>wheelRpm*r*finalDrive*PRO_GEARS[tune.gears]<=redline*.94);
  const index=gear<0?gears.length-1:gear;
  const rpm=clamp(wheelRpm*gears[index]*finalDrive*PRO_GEARS[tune.gears],900,redline);
  return {...proDynoPoint(id,tune,rpm), gear:index+1};
}

/** The live drivetrain reads the same power math as the dyno, but preserves
 * the host's bounded arcade speed, traction, and damaged vehicle policy. */
export function applyProDrive(spec,id,fitment,speed,nitrousOn=false) {
  if(!fitment || !proEngine(id))return spec;
  const tune=normalizeProTune(id,fitment);
  if(stockProTune(tune))return spec;
  const current=gearboxTelemetry(id,tune,speed,spec.maxSpeed);
  const stock=proDynoPoint(id,STOCK_PRO_TUNE,current.rpm).nm;
  const tuned=proDynoPoint(id,tune,current.rpm,nitrousOn).nm;
  const gearRatio=PRO_GEARS[tune.gears], spring=PRO_SPRINGS[tune.spring];
  const cornerGain=1 + tune.camber*.015 - Math.max(0,tune.camber-1.5)*.018;
  const launchPenalty=1-tune.camber*.0125;
  return {
    ...spec,
    acceleration:spec.acceleration*clamp(tuned/stock*gearRatio*launchPenalty,.82,1.67),
    maxSpeed:spec.maxSpeed*clamp(1/gearRatio,.90,1.10),
    grip:spec.grip*clamp(cornerGain*spring.grip,.94,1.12),
    steerSpeed:spec.steerSpeed*clamp(Math.sqrt(spring.rate),.92,1.10),
  };
}

/** Burst time refills only after releasing the trigger and waiting eight s.
 * A stationary press purges; moving with the throttle open feeds the engine. */
export function stepProNitrous(value,tier,{dt=0,held=false,throttle=0,speed=0,brake=false}={}) {
  const shot=PRO_NITROUS[tier];
  if(!shot)return null;
  const step=clamp(dt,0,.1);
  const state=value?.tier===tier?value:{tier,tank:shot.seconds,quiet:8,held:false};
  const eligible=held&&!brake;
  const boosting=eligible&&throttle>.15&&speed>=0&&state.tank>0;
  const purge=eligible&&!state.held&&throttle<=.15&&Math.abs(speed)<1&&state.tank>.14;
  const quiet=held?0:state.quiet+step;
  const tank=clamp(state.tank-(boosting?step:purge?.14:0)+(quiet>8?step*.25:0),0,shot.seconds);
  return {tier,tank,quiet,held,boosting,purge,puff:purge?.28:Math.max(0,(state.puff||0)-step)};
}

export function applyProFitment(save,id,request,{at=Date.now()}={}) {
  const cars=save?.world?.garage?.vehicles;
  if(!Array.isArray(cars)||!cars.some(vehicle=>vehicle.id===id)||!isVehicleType(id)||!proEngine(id))
    return {ok:false,reason:'Only an owned showroom car can use the dyno.',save};
  if(request && Object.hasOwn(request,'engineSwap') && request.engineSwap!=='stock' && !engineSwapFor(id,request))
    return {ok:false,reason:'That engine package does not fit this vehicle.',save};
  const tune=normalizeProTune(id,request);
  return {ok:true,tune,save:{ ...save,modified:at, world:{ ...save.world,garage:{ ...save.world.garage, vehicles:
    cars.map(vehicle=>{
      if(vehicle.id!==id)return vehicle;
      const {proTune,...rest}=vehicle;
      return stockProTune(tune)?rest:{...rest,proTune:tune};
    }) } } }};
}
