// Avatar data structures and default values for TGG World Next-Gen Avatar Creator
// Comprehensive character customization: face, body, hair, clothing, accessories

export const AVATAR_VERSION = 2;

export const FACE_SHAPE_PRESETS = Object.freeze([
  { id: 'oval', label: 'Oval', morphTargets: { faceWidth: 0, faceHeight: 0, jawWidth: 0, chinHeight: 0 } },
  { id: 'round', label: 'Round', morphTargets: { faceWidth: 0.3, faceHeight: -0.1, jawWidth: 0.2, chinHeight: -0.2 } },
  { id: 'square', label: 'Square', morphTargets: { faceWidth: 0.2, faceHeight: 0, jawWidth: 0.4, chinHeight: 0.1 } },
  { id: 'heart', label: 'Heart', morphTargets: { faceWidth: -0.1, faceHeight: 0.1, jawWidth: -0.3, chinHeight: 0.3 } },
  { id: 'diamond', label: 'Diamond', morphTargets: { faceWidth: 0.1, faceHeight: 0.2, jawWidth: -0.1, chinHeight: 0.2 } },
  { id: 'long', label: 'Long', morphTargets: { faceWidth: -0.2, faceHeight: 0.3, jawWidth: -0.1, chinHeight: 0.2 } },
]);

export const SKIN_TONES = Object.freeze([
  { id: 'pale', label: 'Pale', color: '#f5e6d3', roughness: 0.45, metalness: 0.02 },
  { id: 'light', label: 'Light', color: '#e8cfa6', roughness: 0.42, metalness: 0.02 },
  { id: 'medium-light', label: 'Medium Light', color: '#d4b896', roughness: 0.4, metalness: 0.02 },
  { id: 'medium', label: 'Medium', color: '#c49a6c', roughness: 0.38, metalness: 0.02 },
  { id: 'olive', label: 'Olive', color: '#b8956a', roughness: 0.36, metalness: 0.02 },
  { id: 'tan', label: 'Tan', color: '#a67c52', roughness: 0.35, metalness: 0.02 },
  { id: 'brown', label: 'Brown', color: '#8d6e4d', roughness: 0.33, metalness: 0.02 },
  { id: 'deep-brown', label: 'Deep Brown', color: '#6b4e3d', roughness: 0.3, metalness: 0.02 },
  { id: 'dark', label: 'Dark', color: '#543d2e', roughness: 0.28, metalness: 0.02 },
  { id: 'very-dark', label: 'Very Dark', color: '#3d2b1f', roughness: 0.25, metalness: 0.02 },
]);

export const EYE_COLORS = Object.freeze([
  { id: 'brown', label: 'Brown', color: '#4a3223' },
  { id: 'dark-brown', label: 'Dark Brown', color: '#2d1b14' },
  { id: 'hazel', label: 'Hazel', color: '#7a6a4f' },
  { id: 'green', label: 'Green', color: '#3a7d44' },
  { id: 'blue', label: 'Blue', color: '#2d5fa3' },
  { id: 'gray', label: 'Gray', color: '#6b7a8f' },
  { id: 'amber', label: 'Amber', color: '#c47d2e' },
  { id: 'violet', label: 'Violet', color: '#7a4aa3' },
]);

