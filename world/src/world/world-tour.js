import { STADIUM_CUES, readStadiumShow, scoreStadiumShow, stadiumConfig } from './stadium-tour.js';
import { internationalStop, readInternationalTourChart, recordInternationalShow } from './international-tour.js';
import { mogulChart } from './mogul-empire.js';

/** Offline tour career state. Nothing here is shared with the co-op relay. */
const hub = (id, city, code, region, venue, color, skyline) =>
  Object.freeze({ id, city, code, region, venue, color, skyline: Object.freeze(skyline) });
export const TOUR_HUBS = Object.freeze([
  hub('atlanta','Atlanta','ATL','United States','Peachtree Sound Hall','#f0a35e',[3,6,4,9,4,6]),
  hub('miami','Miami','MIA','United States','Biscayne Night Stage','#fb82b4',[4,5,3,7,5,4]),
  hub('new-york','New York','JFK','United States','Five Borough Soundroom','#7fb9ff',[9,12,7,15,13,9]),
  hub('los-angeles','Los Angeles','LAX','United States','Sunset Playback Club','#ffc575',[2,6,8,5,4,2]),
  hub('london','London','LHR','United Kingdom','London O2 Arena','#e5bd86',[3,5,8,4,7,3]),
  hub('tokyo','Tokyo','HND','Japan','Shibuya After Hours','#d698ff',[5,10,15,12,10,7]),
  hub('paris','Paris','CDG','France','Canal Sessions','#8ce6cc',[4,5,5,9,5,4]),
  hub('jamaica','Jamaica · Kingston','KIN','Jamaica','Kingston Dub Yard','#b4ec81',[3,2,4,6,3,2]),
  hub('lagos','Lagos','LOS','Nigeria','Lagos Eko Festival','#ffb45e',[5,7,5,10,8,6]),
]);
const HUBS = new Map(TOUR_HUBS.map(h => [h.id,h]));
export const TOUR_FLIGHTS = Object.freeze([
  Object.freeze({ id:'commercial', label:'Commercial flight', minutes:[110,145,120,310,470,965,510,195,640] }),
  Object.freeze({ id:'charter', label:'Private charter', minutes:[85,120,95,285,445,940,485,170,610] }),
]);
export const TOUR_SOUNDCHECKS = Object.freeze([
  Object.freeze({ id:'afternoon', label:'2:00 PM local' }),
  Object.freeze({ id:'evening', label:'7:00 PM local' }),
]);
function localSoundchecks(hub) {
  const stop = internationalStop(hub);
  return stop ? TOUR_SOUNDCHECKS.map((slot, i) => ({ ...slot, label: stop.local[i] })) : TOUR_SOUNDCHECKS;
}

