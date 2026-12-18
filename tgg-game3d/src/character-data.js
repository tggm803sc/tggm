// TGG Character Studio — Data definitions (no THREE dependency, testable in Node)
// ============================================================================
// 24 FACE CONTROLS — Morph Target Indices (ARKit/standard blendshape compatible)
// ============================================================================

export const FACE_CONTROLS = Object.freeze([
  // Eye region (6)
  { id: 'eyeBlinkLeft', label: 'Eye Blink Left', group: 'eyes', default: 0, min: 0, max: 1 },
  { id: 'eyeBlinkRight', label: 'Eye Blink Right', group: 'eyes', default: 0, min: 0, max: 1 },
  { id: 'eyeSquintLeft', label: 'Eye Squint Left', group: 'eyes', default: 0, min: 0, max: 1 },
  { id: 'eyeSquintRight', label: 'Eye Squint Right', group: 'eyes', default: 0, min: 0, max: 1 },
  { id: 'eyeWideLeft', label: 'Eye Wide Left', group: 'eyes', default: 0, min: 0, max: 1 },
  { id: 'eyeWideRight', label: 'Eye Wide Right', group: 'eyes', default: 0, min: 0, max: 1 },

  // Brow region (4)
  { id: 'browInnerUp', label: 'Brow Inner Up', group: 'brows', default: 0, min: 0, max: 1 },
  { id: 'browOuterUpLeft', label: 'Brow Outer Up Left', group: 'brows', default: 0, min: 0, max: 1 },
  { id: 'browOuterUpRight', label: 'Brow Outer Up Right', group: 'brows', default: 0, min: 0, max: 1 },
  { id: 'browDownLeft', label: 'Brow Down Left', group: 'brows', default: 0, min: -1, max: 1 },

  // Mouth region (10)
  { id: 'mouthSmileLeft', label: 'Mouth Smile Left', group: 'mouth', default: 0, min: 0, max: 1 },
  { id: 'mouthSmileRight', label: 'Mouth Smile Right', group: 'mouth', default: 0, min: 0, max: 1 },
  { id: 'mouthFrownLeft', label: 'Mouth Frown Left', group: 'mouth', default: 0, min: 0, max: 1 },
  { id: 'mouthFrownRight', label: 'Mouth Frown Right', group: 'mouth', default: 0, min: 0, max: 1 },
  { id: 'mouthPucker', label: 'Mouth Pucker', group: 'mouth', default: 0, min: 0, max: 1 },
  { id: 'mouthOpen', label: 'Mouth Open', group: 'mouth', default: 0, min: 0, max: 1 },
  { id: 'mouthLeft', label: 'Mouth Left', group: 'mouth', default: 0, min: -1, max: 1 },
  { id: 'mouthRight', label: 'Mouth Right', group: 'mouth', default: 0, min: -1, max: 1 },
  { id: 'mouthPressLeft', label: 'Mouth Press Left', group: 'mouth', default: 0, min: 0, max: 1 },
  { id: 'mouthPressRight', label: 'Mouth Press Right', group: 'mouth', default: 0, min: 0, max: 1 },

  // Jaw & Cheeks (4)
  { id: 'jawOpen', label: 'Jaw Open', group: 'jaw', default: 0, min: 0, max: 1 },
  { id: 'jawLeft', label: 'Jaw Left', group: 'jaw', default: 0, min: -1, max: 1 },
  { id: 'jawRight', label: 'Jaw Right', group: 'jaw', default: 0, min: -1, max: 1 },
  { id: 'cheekPuff', label: 'Cheek Puff', group: 'jaw', default: 0, min: 0, max: 1 },
]);

export const FACE_CONTROL_GROUPS = Object.freeze({
  eyes: FACE_CONTROLS.filter(c => c.group === 'eyes'),
  brows: FACE_CONTROLS.filter(c => c.group === 'brows'),
  mouth: FACE_CONTROLS.filter(c => c.group === 'mouth'),
  jaw: FACE_CONTROLS.filter(c => c.group === 'jaw'),
});

