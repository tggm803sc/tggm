/** TGG Motors Yard — Design Bible §7.
 * Existing garage owns the car, fuel, paint, ECU and condition. This service
 * stores optional workshop configurations next to it, not inside that record.
 * There are no real-money purchases and no temporary access to unowned cars. */
import {activeVehicleId, applyRepair, GARAGE_MAX, repairQuote} from './garage.js';
import {createVehicleState, stepVehicle, vehicleSpec} from './driving.js';

export const MOTORS_YARD_NAME='TGG Motors Yard';
export const MOTORS_YARD_MAP=Object.freeze({ id:'tgg-motors-yard',label:MOTORS_YARD_NAME,kind:'garage' });
const stock='stock';
const option=(id,label,price,description,multipliers)=>Object.freeze({id,label,price,description,multipliers:Object.freeze(multipliers)});
export const MOTORS_YARD_TUNES=Object.freeze([
  option(stock,'Factory stock',0,'Return to the original handling and gearing.',{}),
  option('launch','Launch calibration',140,'Quicker launch and longer gearing; reduced cornering grip.',{acceleration:1.13,maxSpeed:1.07,grip:.94}),
  option('circuit','Cornering calibration',110,'Quicker steering and extra grip; reduced top speed.',{steerSpeed:1.15,grip:1.13,maxSpeed:.94}),
  option('street-brake','Brake calibration',95,'Shorter braking distance with gentler launch torque.',{brakeForce:1.18,acceleration:.96}),
]);
const tuneFor=id=>MOTORS_YARD_TUNES.find(row=>row.id===id);
const emptyGarage=Object.freeze([]);
const garageRows=save=>Array.isArray(save?.world?.garage?.vehicles)?save.world.garage.vehicles:emptyGarage;
const validVehicleId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9-]{0,63}$/.test(id);
const ownedVehicle=(save,vehicleId)=>validVehicleId(vehicleId)?garageRows(save).find(row=>row?.id===vehicleId):null;
const bounded=(n,min,max)=>Math.max(min,Math.min(max,n));
const validCondition=vehicle=>Number.isFinite(vehicle?.condition)&&vehicle.condition>=0&&vehicle.condition<=GARAGE_MAX;
const reportFields=['launchSeconds','stopMetres','turnDegrees','topMph'];
const safeReport=report=>{
  if(!report||typeof report!=='object')return null;
  return Object.fromEntries(reportFields.map(k=>[k,
    Number.isFinite(report[k])&&report[k]>=0&&report[k]<=500?report[k]:null,
  ]));
};
function readBuild(save,vehicleId){
  const records=save?.world?.motorsYard?.builds;
  const raw=records&&Object.hasOwn(records,vehicleId)?records[vehicleId]:null;
  const purchased=MOTORS_YARD_TUNES.filter(tune=>tune.id!==stock&&Array.isArray(raw?.purchased)&&raw.purchased.includes(tune.id)).map(tune=>tune.id);
  const selected=purchased.includes(raw?.selected)?raw.selected:stock;
  const dyno=raw?.lastDyno;
  const lastDyno=dyno&&tuneFor(dyno.tuneId)&&Number.isFinite(dyno.at)&&dyno.at>=0&&safeReport(dyno.factory)&&safeReport(dyno.configured)
    ? {tuneId:dyno.tuneId,at:dyno.at,condition:bounded(Number.isFinite(dyno.condition)?dyno.condition:0,0,GARAGE_MAX),
      factory:safeReport(dyno.factory),configured:safeReport(dyno.configured)}
    : null;
  return {selected,purchased,lastDyno};
}

/** Get the exact live spec for an owned tune only. Preserve the existing
 * object's identity for stock so authored routes can still use it untouched. */
const performanceSpecs=new WeakMap();
export function motorsYardDrivingSpec(save,vehicleId,baseSpec=vehicleSpec(vehicleId)){
  const builds=save?.world?.motorsYard?.builds;
  if(!baseSpec||typeof baseSpec!=='object'||!builds||!validVehicleId(vehicleId)||!Object.hasOwn(builds,vehicleId))return baseSpec;
  const build=builds[vehicleId];
  const tune=tuneFor(build?.selected);
  if(!tune||tune.id===stock||!Array.isArray(build?.purchased)||!build.purchased.includes(tune.id)||
     !ownedVehicle(save,vehicleId))return baseSpec;
  // The runtime calls this every active driving tick. Cache the few immutable
  // tune profiles per frozen vehicle spec; new saves do not allocate each frame.
  let specs=performanceSpecs.get(baseSpec);
  if(!specs){specs=new Map();performanceSpecs.set(baseSpec,specs);}
  if(specs.has(tune.id))return specs.get(tune.id);
  const tuned={...baseSpec};
  for(const [key,factor] of Object.entries(tune.multipliers)){
    if(Number.isFinite(baseSpec[key]))tuned[key]=baseSpec[key]*factor;
  }
  const result=Object.freeze(tuned);
  specs.set(tune.id,result);
  return result;
}

