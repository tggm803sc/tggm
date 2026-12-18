/** Local, visual Lancaster Highway traffic. Deliberately never joins the
 * collision, port, corridor AI, pursuit, or save systems. */
import { Group } from 'three';
import { SC9_ENTRY_X, SC9_EXIT_X, sc9LanePoints } from '../life/chester-sc9-route.js';
import { buildChesterNpcVehicle, CHESTER_FLEET_SPECS, syncChesterNpcLamps } from './chester-traffic-fleet.js';

const LANE_OFFSET = 2.45, ROAD_Y = .06, PORT_START = SC9_ENTRY_X+24, PORT_END = SC9_EXIT_X-47;
const CAP_LOW = 4, RADIUS_LOW = 142, RADIUS_NORMAL = 190, BUFFER = 1.6;
const MAX_FRAME = .16, MAX_SWEEP = 9;

const FLEET = [
  ['east-pickup',  1, 'pickup', '#984f37', .095, 17.5],
  ['west-sedan',  -1, 'sedan',  '#476587', .21, 16],
  ['east-sedan',   1, 'sedan',  '#555963', .60, 18],
  ['west-van',    -1, 'van',    '#d0c49c', .66, 14],
  ['east-van',     1, 'van',    '#727c6f', .34, 15],
  ['west-pickup', -1, 'pickup', '#af8050', .43, 17],
];

const clamp = (value,lo,hi) => Math.min(hi,Math.max(lo,value));
const finitePose = p => Number.isFinite(p?.x) && Number.isFinite(p?.z);
const lerp = (a,b,t) => ({ x:a.x+(b.x-a.x)*t, z:a.z+(b.z-a.z)*t });
const distanceSq = (p,q) => (p.x-q.x)**2+(p.z-q.z)**2;

function makeLane(dir) {
  const road = sc9LanePoints(-dir*LANE_OFFSET);
  const boundary = x => {
    const i = road.findIndex(p => p.x >= x);
    return lerp(road[i-1],road[i],(x-road[i-1].x)/(road[i].x-road[i-1].x));
  };
  const points = [boundary(PORT_START),...road.filter(p=>p.x>PORT_START&&p.x<PORT_END),boundary(PORT_END)];
  if (dir === -1) points.reverse();
  const metres = [0];
  for (let i=1;i<points.length;i++) metres[i]=metres[i-1]+Math.sqrt(distanceSq(points[i-1],points[i]));
  return {dir,points,metres,length:metres.at(-1)};
}
const LANES = new Map([1,-1].map(dir => [dir,makeLane(dir)]));

function pointAt(lane,s) {
  const distance = clamp(s,0,lane.length);
  const i = Math.max(1,lane.metres.findIndex(n=>n>=distance));
  return lerp(lane.points[i-1],lane.points[i],(distance-lane.metres[i-1])/(lane.metres[i]-lane.metres[i-1]));
}

/** Arc-length sampler on the exact painted lane with a short tangent lookahead. */
export function sc9TrafficPose(direction,metres) {
  const lane = LANES.get(direction);
  if (!lane || !Number.isFinite(metres)) return null;
  const p = pointAt(lane,metres), a=pointAt(lane,metres-2), b=pointAt(lane,metres+2);
  return {...p, y:ROAD_Y, heading:Math.atan2(b.x-a.x,b.z-a.z)};
}

export function sc9TrafficLaneLength(direction) { return LANES.get(direction)?.length ?? 0; }

function projection(actor,pose,{length,width,maxLength,maxWidth}) {
  const heading = Number.isFinite(pose.heading) ? pose.heading : 0;
  const angle = heading-actor.heading;
  const halfLength = Number.isFinite(pose.halfLength) ? clamp(pose.halfLength,.34,maxLength) : length;
  const halfWidth = Number.isFinite(pose.halfWidth) ? clamp(pose.halfWidth,.32,maxWidth) : width;
  const dx = pose.x-actor.x, dz = pose.z-actor.z, sin=Math.sin(actor.heading), cos=Math.cos(actor.heading);
  const projected = dx*sin+dz*cos, lateral=dx*cos-dz*sin;
  const sinA = Math.abs(Math.sin(angle)), cosA = Math.abs(Math.cos(angle));
  const longitudinalReach = cosA*halfLength+sinA*halfWidth;
  const lateralReach = sinA*halfLength+cosA*halfWidth;
  return { near:projected-longitudinalReach, far:projected+longitudinalReach,
    left:lateral-lateralReach, right:lateral+lateralReach };
}

function yieldGap(actor, current, previous, isVehicle) {
  if (!finitePose(current)) return Infinity;
  const sizes = isVehicle ? {length:2.45,width:1.1,maxLength:6,maxWidth:2}
    : {length:.44,width:.44,maxLength:.55,maxWidth:.55};
  const space = projection(actor,current,sizes);
  // Do not turn fast-travel/scene-entry poses into a full-road blocker.
  if (finitePose(previous) && distanceSq(current,previous)<=MAX_SWEEP**2) {
    const old=projection(actor,previous,sizes);
    space.near=Math.min(space.near,old.near);space.far=Math.max(space.far,old.far);
    space.left=Math.min(space.left,old.left);space.right=Math.max(space.right,old.right);
  }
  const reach=actor.halfWidth+.23;
  if (space.left>=reach||space.right<=-reach||space.far<=0) return Infinity;
  return Math.max(0,space.near-actor.halfLength-BUFFER);
}

