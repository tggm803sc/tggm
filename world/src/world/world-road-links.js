import { SOUTHERN_I77_LINKS } from './data/i77-southern.js';
import { COLUMBIA_REVIEW_LINKS } from './data/columbia-corridor-review.js';
import { I85_LINKS } from './data/exit13-i85.js';
import { I277_LINKS } from './data/i277-connector.js';
import { TOWN_EXIT } from './life/neighborhood.js';

/** Authored compressed scene connections, not surveyed geographic roads.
 * Coordinates match the existing road meshes; no menu or mission is required.
 */
export const ROAD_LINKS = Object.freeze([
  ...I277_LINKS,
  ...I85_LINKS,
  ...SOUTHERN_I77_LINKS,
  ...COLUMBIA_REVIEW_LINKS,
  { id:'chester-i77', from:'scene-neighborhood', to:'scene-corridor',
    label:'SC-9 East / I-77 North', detail:'Follow Lancaster Highway to the Exit 65 ramp',
    x:TOWN_EXIT.triggerX+3,z:TOWN_EXIT.from.z,radius:6, axis:'x', edge:TOWN_EXIT.triggerX, direction:1, crossMin:TOWN_EXIT.from.z-TOWN_EXIT.width/2,crossMax:TOWN_EXIT.from.z+TOWN_EXIT.width/2,
    spawn:{x:2.6,z:9,heading:0}, stage:'corridor' },
  { id:'apartments-meridian', from:'scene-apartments', to:'scene-district',
    label:'Main City / Meridian', detail:'Drive east out of the parking lot',
    x:28,z:24,radius:5,axis:'x',edge:27,direction:1,crossMin:19,crossMax:29,
    // The gateway's clear approach sits between the circulating traffic lanes.
    spawn:{x:0,z:-137,heading:0},stage:'city' },
  { id:'apartments-i77-south', from:'scene-apartments', to:'scene-corridor',
    label:'I-77 South / Chester', detail:'Drive west out of the parking lot',
    x:-28,z:24,radius:5,axis:'x',edge:-27,direction:-1,crossMin:19,crossMax:29,
    spawn:{x:25.4,z:890,heading:Math.PI},stage:'corridor',destination:'chester' },
  { id:'meridian-apartments', from:'scene-district',to:'scene-apartments',
    label:'Charlotte / 721 East',detail:'North exit on Meridian Avenue',
    x:0,z:-145,radius:7,axis:'z',edge:-142,direction:-1,crossMin:-10,crossMax:10,
    spawn:{x:23,z:24,heading:-Math.PI/2},stage:'first-apartment' },
  { id:'meridian-airport', from:'scene-district', to:'scene-airport',
    label:'Airport / Air Cargo', detail:'South exit on Meridian Avenue',
    x:0,z:204,radius:7,axis:'z',edge:201,direction:1,crossMin:-10,crossMax:10,
    spawn:{x:151,z:80,heading:-Math.PI/2},stage:'city' },
  { id:'airport-meridian', from:'scene-airport', to:'scene-district',
    label:'Meridian / Main City',detail:'East exit across the Studio Row bridge',
    x:162,z:80,radius:7,axis:'x',edge:159,direction:1,crossMin:73,crossMax:87,
    spawn:{x:0,z:194,heading:Math.PI},stage:'city' },
]);
export function roadLinksFor(sceneId) { return ROAD_LINKS.filter(link=>link.from===sceneId); }
export function crossedRoadLink(sceneId, vehicle, { driving=false, missionId=null, allowFeature=()=>false }={}) {
  if (!driving || missionId || !Number.isFinite(vehicle?.x) || !Number.isFinite(vehicle?.z)) return null;
  return roadLinksFor(sceneId).find(link=>{
    if (link.feature&&!allowFeature(link.feature)) return false;
    const cross=vehicle[link.axis==='x'?'z':'x'];
    return (vehicle[link.axis]-link.edge)*link.direction>0 && cross>=link.crossMin && cross<=link.crossMax;
  }) || null;
}
export function roadLinkPrompt(link, vehicle) {
  const gap=Math.round(Math.hypot(link.x-vehicle.x,link.z-vehicle.z));
  const angle=Math.atan2(link.x-vehicle.x,link.z-vehicle.z);
  const turn=Math.atan2(Math.sin(angle-(vehicle.heading||0)),Math.cos(angle-(vehicle.heading||0)));
  const direction=Math.abs(turn)<0.4?'straight ahead':Math.abs(turn)>2.6?'turn around':turn>0?'turn left':'turn right';
  return link.label+' · '+gap+' m · '+direction;
}
export function roadLinkPoint(link) { return {id:'road:'+link.id,kind:'location',label:link.label,x:link.x,z:link.z,radius:link.radius,detail:link.detail}; }
