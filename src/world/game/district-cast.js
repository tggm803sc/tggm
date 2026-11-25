/**
 * A small authored cast that walks the pavement outside the bookable venues.
 *
 * These are real skinned, animated glTF characters at walking speed along each
 * facade, turning at both ends of their beat. They are deliberately few: the
 * crowd behind them is still the instanced procedural rig, which is what keeps
 * a full room affordable.
 */
import * as THREE from 'three';
import { VENUES } from '../venues.js';
import { createAuthoredFigure, loadAuthoredCharacter } from './characters.js';
import { CAST_VENUES, castSpots } from './district-events.js';

export const WALK_SPEED = 0.9;
export const WALK_REACH = 4.2;

export function createDistrictCast({ root, spots = castSpots(VENUES) } = {}) {
  const group = new THREE.Group();
  group.name = 'district-cast';
  root?.add(group);
  const entries = [];
  let last = null;
  let disposed = false;

  loadAuthoredCharacter('cesium-man')
    .then((resource) => {
      if (disposed) return;
      spots.forEach((spot, index) => {
        const figure = createAuthoredFigure({ resource, proxySeed: 5 + index });
        group.add(figure.lod);
        entries.push({
          ...figure,
          spot,
          offset: (index % 2 ? 1 : -1) * WALK_REACH * 0.35,
          direction: index % 2 ? -1 : 1,
        });
      });
    })
    .catch((error) => {
      console.warn('[district] authored cast unavailable; procedural crowd only', error);
    });

  function step(entry, delta) {
    entry.offset += entry.direction * WALK_SPEED * delta;
    if (entry.offset > WALK_REACH) {
      entry.offset = WALK_REACH;
      entry.direction = -1;
    } else if (entry.offset < -WALK_REACH) {
      entry.offset = -WALK_REACH;
      entry.direction = 1;
    }
    const stepX = entry.spot.dirX * entry.offset;
    const stepZ = entry.spot.dirZ * entry.offset;
    entry.lod.position.set(entry.spot.x + stepX, 0, entry.spot.z + stepZ);
    entry.lod.rotation.y = Math.atan2(entry.direction * entry.spot.dirX, entry.direction * entry.spot.dirZ);
  }

  return {
    group,
    get loaded() {
      return entries.length;
    },
    animate(time) {
      const delta = last == null ? 0 : Math.min(0.06, Math.max(0, time - last));
      last = time;
      if (!entries.length) return;
      entries.forEach((entry) => {
        if (delta) step(entry, delta);
        entry.mixer.update(delta);
      });
    },
    dispose() {
      disposed = true;
      entries.forEach((entry) => entry.mixer.stopAllAction());
      entries.length = 0;
      group.removeFromParent();
    },
  };
}
