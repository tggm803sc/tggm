import { ROAD_LINKS, crossedRoadLink } from '../world-road-links.js';
import { SCENE_GATES } from './guidance.js';
import { nodes as plannedNodes } from '../game/interstate-network.js';

const WAYPOINTS = [
  ['Chester', 'scene-neighborhood'],
  ['I-77 and Richburg corridor', 'scene-corridor'],
  ['721 East', 'scene-apartments'],
  ['Meridian', 'scene-district'],
  ['Airport', 'scene-airport'],
];
const opposite = axis => axis==='x'?'z':'x';
const finite = data => Object.values(data).every(Number.isFinite);
const sceneId = value => typeof value==='string' && /^scene-[a-z0-9-]+$/.test(value);
const pairKey = (from,to) => from+' -> '+to;

export function auditWorldRoads({links=ROAD_LINKS,gates=SCENE_GATES}={}) {
  const problems=[], authored=[], ids=new Set(), pairs=new Set();
  for(const link of links) {
    if(!link || typeof link.id!=='string' || ids.has(link.id)) {
      problems.push({id:link?.id??null,reason:'missing or duplicate road link id'});continue;
    }
    ids.add(link.id);
    const {from,to,axis,edge,direction,crossMin,crossMax,x,z,radius,spawn}=link;
    if(!sceneId(from)||!sceneId(to)||from===to||!['x','z'].includes(axis)||![-1,1].includes(direction)
       ||!finite({edge,x,z,crossMin,crossMax,radius,spawnX:spawn?.x,spawnZ:spawn?.z,heading:spawn?.heading})
       ||crossMin>=crossMax||radius<=0) {
      problems.push({id:link.id,reason:'invalid endpoint, gate or target spawn'});continue;
    }
    const across=link[opposite(axis)];
    if(across<crossMin||across>crossMax||(link[axis]-edge)*direction<=0)
      problems.push({id:link.id,reason:'authored marker does not lie beyond the gate within its approach band'});
    authored.push({id:link.id,from,to,kind:'road-link',axis,edge,direction,cross:[crossMin,crossMax],marker:{x,z},spawn:{x:spawn.x,z:spawn.z,heading:spawn.heading}});
    pairs.add(pairKey(from,to));
  }
  for(const [from,ends] of Object.entries(gates)) {
    for(const [key,gate] of Object.entries(ends)) {
      if(!gate)continue;
      const id=from+':'+key;
      if(!sceneId(from)||!sceneId(gate.scene)||from===gate.scene||!['x','z'].includes(gate.axis)||!['gte','lte'].includes(gate.sense)||!Number.isFinite(gate.at)) {
        problems.push({id,reason:'invalid scene gate'});continue;
      }
      if(pairs.has(pairKey(from,gate.scene)))continue;
      authored.push({id,from,to:gate.scene,kind:'scene-gate',axis:gate.axis,edge:gate.at,direction:gate.sense==='gte'?1:-1});
      pairs.add(pairKey(from,gate.scene));
    }
  }
  const surfaces=['road surface and markings','adjacent ground or grade','obstacles and sightlines','night and rain','physical Android'];
  const itinerary=WAYPOINTS.slice(1).map(([arrive,next],i)=>{
    const [depart,previous]=WAYPOINTS[i];
    const forward=authored.find(row=>row.from===previous&&row.to===next)?.id??null;
    const reverse=authored.find(row=>row.from===next&&row.to===previous)?.id??null;
    return {segment:depart+' ↔ '+arrive,forward,reverse,state:forward&&reverse?'authored both ways':'missing authored direction',visualChecks:surfaces};
  });
  return {schema:'tgg.world.survey.v1',evidence:'source topology only',authored,problems,itinerary,
    planningNetworkNames:[...plannedNodes],
    notes:['A link is not a driven or visually verified road.', 'Named regional nodes do not prove playable districts.', 'The family-house driveway, individual Richburg service ramps, terrain, trees, and separate-device co-op are outside this gate-table check.']};
}

// Exercise the real gate predicate against fixtures on each side of each authored trigger.
export function probeWorldRoads() {
  return ROAD_LINKS.map(link=>{
    const cross=opposite(link.axis);
    const at=distance=>({[link.axis]:link.edge+link.direction*distance,[cross]:(link.crossMin+link.crossMax)/2});
    return {id:link.id,
      pass:crossedRoadLink(link.from,at(.25),{driving:true})?.id===link.id,
      approachBlocked:!crossedRoadLink(link.from,at(-.25),{driving:true}),
      sideBlocked:crossedRoadLink(link.from,{...at(.25),[cross]:link.crossMax+.25},{driving:true})?.id!==link.id,
      onFootBlocked:!crossedRoadLink(link.from,at(.25)),
    };
  });
}
