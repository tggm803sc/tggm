/** Chester's short Main Street corridor. One fixed lane each way, with a
 * westbound 77X bus stop. Only vehicles outside the playable road can wrap. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { box, material, mergeGroupByMaterial, readableSignMaterial } from './meshes.js';
import { BUS_STOP } from '../life/neighborhood.js';

const START = -77, END = 100, PAD = 0.45;
const WEST_LANE = 14.35, EAST_LANE = 9.55;
const ROUTE = [
  { id: 'chester-eastbound-estate', x: 33, z: EAST_LANE, dir: 1, cruise: 13.5, kind: 'estate', color: '#7f3e31', halfLength: 2.14, halfWidth: 0.94, height: 1.46 },
  { id: 'chester-westbound-saloon', x: -22, z: WEST_LANE, dir: -1, cruise: 9.5, kind: 'saloon', color: '#406d91', halfLength: 2.07, halfWidth: 0.95, height: 1.39 },
  { id: 'chester-77x', x: 44, z: WEST_LANE, dir: -1, cruise: 8.8, kind: 'bus', color: '#d5d6cc', halfLength: 4.45, halfWidth: 1.17, height: 3.04 },
];

function volume(actor, x = actor.x) {
  return { minX: x - actor.halfLength, maxX: x + actor.halfLength,
    minZ: actor.z - actor.halfWidth, maxZ: actor.z + actor.halfWidth,
    minY: 0, maxY: actor.height, tag: actor.id };
}

function vehicleVolume(v) {
  const sin = Math.abs(Math.sin(v.heading || 0)), cos = Math.abs(Math.cos(v.heading || 0));
  const width = v.halfWidth || 1.15, length = v.halfLength || 1.65;
  const xPad = sin * length + cos * width, zPad = cos * length + sin * width;
  return { minX: v.x - xPad, maxX: v.x + xPad, minZ: v.z - zPad, maxZ: v.z + zPad, tag: 'player-car' };
}

function freeDistance(actor, blockers) {
  const own = volume(actor);
  let clearance = Infinity;
  let blockedBy = null;
  for (const other of blockers) {
    if (other.tag === actor.id || own.maxZ + 0.12 <= other.minZ || own.minZ - 0.12 >= other.maxZ) continue;
    if (actor.dir > 0 ? other.maxX <= own.minX : other.minX >= own.maxX) continue;
    const leading = actor.dir > 0 ? other.minX - own.maxX : own.minX - other.maxX;
    if (leading < clearance) { clearance = leading; blockedBy = other.tag; }
  }
  return { clearance, blockedBy };
}

export function createChesterTrafficState() {
  return ROUTE.map(spec => ({ ...spec, speed: spec.cruise * 0.8, dwell: null, served: false, reason: null }));
}

export function advanceChesterTraffic(actors, seconds, { vehicle, player } = {}) {
  const dt = Math.min(0.10, Math.max(0, seconds || 0));
  if (!dt) return;
  const blockers = [];
  if (vehicle && Number.isFinite(vehicle.x) && Number.isFinite(vehicle.z)) blockers.push(vehicleVolume(vehicle));
  if (player && Number.isFinite(player.x) && Number.isFinite(player.z)) blockers.push({
    minX: player.x - 0.42, maxX: player.x + 0.42, minZ: player.z - 0.42, maxZ: player.z + 0.42, tag: 'player-foot',
  });
  for (const actor of actors) {
    // The bus stops by the existing shelter and never departs through a player
    // or traffic queue on the same line. The service is ambient, not a new fare UI.
    const stop = actor.kind === 'bus' && !actor.served ? BUS_STOP.x : null;
    let stopGap = stop === null ? Infinity : Math.max(0, actor.x - stop);
    if (stopGap < 0.06 && actor.speed < 0.25) {
      actor.dwell = (actor.dwell ?? 4.5) - dt;
      if (actor.dwell <= 0) { actor.served = true; stopGap = Infinity; }
    }
    const { clearance, blockedBy } = freeDistance(actor, [...blockers, ...actors.map(other => volume(other))]);
    const free = Math.max(0, clearance - PAD);
    const allowed = Math.min(stopGap, free);
    // Match a moving driver's pace before using the last of the physical gap.
    // Only same-lane NPC leaders affect following; keep all player and stop checks.
    const leader = actors.find(other => other.id === blockedBy);
    const pacing = leader && leader.dir === actor.dir && leader.speed > 0.25 &&
      Math.abs(leader.z - actor.z) <= Math.min(leader.halfWidth, actor.halfWidth);
    const paceTarget = pacing ?
      Math.max(0, leader.speed + 0.55 * (free - (1 + actor.speed * 0.9))) : Infinity;
    const target = Math.min(actor.cruise, Math.sqrt(2 * 3.4 * allowed), paceTarget);
    const acceleration = target > actor.speed ? 2.4 : 7.5;
    actor.speed += Math.max(-acceleration * dt, Math.min(acceleration * dt, target - actor.speed));
    const travel = Math.min(allowed, actor.speed * dt);
    actor.reason = free <= stopGap && free < 9 ? blockedBy : stopGap < 9 ? 'bus-stop' : null;
    actor.x += actor.dir * travel;
    if (travel < 1e-5 && allowed < 0.08) actor.speed = 0;
    if (actor.x < START || actor.x > END) {
      const spawnX = actor.dir > 0 ? START : END;
      const result = freeDistance({ ...actor, x: spawnX }, [...blockers, ...actors.map(other => volume(other))]);
      // Queue at the unrendered endpoint rather than appear inside another body.
      if (result.clearance <= PAD) { actor.speed = 0; continue; }
      actor.x = spawnX;
      actor.served = false;
      actor.dwell = null;
    }
  }
}

function trafficMesh(spec) {
  const bus = spec.kind === 'bus';
  const estate = spec.kind === 'estate';
  const group = new THREE.Group();
  group.name = spec.id;
  const paint = material(spec.color, { roughness: 0.52, metalness: 0.18 });
  const charcoal = material('#202a34', { roughness: 0.68, metalness: 0.07 });
  const rubber = material('#15191b', { roughness: 0.94 });
  const alloy = material('#707b81', { roughness: 0.53, metalness: 0.4 });
  const glass = material('#3d5966', { roughness: 0.25, metalness: 0.22 });
  const lamp = new THREE.MeshBasicMaterial({ color: '#ffedd4' });
  const tail = new THREE.MeshBasicMaterial({ color: '#c03932' });
  const w = spec.halfWidth * 2, l = spec.halfLength * 2;
  const rounded = (width, height, length, radius, mat, y, z = 0) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(width, height, length, 2, radius), mat);
    m.position.set(0, y, z);
    group.add(m);
  };
  if (bus) {
    rounded(w, 2.63, l, 0.15, paint, 1.68);
    rounded(w + 0.014, 0.32, l - 0.10, 0.08, material('#2c6453'), 0.90);
    group.add(box(w - 0.30, 0.92, 0.055, glass, [0, 2.14, spec.halfLength + 0.008]));
    group.add(box(w - 0.27, 0.24, 0.054, charcoal, [0, 0.55, spec.halfLength + 0.012]));
    group.add(box(w - 0.38, 0.18, 0.045, charcoal, [0, 0.58, -spec.halfLength - 0.006]));
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 5; i += 1) group.add(box(0.025, 0.89, 1.22, glass,
        [sign * (spec.halfWidth + 0.004), 2.04, -3.34 + i * 1.42]));
      group.add(box(0.028, 1.65, 0.95, charcoal, [sign * (spec.halfWidth + 0.012), 1.56, 3.11]));
      group.add(box(0.032, 0.93, 0.38, glass, [sign * (spec.halfWidth + 0.033), 1.91, 3.10]));
    }
    const label = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.46, 0.27), readableSignMaterial('77X CHARLOTTE', { bg:'#1f2821', fg:'#ffcf7d', width:512, height:86 }));
    label.position.set(0, 2.72, spec.halfLength + 0.013);
    group.add(label);
  } else {
    rounded(w, 0.68, l, 0.16, paint, 0.64);
    rounded(w - 0.22, estate ? 0.49 : 0.42, estate ? 2.54 : 1.96, 0.17, glass,
      estate ? 1.11 : 1.10, estate ? -0.41 : -0.13);
    rounded(w - 0.37, 0.11, estate ? 2.31 : 1.63, 0.045, paint, estate ? 1.36 : 1.31, estate ? -0.43 : -0.14);
  }
  const wheel = new THREE.CylinderGeometry(bus ? 0.47 : 0.32, bus ? 0.47 : 0.32, bus ? 0.25 : 0.19, 10);
  const hub = new THREE.CylinderGeometry(bus ? 0.26 : 0.17, bus ? 0.26 : 0.17, 0.028, 10);
  for (const side of [-1, 1]) {
    for (const z of [-(bus ? 2.58 : 1.34), bus ? 2.73 : 1.31]) {
      const tire = new THREE.Mesh(wheel, rubber);
      tire.rotation.z = Math.PI / 2;
      tire.position.set(side * (spec.halfWidth - 0.095), bus ? 0.47 : 0.32, z);
      group.add(tire);
      const cap = new THREE.Mesh(hub, alloy);
      cap.rotation.z = Math.PI / 2;
      cap.position.copy(tire.position);
      cap.position.x += side * (bus ? 0.132 : 0.103);
      group.add(cap);
    }
    group.add(box(bus ? 0.32 : 0.38, 0.15, 0.04, lamp, [side * (spec.halfWidth - 0.26), bus ? 0.77 : 0.69, spec.halfLength + 0.018]));
    group.add(box(0.28, 0.14, 0.04, tail, [side * (spec.halfWidth - 0.22), bus ? 0.85 : 0.69, -spec.halfLength - 0.018]));
  }
  mergeGroupByMaterial(group);
  return group;
}

export function buildChesterTraffic(root) {
  const actors = createChesterTrafficState().map(actor => ({ ...actor, mesh: trafficMesh(actor) }));
  for (const actor of actors) root.add(actor.mesh);
  const active = actor => actor.x >= -64 && actor.x <= 88;
  function sync() {
    for (const actor of actors) {
      actor.mesh.visible = active(actor);
      actor.mesh.position.set(actor.x, 0, actor.z);
      actor.mesh.rotation.y = actor.dir * Math.PI / 2;
    }
  }
  sync();
  return {
    obstacleBoxes: () => actors.filter(active).map(actor => volume(actor)),
    snapshot: () => actors.filter(active).map(({ id, kind, x, z, speed, reason, served }) => ({ id, kind, x, z, speed, reason, served })),
    update(delta, context) {
      advanceChesterTraffic(actors, delta, context);
      sync();
    },
  };
}
