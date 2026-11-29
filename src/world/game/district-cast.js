/**
 * Authored cast for the district.
 *
 * Every bookable frontage gets two licensed glTF characters: a walker (walk
 * clip) pacing the outer pavement, and a door host (idle) standing by the door.
 * When that venue is booked for tonight the host switches to the perform clip,
 * so the street shows not just a marquee but someone actually working the room.
 *
 * Each figure wears a different outfit, so a frontage reads as two people
 * rather than one model twice. The crowd behind them is still the instanced
 * procedural rig; each authored figure is a THREE.LOD that falls back to that
 * rig at distance.
 */
import * as THREE from 'three';
import { VENUES } from '../venues.js';
import { CAST_OUTFITS } from './character-catalog.js';
import { createAuthoredFigure, loadAuthoredCharacter } from './characters.js';
import { castSpots } from './district-events.js';
import { createPopulationManager } from './pedestrian-population.js';
import { advanceWalk, walkProfileFor } from './pedestrian-behaviour.js';

export const WALK_SPEED = 0.9;
export const WALK_REACH = 4.2;
export const HOST_OFFSET = 1.5;
/** The host stands beside the door, not in it: the walker paces the door line. */
export const HOST_SIDE = 1.2;

export function createDistrictCast({ root, spots = castSpots(VENUES), profile = 'pc' } = {}) {
  const population = createPopulationManager({ profile });
  const group = new THREE.Group();
  group.name = 'district-cast';
  root?.add(group);
  const walkers = [];
  const hosts = [];
  let focus = { x: 0, z: 0 };
  let last = null;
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
        // Population bookkeeping must never be able to stop a character from
        // existing: if it throws, the figure still renders under the cap-free
        // fallback rather than vanishing from the street.
        try {
          // Take the id from the manager itself: a hand-built string is one typo
          // away from a tier lookup that silently falls back to "authored".
          const resident = population.admit(`walker:${spot.venueId}`, spot.x, spot.z, { seed: index });
          walker.populationId = resident.id;
        } catch (error) {
          console.warn('[population] admit failed', error);
        }
        walker.kind = 'walker';
        walker.spot = spot;
        walker.offset = (index % 2 ? 1 : -1) * WALK_REACH * 0.35;
        walker.direction = index % 2 ? -1 : 1;
        // Every walker gets its own style, pace and stride phase, so the street
        // does not read as one animation played four times.
        walker.behaviour = walkProfileFor(index * 13 + 5);
        walker.pause = 0;
        walker.heading = Math.atan2(walker.direction * spot.dirX, walker.direction * spot.dirZ);
        // Place the walker on its stretch immediately: a figure left at the origin
        // until its first tick reads as a character teleporting into frame.
        walker.lod.position.set(
          spot.x + spot.dirX * walker.offset,
          0,
          spot.z + spot.dirZ * walker.offset,
        );
        walker.lod.rotation.y = walker.heading;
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
        host.lod.rotation.y = Math.atan2(-spot.dirX, -spot.dirZ);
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
    const next = advanceWalk(
      {
        offset: entry.offset,
        direction: entry.direction,
        pause: entry.pause,
        heading: entry.heading,
        dwell: behaviour?.dwell ?? 0,
        dirX: entry.spot.dirX,
        dirZ: entry.spot.dirZ,
      },
      delta,
      {
        reach: WALK_REACH,
        speed: behaviour?.speed ?? 1,
        baseSpeed: WALK_SPEED,
        turn: behaviour?.turn ?? 6,
      },
    );
    entry.offset = next.offset;
    entry.direction = next.direction;
    entry.pause = next.pause;
    entry.heading = next.heading;

    entry.lod.position.set(
      entry.spot.x + entry.spot.dirX * entry.offset,
      0,
      entry.spot.z + entry.spot.dirZ * entry.offset,
    );
    entry.lod.rotation.y = next.heading;

    // Standing at the end of the stretch: idle instead of pacing on the spot.
    entry.mixer.timeScale = next.paused ? 0 : (behaviour?.stride ?? 1);
    if (next.paused) {
      if (entry.role !== 'idle') entry.setRole('idle', { fade: 0.25 });
    } else if (entry.role !== 'walk') {
      entry.setRole('walk', { fade: 0.25 });
    }
  }

  return {
    group,
    get loaded() {
      return walkers.length + hosts.length;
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
     * QA hook: which outfit each figure wears, which clip it plays, how far the
     * clip has advanced, and which representation tier the population manager
     * has put it on. Clip time is sampled so a still frame cannot be mistaken
     * for a working walk cycle.
     */
    debug() {
      return [...walkers, ...hosts].map((entry) => ({
        kind: entry.kind,
        outfit: entry.outfit,
        venueId: entry.venueId ?? entry.spot?.venueId,
        role: entry.role,
        x: Number(entry.lod.position.x.toFixed(2)),
        z: Number(entry.lod.position.z.toFixed(2)),
        clipTime: entry.action ? Number(entry.action.time.toFixed(3)) : null,
        clipRunning: entry.action ? entry.action.isRunning() : null,
        tier: population.residents.find((r) => r.id === entry.populationId)?.tier ?? null,
        visible: entry.lod.visible,
        lodLevel: entry.lod.getCurrentLevel?.() ?? null,
        lodAuto: entry.lod.autoUpdate,
        levelVisible: entry.lod.levels.map((level) => level.object.visible),
        style: entry.behaviour?.style ?? null,
        speed: entry.behaviour?.speed ?? null,
        stride: entry.behaviour?.stride ?? null,
        paused: !!entry.pause && entry.pause > 0,
        heading: entry.heading == null ? null : Number(entry.heading.toFixed(3)),
      }));
    },
    /** Population stats for the HUD/QA: caps, tiers, despawns. */
    debugPopulation() {
      return population.stats();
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

      // Population pass: who is within the despawn radius, who survives the
      // cap, and which representation (authored / proxy / nothing) they use.
      let tiers = new Map();
      try {
        population.update({ x: focus.x, z: focus.z });
        tiers = new Map(population.residents.map((entry) => [entry.id, entry.tier]));
      } catch (error) {
        console.warn('[population] update failed', error);
      }
      const apply = (entry) => {
        const tier = tiers.get(entry.populationId) ?? 0;
        entry.lod.visible = tier < 2;
        if (tier < 2) {
          // Authored characters get their own LOD chain; beyond the near radius
          // the proxy level is pinned so the skinned mesh stops rendering. Level
          // visibility is set directly rather than through setLevel: the pinned
          // level has to survive renderers that never call LOD.update().
          entry.lod.autoUpdate = tier === 0;
          entry.lod.levels.forEach((level, i) => {
            level.object.visible = i === tier;
          });
        }
        return tier;
      };

      walkers.forEach((entry) => {
        const tier = apply(entry);
        if (delta) step(entry, delta);
        if (tier < 2) entry.mixer.update(delta);
      });
      hosts.forEach((entry) => {
        if (apply(entry) < 2) entry.mixer.update(delta);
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
