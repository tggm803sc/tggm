/** One physical render root for the Stackhouse and Chester, available in either
 * established save frame. Each subsystem retains its own local coordinates. */
import { Group } from 'three';
import { buildFamilyHome } from './family-home.js';
import { buildNeighbourhood } from './chester.js';
import { buildChesterSocialSeats } from './chester-social-seats.js';
import { loadAuthoredCharacter } from './characters.js';
import { CHESTER_HOUSE_SETBACK } from '../life/chester-property-layout.js';

const shift=(object,dz,fields=['z'])=>{
  if(!object||!dz)return object;
  const next={...object};
  for(const key of fields)if(Number.isFinite(object[key]))next[key]=object[key]+dz;
  return next;
};
const point=(object,dz)=>shift(object,dz);
const rect=(object,dz)=>shift(object,dz,['minZ','maxZ','z']);
const pointRows=(rows=[],dz)=>rows.map(row=>point(row,dz));
const rectRows=(rows=[],dz)=>rows.map(row=>rect(row,dz));
function road(row,dz){
  return {...rect(row,dz),...(row.from?{from:point(row.from,dz)}:{}),
    ...(row.to?{to:point(row.to,dz)}:{}),...(row.via?{via:pointRows(row.via,dz)}:{})};
}
function mapView(map,dz){
  if(!map)return map;
  return {...map,roads:(map.roads||[]).map(row=>road(row,dz)),
    buildings:rectRows(map.buildings,dz),zones:pointRows(map.zones,dz)};
}
function translatedTraffic(traffic,dz){
  if(!traffic||!dz)return traffic;
  return {...traffic,
    obstacleBoxes:()=>rectRows(traffic.obstacleBoxes(),dz),
    snapshot:()=>pointRows(traffic.snapshot(),dz),
    update(delta,context={}){
      traffic.update(delta,{...context,
        player:point(context.player,-dz),vehicle:point(context.vehicle,-dz),pedestrians:pointRows(context.pedestrians,-dz),
        previousVehicle:point(context.previousVehicle,-dz),previousPlayer:point(context.previousPlayer,-dz),
        raceRival:rect(context.raceRival,-dz),localBus:rect(context.localBus,-dz),
        onHorn:context.onHorn?event=>context.onHorn(point(event,dz)):undefined,
      });
    },
  };
}
function translatedSidewalk(life,dz){
  if(!life||!dz)return life;
  return {...life,parkedCars:pointRows(life.parkedCars,dz),
    update(delta,context={}) {
      return life.update(delta,{...context,vehicle:point(context.vehicle,-dz),
        trafficBoxes:rectRows(context.trafficBoxes,-dz)});
    },
    crossingTraffic(){
      const state=life.crossingTraffic();
      return {...state,pedestrians:pointRows(state.pedestrians,dz)};
    },
    snapshot(){
      const sample=life.snapshot();
      return {...sample,crossing:point(sample.crossing,dz),walkers:pointRows(sample.walkers,dz),dogs:pointRows(sample.dogs,dz),
        yardPlay:(sample.yardPlay||[]).map(row=>({...row,ball:point(row.ball,dz),kids:pointRows(row.kids,dz)}))};
    },
  };
}
function translatedSocial(social,dz){
  if(!social||!dz)return social;
  return {...social,
    update(delta,context={}){
      return social.update(delta,{...context,focus:point(context.focus,-dz),viewer:point(context.viewer,-dz)});
    },
    snapshot:()=>pointRows(social.snapshot(),dz),
    hangoutSite(kind){
      const raw=social.hangoutSite(kind);
      return raw?{...point(raw,dz),seat:shift(raw.seat,dz,['z','approachZ']),
        guestStart:point(raw.guestStart,dz),guestApproach:point(raw.guestApproach,dz),
        guestSeat:shift(raw.guestSeat,dz,['z','approachZ'])}:null;
    },
  };
}
function translatedGeo(geo,dz){
  if(!geo||!dz)return geo;
  return {...geo,
    update(position,...args){return geo.update(point(position,-dz),...args);},
    dispose(...args){return geo.dispose?.(...args);},
  };
}