export const FACE_CONTROL_IDS = Object.freeze(FACE_CONTROLS.map(c => c.id));
export const FACE_CONTROL_MAP = Object.freeze(Object.fromEntries(FACE_CONTROLS.map(c => [c.id, c])));

// ============================================================================
// EXPRESSIONS — Preset combinations of face controls
// ============================================================================

export const EXPRESSIONS = Object.freeze({
  neutral: { name: 'Neutral', weights: {} },
  happy: { name: 'Happy', weights: { mouthSmileLeft: 0.8, mouthSmileRight: 0.8, cheekPuff: 0.3, eyeSquintLeft: 0.2, eyeSquintRight: 0.2, browOuterUpLeft: 0.1, browOuterUpRight: 0.1 } },
  sad: { name: 'Sad', weights: { mouthFrownLeft: 0.6, mouthFrownRight: 0.6, browInnerUp: 0.7, browDownLeft: 0.3, eyeSquintLeft: 0.2, eyeSquintRight: 0.2 } },
  angry: { name: 'Angry', weights: { browDownLeft: 0.9, browInnerUp: -0.3, eyeSquintLeft: 0.7, eyeSquintRight: 0.7, mouthPressLeft: 0.5, mouthPressRight: 0.5, mouthFrownLeft: 0.3, mouthFrownRight: 0.3 } },
  surprised: { name: 'Surprised', weights: { eyeWideLeft: 0.9, eyeWideRight: 0.9, browInnerUp: 0.9, browOuterUpLeft: 0.8, browOuterUpRight: 0.8, jawOpen: 0.5, mouthOpen: 0.4 } },
  disgusted: { name: 'Disgusted', weights: { mouthPressLeft: 0.6, mouthPressRight: 0.6, browDownLeft: 0.4, eyeSquintLeft: 0.3, eyeSquintRight: 0.3, cheekPuff: 0.2 } },
  fearful: { name: 'Fearful', weights: { eyeWideLeft: 0.8, eyeWideRight: 0.8, browInnerUp: 0.9, browOuterUpLeft: 0.6, browOuterUpRight: 0.6, mouthOpen: 0.3, mouthLeft: 0.2, mouthRight: -0.2 } },
  contempt: { name: 'Contempt', weights: { mouthSmileRight: 0.5, mouthRight: 0.3, browOuterUpRight: 0.3, eyeSquintRight: 0.2 } },
  confused: { name: 'Confused', weights: { browInnerUp: 0.6, browOuterUpLeft: 0.4, browOuterUpRight: -0.2, mouthLeft: 0.2, mouthRight: -0.2, eyeSquintLeft: 0.2 } },
  sleepy: { name: 'Sleepy', weights: { eyeBlinkLeft: 0.6, eyeBlinkRight: 0.6, eyeSquintLeft: 0.4, eyeSquintRight: 0.4, mouthOpen: 0.1 } },
  excited: { name: 'Excited', weights: { mouthSmileLeft: 0.9, mouthSmileRight: 0.9, eyeWideLeft: 0.4, eyeWideRight: 0.4, browOuterUpLeft: 0.3, browOuterUpRight: 0.3, cheekPuff: 0.4 } },
  skeptical: { name: 'Skeptical', weights: { browOuterUpLeft: 0.6, browDownLeft: 0.3, eyeSquintLeft: 0.4, mouthRight: 0.2, mouthPressLeft: 0.2 } },
});

export const EXPRESSION_NAMES = Object.freeze(Object.keys(EXPRESSIONS));

// ============================================================================
// WARDROBE — Clothing items and categories
// ============================================================================

export const WARDROBE_CATEGORIES = Object.freeze([
  'head', 'face', 'upperBody', 'lowerBody', 'feet', 'hands', 'accessories', 'outerwear',
]);