export const CLT_SCENE = 'scene-clt-tour';
export const HUB_SCENE = 'scene-tour-hub';
export const TOUR_TILES_DEFAULT = false;
const pos = (x,z,heading=Math.PI) => Object.freeze({x,z,y:0,heading});
export const TOUR_SPOTS = Object.freeze({
  cltCurb: pos(0,12), cltDoors: pos(0,7), checkIn:pos(-5,1.7), commercialGate:pos(-5,-7), charterGate:pos(5,-7),
  arrivals:pos(5,1.8), pickup:pos(6,11.5), hubCurb:pos(0,11.5), venue:pos(0,1), stage:pos(0,-8),
  hubGate:pos(8,3),
});
const radius = 2.35;
const stages = Object.freeze({
  reserved:        { label:'Reserved · get to CLT landside', phone:'ride-clt', button:'Take the landside shuttle to CLT' },
  'clt-curb':        { label:'CLT landside · Departures', scene:CLT_SCENE, at:'cltDoors', text:'enter the CLT terminal' },
  'clt-check-in':    { label:'CLT terminal · Check-in', scene:CLT_SCENE, at:'checkIn', text:'check in for your TGG flight' },
  'clt-gate':        { label:'CLT terminal · Boarding', scene:CLT_SCENE, text:'board the outbound flight' },
  'hub-curb':        { label:'Tour hub · Landside arrival', scene:HUB_SCENE, at:'venue', text:'check in at the tour venue' },
  'hub-venue':       { label:'Tour hub · Venue schedule', scene:HUB_SCENE, phone:'schedule' },
  'hub-scheduled':   { label:'Tour hub · Soundcheck scheduled', scene:HUB_SCENE, at:'stage', text:'run the scheduled soundcheck' },
  'hub-checked':     { label:'Tour hub · Soundcheck complete', scene:HUB_SCENE, at:'hubGate', text:'board the return flight to CLT' },
  'clt-arrivals':    { label:'CLT terminal · Arrivals', scene:CLT_SCENE, at:'arrivals', text:'claim your bags and request pickup' },
  'clt-pickup':      { label:'CLT landside · Pickup', scene:CLT_SCENE, at:'pickup', text:'take your landside pickup home' },
  complete:        { label:'Tour complete · Back home' },
});
const BASE_SCENES = new Set(['scene-family-home','scene-neighborhood','scene-corridor','scene-apartments','scene-district','scene-airport']);
function validPose(p) {
  return !!p && [p.x,p.y,p.z,p.heading].every(v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e5);
}
function sanitizeHome(p) {
  if (p?.version!==1 || !BASE_SCENES.has(p.sceneId) || p.mode!=='foot' || !validPose(p.player)) return null;
  const v = p.vehicle;
  if (v && (!validPose({...v,y:0}) || typeof v.id!=='string' || !/^[a-z0-9-]{1,64}$/.test(v.id))) return null;
  const {x,y,z,heading}=p.player;
  return {version:1,sceneId:p.sceneId,mode:'foot',player:{x,y,z,heading},vehicle:v?{ id:v.id,x:v.x,z:v.z,heading:v.heading }:null,seatId:null};
}

export function readWorldTour(save) {
  const v=save?.world?.tour;
  if (v?.version!==1 || !HUBS.has(v.hub) || !TOUR_FLIGHTS.some(f=>f.id===v.flight) || !Object.hasOwn(stages,v.stage)) return null;
  const home=sanitizeHome(v.home);
  if (!home) return null;
  const soundcheck = TOUR_SOUNDCHECKS.some(s=>s.id===v.soundcheck) ? v.soundcheck : null;
  if (['hub-scheduled','hub-checked','clt-arrivals','clt-pickup','complete'].includes(v.stage) && !soundcheck) return null;
  const completedCount=Number.isSafeInteger(v.completedCount)&&v.completedCount>=0?Math.min(v.completedCount,1e5):0;
  const stadium=readStadiumShow(v.stadium,{ allowReceipt:['hub-checked','clt-arrivals','clt-pickup','complete'].includes(v.stage) });
  return {version:1,hub:v.hub,flight:v.flight,stage:v.stage,home,soundcheck,completedCount,stadium};
}
const here = (sceneId,player) => ({version:1,sceneId,mode:'foot',player:{...player},vehicle:null,seatId:null});
const gateFor = tour => tour.flight==='commercial'?'commercialGate':'charterGate';
const nextStep = (tour,ctx) => {
  const stage = stages[tour.stage];
  const point = TOUR_SPOTS[stage.at || (tour.stage==='clt-gate' && gateFor(tour))];
  if (!point || ctx?.scene!==stage.scene || !ctx.player || ctx.mode!=='foot' || ctx.busy) return null;
  const dist=Math.hypot(ctx.player.x-point.x,ctx.player.z-point.z);
  return {point,close:Number.isFinite(dist)&&dist<=radius,text:stage.text};
};

const atStage = ctx => ctx?.scene===HUB_SCENE && ctx.mode==='foot' && !ctx.busy &&
  Math.hypot(ctx.player?.x-TOUR_SPOTS.stage.x,ctx.player?.z-TOUR_SPOTS.stage.z)<=radius;

