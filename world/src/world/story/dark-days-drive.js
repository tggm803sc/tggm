import { RICHBURG_NORTH_SERVICE_LANE } from '../game/corridor-service-layout.js';

export const DARK_DAYS_DRIVE_SCENE = 'scene-corridor';
export const DARK_DAYS_UNDERTOW_SPAN = Object.freeze({x:-36,fromZ:304,toZ:331});
const SERVICE=RICHBURG_NORTH_SERVICE_LANE;
const under=DARK_DAYS_UNDERTOW_SPAN;
const gate=(x,z,halfWidth,label)=>Object.freeze({x,z,halfWidth,label});
const first=gate(6.6,152,5.7,'Hold I‑77 North past the Exit 78 merge');
const main=(z,label)=>gate(6.6,z,5.7,label);
const service=(point,label)=>gate(point.x,point.z,2.8,label);
const route=(label,seconds,gates)=>Object.freeze({label,seconds,sceneId:DARK_DAYS_DRIVE_SCENE,gates:Object.freeze(gates)});

export const DARK_DAYS_DRIVE_ROUTES=Object.freeze({
  'i77-north':route('I‑77 North',105,[
    first,main(239,'Keep north on the mainline past the service-road turn'),
    main(380,'Stay on the divided northbound carriageway'),
    main(518,'Continue through Rock Hill on I‑77 North'),
    main(700,'Cross the northbound state-line marker'),
  ]),
  undertow:route('The Undertow',100,[
    first,service(SERVICE[0],'Bear left onto the marked service road at the next split'),
    service(SERVICE[1],'Follow the curved service lane west; do not cut across the shoulder'),
    gate(under.x,under.fromZ,2.25,'Enter The Undertow · fictional service tunnel'),
    gate(under.x,317,2.25,'Hold the steady centre line under the amber lamps'),
    gate(under.x,under.toZ,2.25,'Clear the north portal'),
    service(SERVICE[6],'Follow the slip road back toward I‑77 North'),
    gate(SERVICE[7].x,448,3.1,'Merge back onto northbound pavement to finish'),
  ]),
});

const MAX_FRAME_SECONDS=.25;
const MAX_SAMPLE_GAP=24;
const PASS_WINDOW=20;
const stat=(value)=>typeof value==='number'&&Number.isFinite(value)&&value>=0;
export const isDarkDaysDriveNight=hour=>typeof hour==='number'&&Number.isFinite(hour)&&
  ((hour>=18.5&&hour<24)||(hour>=0&&hour<6));

/** Create stage data only; the caller owns save-state, money, and mission credit. */
export function beginDarkDaysDrive(routeId) {
  if(!Object.hasOwn(DARK_DAYS_DRIVE_ROUTES,routeId))return null;
  return {routeId,status:'approach',next:0,elapsed:0,previous:null,baseline:null,reason:null};
}

export function darkDaysDriveCue(run) {
  const spec=Object.hasOwn(DARK_DAYS_DRIVE_ROUTES,run?.routeId)?DARK_DAYS_DRIVE_ROUTES[run.routeId]:null;
  const point=spec?.gates[run?.next];
  if(!point||!['approach','running'].includes(run.status))return null;
  return {sceneId:spec.sceneId,x:point.x,z:point.z,label:point.label,
    route:spec.label,checkpoint:run.next+1,total:spec.gates.length,remaining:Math.max(0,spec.seconds-run.elapsed)};
}

function crossing(from,to,gate) {
  if(!from||from.z>=gate.z||to.z<gate.z||to.z<=from.z)return false;
  const x=from.x+(to.x-from.x)*((gate.z-from.z)/(to.z-from.z));
  return Math.abs(x-gate.x)<=gate.halfWidth;
}
const fail=(run,reason)=>({...run,status:'failed',reason});
const clean=({condition,hits,fines})=>stat(condition)&&condition<=100&&
  Number.isSafeInteger(hits)&&hits>=0&&Number.isSafeInteger(fines)&&fines>=0;

/**
 * Normal-runtime samples only: northward line crossing advances one gate.
 * Teleports, reverse travel, position-only shortcuts and missing contact
 * counters cannot prove delivery. Counters are session values pinned at start.
 */
export function stepDarkDaysDrive(run,frame={}) {
  const spec=Object.hasOwn(DARK_DAYS_DRIVE_ROUTES,run?.routeId)?DARK_DAYS_DRIVE_ROUTES[run.routeId]:null;
  if(!spec||!['approach','running'].includes(run.status))return run;
  if(frame.sceneId!==spec.sceneId)
    return run.status==='running'?fail(run,'left-route'):run;
  const dt=Number.isFinite(frame.dt)&&frame.dt>0?Math.min(MAX_FRAME_SECONDS,frame.dt):0;
  let staged=run;
  if(run.status==='running'){
    if(!isDarkDaysDriveNight(frame.hour))return fail(run,'daylight');
    if(!clean(frame))return fail(run,'missing-driving-evidence');
    const base=run.baseline;
    if(base.vehicleId!==null&&frame.vehicleId!==base.vehicleId)return fail(run,'changed-vehicle');
    if(frame.hits!==base.hits||frame.fines!==base.fines||frame.condition+1e-4<base.condition)
      return fail(run,'not-clean');
    staged={...run,elapsed:run.elapsed+dt};
    if(staged.elapsed>=spec.seconds)return fail(staged,'timeout');
  }
  if(frame.mode!=='vehicle'||![frame.position?.x,frame.position?.z].every(Number.isFinite)){
    if(staged.previous)return {...staged,previous:null};
    return staged;
  }
  const {x,z}=frame.position;
  const point={x,z};
  const {previous}=staged;
  if(previous&&Math.hypot(x-previous.x,z-previous.z)>MAX_SAMPLE_GAP)
    return staged.status==='running'?fail(staged,'position-gap'):{...staged,previous:point};
  const gate=spec.gates[staged.next];
  if(!gate)return staged;
  if(!crossing(previous,point,gate)){
    if(previous&&z>gate.z+PASS_WINDOW&&z>previous.z&&previous.z<=gate.z+PASS_WINDOW)
      return fail(staged,'missed-checkpoint');
    return {...staged,previous:point};
  }
  if(!isDarkDaysDriveNight(frame.hour))return fail(staged,'daylight');
  if(!clean(frame)||frame.condition<=0)return fail(staged,'missing-driving-evidence');
  const next=staged.next+1;
  return {...staged,next,previous:point,
    baseline:staged.baseline??{condition:frame.condition,hits:frame.hits,fines:frame.fines,vehicleId:frame.vehicleId??null},
    status:next===spec.gates.length?'complete':'running'};
}
