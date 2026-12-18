import {Group} from 'three';
import {buildChesterPostOffice,CHESTER_POST_OFFICE} from './chester-post-office.js';
import {buildChesterMainLibrary,CHESTER_MAIN_LIBRARY} from './chester-main-library.js';
import {buildChesterFireRescue,CHESTER_FIRE_RESCUE} from './chester-fire-rescue.js';
import {buildChesterMedicalCenter,CHESTER_MEDICAL_CENTER} from './chester-medical-center.js';
import {buildChesterHighCampus,CHESTER_HIGH_CAMPUS} from './chester-high-campus.js';
import {buildChesterSpringsteenVillage,CHESTER_SPRINGSTEEN} from './chester-springsteen-village.js';
import {buildGadsdenFreightDepot,GADSDEN_DEPOT} from './chester-gadsden-depot.js';
import {buildChesterCarmelChurch,CHESTER_CARMEL} from './chester-carmel-church.js';
import {buildChesterKumlerExterior,CHESTER_KUMLER_SITE} from './chester-kumler-hall.js';

const mapBox=(box,site)=>{
  if(Number.isFinite(box.w)&&Number.isFinite(box.d))return box;
  return {x:(box.minX+box.maxX)/2,z:(box.minZ+box.maxZ)/2,w:box.maxX-box.minX,d:box.maxZ-box.minZ,label:site.label};
};
export function buildEastChesterHeritage(settings) {
  const root=new Group();
  root.name='chester-east-heritage-walk';
  const entry=[[CHESTER_CARMEL,buildChesterCarmelChurch(settings)],
    [{...CHESTER_KUMLER_SITE,label:'Kumler Hall · Brainerd Institute'},buildChesterKumlerExterior(settings)]];
  const depot=buildGadsdenFreightDepot({mobile:settings.mobile||settings.detail==='low'});
  entry.push([GADSDEN_DEPOT,{...depot, buildings:[GADSDEN_DEPOT.footprint],
    places:[{id:GADSDEN_DEPOT.id,...GADSDEN_DEPOT.exhibit,action:'Read the Gadsden freight depot exhibit',
      text:'Southern Railway Freight Depot · The surviving roof core preserves hand-hewn rafters. The state survey dates this Gadsden Street freight shed to about 1855.'}]}]);
  entry.push([{...CHESTER_SPRINGSTEEN,...CHESTER_SPRINGSTEEN.marker},buildChesterSpringsteenVillage()]);
  entry.push([CHESTER_HIGH_CAMPUS,buildChesterHighCampus(settings)]);
  entry.push([CHESTER_MEDICAL_CENTER,buildChesterMedicalCenter(settings)]);
  entry.push([CHESTER_FIRE_RESCUE,buildChesterFireRescue(settings)]);
  entry.push([CHESTER_MAIN_LIBRARY,buildChesterMainLibrary()]);
  entry.push([CHESTER_POST_OFFICE,buildChesterPostOffice()]);
  for(const [,place] of entry)root.add(place.root);
  return {
    root,
    colliders:entry.flatMap(([,v])=>v.colliders||[]),
    grounds:entry.flatMap(([,v])=>v.grounds||[]),
    roads:entry.flatMap(([,v])=>v.roads||[]),
    rooms:entry.flatMap(([,v])=>v.rooms||[v.room].filter(Boolean)),
    clearings:entry.flatMap(([,v])=>v.clearings||[]),
    buildings:entry.flatMap(([site,v])=>(v.buildings||[]).map(row=>mapBox(row,site))),
    zones:entry.map(([site])=>({x:site.x,z:site.z,r:3,label:site.label})),
    places:entry.flatMap(([,v])=>v.places||[]),
    kumlerDoor:entry[1][1].door,
  };
}
