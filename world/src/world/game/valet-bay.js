import { BufferGeometry, Float32BufferAttribute, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import { resolveVehicleFootprint } from '../driving.js';

export const VALET_NEAR = 12;
export const VALET_PARK_TOLERANCE = 4;

export function valetBayClear(bay, config, { bounds, surfaceAt, obstacles = [] } = {}) {
  const radius = (config.collision.halfWidth ?? config.collision.radius) + .08;
  const halfLength = config.collision.halfLength ?? 1.3;
  const sin = Math.sin(bay.heading), cos = Math.cos(bay.heading);
  const centres = [-(halfLength + radius), -halfLength, 0, halfLength, halfLength + radius];
  const samples = centres.flatMap(offset => [0,-radius,radius].map(side => ({
    x:bay.x + sin*offset + cos*side, z:bay.z + cos*offset - sin*side,
  })));
  if (!bounds || samples.some(({x,z}) => x<bounds.minX || x>bounds.maxX || z<bounds.minZ || z>bounds.maxZ)) return false;
  const ground = samples.map(({x,z}) => surfaceAt?.(x,z)?.top);
  if (!ground.every(Number.isFinite) || Math.max(...ground) - Math.min(...ground) > .16) return false;
  // Check every obstacle independently: simultaneous opposing pushes may
  // cancel out when summing them, but either overlap still blocks delivery.
  return !obstacles.some(box => {
    const settled = resolveVehicleFootprint({...bay,speed:0},[box],{radius,halfLength});
    return Math.hypot(settled.x-bay.x,settled.z-bay.z) > .001;
  });
}

export function valetStation(site) {
  const {x,z,heading}=site.bay;
  if(site.id==='motors-yard')return {x:x+3.85,z:z-1};
  return {x:x+2.85*Math.cos(heading),z:z-2.85*Math.sin(heading)};
}

export function addValetBayMark(root,site,level,stationLevel=level) {
  if (!root || !Number.isFinite(level)) return;
  const {x,z,heading} = site.bay, y = level + .023;
  const w=1.52,d=2.92;
  const mark = new BufferGeometry();
  mark.setAttribute('position',new Float32BufferAttribute([
    -w,y,-d, -w,y,d, w,y,-d, w,y,d, -w,y,-d, w,y,-d,
    -.43,y,.06, 0,y,.75, 0,y,.75, .43,y,.06,
  ],3));
  const lines = new LineSegments(mark,new LineBasicMaterial({color:'#f0b965'}));
  lines.name = 'valet-bay-'+site.id;
  lines.position.set(x,0,z);
  lines.rotation.y=heading;
  root.add(lines);
  if ((site.id==='chester-driveway' || site.id==='motors-yard') && Number.isFinite(stationLevel)) {
    const station=valetStation(site);
    // Walk-up marker belongs on the ground, not through Jordan's body.
    const circle=new Mesh(new RingGeometry(.57,.70,24),
      new MeshBasicMaterial({color:'#efc680',toneMapped:false}));
    circle.name='valet-station-'+site.id;
    circle.position.set(station.x,stationLevel+.024,station.z);
    circle.rotation.x=-Math.PI/2;
    root.add(circle);
  }
}