function translatedWalnut(railroad,dz) {
  if(!railroad||!dz)return railroad;
  return {...railroad,
    obstacleBoxes:()=>rectRows(railroad.obstacleBoxes(),dz),
    pedestrianObstacleBoxes:player=>rectRows(railroad.pedestrianObstacleBoxes(point(player,-dz)),dz),
    update(delta,context={}){
      return railroad.update(delta,{player:point(context.player,-dz),vehicle:point(context.vehicle,-dz),
        onBell:context.onBell?event=>context.onBell(point(event,dz)):undefined});
    },
  };
}

function normalized(info,dz){
  const doors=(info.doors||[]).map(door=>shift(door,dz,['hingeZ']));
  return {...info,doors,
    frontDoor:info.frontDoor?doors.find(door=>door.id===info.frontDoor.id):undefined,
    colliders:rectRows(info.colliders,dz),grounds:rectRows(info.grounds,dz),
    weatherExclusions:rectRows(info.weatherExclusions,dz),
    cameraRooms:rectRows(info.cameraRooms,dz),cameraBlockers:rectRows(info.cameraBlockers,dz),
    rooms:rectRows(info.rooms,dz),bounds:rect(info.bounds,dz),
    npcs:(info.npcs||[]).map(npc=>({...npc,position:point(npc.position,dz)})),
    homeAnchors:pointRows(info.homeAnchors,dz),
    chesterShops:(info.chesterShops||[]).map(site=>({...rect(site,dz),door:point(site.door,dz),service:point(site.service,dz)})),
    walnutRailroad:translatedWalnut(info.walnutRailroad,dz),
    chesterHeritage:info.chesterHeritage&&{places:pointRows(info.chesterHeritage.places,dz)},
    parkGate:point(info.parkGate,dz),motorsYard:point(info.motorsYard,dz),chesterBarber:point(info.chesterBarber,dz),
    chesterArchitecture: info.chesterArchitecture&&{...info.chesterArchitecture,
      recordsDoor:point(info.chesterArchitecture.recordsDoor,dz),studioDoor:point(info.chesterArchitecture.studioDoor,dz)},
    eastChesterPlaces:pointRows(info.eastChesterPlaces,dz),chesterKumlerDoor:point(info.chesterKumlerDoor,dz),
    roadsideFood:pointRows(info.roadsideFood,dz),
    updatedStreetRoads:info.chesterBypass?{obstacles:()=>rectRows(info.chesterBypass.obstacleBoxes(),dz)}:null,
    update:info.update?((dt,context={})=>info.update(dt,{...context,player:point(context.player,-dz),vehicle:point(context.vehicle,-dz)})):undefined,
    carWash:info.carWash?{
      bay:point(info.carWash.bay,dz),snapshot:info.carWash.snapshot,releasePaint:info.carWash.releasePaint,
      isInBay:vehicle=>info.carWash.isInBay(point(vehicle,-dz)),start:(vehicle,mesh)=>info.carWash.start(point(vehicle,-dz),mesh),
    }:null,
    furnitureSeats:(info.furnitureSeats||[]).map(row=>shift(row,dz,['z','approachZ'])),
    seatedFixtures:pointRows(info.seatedFixtures,dz),
    streetballVenues:pointRows(info.streetballVenues,dz),
    stateParkTrail:pointRows(info.stateParkTrail,dz),
    spawn:point(info.spawn,dz),freeRoamSpawn:point(info.freeRoamSpawn,dz),
    driveway:point(info.driveway,dz),vanSpawn:point(info.vanSpawn,dz),
    garage:info.garage?{...info.garage,bay:rect(info.garage.bay,dz),gate:point(info.garage.gate,dz),
      entry:point(info.garage.entry,dz),starterPark:point(info.garage.starterPark,dz)}:undefined,
    exitRoute:info.exitRoute?road(info.exitRoute,dz):undefined,
    chesterFuelBay:rect(info.chesterFuelBay,dz),
    palmettoFuelBays:rectRows(info.palmettoFuelBays,dz),
    map:mapView(info.map,dz),localTraffic:translatedTraffic(info.localTraffic,dz),
    sidewalkLife:translatedSidewalk(info.sidewalkLife,dz),chesterSocial:translatedSocial(info.chesterSocial,dz),
    geo:translatedGeo(info.geo,dz),
  };
}

