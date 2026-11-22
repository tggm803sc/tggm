/**
 * Ambient city life: traffic on closed lane loops and pedestrians on sidewalk
 * routes.
 *
 * The motion uses the same `sampleLoop` maths the navigation tests exercise, so
 * a car that passes a regression test is a car that drives the road.
 */
import * as THREE from 'three';
import { sampleLoop } from '../data/district.js';
import { animateAvatar, box, castAvatarConfig, makeAvatar, material } from './meshes.js';
import { CHARACTERS } from '../data/cast.js';
import { citizenSnapshot, createCitizen, initialRouteDistance, planConversations, stepCitizen } from '../npc-ai.js';

function makeCar(color, { taxi = false } = {}) {
  const group = new THREE.Group();
  const paint = material(color, { roughness: 0.32, metalness: 0.5 });
  group.add(box(1.9, 0.72, 4.3, paint, [0, 0.62, 0]));
  group.add(box(1.72, 0.52, 2.1, material('#10161d', { roughness: 0.2, metalness: 0.6 }), [0, 1.2, -0.1]));
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 10);
  const wheelMat = material('#0d0f12', { roughness: 0.95 });
  [[-0.92, 1.3], [0.92, 1.3], [-0.92, -1.32], [0.92, -1.32]].forEach(([x, z]) => {
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, 0.32, z);
    group.add(wheel);
  });
  const head = new THREE.MeshBasicMaterial({ color: '#ffe9c4' });
  const tail = new THREE.MeshBasicMaterial({ color: '#ff4b3a' });
  [-0.62, 0.62].forEach((x) => {
    group.add(box(0.32, 0.16, 0.06, head, [x, 0.7, 2.12]));
    group.add(box(0.28, 0.14, 0.06, tail, [x, 0.7, -2.12]));
  });
  if (taxi) {
    group.add(box(0.7, 0.22, 0.34, new THREE.MeshBasicMaterial({ color: '#ffe6b0' }), [0, 1.58, 0.1]));
  }
  return group;
}

const CAR_COLORS = ['#3d4a5a', '#6b3038', '#2f4a44', '#4a4550', '#2a3440', '#5a4a33', '#39424e'];

// Crowd identities are deliberately separate from the story cast: a pedestrian
// must never be a duplicate of Tariq or Zara.
const CIVILIAN_NAMES = [
  'Andre Whitlock',
  'Priya Raman',
  'Moe Delgado',
  'Sasha Ilori',
  'Devon Pike',
  'Ruth Okafor',
  'Cal Munro',
  'Ines Barros',
  'Tobias Lund',
  'Nia Fontaine',
  'Omar Haddad',
  'Kit Vance',
];

export function createTraffic({ scene, lanes = [], routes = [], density = 1, hour = 21 } = {}) {
  const cars = [];
  const peds = [];
  const root = new THREE.Group();
  root.name = 'district-traffic';
  scene.add(root);

  lanes.forEach((lane, laneIndex) => {
    const count = Math.max(1, Math.round((lane.cars || 1) * density));
    const length = sampleLoop(lane.points, 0)?.length || 1;
    for (let i = 0; i < count; i += 1) {
      const mesh = makeCar(CAR_COLORS[(laneIndex + i) % CAR_COLORS.length], { taxi: laneIndex === 1 && i === 0 });
      root.add(mesh);
      cars.push({
        mesh,
        points: lane.points,
        speed: (lane.speed || 8) * (0.85 + ((i * 0.17) % 0.3)),
        distance: (length / count) * i + laneIndex * 7,
      });
    }
  });

  const avatarPool = CHARACTERS.filter((character) => character.id !== 'maya-osei' && character.id !== 'zara-kade');
  routes.forEach((route, routeIndex) => {
    const count = Math.max(1, Math.round((route.count || 1) * Math.max(0.5, density)));
    for (let i = 0; i < count; i += 1) {
      const character = avatarPool[(routeIndex * 2 + i) % avatarPool.length] || CHARACTERS[0];
      const citizen = createCitizen({
        id: `${route.id}-${i}`,
        name: CIVILIAN_NAMES[(routeIndex * 3 + i) % CIVILIAN_NAMES.length],
        role: route.label || character.role || 'Local',
        route: route.points,
        speed: (route.speed || 1.2) * (0.92 + i * 0.06),
        distance: initialRouteDistance(route, hour, i),
        schedule: route.schedule || [],
        barks: route.barks || [],
        anchor: route.place || null,
        seed: routeIndex * 31 + i,
      });
      const mesh = makeAvatar(castAvatarConfig(character), { scale: 0.96 });
      root.add(mesh);
      peds.push({ citizen, mesh, phase: routeIndex * 1.7 + i });
    }
  });

  let time = 0;
  let pairTimer = 0;

  function update(delta, context = {}) {
    time += delta;
    const hour = context.hour ?? 21;
    const obstacles = context.obstacles || [];
    const others = peds.map((ped) => ped.citizen);
    // Look for new sidewalk conversations a few times a second. Pairing is
    // deterministic and shared, so both pedestrians stop and face each other.
    pairTimer += delta;
    if (pairTimer >= 0.75) {
      pairTimer = 0;
      planConversations(others, { now: time, player: context.player || null });
    }
    cars.forEach((car) => {
      car.distance += car.speed * delta;
      const point = sampleLoop(car.points, car.distance);
      if (!point) return;
      car.mesh.position.set(point.x, 0, point.z);
      car.mesh.rotation.y = point.heading;
    });
    peds.forEach((ped) => {
      const result = stepCitizen(ped.citizen, {
        delta,
        hour,
        player: context.player || null,
        van: context.van || null,
        others,
        obstacles,
        now: time + ped.phase,
      });
      const citizen = ped.citizen;
      ped.mesh.position.set(citizen.position.x, 0, citizen.position.z);
      ped.mesh.rotation.y = citizen.yaw;
      animateAvatar(ped.mesh, {
        speed: citizen.state === 'walk' ? citizen.speed * 2.4 : 0,
        time: time + ped.phase,
        talking: citizen.state === 'talk',
      });
      if (result.greeting && context.onGreeting) context.onGreeting(result.greeting, citizen);
    });
  }

  function dispose() {
    scene.remove(root);
    root.traverse((node) => {
      if (node.geometry) node.geometry.dispose();
      if (node.material) {
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        materials.forEach((mat) => mat.dispose());
      }
    });
    cars.length = 0;
    peds.length = 0;
  }

  // Place every actor once so the first rendered frame is already populated.
  update(0);

  return {
    root,
    cars,
    peds,
    update,
    dispose,
    get count() {
      return {
        cars: cars.length,
        peds: peds.length,
        chatting: peds.filter((ped) => ped.citizen.conversation).length,
      };
    },
    snapshot() {
      return peds.map((ped) => citizenSnapshot(ped.citizen));
    },
  };
}