export const HAIR_STYLES = Object.freeze([
  // Short styles
  { id: 'buzz', label: 'Buzz Cut', category: 'short', gender: 'both', mesh: 'hair-buzz' },
  { id: 'crew', label: 'Crew Cut', category: 'short', gender: 'both', mesh: 'hair-crew' },
  { id: 'pixie', label: 'Pixie', category: 'short', gender: 'feminine', mesh: 'hair-pixie' },
  { id: 'fade', label: 'Fade', category: 'short', gender: 'masculine', mesh: 'hair-fade' },
  { id: 'undercut', label: 'Undercut', category: 'short', gender: 'both', mesh: 'hair-undercut' },

  // Medium styles
  { id: 'bob', label: 'Bob', category: 'medium', gender: 'feminine', mesh: 'hair-bob' },
  { id: 'lob', label: 'Long Bob', category: 'medium', gender: 'feminine', mesh: 'hair-lob' },
  { id: 'textured-crop', label: 'Textured Crop', category: 'medium', gender: 'masculine', mesh: 'hair-textured-crop' },
  { id: 'side-part', label: 'Side Part', category: 'medium', gender: 'both', mesh: 'hair-side-part' },
  { id: 'shag', label: 'Shag', category: 'medium', gender: 'both', mesh: 'hair-shag' },

  // Long styles
  { id: 'straight-long', label: 'Straight Long', category: 'long', gender: 'both', mesh: 'hair-straight-long' },
  { id: 'wavy-long', label: 'Wavy Long', category: 'long', gender: 'both', mesh: 'hair-wavy-long' },
  { id: 'curly-long', label: 'Curly Long', category: 'long', gender: 'both', mesh: 'hair-curly-long' },
  { id: 'ponytail', label: 'High Ponytail', category: 'long', gender: 'feminine', mesh: 'hair-ponytail' },
  { id: 'bun', label: 'Top Bun', category: 'long', gender: 'both', mesh: 'hair-bun' },

  // Textured/Natural styles
  { id: 'afro', label: 'Afro', category: 'natural', gender: 'both', mesh: 'hair-afro' },
  { id: 'braids', label: 'Box Braids', category: 'natural', gender: 'both', mesh: 'hair-braids' },
  { id: 'cornrows', label: 'Cornrows', category: 'natural', gender: 'both', mesh: 'hair-cornrows' },
  { id: 'locs', label: 'Locs', category: 'natural', gender: 'both', mesh: 'hair-locs' },
  { id: 'twist-out', label: 'Twist Out', category: 'natural', gender: 'both', mesh: 'hair-twist-out' },
  { id: 'frohawk', label: 'Frohawk', category: 'natural', gender: 'both', mesh: 'hair-frohawk' },
]);

export const HAIR_COLORS = Object.freeze([
  { id: 'black', label: 'Black', color: '#1a1a1a' },
  { id: 'dark-brown', label: 'Dark Brown', color: '#2d1b14' },
  { id: 'medium-brown', label: 'Medium Brown', color: '#4a3223' },
  { id: 'light-brown', label: 'Light Brown', color: '#7a5c3e' },
  { id: 'dark-blonde', label: 'Dark Blonde', color: '#a68a5e' },
  { id: 'blonde', label: 'Blonde', color: '#d4b896' },
  { id: 'platinum', label: 'Platinum', color: '#f0e8d8' },
  { id: 'auburn', label: 'Auburn', color: '#8b3e2f' },
  { id: 'copper', label: 'Copper', color: '#b87333' },
  { id: 'red', label: 'Red', color: '#c41e3a' },
  { id: 'strawberry', label: 'Strawberry Blonde', color: '#e8a88a' },
  { id: 'silver', label: 'Silver', color: '#b8c0c8' },
  { id: 'white', label: 'White', color: '#e8eef0' },
  { id: 'blue', label: 'Blue', color: '#2d5fa3' },
  { id: 'pink', label: 'Pink', color: '#e88ac4' },
  { id: 'purple', label: 'Purple', color: '#7a4aa3' },
  { id: 'green', label: 'Green', color: '#3a7d44' },
]);

export const FACIAL_HAIR_STYLES = Object.freeze([
  { id: 'none', label: 'Clean Shaven', mesh: null },
  { id: 'stubble', label: 'Stubble', mesh: 'facial-stubble' },
  { id: 'short-beard', label: 'Short Beard', mesh: 'facial-short-beard' },
  { id: 'full-beard', label: 'Full Beard', mesh: 'facial-full-beard' },
  { id: 'goatee', label: 'Goatee', mesh: 'facial-goatee' },
  { id: 'mustache', label: 'Mustache', mesh: 'facial-mustache' },
  { id: 'chin-strap', label: 'Chin Strap', mesh: 'facial-chin-strap' },
  { id: 'designer-stubble', label: 'Designer Stubble', mesh: 'facial-designer' },
]);

export const BODY_TYPES = Object.freeze([
  { id: 'ectomorph', label: 'Lean', baseScale: { height: 1.02, shoulders: 0.95, chest: 0.92, waist: 0.9, hips: 0.9, muscle: 0.3 } },
  { id: 'mesomorph', label: 'Athletic', baseScale: { height: 1.0, shoulders: 1.05, chest: 1.05, waist: 0.95, hips: 1.0, muscle: 0.7 } },
  { id: 'endomorph', label: 'Soft', baseScale: { height: 0.98, shoulders: 0.98, chest: 1.08, waist: 1.12, hips: 1.08, muscle: 0.4 } },
  { id: 'hourglass', label: 'Curvy', baseScale: { height: 1.0, shoulders: 1.0, chest: 1.05, waist: 0.88, hips: 1.15, muscle: 0.45 } },
  { id: 'rectangular', label: 'Straight', baseScale: { height: 1.0, shoulders: 1.0, chest: 1.0, waist: 1.0, hips: 1.0, muscle: 0.5 } },
]);