export const WARDROBE_ITEMS = Object.freeze({
  // Head
  'head.baseball-cap': { id: 'head.baseball-cap', label: 'Baseball Cap', category: 'head', meshName: 'cap', colorable: true, defaultColor: 0x1a1a2e },
  'head.beanie': { id: 'head.beanie', label: 'Beanie', category: 'head', meshName: 'beanie', colorable: true, defaultColor: 0x2d2d44 },
  'head.hood-up': { id: 'head.hood-up', label: 'Hood Up', category: 'head', meshName: 'hood', colorable: false },
  'head.none': { id: 'head.none', label: 'None', category: 'head', meshName: null, colorable: false },

  // Face
  'face.sunglasses': { id: 'face.sunglasses', label: 'Sunglasses', category: 'face', meshName: 'sunglasses', colorable: true, defaultColor: 0x0a0a0a },
  'face.glasses': { id: 'face.glasses', label: 'Glasses', category: 'face', meshName: 'glasses', colorable: true, defaultColor: 0x1a1a2e },
  'face.none': { id: 'face.none', label: 'None', category: 'face', meshName: null, colorable: false },

  // Upper Body
  'upperBody.hoodie': { id: 'upperBody.hoodie', label: 'Hoodie', category: 'upperBody', meshName: 'hoodie', colorable: true, defaultColor: 0x1a1a2e, hasHood: true },
  'upperBody.tshirt': { id: 'upperBody.tshirt', label: 'T-Shirt', category: 'upperBody', meshName: 'tshirt', colorable: true, defaultColor: 0xffffff },
  'upperBody.jacket': { id: 'upperBody.jacket', label: 'Jacket', category: 'upperBody', meshName: 'jacket', colorable: true, defaultColor: 0x1a1a2e },
  'upperBody.suit': { id: 'upperBody.suit', label: 'Suit', category: 'upperBody', meshName: 'suit', colorable: true, defaultColor: 0x0a0a12 },
  'upperBody.tank': { id: 'upperBody.tank', label: 'Tank Top', category: 'upperBody', meshName: 'tank', colorable: true, defaultColor: 0xffffff },
  'upperBody.none': { id: 'upperBody.none', label: 'None', category: 'upperBody', meshName: null, colorable: false },

  // Lower Body
  'lowerBody.jeans': { id: 'lowerBody.jeans', label: 'Jeans', category: 'lowerBody', meshName: 'jeans', colorable: true, defaultColor: 0x1a2a4a },
  'lowerBody.cargo': { id: 'lowerBody.cargo', label: 'Cargo Pants', category: 'lowerBody', meshName: 'cargo', colorable: true, defaultColor: 0x2d3a2d },
  'lowerBody.shorts': { id: 'lowerBody.shorts', label: 'Shorts', category: 'lowerBody', meshName: 'shorts', colorable: true, defaultColor: 0x1a1a2e },
  'lowerBody.suit-pants': { id: 'lowerBody.suit-pants', label: 'Suit Pants', category: 'lowerBody', meshName: 'suitPants', colorable: true, defaultColor: 0x0a0a12 },
  'lowerBody.none': { id: 'lowerBody.none', label: 'None', category: 'lowerBody', meshName: null, colorable: false },

  // Feet
  'feet.sneakers': { id: 'feet.sneakers', label: 'Sneakers', category: 'feet', meshName: 'sneakers', colorable: true, defaultColor: 0xffffff },
  'feet.boots': { id: 'feet.boots', label: 'Boots', category: 'feet', meshName: 'boots', colorable: true, defaultColor: 0x1a0a0a },
  'feet.dress-shoes': { id: 'feet.dress-shoes', label: 'Dress Shoes', category: 'feet', meshName: 'dressShoes', colorable: true, defaultColor: 0x0a0a0a },
  'feet.none': { id: 'feet.none', label: 'None', category: 'feet', meshName: null, colorable: false },

  // Hands
  'hands.gloves': { id: 'hands.gloves', label: 'Gloves', category: 'hands', meshName: 'gloves', colorable: true, defaultColor: 0x0a0a0a },
  'hands.none': { id: 'hands.none', label: 'None', category: 'hands', meshName: null, colorable: false },

  // Accessories
  'accessories.watch': { id: 'accessories.watch', label: 'Watch', category: 'accessories', meshName: 'watch', colorable: true, defaultColor: 0x0a0a12 },
  'accessories.necklace': { id: 'accessories.necklace', label: 'Necklace', category: 'accessories', meshName: 'necklace', colorable: false },
  'accessories.earrings': { id: 'accessories.earrings', label: 'Earrings', category: 'accessories', meshName: 'earrings', colorable: false },
  'accessories.none': { id: 'accessories.none', label: 'None', category: 'accessories', meshName: null, colorable: false },

  // Outerwear
  'outerwear.trench': { id: 'outerwear.trench', label: 'Trench Coat', category: 'outerwear', meshName: 'trench', colorable: true, defaultColor: 0x1a1a2e },
  'outerwear.bomber': { id: 'outerwear.bomber', label: 'Bomber Jacket', category: 'outerwear', meshName: 'bomber', colorable: true, defaultColor: 0x1a1a2e },
  'outerwear.none': { id: 'outerwear.none', label: 'None', category: 'outerwear', meshName: null, colorable: false },
});

