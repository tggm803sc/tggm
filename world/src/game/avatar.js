/**
 * Player avatar contract shared by the in-studio game mode and the standalone
 * exporter.
 *
 * The capsule is collision/physics only. When the scene has an authored
 * character it is tagged during export and bound to the controller after the
 * GLB loads, so the player is the same entity they designed rather than a
 * placeholder standing next to it.
 */
import * as THREE from 'three';

export const PLAYER_CAPSULE = Object.freeze({
  radius: 0.34,
  length: 0.7,
  centerY: 0.92,
  eyeHeight: 1.15,
  tagName: 'TGG_PLAYER_AVATAR',
});

/** Placeholder body used when the scene has no authored character. */
export function createPlaceholderAvatar({ color = '#4fd1c5', glow = '#f5b544' } = {}) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(PLAYER_CAPSULE.radius, PLAYER_CAPSULE.length, 6, 16),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.25,
      roughness: 0.35,
      metalness: 0.45,
    }),
  );
  body.position.y = PLAYER_CAPSULE.centerY;
  body.castShadow = true;
  group.add(body);
  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 16, 12),
    new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: glow, emissiveIntensity: 2.4 }),
  );
  visor.position.set(0, PLAYER_CAPSULE.eyeHeight, 0.3);
  visor.scale.z = 0.45;
  group.add(visor);
  return group;
}

/**
 * Give the first authored character a stable GLB node name. The previous name
 * is restored immediately after the export so the live scene is untouched.
 */
export function tagAuthoredAvatar(world, tagName = PLAYER_CAPSULE.tagName) {
  let target = null;
  world?.traverse?.((object) => {
    if (target || object.userData?.helper) return;
    if (object.userData?.type === 'character' || object.userData?.characterInstance) target = object;
  });
  if (!target) return { ok: false, tagName, restore: () => {} };
  const previous = target.name;
  target.name = tagName;
  let restored = false;
  return {
    ok: true,
    tagName,
    node: target,
    restore: () => {
      if (restored) return;
      restored = true;
      target.name = previous;
    },
  };
}