export const CLOTHING_CATEGORIES = Object.freeze({
  tops: {
    label: 'Tops',
    items: [
      { id: 'hoodie', label: 'Hoodie', style: 'streetwear', mesh: 'clothing-hoodie', colors: ['black', 'gray', 'navy', 'olive', 'burgundy', 'white'] },
      { id: 'tshirt', label: 'T-Shirt', style: 'casual', mesh: 'clothing-tshirt', colors: ['white', 'black', 'gray', 'navy', 'red', 'green'] },
      { id: 'tank', label: 'Tank Top', style: 'casual', mesh: 'clothing-tank', colors: ['white', 'black', 'gray', 'olive'] },
      { id: 'buttonup', label: 'Button-Up Shirt', style: 'business', mesh: 'clothing-buttonup', colors: ['white', 'light-blue', 'navy', 'black', 'striped'] },
      { id: 'polo', label: 'Polo', style: 'casual', mesh: 'clothing-polo', colors: ['white', 'black', 'navy', 'red', 'green'] },
      { id: 'sweater', label: 'Sweater', style: 'casual', mesh: 'clothing-sweater', colors: ['cream', 'gray', 'navy', 'burgundy', 'forest'] },
      { id: 'leather-jacket', label: 'Leather Jacket', style: 'streetwear', mesh: 'clothing-leather-jacket', colors: ['black', 'brown', 'burgundy'] },
      { id: 'denim-jacket', label: 'Denim Jacket', style: 'streetwear', mesh: 'clothing-denim-jacket', colors: ['light-blue', 'medium-blue', 'dark-blue', 'black'] },
      { id: 'blazer', label: 'Blazer', style: 'business', mesh: 'clothing-blazer', colors: ['navy', 'charcoal', 'black', 'brown'] },
      { id: 'graphic-tee', label: 'Graphic Tee', style: 'streetwear', mesh: 'clothing-graphic-tee', colors: ['black', 'white', 'gray'] },
      { id: 'crop-top', label: 'Crop Top', style: 'casual', mesh: 'clothing-crop-top', colors: ['white', 'black', 'gray', 'red', 'blue'] },
      { id: 'off-shoulder', label: 'Off-Shoulder Top', style: 'creative', mesh: 'clothing-off-shoulder', colors: ['black', 'white', 'red', 'floral'] },
    ]
  },
  bottoms: {
    label: 'Bottoms',
    items: [
      { id: 'jeans', label: 'Jeans', style: 'casual', mesh: 'clothing-jeans', colors: ['light-blue', 'medium-blue', 'dark-blue', 'black', 'gray'] },
      { id: 'joggers', label: 'Joggers', style: 'streetwear', mesh: 'clothing-joggers', colors: ['black', 'gray', 'navy', 'olive'] },
      { id: 'chinos', label: 'Chinos', style: 'business', mesh: 'clothing-chinos', colors: ['khaki', 'navy', 'black', 'olive', 'brown'] },
      { id: 'shorts', label: 'Shorts', style: 'casual', mesh: 'clothing-shorts', colors: ['khaki', 'navy', 'black', 'gray', 'olive'] },
      { id: 'cargo-pants', label: 'Cargo Pants', style: 'streetwear', mesh: 'clothing-cargo', colors: ['olive', 'khaki', 'black', 'gray', 'navy'] },
      { id: 'leggings', label: 'Leggings', style: 'casual', mesh: 'clothing-leggings', colors: ['black', 'gray', 'navy'] },
      { id: 'skirt', label: 'Skirt', style: 'creative', mesh: 'clothing-skirt', colors: ['black', 'navy', 'burgundy', 'plaid'] },
      { id: 'dress-pants', label: 'Dress Pants', style: 'business', mesh: 'clothing-dress-pants', colors: ['black', 'navy', 'charcoal'] },
    ]
  },
  shoes: {
    label: 'Shoes',
    items: [
      { id: 'sneakers', label: 'Sneakers', style: 'streetwear', mesh: 'clothing-sneakers', colors: ['white', 'black', 'gray', 'red', 'blue'] },
      { id: 'boots', label: 'Boots', style: 'streetwear', mesh: 'clothing-boots', colors: ['black', 'brown', 'tan'] },
      { id: 'loafers', label: 'Loafers', style: 'business', mesh: 'clothing-loafers', colors: ['black', 'brown', 'burgundy'] },
      { id: 'dress-shoes', label: 'Dress Shoes', style: 'business', mesh: 'clothing-dress-shoes', colors: ['black', 'brown'] },
      { id: 'high-tops', label: 'High Tops', style: 'streetwear', mesh: 'clothing-high-tops', colors: ['black', 'white', 'red', 'blue'] },
      { id: 'sandals', label: 'Sandals', style: 'casual', mesh: 'clothing-sandals', colors: ['black', 'brown', 'tan'] },
      { id: 'heels', label: 'Heels', style: 'creative', mesh: 'clothing-heels', colors: ['black', 'red', 'nude', 'silver'] },
    ]
  },
  outerwear: {
    label: 'Outerwear',
    items: [
      { id: 'trench-coat', label: 'Trench Coat', style: 'business', mesh: 'clothing-trench', colors: ['beige', 'black', 'navy'] },
      { id: 'puffer', label: 'Puffer Jacket', style: 'streetwear', mesh: 'clothing-puffer', colors: ['black', 'navy', 'olive', 'red'] },
      { id: 'bomber', label: 'Bomber Jacket', style: 'streetwear', mesh: 'clothing-bomber', colors: ['black', 'olive', 'burgundy', 'navy'] },
      { id: 'cardigan', label: 'Cardigan', style: 'casual', mesh: 'clothing-cardigan', colors: ['cream', 'gray', 'navy', 'burgundy'] },
    ]
  },
  accessories: {
    label: 'Accessories',
    items: [
      { id: 'cap', label: 'Baseball Cap', style: 'streetwear', mesh: 'accessory-cap', colors: ['black', 'white', 'navy', 'red', 'gray'] },
      { id: 'beanie', label: 'Beanie', style: 'casual', mesh: 'accessory-beanie', colors: ['black', 'gray', 'navy', 'olive', 'burgundy'] },
      { id: 'sunglasses', label: 'Sunglasses', style: 'creative', mesh: 'accessory-sunglasses', colors: ['black', 'brown', 'silver', 'gold'] },
      { id: 'glasses', label: 'Glasses', style: 'creative', mesh: 'accessory-glasses', colors: ['black', 'tortoise', 'silver', 'gold', 'clear'] },
      { id: 'watch', label: 'Watch', style: 'business', mesh: 'accessory-watch', colors: ['silver', 'gold', 'black', 'brown'] },
      { id: 'necklace', label: 'Necklace', style: 'creative', mesh: 'accessory-necklace', colors: ['silver', 'gold'] },
      { id: 'earrings', label: 'Earrings', style: 'creative', mesh: 'accessory-earrings', colors: ['silver', 'gold', 'diamond'] },
      { id: 'backpack', label: 'Backpack', style: 'streetwear', mesh: 'accessory-backpack', colors: ['black', 'gray', 'navy', 'olive'] },
      { id: 'headphones', label: 'Headphones', style: 'creative', mesh: 'accessory-headphones', colors: ['black', 'white', 'silver', 'rose-gold'] },
    ]
  }
});

