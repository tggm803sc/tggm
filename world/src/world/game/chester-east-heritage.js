import {Group} from 'three';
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
  for(const [,place] of entry)root.add(place.root);
  return {
    root,
    colliders:entry.flatMap(([,v])=>v.colliders||[]),
    grounds:entry.flatMap(([,v])=>v.grounds||[]),
    rooms:entry.flatMap(([,v])=>v.rooms||[v.room].filter(Boolean)),
    clearings:entry.flatMap(([,v])=>v.clearings||[]),
    buildings:entry.flatMap(([site,v])=>(v.buildings||[]).map(row=>mapBox(row,site))),
    zones:entry.map(([site])=>({x:site.x,z:site.z,r:3,label:site.label})),
    places:entry.flatMap(([,v])=>v.places||[]),
    kumlerDoor:entry[1][1].door,
  };
}
