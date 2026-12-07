/**
 * Authored cast for the district.
 *
 * Every bookable frontage gets two licensed glTF characters: a walker following
 * the venue's pavement to real stops (the door, both block corners), and a door
 * host (idle) standing by the door. When that venue is booked for tonight the
 * host switches to the perform clip, so the street shows not just a marquee but
 * someone actually working the room.
 *
 * Each figure wears a different outfit, so a frontage reads as two people
 * rather than one model twice. The crowd behind them is still the instanced
 * procedural rig; each authored figure is a THREE.LOD that falls back to that
 * rig at distance.
 */
import * as THREE from 'three';
import { VENUES } from '../venues.js';
import { DISTRICT_BUILDINGS } from '../data/district.js';
import { sampleRoute } from '../npc-ai.js';
import { CAST_OUTFITS } from './character-catalog.js';
import { createAuthoredFigure, loadAuthoredCharacter } from './characters.js';
import { castSpots } from './district-events.js';
import {
  TIER,
  createPopulationManager,
  drawnTier,
  tierName,
} from './pedestrian-population.js';
import { advanceRoute, walkProfileFor } from './pedestrian-behaviour.js';
import { buildNpcLook } from './character-2026.js';
import {
  npcBridgeStats,
  npcLook,
  npcMotionFor,
  npcScaleFor,
  npcShouldAnimate,
  registerNpcLookBuilder,
  stepNpcMotion,
} from './npc-look-bridge.js';

// Hand Human Reality to the bridge. Done here, not in the bridge itself, because
// character-2026 reads avatar-config at module scope and avatar-config reaches
// crowd-figures through player-identity: a static import in the bridge is a
// cycle, and this module is outside it.
registerNpcLookBuilder(buildNpcLook);
import { lineRoute, nextStop, venueWalkRoute } from './pedestrian-routes.js';

export const WALK_SPEED = 0.9;

/**
 * Per-figure build and stance variation.
 *
 * The authored glTF figures share two outfits across eight frontages, which made
 * the same body appear twice on one pavement. Height, shoulder build and a small
 * rest-pose yaw now come from the same instance seed, so two people in the same
 * jacket still read as two people up close.
 */
function buildVariation(seed) {
  const rand = (salt) => {
    const value = Math.sin((seed + 1) * 12.9898 + salt * 78.233) * 43758.5453;
    return value - Math.floor(value);
  };
  const height = 0.955 + rand(3) * 0.085;
  return {
    height,
    girth: 0.97 + rand(11) * 0.06,
    yaw: (rand(23) - 0.5) * 0.22,
  };
}
export const HOST_OFFSET = 1.5;
/** The host stands beside the door, not in it: the walker passes on the pavement. */
export const HOST_SIDE = 1.2;
/** How far a fallback beat runs either side of the spot when a venue has no footprint. */
export const FALLBACK_BEAT = 6;

