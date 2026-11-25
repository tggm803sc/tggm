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

export { CAST_OUTFITS };
/** The outfit the first cast figure wears; later figures cycle through the set. */
export const CAST_CHARACTER = CAST_OUTFITS[0];
export const WALK_SPEED = 0.9;
export const WALK_REACH = 4.2;
export const HOST_OFFSET = 1.5;

const outfitAt = (index) => CAST_OUTFITS[((index % CAST_OUTFITS.length) + CAST_OUTFITS.length) % CAST_OUTFITS.length];

export function createDistrictCast({ root, spots = castSpots(VENUES) } = {}) {
  const group = new THREE.Group();
  group.name = 'district-cast';
  root?.add(group);
  const walkers = [];
  const hosts = [];
  let last = null;
  let disposed = false;
  let booked = [];
  let ready = false;
  let loaded = 0;

  Promise.all(
    CAST_OUTFITS.map((id) => loadAuthoredCharacter(id).catch((error) => {
      console.warn(`[district] outfit ${id} unavailable`, error);
      return null;
    })),
  )
    .then((resources) => {
      if (disposed) return;
      const available = resources.filter(Boolean);
      if (!available.length) throw new Error('no authored outfits loaded');
      spots.forEach((spot, index) => {
        const walkerResource = available[index % available.length];
        const hostResource = available[(index + 1) % available.length];

        const walker = createAuthoredFigure({
          resource: walkerResource,
          proxySeed: 5 + index,
          role: 'walk',
        });
        group.add(walker.lod);
        walker.spot = spot;
        walker.offset = (index % 2 ? 1 : -1) * WALK_REACH * 0.35;
        walker.direction = index % 2 ? -1 : 1;
        walkers.push(walker);

        const host = createAuthoredFigure({
          resource: hostResource,
          proxySeed: 21 + index,
          role: 'idle',
        });
        host.lod.position.set(
          spot.x - spot.dirX * HOST_OFFSET,
          0,
          spot.z - spot.dirZ * HOST_OFFSET,
        );
        host.lod.rotation.y = Math.atan2(-spot.dirX, -spot.dirZ);
        group.add(host.lod);
        host.venueId = spot.venueId;
        hosts.push(host);
      });
      loaded = walkers.length + hosts.length;
      ready = true;
      applyBooked();
    })
    .catch((error) => {
      console.warn('[district] authored cast unavailable; procedural crowd only', error);
    });

  function applyBooked() {
    hosts.forEach((host) => {
      const shouldPerform = booked.includes(host.venueId);
      host.setRole(shouldPerform ? 'perform' : 'idle');
    });
  }

  function step(entry, delta) {
    entry.offset += entry.direction * WALK_SPEED * delta;
    if (entry.offset > WALK_REACH) {
      entry.offset = WALK_REACH;
      entry.direction = -1;
    } else if (entry.offset < -WALK_REACH) {
      entry.offset = -WALK_REACH;
      entry.direction = 1;
    }
    entry.lod.position.set(
      entry.spot.x + entry.spot.dirX * entry.offset,
      0,
      entry.spot.z + entry.spot.dirZ * entry.offset,
    );
    entry.lod.rotation.y = Math.atan2(entry.direction * entry.spot.dirX, entry.direction * entry.spot.dirZ);
  }

  return {
    group,
    get loaded() {
      return loaded;
    },
    get ready() {
      return ready;
    },
    /** QA hook: which outfit each figure wears and which clip it is playing. */
    debug() {
      return [...walkers.map((entry) => ({ ...entry, kind: 'walker' })), ...hosts.map((entry) => ({ ...entry, kind: 'host' }))]
        .map((entry) => ({
          kind: entry.kind,
          outfit: entry.outfit,
          venueId: entry.venueId ?? entry.spot?.venueId,
          role: entry.role,
          x: Number(entry.lod.position.x.toFixed(2)),
          z: Number(entry.lod.position.z.toFixed(2)),
        }));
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
      walkers.forEach((entry) => {
        if (delta) step(entry, delta);
        entry.mixer.update(delta);
      });
      hosts.forEach((entry) => entry.mixer.update(delta));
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
