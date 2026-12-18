import { crossingOccupied, pedestrianDriverCue } from './street-right-of-way.js';
/**
 * Ambient city life: signal-aware traffic and pedestrians on sidewalk routes.
 *
 * Cars run through `traffic-ai.js`, which owns signals, spacing, cornering and
 * avoidance. This file only builds meshes, copies the simulated transforms and
 * lights the correct signal lens. Pedestrians still use the NPC behaviour layer.
 */
import * as THREE from 'three';
import { animateAvatar, box, castAvatarConfig, makeAvatar, material, mergeGroupByMaterial } from './meshes.js';
import { CHARACTERS } from '../data/cast.js';
import { citizenSnapshot, createCitizen, initialRouteDistance, planConversations, stepCitizen } from '../npc-ai.js';
import { createTrafficAI } from '../traffic-ai.js';
import { graphLaneRoute } from './nav-graph.js';
import { pedestrianWalkRoute } from './pedestrian-routes.js';

function makeCar(color, { taxi = false, kind = 'car' } = {}) {
  const group = new THREE.Group();
  const paint = material(color, { roughness: 0.32, metalness: 0.5 });
  const tall = kind === 'shuttle' || kind === 'delivery';
  group.name=kind === 'shuttle' ? 'district-city-bus' : kind === 'delivery' ? 'district-delivery-van' : 'district-city-sedan';
  group.userData.trafficKind=kind;
  group.add(box(1.9, tall ? 1.45 : .72, 4.3, paint, [0, tall ? .93 : .62, 0]));
  const sight=material('#344b5d',{roughness:.2,metalness:.34});
  if(tall){
    group.add(box(1.67, .50, kind==='shuttle'?3.95:1.28,sight,[0,1.87,kind==='shuttle'?.01:1.24]));
    group.add(box(1.70,.07, kind==='shuttle'?3.95:1.28,paint,[0,2.11,kind==='shuttle'?.01:1.24]));
    group.add(box(1.85,.10,4.25,new THREE.MeshBasicMaterial({color:kind==='shuttle'?'#67a9ce':'#e8b463'}),[0,.88,0]));
    if(kind==='shuttle')for(const z of [-1.36,-.46,.46,1.36])for(const x of [-.86,.86])
      group.add(box(.036,.50,.065,paint,[x,1.87,z]));
    if(kind==='delivery')group.add(box(1.72,.70,2.3,paint,[0,1.68,-.83]));
  }else group.add(box(1.72, 0.52, 2.1,sight,[0,1.2,-.1]));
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
  mergeGroupByMaterial(group);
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

const SIGNAL_ON = { red: '#ff5f4a', amber: '#f0c94a', green: '#7cf6c9' };
const SIGNAL_OFF = { red: '#3a1613', amber: '#3a3314', green: '#12352b' };

function paintSignals(heads, states) {
  const byId = new Map(states.map((state) => [state.id, state]));
  heads.forEach((head) => {
    const info = head.userData?.trafficLight;
    if (!info?.materials) return;
    const state = byId.get(info.intersectionId) || { z: 'red', x: 'red' };
    const active = info.axis === 'x' ? state.x : state.z;
    ['red', 'amber', 'green'].forEach((key) => {
      info.materials[key].color.set(key === active ? SIGNAL_ON[key] : SIGNAL_OFF[key]);
    });
  });
}

export function createTraffic({
  scene,
  lanes = [],
  routes = [],
  navGraph = null,
  density = 1,
  hour = 21,
  intersections = [],
  signalHeads = [],
  crossings = [],
} = {}) {
  const peds = [];
  const root = new THREE.Group();
  root.name = 'district-traffic';
  scene.add(root);

  // Cars follow the road layer of the same graph the crowd walks, keeping the
  // two populations on separate layers: a vehicle never routes over a pavement,
  // and the authored lane is the fallback when the graph cannot answer a leg.
  const routedLanes = lanes.map((lane) => {
    const route = graphLaneRoute(navGraph, { id: lane.id, points: lane.points });
    return {
      ...lane,
      points: route ? route.points : lane.points,
      routeSource: route ? route.source : 'authored',
      routeLength: route ? route.length : null,
    };
  });
  const laneSource = new Map(routedLanes.map((lane) => [lane.id, lane.routeSource]));

  const ai = createTrafficAI({ lanes: routedLanes, intersections, density });
  const carMeshes = ai.cars.map((car) => {
    const mesh = makeCar(CAR_COLORS[(car.laneIndex + car.index) % CAR_COLORS.length], {
      taxi: car.laneIndex === 1 && car.index === 0,
      kind: car.index===0&&car.laneIndex===0?'shuttle':car.index===0&&car.laneIndex===2?'delivery':'car',
    });
    mesh.position.set(car.x, 0, car.z);
    mesh.rotation.y = car.heading;
    root.add(mesh);
    return { car, mesh };
  });

  const avatarPool = CHARACTERS.filter((character) => character.id !== 'maya-osei' && character.id !== 'zara-kade');
  routes.forEach((route, routeIndex) => {
    // The crowd walks the navigation graph where it can answer and the authored
    // loop where it cannot — the same contract the venue walkers follow. A beat
    // with no points has nothing to walk and is skipped.
    const walkRoute = pedestrianWalkRoute({ route, graph: navGraph });
    if (!walkRoute) return;
    const walked = { ...route, points: walkRoute.points };
    const count = Math.max(1, Math.round((route.count || 1) * Math.max(0.5, density)));
    for (let i = 0; i < count; i += 1) {
      const character = avatarPool[(routeIndex * 2 + i) % avatarPool.length] || CHARACTERS[0];
      const citizen = createCitizen({
        id: `${route.id}-${i}`,
        name: CIVILIAN_NAMES[(routeIndex * 3 + i) % CIVILIAN_NAMES.length],
        role: route.label || character.role || 'Local',
        route: walked.points,
        speed: (route.speed || 1.2) * (routeIndex===3 && i===0 ? 1.71 : 0.92 + i * 0.06),
        distance: initialRouteDistance(walked, hour, i),
        schedule: route.schedule || [],
        barks: route.barks || [],
        anchor: route.place || null,
        seed: routeIndex * 31 + i,
      });
      const mesh = makeAvatar(castAvatarConfig(character), { scale: 0.96, simple: true });
      root.add(mesh);
      peds.push({ citizen, mesh, phase: routeIndex * 1.7 + i, route: walkRoute });
    }
  });

  let time = 0;
  let pairTimer = 0;
  let signalKey = '';
  const walkers = peds.map((ped) => ped.citizen);
  const crossingWalkers=crossings.map((zone,index)=>{
    const mesh=makeAvatar(castAvatarConfig(avatarPool[index]??CHARACTERS[0]),{ scale:.96,simple:true });
    root.add(mesh);
    return { zone,mesh,x:zone.x,z:zone.nearZ,dir:1,active:false,pause:3,attentionUntil:0 };
  });

  function updateCrossings(delta,context){
    if(!crossingWalkers.length)return;
    const boxes=ai.obstacleBoxes(), dt=Math.min(.1,Math.max(0,delta));
    const signals=ai.signalSnapshot();
    for(const walker of crossingWalkers){
      const {zone,mesh}=walker;
      const cue=pedestrianDriverCue(walker,context.streetDriver,context.horn);
      if(cue){walker.attention=cue;walker.attentionUntil=time+(cue.reason==='horn'?1.4:.18);}
      const payingAttention=walker.attentionUntil>time;
      const van=context.van;
      const vanAtCrossing=van&&Math.abs(van.x-zone.x)<zone.halfWidth+2.5&&
        van.z>zone.nearZ-1.1&&van.z<zone.farZ+1.1;
      if(!walker.active){
        walker.pause=Math.max(0,walker.pause-dt);
        const signal=signals.find(signal=>signal.id===zone.intersectionId);
        // Only begin on the opposing green; wait at the curb if someone
        // is still driving across the marked lane.
        walker.active=walker.pause<=0&&signal?.x==='red'&&signal?.z==='green'&&
          !payingAttention&&!vanAtCrossing&&!crossingOccupied(boxes,zone);
      }else{
        const end=walker.dir>0?zone.farZ:zone.nearZ;
        walker.z+=walker.dir*Math.min(Math.abs(end-walker.z),dt*1.78);
        if(Math.abs(end-walker.z)<1e-5){walker.dir*=-1;walker.active=false;walker.pause=10;}
      }
      mesh.position.set(walker.x,walker.active?.035:.11,walker.z);
      mesh.rotation.y=payingAttention&&!walker.active?walker.attention.heading:walker.dir>0?0:Math.PI;
      animateAvatar(mesh,{speed:walker.active?2.6:0,time});
    }
  }

  function syncCars() {
    carMeshes.forEach(({ car, mesh }) => {
      mesh.position.set(car.x, 0, car.z);
      mesh.rotation.y = car.heading;
    });
  }

  function syncSignals(states) {
    const key = states.map((state) => `${state.id}:${state.z}:${state.x}`).join('|');
    if (key === signalKey) return;
    signalKey = key;
    paintSignals(signalHeads, states);
  }

  function update(delta, context = {}) {
    time += delta;
    const hourNow = context.hour ?? 21;
    const obstacles = context.obstacles || [];
    // In rain the sidewalk hurries and fewer pairs stop to chat.
    const rain = Math.max(0, Math.min(1, Number(context.weather?.rain) || 0));
    const pace = 1 + rain * 0.18;
    updateCrossings(delta, context);
    const activeCrossings=crossingWalkers.filter(walker=>walker.active);
    const streetSignals=ai.signalSnapshot();
    const protectedCrossings=crossingWalkers.filter(walker=>walker.active||
      streetSignals.some(signal=>signal.id===walker.zone.intersectionId&&signal.x==='red'));
    ai.update(delta, {
      van: context.van || null,
      // Only on foot: while driving, the van itself is the solid body.
      player: context.playerOnFoot ? context.player || null : null,
      peds: [...walkers.map((citizen) => citizen.position), ...activeCrossings],
      crossings:protectedCrossings.map(walker=>walker.zone),
      obstacles,
    });
    syncCars();
    syncSignals(ai.signalSnapshot());

    // Look for new sidewalk conversations a few times a second. Pairing is
    // deterministic and shared, so both pedestrians stop and face each other.
    pairTimer += delta;
    if (pairTimer >= 0.75) {
      pairTimer = 0;
      planConversations(walkers, {
        now: time,
        player: context.player || null,
        chance: rain > 0.35 ? 0.18 : 0.45,
        maxPairs: rain > 0.6 ? 1 : 2,
      });
    }
    peds.forEach((ped) => {
      const result = stepCitizen(ped.citizen, {
        delta,
        hour: hourNow,
        player: context.player || null,
        van: context.van || null,
        others: walkers,
        obstacles,
        now: time + ped.phase,
        speedScale: pace,
      });
      const citizen = ped.citizen;
      const cue=pedestrianDriverCue(citizen.position,context.streetDriver,context.horn);
      if(cue)ped.driverReaction={...cue,until:time+(cue.reason==='horn'?1.4:.18)};
      const reaction=ped.driverReaction?.until>time?ped.driverReaction:null;
      // Keep to the established graph lane while reacting: someone already
      // crossing should finish crossing, not stop in front of the car.
      const look=reaction?Math.atan2(Math.sin(reaction.heading-citizen.yaw),Math.cos(reaction.heading-citizen.yaw)):0;
      ped.mesh.position.set(citizen.position.x, 0, citizen.position.z);
      ped.mesh.rotation.y = citizen.yaw+Math.max(-.5,Math.min(.5,look));
      animateAvatar(ped.mesh, {
        speed: citizen.state === 'walk' ? citizen.speed * 2.4 * pace : 0,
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
    carMeshes.length = 0;
    peds.length = 0;
  }

  // Place every actor once so the first rendered frame is already populated.
  update(0);
  syncSignals(ai.signalSnapshot());

  return {
    root,
    cars: carMeshes,
    peds,
    ai,
    update,
    dispose,
    get count() {
      return {
        cars: carMeshes.length,
        peds: peds.length,
        chatting: peds.filter((ped) => ped.citizen.conversation).length,
        waiting: ai.cars.filter((car) => car.waiting).length,
      };
    },
    vehicleSnapshot(limit = 8) {
      // The source travels with the car, so QA can tell a graph lane from an
      // authored one per vehicle rather than trusting the lane list.
      return ai.vehicleSnapshot(limit).map((car) => ({
        ...car,
        routeSource: laneSource.get(car.lane) ?? null,
      }));
    },
    /** Which route each lane drives, and the graph weights behind it. */
    laneSnapshot() {
      return routedLanes.map((lane) => ({
        id: lane.id,
        source: lane.routeSource,
        length: lane.routeLength == null ? null : Number(lane.routeLength.toFixed(1)),
        points: lane.points.length,
      }));
    },
    signalSnapshot() {
      return ai.signalSnapshot();
    },
    obstacleBoxes() {
      return ai.obstacleBoxes();
    },
    snapshot() {
      // Each pedestrian reports which route it walks, so QA can tell a graph
      // walk from an authored fallback without reading the scene.
      return [...peds.map((ped) => ({
        ...citizenSnapshot(ped.citizen),
        driverReaction:ped.driverReaction?.until>time?ped.driverReaction.reason:null,
        route: ped.route.id,
        routeSource: ped.route.source,
        routeLength: Number(ped.route.length.toFixed(2)),
      })),...crossingWalkers.map(w=>({id:w.zone.id,x:w.x,z:w.z,state:w.active?'crossing':'curb',
        route:w.zone.id,routeSource:'marked-crosswalk',routeLength:w.zone.farZ-w.zone.nearZ}))];
    },
  };
}