export function mountSc9CorridorTraffic(parent,{mobile=false}={}) {
  const group=new Group();
  group.name='chester-sc9-corridor-traffic';
  parent.add(group);
  let mobileLow=!!mobile;
  const actors = FLEET.map(([id,dir,kind,color,along,cruise])=>{
    const lane=LANES.get(dir), metres=along*lane.length;
    const {halfLength,halfWidth}=CHESTER_FLEET_SPECS[kind];
    return {id:'sc9-'+id,dir,kind,color,lane,metres,cruise,speed:cruise,halfLength,halfWidth,
      pose:sc9TrafficPose(dir,metres),braking:false,mesh:null,visible:false,waitForSpace:false};
  });
  const fleet = () => mobileLow?actors.slice(0,CAP_LOW):actors;
  const ensureMesh = actor => {
    if (!actor.mesh) {
      actor.mesh = buildChesterNpcVehicle({id:actor.id,kind:actor.kind,color:actor.color});
      actor.mesh.visible=false;
      actor.mesh.castShadow=false;
      group.add(actor.mesh);
    }
    return actor.mesh;
  };
  fleet().forEach(ensureMesh);
  return {
    setMobile(value) {
      if (mobileLow===!!value) return;
      mobileLow=!!value;
      for (const actor of actors.slice(CAP_LOW)) {
        actor.visible=false;
        if (actor.mesh) actor.mesh.visible=false;
        // Restoring detail must not spawn a local vehicle in frame.
        actor.waitForSpace=true;
      }
    },
    update(delta,{focus,vehicle,previousVehicle,player,previousPlayer,hour=12}={}) {
      const dt=Number.isFinite(delta)?clamp(delta,0,MAX_FRAME):0;
      const anchor=finitePose(focus)?focus:finitePose(vehicle)?vehicle:player;
      const hasFocus=finitePose(anchor), radius=mobileLow?RADIUS_LOW:RADIUS_NORMAL;
      const visibleAt = actor => hasFocus&&distanceSq(actor.pose,anchor)<=radius**2;
      const canWrapAt = pose => hasFocus&&distanceSq(pose,anchor)>(radius+18)**2;
      const active=fleet(), night=hour>=19||hour<6;
      for (const actor of active) {
        if (actor.waitForSpace && !canWrapAt(actor.pose)) continue;
        actor.waitForSpace=false;
        // Compute speed from the smaller of the swept player's gap and the
        // headway ahead. No remote route in either direction is touched.
        let free=Math.min(
          yieldGap({...actor.pose,halfLength:actor.halfLength,halfWidth:actor.halfWidth},vehicle,previousVehicle,true),
          yieldGap({...actor.pose,halfLength:actor.halfLength,halfWidth:actor.halfWidth},player,previousPlayer,false),
        );
        for (const other of active) {
          if (other===actor||other.dir!==actor.dir||other.waitForSpace||other.metres<=actor.metres) continue;
          free=Math.min(free,Math.max(0,other.metres-actor.metres-actor.halfLength-other.halfLength-2.2));
        }
        const destinationGap=actor.lane.length-actor.metres;
        const room=Math.min(free,destinationGap);
        const desired=Math.min(actor.cruise,Math.sqrt(2*4.4*room));
        actor.braking=desired<actor.speed-.15 || room<.15;
        actor.speed=clamp(actor.speed+clamp(desired-actor.speed,-7.6*dt,3.2*dt),0,actor.cruise);
        actor.metres+=Math.min(room,actor.speed*dt);
        if (room<.02) actor.speed=0;
        const out=sc9TrafficPose(actor.dir,actor.metres);
        if (actor.lane.length-actor.metres<.03 && canWrapAt(out) && dt>0) {
          const entry=sc9TrafficPose(actor.dir,0);
          const blocked=active.some(other=>other!==actor&&other.dir===actor.dir&&other.metres<35);
          if (!blocked && canWrapAt(entry)) {
            actor.metres=0;
            actor.speed=0;
          }
        }
        actor.pose=sc9TrafficPose(actor.dir,actor.metres);
        actor.visible=visibleAt(actor);
        const mesh=ensureMesh(actor);
        mesh.visible=actor.visible;
        if (!actor.visible) continue;
        mesh.position.set(actor.pose.x,actor.pose.y,actor.pose.z);
        mesh.rotation.y=actor.pose.heading;
        const lamps=mesh.userData.chesterFleetLampState;
        if (lamps.night!==night||lamps.brake!==actor.braking) {
          syncChesterNpcLamps(mesh,{night,brake:actor.braking});
        }
      }
    },
    snapshot() { return fleet().map(({id,dir,kind,metres,speed,visible,braking,pose})=>
      ({id,dir,kind,metres,speed,visible,braking,...pose})); },
  };
}