const METRES_PER_SECOND_TO_MPH=2.23693629, TARGET_SPEED=30/METRES_PER_SECOND_TO_MPH;
const TICK=1/120, SIM_SECONDS=24;
const rounded1=n=>Math.round(n*10)/10;
function dynoSpec(spec, condition){
  if(condition<30)return {...spec,maxSpeed:18,acceleration:8.5};
  return spec;
}
/** The test stand steps the same kinematic drivetrain as the browser game.
 * It never estimates horsepower, invents traffic, or advances gameplay/fuel. */
export function measureMotorsYardDyno(spec,{condition=GARAGE_MAX}={}){
  if(!(condition>0)||!Number.isFinite(spec?.maxSpeed)||spec.maxSpeed<=0||
     !Number.isFinite(spec.acceleration)||spec.acceleration<=0)return null;
  const model=dynoSpec(spec,condition);
  let state=createVehicleState(), launchSeconds=null, max=0;
  for(let i=0;i<SIM_SECONDS/TICK;i++){
    const before=state.speed;
    state=stepVehicle(state,{throttle:1},TICK,model);
    if(launchSeconds===null&&before<TARGET_SPEED&&state.speed>=TARGET_SPEED){
      launchSeconds=rounded1((i+bounded((TARGET_SPEED-before)/(state.speed-before),0,1))*TICK);
    }
    max=Math.max(max,state.speed);
    if(state.speed>=model.maxSpeed)break;
  }
  let stopMetres=null;
  if(max>=TARGET_SPEED){
    state=createVehicleState({speed:TARGET_SPEED});
    for(let i=0;i<8/TICK;i++){
      state=stepVehicle(state,{brake:1},TICK,model);
      if(state.speed===0){stopMetres=rounded1(state.distance);break;}
    }
  }
  state=createVehicleState({speed:Math.min(20/METRES_PER_SECOND_TO_MPH,max)});
  for(let i=0;i<.55/TICK;i++)state=stepVehicle(state,{steer:.6,throttle:.14},TICK,model);
  return {launchSeconds,stopMetres,turnDegrees:rounded1(Math.abs(state.heading)*180/Math.PI),topMph:Math.round(max*METRES_PER_SECOND_TO_MPH)};
}
const validJournalKinds=new Set(['tune','repair','dyno']);
function readJournal(save){
  const journal=save?.world?.motorsYard?.journal;
  if(!Array.isArray(journal))return [];
  return journal.slice(-24).filter(event=>validVehicleId(event?.vehicleId)&&validJournalKinds.has(event.kind)&&
    Number.isFinite(event.at)&&event.at>=0&&Number.isInteger(event.cost)&&event.cost>=0&&event.cost<=600).map(event=>({
      kind:event.kind,vehicleId:event.vehicleId,at:event.at,cost:event.cost,tuneId:tuneFor(event.tuneId)?.id??stock,
    }));
}
export function motorsYardView(save,vehicleId=activeVehicleId(save)){
  const vehicles=garageRows(save).filter(row=>validVehicleId(row?.id)).slice(0,24).map(row=>({
    id:row.id,name:typeof row.name==='string'&&row.name.trim()?row.name.slice(0,80):row.id,
    condition:validCondition(row)?row.condition:null,plate:typeof row.plate==='string'?row.plate.slice(0,32):'',
  }));
  const vehicle=ownedVehicle(save,vehicleId);
  const cash=Number.isFinite(save?.profile?.cash)?Math.max(0,save.profile.cash):0;
  const build=vehicle?readBuild(save,vehicleId):null;
  const quote=vehicle&&validCondition(vehicle)?repairQuote(vehicle):null;
  return {
    name:MOTORS_YARD_NAME,cash,vehicles,vehicleId:vehicle?.id??null,build,
    tunes:MOTORS_YARD_TUNES.map(tune=>({
      id:tune.id,label:tune.label,description:tune.description,
      cost:tune.id===stock||build?.purchased.includes(tune.id)?0:tune.price,
      installed:build?.selected===tune.id,
    })),
    repair:quote,dynoAvailable:!!vehicle&&validCondition(vehicle)&&vehicle.condition>0,
    history:readJournal(save).filter(row=>row.vehicleId===vehicleId).reverse(),
  };
}
function preserveYard(save,vehicleId,build,event,at){
  const builds=Object.fromEntries(garageRows(save).filter(row=>validVehicleId(row?.id)).slice(0,24)
    .map(row=>[row.id,row.id===vehicleId?build:readBuild(save,row.id)]));
  return {...save,world:{...save.world,motorsYard:{version:1,builds,
    journal:[...readJournal(save),{...event,vehicleId,at}].slice(-24),
  }},modified:at};
}
const failed=reason=>({ok:false,reason});
const dollars=n=>`$${n.toLocaleString('en-US')}`;
export function applyMotorsYardAction(save,{kind,vehicleId,tuneId,expectedCost}={},at=Date.now()){
  const vehicle=ownedVehicle(save,vehicleId);
  if(!vehicle||!save?.profile||!save?.world)return failed('Bring a vehicle you own to the Yard.');
  if(!Number.isFinite(at)||at<0)return failed('Workshop transaction time is unavailable.');
  const build=readBuild(save,vehicleId);
  const wallet=save.profile.cash;
  const name=typeof vehicle.name==='string'&&vehicle.name.trim()?vehicle.name:vehicleId;
  if(kind==='repair'){
    if(!validCondition(vehicle))return failed('Condition data is unavailable.');
    const cost=repairQuote(vehicle);
    if(!cost)return failed('This vehicle is already at full condition.');
    if(expectedCost!==undefined&&expectedCost!==cost)return failed('Repair quote changed. Review the new total.');
    if(!Number.isFinite(wallet)||wallet<cost)return failed(`Repair costs ${dollars(cost)}.`);
    const result=applyRepair(save,vehicleId,at);
    if(!result)return failed('The repair could not be accepted.');
    const next=preserveYard(result.save,vehicleId,{...build,lastDyno:null},{kind,cost,tuneId:build.selected},at);
    return {ok:true,save:next,cost,line:result.line,view:motorsYardView(next,vehicleId)};
  }
  if(kind==='tune'){
    const tune=tuneFor(tuneId);
    if(!tune)return failed('That calibration is not offered at the Yard.');
    if(build.selected===tune.id)return failed('That calibration is already active.');
    const cost=tune.id===stock||build.purchased.includes(tune.id)?0:tune.price;
    if(expectedCost!==undefined&&expectedCost!==cost)return failed('Calibration quote changed. Review the new total.');
    if(cost&&(!Number.isFinite(wallet)||wallet<cost))return failed(`${tune.label} costs ${dollars(cost)}.`);
    const purchased=cost?[...build.purchased,tune.id]:build.purchased;
    const charged=cost?{...save,profile:{...save.profile,cash:wallet-cost}}:save;
    const next=preserveYard(charged,vehicleId,{selected:tune.id,purchased,lastDyno:null},{kind,cost,tuneId},at);
    const line=`${name} · ${tune.label} active${cost?` · -${dollars(cost)}`:''}`;
    return {ok:true,save:next,cost,line,view:motorsYardView(next,vehicleId)};
  }
  if(kind==='dyno'){
    if(!validCondition(vehicle)||vehicle.condition===0)return failed('Repair this vehicle before running the dyno.');
    const base=vehicleSpec(vehicle.id), condition=vehicle.condition;
    const factory=measureMotorsYardDyno(base,{condition});
    const configured=measureMotorsYardDyno(motorsYardDrivingSpec(save,vehicleId,base),{condition});
    if(!factory||!configured)return failed('No valid drivetrain specification is available.');
    const report={tuneId:build.selected,at,condition,factory,configured};
    const next=preserveYard(save,vehicleId,{...build,lastDyno:report},{kind,cost:0,tuneId:build.selected},at);
    return {ok:true,save:next,cost:0,report,line:`${name} · Dyno recorded · ${configured.topMph} mph on the test stand`,view:motorsYardView(next,vehicleId)};
  }
  return failed('Unknown workshop action.');
}
