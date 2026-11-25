/**
 * Authored cast for the district.
 *
 * Every bookable frontage gets two licensed glTF characters: a walker (walk
 * clip) pacing the outer pavement, and a door host (idle) standing by the door.
 * When that venue is booked for tonight the host switches to the perform clip,
 * so the street shows not just a marquee but someone actually working the room.
 *
 * The crowd behind them is still the instanced procedural rig; each authored
 * figure is a THREE.LOD that falls back to that rig at distance.
 */
import * as THREE from 'three';
import { VENUES } from '../venues.js';
import { createAuthoredFigure, loadAuthoredCharacter } from './characters.js';
import { castSpots } from './district-events.js';

export const CAST_CHARACTER = 'quaternius-hero';
export const WALK_SPEED = 0.9;
export const WALK_REACH = 4.2;
export const HOST_OFFSET = 1.5;

export function createDistrictCast({ root, spots = castSpots(VENUES), characterId = CAST_CHARACTER } = {}) {
  const group = new THREE.Group();
  group.name = 'district-cast';
  root?.add(group);
  const walkers = [];
  const hosts = [];
  let last = null;
  let disposed = false;
  let booked = [];
  let ready = false;

  loadAuthoredCharacter(characterId)
    .then((resource) => {
      if (disposed) return;
      spots.forEach((spot, index) => {
        const walker = createAuthoredFigure({
          resource,
          proxySeed: 5 + index,
          role: 'walk',
        });
        group.add(walker.lod);
        walkers.push({
          ...walker,
          spot,
          offset: (index % 2 ? 1 : -1) * WALK_REACH * 0.35,
          direction: index % 2 ? -1 : 1,
        });

        const host = createAuthoredFigure({
          resource,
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
        hosts.push({ ...host, venueId: spot.venueId });
      });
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
      return walkers.length + hosts.length;
    },
    get ready() {
      return ready;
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