export function worldTourView(save, ctx={}) {
  const tour=readWorldTour(save);
  const stage=tour&&stages[tour.stage];
  const destination=tour&&HUBS.get(tour.hub);
  const stop = internationalStop(tour?.hub);
  const soundchecks = localSoundchecks(tour?.hub);
  const chart = readInternationalTourChart(save);
  return {
    tour,destination, status:stage?.label||'Build a round-trip itinerary',
    flight:tour&&TOUR_FLIGHTS.find(f=>f.id===tour.flight),
    minutes:tour&&TOUR_FLIGHTS.find(f=>f.id===tour.flight).minutes[TOUR_HUBS.indexOf(destination)],
    soundcheck:tour&&soundchecks.find(s=>s.id===tour.soundcheck),
    soundchecks, chart,
    available:!ctx.busy && ctx.mode==='foot',
    ride:stage?.phone==='ride-clt'?stage.button:null,
    scheduling:stage?.phone==='schedule'&&ctx.scene===HUB_SCENE,
    resume: Boolean(stage?.scene&&ctx.scene!==stage.scene),
    step:tour&&nextStep(tour,ctx),
    stadium:tour ? {
      ...tour.stadium, venue:destination.venue, city:destination.city,
      hub:tour.hub, international:Boolean(stop), chartPoints:chart[tour.hub]?.points ?? 0,
      cues:stop ? STADIUM_CUES.map((cue, i) => ({ ...cue, text:stop.calls[i] })) : STADIUM_CUES,
      eligible:tour.stage==='hub-checked'&&ctx.scene===HUB_SCENE,
      available:tour.stage==='hub-checked'&&atStage(ctx),
    } : null,
  };
}

const checkpointFor = (tour) => {
  if (tour.stage==='clt-curb') return here(CLT_SCENE,TOUR_SPOTS.cltCurb);
  if (tour.stage==='clt-check-in') return here(CLT_SCENE,TOUR_SPOTS.cltDoors);
  if (tour.stage==='clt-gate') return here(CLT_SCENE,TOUR_SPOTS.checkIn);
  if (tour.stage==='hub-curb') return here(HUB_SCENE,TOUR_SPOTS.hubCurb);
  if (tour.stage==='hub-venue') return here(HUB_SCENE,TOUR_SPOTS.venue);
  if (tour.stage==='hub-scheduled') return here(HUB_SCENE,TOUR_SPOTS.venue);
  if (tour.stage==='hub-checked') return here(HUB_SCENE,TOUR_SPOTS.stage);
  if (tour.stage==='clt-arrivals') return here(CLT_SCENE,TOUR_SPOTS.arrivals);
  if (tour.stage==='clt-pickup') return here(CLT_SCENE,TOUR_SPOTS.arrivals);
  return null;
};

