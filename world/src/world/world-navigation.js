/** Local navigation uses the scene's own coordinate space, never another city's. */
import { movingDayState } from './entry.js';
import { readApartment } from './life/apartments.js';

const LABELS = {
  'scene-family-home': 'Family home · Chester',
  'scene-neighborhood': 'Downtown Chester',
  'scene-corridor': 'I-77 · Chester / Charlotte',
  'scene-i77-southern': 'I-77 South · Great Falls',
  'scene-corridor-columbia': 'I-77 · Columbia approach',
  'scene-columbia-arrival': 'Columbia arrival district',
  'scene-apartments': '721 East Apartments · Charlotte',
  'scene-district': 'Midtown Meridian',
  'scene-airport': 'Meridian Airport',
  'scene-studio': 'Studio 808',
  'scene-wild-kingdom': 'Wild Kingdom',
};
const HOME_ACTIONS = {wake:'bed', dress:'dress', pack:'pack', gear:'gear', family:'family', breakfast:'breakfast', leave:'door'};
const finitePoint = p => Number.isFinite(p?.x) && Number.isFinite(p?.z);
const validBounds = b => b && [b.minX,b.maxX,b.minZ,b.maxZ].every(Number.isFinite) && b.maxX>b.minX && b.maxZ>b.minZ;

export function localSceneLabel(sceneId, sceneInfo, fallback = 'World') {
  return sceneInfo?.venue?.name || sceneInfo?.tourPlace || LABELS[sceneId] || fallback;
}
export function mapRoadRects(roads = []) {
  return roads.flatMap(r => {
    if (finitePoint(r) && Number.isFinite(r.w) && Number.isFinite(r.d) && r.w > 0 && r.d > 0) return [r];
    if (!finitePoint(r.from) || !finitePoint(r.to)) return [];
    const width = Number.isFinite(r.width) && r.width > 0 ? r.width : 4;
    return [{ x:(r.from.x+r.to.x)/2, z:(r.from.z+r.to.z)/2,
      w:Math.abs(r.to.x-r.from.x)+width, d:Math.abs(r.to.z-r.from.z)+width }];
  });
}
export function lifeObjective(save, sceneId, anchors = []) {
  let id = null;
  if (sceneId === 'scene-family-home') {
    const done = new Set(movingDayState(save).done);
    // Phone is opened directly, not a world marker. Ride is selected in the creator.
    id = ['wake','dress','pack','gear','family','breakfast','leave'].find(key => !done.has(key));
    id = HOME_ACTIONS[id];
  } else if (sceneId === 'scene-neighborhood') {
    id = 'drive';
  } else if (sceneId === 'scene-apartments') {
    const apartment = readApartment(save);
    id = !apartment.lease || !apartment.keys ? 'office'
      : !apartment.movedIn?.includes('boxes') ? 'unit'
      : !apartment.studio ? 'studio' : null;
  }
  return anchors.find(a => a.id === id) || null;
}
/** Keep the HUD and map on the same physical leg, not the first pin in a list. */
export function selectRoadExit(links = [], { targetId, destination, heading } = {}) {
  const explicit = links.find(link => 'road:' + link.id === targetId);
  if (explicit) return explicit;
  const chester = links.find(link => link.destination === 'chester');
  const east = links.find(link => link.id === 'apartments-meridian');
  if (destination === 'chester' && chester) return chester;
  if (destination === 'meridian' && east) return east;
  if (chester && east && Number.isFinite(heading) && Math.sin(heading) < -0.5) return chester;
  return links[0] || null;
}

export function corridorMapGoal(info, destination, gate) {
  if (destination === 'chester') {
    // Use the southbound handoff coordinate, not the Main Street spawn which
    // belongs to a different map and cannot be driven to in this scene.
    return gate?.axis === 'z' && Number.isFinite(gate.at) && Number.isFinite(info?.vanSpawn?.x)
      ? { x: info.vanSpawn.x, z: gate.at, label: 'I-77 South / Chester' }
      : null;
  }
  return finitePoint(info?.arrival) ? { ...info.arrival, label: 'Charlotte / 721 East' } : null;
}

export function buildSceneNavigation({ sceneId, sceneInfo, save, player, van, objective, districtPoints = [], districtBounds, vehicleName = 'Your vehicle', roadLinks = [], driving = false } = {}) {
  const district = sceneId === 'scene-district';
  const local = (sceneInfo?.homeAnchors || []).filter(finitePoint);
  const points = district ? districtPoints.filter(finitePoint).map(p => p.kind === 'van' ? {...p,label:vehicleName} : p) : [];
  if (!district) {
    local.forEach(a => points.push({id:'local:'+a.id,kind:'location',label:a.label || a.id,x:a.x,z:a.z,radius:a.radius,detail:a.prompt || ''}));
    if (finitePoint(player)) points.push({id:'player',kind:'player',label:'You',x:player.x,z:player.z});
    if (finitePoint(van)) points.push({id:'van',kind:'van',label:vehicleName,x:van.x,z:van.z,radius:4.6});
    const goal = finitePoint(objective) ? objective : driving && roadLinks.length ? roadLinks[0] : lifeObjective(save, sceneId, local);
    if (finitePoint(goal)) points.unshift({id:'objective',kind:'objective',label:goal.label || 'Current objective',x:goal.x,z:goal.z,radius:goal.radius || 2,detail:'Next objective'});
  }
  points.push(...roadLinks.filter(finitePoint));
  const roads = mapRoadRects(sceneInfo?.map?.roads || []);
  const buildings = (sceneInfo?.map?.buildings || []).filter(b => finitePoint(b) && Number.isFinite(b.w) && Number.isFinite(b.d) && b.w > 0 && b.d > 0);
  const extents = [];
  for (const r of [...roads,...buildings]) extents.push({x:r.x-r.w/2,z:r.z-r.d/2},{x:r.x+r.w/2,z:r.z+r.d/2});
  extents.push(...points);
  let bounds = district && validBounds(districtBounds) ? districtBounds : sceneInfo?.bounds;
  if (!validBounds(bounds)) {
    bounds = extents.length ? {minX:Math.min(...extents.map(p=>p.x))-5,maxX:Math.max(...extents.map(p=>p.x))+5,minZ:Math.min(...extents.map(p=>p.z))-5,maxZ:Math.max(...extents.map(p=>p.z))+5} : {minX:-20,maxX:20,minZ:-20,maxZ:20};
  }
  return {label:localSceneLabel(sceneId,sceneInfo),points,bounds,roads,buildings};
}