export function buildConnectedChester({settings={},streetFrame=false,nearHumanReservation=null,livingPreset='wide'}={}){
  const rawHome=buildFamilyHome({settings,includeThresholdView:false,livingPreset});
  const rawStreet=buildNeighbourhood({settings,includeStackhouse:false,livingPreset});
  if(nearHumanReservation)rawStreet.downtownShoppers.setReservation?.(nearHumanReservation);
  rawStreet.chesterSocial=buildChesterSocialSeats({
    root:rawStreet.root,colliders:rawStreet.colliders,roads:rawStreet.map.roads,
    load:typeof document==='undefined'?null:loadAuthoredCharacter,
    mobile:settings.mobile||settings.detail==='low'||settings.quality==='low'||settings.dynamicLights===0,
  });
  const homeOffset=streetFrame?-CHESTER_HOUSE_SETBACK:0;
  const streetOffset=streetFrame?0:CHESTER_HOUSE_SETBACK;
  const root=new Group();
  root.name='chester-connected-world';
  // Both builders completed their own static batches in local space before
  // these translations; merged vertices and named objects move exactly once.
  rawHome.root.position.z=homeOffset;
  rawStreet.root.position.z=streetOffset;
  root.add(rawStreet.root,rawHome.root);
  const home=normalized(rawHome,homeOffset),street=normalized(rawStreet,streetOffset);
  home.doorExit=null;
  const contents={
    colliders:[...home.colliders,...street.colliders],
    grounds:[...home.grounds,...street.grounds],
    doors:[...home.doors,...street.doors],
    npcs:[...home.npcs,...street.npcs],
    weatherExclusions:[...home.weatherExclusions,...street.weatherExclusions],
    cameraRooms:[...home.cameraRooms,...street.cameraRooms],
    cameraBlockers:[...home.cameraBlockers,...street.cameraBlockers],
    map:{
      ...street.map,buildings:[...street.map.buildings,...home.map.buildings],
      zones:[...home.map.zones,...street.map.zones],
    },
  };
  return {
    ...street,...home,...contents,
    root,home,street,connectedChester:true,streetFrame,
    roads:street.roads,geo:street.geo,
    bounds:street.bounds,exitRoute:street.exitRoute,chesterFuelBay:street.chesterFuelBay,palmettoFuelBays:street.palmettoFuelBays,
    walnutRailroad:street.walnutRailroad,chesterHeritage:street.chesterHeritage,
    localTraffic:street.localTraffic,sidewalkLife:street.sidewalkLife,chesterSocial:street.chesterSocial,
    update:street.update,parkGate:street.parkGate,chesterArchitecture:street.chesterArchitecture,motorsYard:street.motorsYard,chesterBarber:street.chesterBarber,
    carWash:street.carWash,updatedStreetRoads:street.updatedStreetRoads,roadsideFood:street.roadsideFood,
    streetballVenues:street.streetballVenues,neighbourhood:street.neighbourhood,setChartCover:street.setChartCover,
    stateParkTrail:street.stateParkTrail,
    eastChesterPlaces:street.eastChesterPlaces,chesterKumlerDoor:street.chesterKumlerDoor,
    homeAnchors:home.homeAnchors,streetAnchors:street.homeAnchors,chesterShops:street.chesterShops,
    homeBounds:home.bounds,streetBounds:street.bounds,
    spawn:streetFrame?street.spawn:home.spawn,
    freeRoamSpawn:streetFrame?street.freeRoamSpawn:home.spawn,
    familyPlotOffsetZ:homeOffset,
    frontDoor:home.frontDoor,doorExit:null,
    indoor:false,
  };
}