// ============================================================================
// CHARACTER PRESETS — Main cast defaults
// ============================================================================

export const CHARACTER_PRESETS = Object.freeze({
  local: {
    name: 'Local',
    skinTone: [0.82, 0.68, 0.55],
    eyeColor: [0.28, 0.48, 0.38],
    hairColor: [0.15, 0.1, 0.06],
    facialHair: false,
  },
  maya: {
    name: 'Maya',
    skinTone: [0.92, 0.78, 0.65],
    eyeColor: [0.35, 0.55, 0.75],
    hairColor: [0.08, 0.05, 0.03],
    facialHair: false,
  },
  dante: {
    name: 'Dante',
    skinTone: [0.75, 0.58, 0.45],
    eyeColor: [0.45, 0.35, 0.28],
    hairColor: [0.1, 0.06, 0.04],
    facialHair: true,
  },
  tariq: {
    name: 'Tariq',
    skinTone: [0.65, 0.48, 0.38],
    eyeColor: [0.3, 0.25, 0.2],
    hairColor: [0.05, 0.03, 0.02],
    facialHair: true,
  },
});

// ============================================================================
// GLB VALIDATION LIMITS — Character-specific budgets
// ============================================================================

export const CHARACTER_GLB_LIMITS = Object.freeze({
  bytes: 8 * 1024 * 1024,
  triangles: 50000,
  materials: 12,
  images: 8,
  drawCalls: 20,
});

// ============================================================================
// UTILITY FUNCTIONS (pure, no THREE)
// ============================================================================

export function validateFaceWeight(controlId, weight) {
  const control = FACE_CONTROL_MAP[controlId];
  if (!control) return { valid: false, error: `Unknown face control: ${controlId}` };
  if (typeof weight !== 'number' || Number.isNaN(weight)) return { valid: false, error: 'Weight must be a number' };
  const clamped = Math.max(control.min, Math.min(control.max, weight));
  return { valid: true, clamped, control };
}

export function blendExpressions(baseWeights, expressionName, blend = 1) {
  const expression = EXPRESSIONS[expressionName];
  if (!expression) return { valid: false, error: `Unknown expression: ${expressionName}` };

  const result = { ...baseWeights };
  if (expressionName === 'neutral') {
    for (const control of FACE_CONTROLS) {
      result[control.id] = control.default;
    }
  } else {
    for (const [controlId, weight] of Object.entries(expression.weights)) {
      const control = FACE_CONTROL_MAP[controlId];
      if (control) {
        const targetWeight = control.default + (weight - control.default) * blend;
        result[controlId] = Math.max(control.min, Math.min(control.max, targetWeight));
      }
    }
  }
  return { valid: true, weights: result };
}

export function getWardrobeItemsByCategory(category) {
  return Object.values(WARDROBE_ITEMS).filter(item => item.category === category);
}

export function getWardrobeItem(id) {
  return WARDROBE_ITEMS[id] ?? null;
}