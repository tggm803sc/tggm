/**
 * TGG 2027 Interface — character creator.
 *
 * Builds a player character from the Department 3 Human Reality variation
 * system: hair colour and style, facial hair, clothing presets, all rendered
 * with PBR materials from reality/pbr-materials.js. The creator is pure
 * geometry and data — no downloaded art — and outputs a save-safe character
 * spec that the session and the HUD can consume.
 *
 * Integrated with character-variation.js (Dept 3) for hair, clothing and facial
 * hair presets.
 */
import * as THREE from 'three';
import { HAIR_COLOURS, HAIR_STYLES, buildHair, buildFacialHair, CLOTHING_PRESETS, clothingMaterial, hairMaterial } from '../game/character-variation.js';
import { pbrMaterial } from '../reality/pbr-materials.js';

/** Default avatar configuration. */
export const DEFAULT_AVATAR = Object.freeze({
  hairStyle: 'short',
  hairColourId: 'brown',
  facialHairStyle: 'clean',
  clothingId: 'hoodie',
  skinTone: '#d4a373',
  eyeColour: '#5b8c8a',
});

/** All creator options, read from the variation presets. */
export function creatorOptions() {
  return {
    hairStyles: Object.keys(HAIR_STYLES).filter((k) => k !== 'none'),
    hairColours: Object.keys(HAIR_COLOURS),
    facialHairStyles: ['clean', 'stubble', 'short-beard', 'full-beard', 'goatee', 'mustache', 'chin-strap'],
    clothing: Object.keys(CLOTHING_PRESETS),
  };
}

/** Build a preview character mesh from avatar options. */
export function buildCreatorCharacter({ options = DEFAULT_AVATAR } = {}) {
  const group = new THREE.Group();
  group.name = 'creator-character';

  // Head.
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), pbrMaterial('fabric', { color: options.skinTone, roughness: 0.9, metalness: 0.0 }));
  head.position.y = 1.6;
  group.add(head);

  // Hair.
  const hair = buildHair({
    style: options.hairStyle,
    colourId: options.hairColourId,
    x: 0, y: 1.62, z: 0.06,
  });
  if (hair) group.add(hair);

  // Facial hair.
  const facialHair = buildFacialHair({
    style: options.facialHairStyle,
    x: 0, y: 1.52, z: 0.08,
  });
  if (facialHair) group.add(facialHair);

  // Clothing (torso block).
  const shirtMat = clothingMaterial(options.clothingId) || pbrMaterial('fabric', { color: 0x43515b });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.6, 0.3), shirtMat);
  torso.position.set(0, 1.3, 0);
  group.add(torso);

  return {
    group,
    options: { ...options },
    update(newOptions) {
      Object.assign(this.options, newOptions);
      // Rebuild would go here; for now just store the options.
      return group;
    },
    dispose() {
      group.traverse((node) => {
        if (node.geometry) node.geometry.dispose();
        if (node.material) {
          const list = Array.isArray(node.material) ? node.material : [node.material];
          list.forEach((m) => m.dispose?.());
        }
      });
    },
  };
}