export const OUTFIT_PRESETS = Object.freeze([
  {
    id: 'streetwear-casual',
    label: 'Street Casual',
    items: { top: 'hoodie', bottom: 'joggers', shoes: 'sneakers', outerwear: 'bomber', accessories: ['cap', 'backpack'] }
  },
  {
    id: 'business-professional',
    label: 'Business Professional',
    items: { top: 'buttonup', bottom: 'dress-pants', shoes: 'dress-shoes', outerwear: 'blazer', accessories: ['watch', 'glasses'] }
  },
  {
    id: 'creative-studio',
    label: 'Creative Studio',
    items: { top: 'graphic-tee', bottom: 'jeans', shoes: 'high-tops', outerwear: 'denim-jacket', accessories: ['headphones', 'necklace'] }
  },
  {
    id: 'nightlife',
    label: 'Nightlife',
    items: { top: 'leather-jacket', bottom: 'jeans', shoes: 'boots', outerwear: null, accessories: ['sunglasses', 'necklace', 'earrings'] }
  },
  {
    id: 'casual-weekend',
    label: 'Casual Weekend',
    items: { top: 'tshirt', bottom: 'shorts', shoes: 'sneakers', outerwear: null, accessories: ['cap', 'watch'] }
  },
  {
    id: 'smart-casual',
    label: 'Smart Casual',
    items: { top: 'polo', bottom: 'chinos', shoes: 'loafers', outerwear: 'cardigan', accessories: ['watch', 'glasses'] }
  },
  {
    id: 'urban-edge',
    label: 'Urban Edge',
    items: { top: 'tank', bottom: 'cargo-pants', shoes: 'high-tops', outerwear: 'puffer', accessories: ['beanie', 'backpack', 'sunglasses'] }
  },
]);