export function createDistrictCast({ root, spots = castSpots(VENUES), profile = 'pc', navGraph = null } = {}) {
  const population = createPopulationManager({ profile });
  const group = new THREE.Group();
  group.name = 'district-cast';
  root?.add(group);
  const walkers = [];
  const hosts = [];
  const venueById = new Map(VENUES.map((venue) => [venue.id, venue]));
  const buildingById = new Map(DISTRICT_BUILDINGS.map((building) => [building.id, building]));
  let focus = { x: 0, z: 0 };
  let last = null;
  let frame = 0;
  let disposed = false;
  let booked = [];
  let ready = false;
  // Captured, not swallowed: if the cast fails to build, QA must be able to read
  // the actual exception instead of an empty scene.
  let failure = null;

  // One stalled glTF fetch used to hold the whole cast pending forever, with no
  // error to read. Each outfit now settles independently and on a deadline, and
  // every failure is recorded instead of being swallowed.
  const rejections = [];
  // A hang guard, not a latency budget: each outfit is ~950 KB and the preview
  // proxy delivers that in ~2 s, so anything under ~30 s would cancel a load
  // that was going to succeed.
  const LOAD_DEADLINE_MS = 45000;
  const withDeadline = (id, promise) =>
    Promise.race([
      promise,
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error(`timed out after ${LOAD_DEADLINE_MS} ms`)), LOAD_DEADLINE_MS);
      }),
    ]).catch((error) => {
      rejections.push({ outfit: id, message: error?.message || String(error) });
      console.warn(`[district] outfit ${id} unavailable`, error);
      return null;
    });

  /**
   * The pavement this venue's walker uses: the graph's answer when it has one,
   * the authored frontage otherwise, and a straight beat if the venue has no
   * footprint at all.
   */
  function routeFor(spot) {
    const venue = venueById.get(spot.venueId) || null;
    const building = buildingById.get(spot.venueId) || null;
    return (
      venueWalkRoute({ venueId: spot.venueId, entrance: venue?.entrance || null, building, graph: navGraph }) ||
      lineRoute({
        id: `${spot.venueId}:beat`,
        a: { x: spot.x - spot.dirX * FALLBACK_BEAT, z: spot.z - spot.dirZ * FALLBACK_BEAT },
        b: { x: spot.x + spot.dirX * FALLBACK_BEAT, z: spot.z + spot.dirZ * FALLBACK_BEAT },
      })
    );
  }

  Promise.all(CAST_OUTFITS.map((id) => withDeadline(id, loadAuthoredCharacter(id))))
    .then((resources) => {
      if (disposed) return;
      const available = resources.filter(Boolean);
      if (!available.length) {
        throw new Error(`no authored outfits loaded: ${rejections.map((r) => `${r.outfit}: ${r.message}`).join('; ')}`);
      }
      spots.forEach((spot, index) => {
        const walkerResource = available[index % available.length];
        const hostResource = available[(index + 1) % available.length];

        const walker = createAuthoredFigure({
          resource: walkerResource,
          proxySeed: 5 + index,
          role: 'walk',
        });
        group.add(walker.lod);
        walker.kind = 'walker';
        walker.spot = spot;
        // Build and stance: identical bodies next to each other are the clearest
        // "same asset twice" tell at walking distance.
        // Human Reality: this walker's body comes from the same seeded look
        // every reload, not from a per-build random draw.
        walker.identityId = `cast:walker:${spot.venueId}`;
        walker.identity = npcLook(walker.identityId, { role: 'walker' });
        const baseBuild = buildVariation(index * 7 + 2);
        const lookScale = npcScaleFor(walker.identity);
        const walkerBuild = { ...baseBuild, height: lookScale.height, girth: lookScale.girth };
        walker.lod.scale.set(walkerBuild.girth, walkerBuild.height, walkerBuild.girth);
        walker.build = walkerBuild;
        walker.motion = npcMotionFor(walker.identityId, { state: 'walk' });
        // Every walker gets its own style, pace, stride phase and destination
        // order, so the street does not read as one animation played four times.
        const seed = index * 13 + 5;
        walker.seed = seed;
        walker.behaviour = walkProfileFor(seed);
        walker.route = routeFor(spot);
        const doorStop = walker.route.stops.find((stop) => stop.id === 'door');
        walker.distance =
          ((doorStop?.along ?? walker.route.length * 0.25) + index * 2.4) % walker.route.length;
        walker.stop = nextStop(walker.route, walker.distance, seed);
        walker.pause = 0;
        // Place the walker on its route immediately: a figure left at the origin
        // until its first tick reads as a character teleporting into frame.
        const spawn = sampleRoute(walker.route.points, walker.distance);
        walker.heading = spawn.heading;
        walker.lod.position.set(spawn.x, 0, spawn.z);
        walker.lod.rotation.y = spawn.heading + walkerBuild.yaw;
        // Population bookkeeping must never be able to stop a character from
        // existing: if it throws, the figure still renders under the cap-free
        // fallback rather than vanishing from the street.
        try {
          // Take the id from the manager itself: a hand-built string is one typo
          // away from a tier lookup that silently falls back to "authored".
          const resident = population.admit(`walker:${spot.venueId}`, spawn.x, spawn.z, { seed });
          walker.populationId = resident.id;
        } catch (error) {
          console.warn('[population] admit failed', error);
        }
        walkers.push(walker);

        const host = createAuthoredFigure({
          resource: hostResource,
          proxySeed: 21 + index,
          role: 'idle',
        });
        host.lod.position.set(
          spot.x - spot.dirX * HOST_OFFSET - spot.dirZ * HOST_SIDE,
          0,
          spot.z - spot.dirZ * HOST_OFFSET + spot.dirX * HOST_SIDE,
        );
        host.identityId = `cast:host:${spot.venueId}`;
        host.identity = npcLook(host.identityId, { role: 'host' });
        const hostBase = buildVariation(index * 5 + 19);
        const hostScale = npcScaleFor(host.identity);
        const hostBuild = { ...hostBase, height: hostScale.height, girth: hostScale.girth };
        host.lod.scale.set(hostBuild.girth, hostBuild.height, hostBuild.girth);
        host.build = hostBuild;
        host.motion = npcMotionFor(host.identityId, { state: 'idle' });
        host.lod.rotation.y = Math.atan2(-spot.dirX, -spot.dirZ) + hostBuild.yaw;
        group.add(host.lod);
        try {
          const resident = population.admit(`host:${spot.venueId}`, host.lod.position.x, host.lod.position.z, { seed: 40 + index });
          host.populationId = resident.id;
        } catch (error) {
          console.warn('[population] admit failed', error);
        }
        host.kind = 'host';
        host.venueId = spot.venueId;
        hosts.push(host);
      });
      ready = true;
      applyBooked();
    })
    .catch((error) => {
      failure = {
        message: error?.message || String(error),
        name: error?.name || 'Error',
        stack: String(error?.stack || '').split('\n').slice(0, 5),
      };
      console.error('[district] authored cast failed', error);
    });

  function applyBooked() {
    hosts.forEach((host) => {
      const shouldPerform = booked.includes(host.venueId);
      host.setRole(shouldPerform ? 'perform' : 'idle');
    });
  }

  function step(entry, delta) {
    const behaviour = entry.behaviour;
    const next = advanceRoute(
      {
        distance: entry.distance,
        destination: entry.stop.along,
        pause: entry.pause,
        heading: entry.heading,
        dwell: behaviour?.dwell ?? 0,
      },
      delta,
      {
        route: entry.route.points,
        length: entry.route.length,
        speed: behaviour?.speed ?? 1,
        baseSpeed: WALK_SPEED,
        turn: behaviour?.turn ?? 6,
      },
    );
    entry.distance = next.distance;
    entry.pause = next.pause;
    entry.heading = next.heading;
    // Standing at a stop: pick the next real destination now, and hold until the
    // dwell is over. Choosing on arrival is what makes the walk a route rather
    // than a there-and-back loop the figure can never leave.
    if (next.arrived) entry.stop = nextStop(entry.route, entry.distance, entry.seed);

    entry.lod.position.set(next.x, 0, next.z);
    // The rest-pose yaw is added on top of the route heading, so the figure still
    // walks where the route says while its shoulders are not square to the path.
    entry.lod.rotation.y = next.heading + (entry.build?.yaw ?? 0);

    // The population decides tiers from where a body is now: a walker 20 m down
    // the frontage must not still be tiered from its doorway.
    if (entry.populationId) population.move(entry.populationId, next.x, next.z);

    // Standing at a stop: idle instead of pacing on the spot. The motion engine
    // owns the decision now: it knows the speed band each transition needs, so a
    // walker cannot snap into a walk from standstill and a pause from a run is
    // rejected with a reason instead of being applied blindly.
    const speed = next.paused ? 0 : (behaviour?.speed ?? 1) * WALK_SPEED;
    const desired = next.paused ? 'idle' : 'walk';
    const motion = entry.motion ? stepNpcMotion(entry.identityId, { desired, speed, dt: delta }) : null;
    const allowed = motion ? motion.decision.allowed : true;
    const state = motion ? motion.state : desired;
    entry.mixer.timeScale = next.paused ? 0 : (behaviour?.stride ?? 1);
    if (allowed) {
      const fade = motion?.decision.blend ?? 0.25;
      if (state === 'idle' && entry.role !== 'idle') entry.setRole('idle', { fade });
      else if (state === 'walk' && entry.role !== 'walk') entry.setRole('walk', { fade });
    }
  }

  return {
    group,
    get loaded() {
      return walkers.length + hosts.length;
    },
    /** How many AnimationMixer instances the cast is actually driving. */
    get mixers() {
      return [...walkers, ...hosts].filter((entry) => entry.mixer).length;
    },
    get ready() {
      return ready;
    },
    /** The exception that stopped the cast, or null. */
    get error() {
      return failure;
    },
    /** Per-outfit load failures, so a partial cast is explainable. */
    get rejections() {
      return rejections.map((entry) => ({ ...entry }));
    },
    /**
     * QA hook: which outfit each figure wears, which clip it plays, how far it
     * has walked, and which representation is actually on screen. `tier` is the
     * population's decision; `drawn` is the visible level, read from the LOD
     * itself. `getCurrentLevel()` is deliberately not reported: it stays stale
     * whenever the cast pins a level by visibility.
     */
    debug() {
      return [...walkers, ...hosts].map((entry) => {
        const drawn = drawnTier(entry.lod);
        return {
          kind: entry.kind,
          outfit: entry.outfit,
          venueId: entry.venueId ?? entry.spot?.venueId,
          role: entry.role,
          x: Number(entry.lod.position.x.toFixed(2)),
          z: Number(entry.lod.position.z.toFixed(2)),
          clipTime: entry.action ? Number(entry.action.time.toFixed(3)) : null,
          clipRunning: entry.action ? entry.action.isRunning() : null,
          tier: population.tierOf(entry.populationId),
          drawnTier: drawn,
          drawn: tierName(drawn),
          visible: entry.lod.visible,
          lodAuto: entry.lod.autoUpdate,
          levelVisible: entry.lod.levels.map((level) => level.object.visible),
          route: entry.route?.id ?? null,
          routeSource: entry.route?.source ?? 'authored',
          routeNodes: entry.route?.nodes?.length ?? 0,
          // The polyline the figure is walking, so QA can check the rendered position
          // lies on it instead of trusting the route id.
          routePoints: entry.route?.points ?? null,
          routeLength: entry.route ? Number(entry.route.length.toFixed(2)) : null,
          stop: entry.stop?.id ?? null,
          distance: entry.route ? Number(entry.distance.toFixed(2)) : null,
          style: entry.behaviour?.style ?? null,
          speed: entry.behaviour?.speed ?? null,
          stride: entry.behaviour?.stride ?? null,
          paused: !!entry.pause && entry.pause > 0,
          heading: entry.heading == null ? null : Number(entry.heading.toFixed(3)),
          // Human Reality + motion engine wiring, readable by QA.
          identityId: entry.identityId ?? null,
          npcSkin: entry.identity?.palette?.skin ?? null,
          npcHair: entry.identity?.palette?.hair ?? null,
          npcHairShape: entry.identity?.palette?.hairShape ?? null,
          motionState: entry.motion?.state ?? null,
        };
      });
    },
    /** Population stats for the HUD/QA: caps, tiers, despawns. */
    debugPopulation() {
      return population.stats();
    },
    /** Proof the Human Reality / motion bridge is running: builds and steps. */
    debugBridge() {
      return npcBridgeStats();
    },
    /** Motion frame counter, so a low profile can be shown to update less. */
    get frames() {
      return frame;
    },
    /** Which profile caps this cast (pc, medium, low, mobile, ultra). */
    setProfile(next) {
      population.setProfile(next);
    },
    /** Player position drives spawn, despawn and tier selection. */
    setFocus(x, z) {
      focus = { x, z };
    },
    /** Tonight's booked venues: their door hosts dance instead of idling. */
    setBooked(venueIds = []) {
      const next = [...venueIds].sort();
      if (next.join(',') === booked.join(',')) return;
      booked = next;
      applyBooked();
    },
    animate(time) {
      const delta = last == null ? 0 : Math.min(0.06, Math.max(0, time - last));
      last = time;
      if (!ready) return;
      frame += 1;
      // Detail tier: a lower profile animates every second or third frame, and
      // hits the same validated transition table when it does run.
      const animateFrame = npcShouldAnimate(profile, frame);

      // Population pass: who is within the despawn radius, who survives the
      // cap, and which representation (authored / proxy / nothing) they use.
      try {
        population.update({ x: focus.x, z: focus.z });
      } catch (error) {
        console.warn('[population] update failed', error);
      }
      const apply = (entry) => {
        const tier = population.tierOf(entry.populationId) ?? TIER.AUTHORED;
        entry.lod.visible = tier < TIER.HIDDEN;
        if (tier < TIER.HIDDEN) {
          // Authored characters get their own LOD chain; beyond the near radius
          // the proxy level is pinned so the skinned mesh stops rendering. Level
          // visibility is set directly rather than through setLevel: the pinned
          // level has to survive renderers that never call LOD.update().
          entry.lod.autoUpdate = tier === TIER.AUTHORED;
          entry.lod.levels.forEach((level, i) => {
            level.object.visible = i === tier;
          });
        }
        return tier;
      };

      walkers.forEach((entry) => {
        const tier = apply(entry);
        if (delta) step(entry, delta);
        if (tier < TIER.HIDDEN && animateFrame) entry.mixer.update(delta);
      });
      hosts.forEach((entry) => {
        if (apply(entry) < TIER.HIDDEN && animateFrame) entry.mixer.update(delta);
      });
    },
    dispose() {
      disposed = true;
      [...walkers, ...hosts].forEach((entry) => entry.mixer.stopAllAction());
      walkers.length = 0;
      hosts.length = 0;
      group.removeFromParent();
    },
  };
}