/** Narrow API: all fares and times are fictional; no wallet, mission or settings writes. */
export function applyWorldTour(save, action, payload={}, ctx={}) {
  const refuse = reason => ({ok:false,reason});
  if (!save?.profile || ctx.mode!=='foot' || ctx.busy) return refuse('Finish your active objective and get out on foot first.');
  const previous=readWorldTour(save);
  let tour=previous;
  let position;
  let line;
  let chartUpdate;
  if (action==='book') {
    if (tour && tour.stage!=='complete') return refuse('Finish your current tour before booking another.');
    if (!HUBS.has(payload.hub) || !TOUR_FLIGHTS.some(f=>f.id===payload.flight)) return refuse('Choose a listed hub and fare.');
    const home=sanitizeHome(ctx.position);
    if (!home) return refuse('Start your tour from a safe spot on foot in the regular world.');
    tour={version:1,hub:payload.hub,flight:payload.flight,stage:'reserved',
      home,soundcheck:null,completedCount:previous?.completedCount||0,
      stadium:readStadiumShow({config:previous?.stadium.config})};
    line='Round trip reserved · a fictional TGG itinerary, no career charge.';
  } else if (!tour || tour.stage==='complete') return refuse('Book a tour from your TGG Phone first.');
  else if (action==='ride-clt' && tour.stage==='reserved') {
    tour={...tour,stage:'clt-curb'};
    position=checkpointFor(tour);
    line='CLT landside · walk to the terminal doors.';
  } else if (action==='resume' && stages[tour.stage].scene && ctx.scene!==stages[tour.stage].scene) {
    position=checkpointFor(tour);
    line='Rejoined your active tour.';
  } else if (action==='schedule' && tour.stage==='hub-venue' && ctx.scene===HUB_SCENE) {
    if (!TOUR_SOUNDCHECKS.some(s=>s.id===payload.slot)) return refuse('Choose a venue soundcheck time.');
    tour={...tour,stage:'hub-scheduled',soundcheck:payload.slot};
    line=`Soundcheck booked · ${localSoundchecks(tour.hub).find(s=>s.id===tour.soundcheck).label} · walk to the stage mark.`;
  } else if (action==='stadium-configure' || action==='stadium-settle') {
    if (tour.stage!=='hub-checked' || !atStage(ctx)) return refuse('Finish soundcheck and stand at the venue stage to use Stage Director.');
    if (tour.stadium.receipt) return refuse('This venue’s show is already in your tour receipt.');
    if (action==='stadium-configure') {
      const config=stadiumConfig(payload);
      if (!config) return refuse('Pick one of the listed lighting and effects presets.');
      tour={...tour,stadium:{config,receipt:null}};
      line='Stage lighting and effects saved for this show.';
    } else {
      const receipt=scoreStadiumShow(payload.responses,payload.assisted);
      if (!receipt) return refuse('Finish or skip all five cues before settling the show.');
      tour={...tour,stadium:{config:tour.stadium.config,receipt}};
      const stop = internationalStop(tour.hub);
      const chart = stop && recordInternationalShow(save, tour.hub, receipt.hits, mogulChart(save).latest?.id);
      if (chart?.gained) chartUpdate = chart.ledger;
      line=`Show recorded · ${receipt.hype}% crowd hype${chart?.gained ? ` · +${chart.gained} international chart points` : ''} · return to CLT when you’re ready.`;
    }
  } else if (action==='interact' && nextStep(tour,ctx)?.close) {
    switch (tour.stage) {
      case 'clt-curb': tour={...tour,stage:'clt-check-in'}; line='Welcome to CLT · find check-in.'; break;
      case 'clt-check-in': tour={...tour,stage:'clt-gate'}; line=`Checked in · ${tour.flight==='charter'?'charter gate C2':'commercial gate A1'}.`; break;
      case 'clt-gate': tour={...tour,stage:'hub-curb'}; position=checkpointFor(tour); line=`Arrived in ${HUBS.get(tour.hub).city} · follow the venue sign.`; break;
      case 'hub-curb': tour={...tour,stage:'hub-venue'}; line='Venue checked in · use Tours on your TGG Phone to pick a soundcheck slot.'; break;
      case 'hub-scheduled': tour={...tour,stage:'hub-checked'}; line='Soundcheck complete · run an optional Stadium show in Phone → Tours, or head to the return gate.'; break;
      case 'hub-checked': tour={...tour,stage:'clt-arrivals'}; position=checkpointFor(tour); line='Landed at CLT · collect your bags at Arrivals.'; break;
      case 'clt-arrivals': tour={...tour,stage:'clt-pickup'}; line='Bags collected · walk to the rideshare pickup lane.'; break;
      case 'clt-pickup':
        tour={...tour,stage:'complete',completedCount:Math.min(tour.completedCount+1,1e5)};
        position=tour.home; line='Tour complete · your landside ride brought you home.'; break;
      default: return refuse('That tour interaction is not ready.');
    }
  } else return refuse('That action is not available at this stop.');
  return {ok:true,save:{...save,world:{...save.world,tour,...(chartUpdate ? { internationalTourChart:chartUpdate } : {})}},position,line};
}