export const DEFAULT_AVATAR = {
  version: AVATAR_VERSION,
  face: {
    shape: 'oval',
    skinTone: 'medium',
    // Morph targets (0-1 range, 0.5 = neutral)
    faceWidth: 0.5,
    faceHeight: 0.5,
    jawWidth: 0.5,
    jawHeight: 0.5,
    chinWidth: 0.5,
    chinHeight: 0.5,
    cheekboneHeight: 0.5,
    cheekboneWidth: 0.5,
    foreheadWidth: 0.5,
    foreheadHeight: 0.5,
    // Eyes
    eyeShape: 'almond',
    eyeSize: 0.5,
    eyeSpacing: 0.5,
    eyeAngle: 0.5,
    eyeColor: 'brown',
    eyebrowShape: 'natural',
    eyebrowThickness: 0.5,
    eyebrowAngle: 0.5,
    eyebrowHeight: 0.5,
    // Nose
    noseWidth: 0.5,
    noseHeight: 0.5,
    noseBridgeWidth: 0.5,
    noseTipWidth: 0.5,
    noseTipHeight: 0.5,
    nostrilWidth: 0.5,
    // Mouth
    mouthWidth: 0.5,
    lipThickness: 0.5,
    upperLipHeight: 0.5,
    lowerLipHeight: 0.5,
    smileWidth: 0.5,
    // Ears
    earSize: 0.5,
    earAngle: 0.5,
    earProtrusion: 0.5,
    // Details
    freckles: 0,
    moles: 0,
    scars: 0,
    makeupStyle: 'none',
    makeupIntensity: 0,
  },
  body: {
    type: 'mesomorph',
    height: 0.5,
    build: 0.5,
    shoulderWidth: 0.5,
    chestWidth: 0.5,
    waistWidth: 0.5,
    hipWidth: 0.5,
    armLength: 0.5,
    legLength: 0.5,
    muscleDefinition: 0.5,
    bodyFat: 0.5,
    posture: 'neutral',
  },
  hair: {
    style: 'textured-crop',
    color: 'dark-brown',
    facialHair: 'none',
    facialHairColor: 'dark-brown',
    // Hair customization
    length: 0.5,
    volume: 0.5,
    texture: 0.5,
    parting: 'center',
    fringeLength: 0.5,
    sideburnLength: 0.5,
  },
  clothing: {
    top: 'tshirt',
    topColor: 'white',
    bottom: 'jeans',
    bottomColor: 'medium-blue',
    shoes: 'sneakers',
    shoesColor: 'white',
    outerwear: null,
    outerwearColor: null,
    accessories: [],
  },
  metadata: {
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    presetUsed: null,
  }
};

export function createDefaultAvatar() {
  return JSON.parse(JSON.stringify(DEFAULT_AVATAR));
}

export function validateAvatar(avatar) {
  if (!avatar || typeof avatar !== 'object') return false;
  if (avatar.version !== AVATAR_VERSION) return false;
  return (
    avatar.face &&
    avatar.body &&
    avatar.hair &&
    avatar.clothing &&
    avatar.metadata
  );
}

export function serializeAvatar(avatar) {
  return JSON.stringify(avatar);
}

export function deserializeAvatar(json) {
  try {
    const avatar = JSON.parse(json);
    return validateAvatar(avatar) ? avatar : createDefaultAvatar();
  } catch {
    return createDefaultAvatar();
  }
}