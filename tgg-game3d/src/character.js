// TGG Character Studio — Runtime implementation (requires THREE, runs in browser)
import * as THREE from 'three';
import { createSeededRandom } from './random.js';
import { validateGLB, loadGLB, GLB_LIMITS } from './graphics/glb.js';
import { makePaverMaterial } from './graphics/materials.js';
import {
  FACE_CONTROLS,
  FACE_CONTROL_GROUPS,
  EXPRESSIONS,
  WARDROBE_CATEGORIES,
  WARDROBE_ITEMS,
  CHARACTER_PRESETS,
  CHARACTER_GLB_LIMITS,
  validateFaceWeight,
  blendExpressions,
  getWardrobeItemsByCategory,
  getWardrobeItem,
} from './character-data.js';

const characterRandom = createSeededRandom(0x54474743); // 'TGG C'

// Re-export data for convenience
export {
  FACE_CONTROLS,
  FACE_CONTROL_GROUPS,
  EXPRESSIONS,
  WARDROBE_CATEGORIES,
  WARDROBE_ITEMS,
  CHARACTER_PRESETS,
  CHARACTER_GLB_LIMITS,
  validateFaceWeight,
  blendExpressions,
  getWardrobeItemsByCategory,
  getWardrobeItem,
};

// ============================================================================
// REALISTIC CHARACTER MATERIALS (THREE-dependent)
// ============================================================================

const materialRegistry = new Set();

function trackTexture(texture) {
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  materialRegistry.add(texture);
  return texture;
}

function createCanvas(size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

// Procedural skin texture with pores, subtle variation
function generateSkinTexture({ size = 1024, tone = [0.85, 0.72, 0.62], roughness = 0.7, pores = true } = {}) {
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');

  const [r, g, b] = tone.map(c => Math.round(c * 255));
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, size, size);

  if (pores) {
    for (let i = 0; i < 8000; i++) {
      const variance = (characterRandom() - 0.5) * 18;
      const cr = Math.max(0, Math.min(255, r + variance));
      const cg = Math.max(0, Math.min(255, g + variance * 0.8));
      const cb = Math.max(0, Math.min(255, b + variance * 0.6));
      ctx.fillStyle = `rgba(${cr},${cg},${cb},${0.02 + characterRandom() * 0.04})`;
      ctx.fillRect(characterRandom() * size, characterRandom() * size, 1 + characterRandom() * 2, 1 + characterRandom() * 2);
    }
    for (let i = 0; i < 12000; i++) {
      ctx.fillStyle = `rgba(0,0,0,${0.015 + characterRandom() * 0.025})`;
      ctx.fillRect(characterRandom() * size, characterRandom() * size, 1, 1);
    }
    for (let i = 0; i < 200; i++) {
      ctx.strokeStyle = `rgba(0,0,0,${0.01 + characterRandom() * 0.02})`;
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      const x = characterRandom() * size;
      const y = characterRandom() * size;
      ctx.moveTo(x, y);
      ctx.lineTo(x + (characterRandom() - 0.5) * 8, y + (characterRandom() - 0.5) * 8);
      ctx.stroke();
    }
  }

  return canvas;
}

function generateRoughnessFromSkin(skinCanvas, { min = 0.55, max = 0.85 } = {}) {
  const size = skinCanvas.width;
  const ctx = skinCanvas.getContext('2d');
  const { data } = ctx.getImageData(0, 0, size, size);
  const canvas = createCanvas(size);
  const outCtx = canvas.getContext('2d');
  const image = outCtx.createImageData(size, size);

  for (let i = 0; i < data.length; i += 4) {
    const luminance = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255;
    const value = Math.round((min + (1 - luminance) * (max - min)) * 255);
    image.data[i] = value;
    image.data[i + 1] = value;
    image.data[i + 2] = value;
    image.data[i + 3] = 255;
  }
  outCtx.putImageData(image, 0, 0);
  return canvas;
}

function generateNormalMap(source, { strength = 0.35 } = {}) {
  const size = source.width;
  const ctx = source.getContext('2d');
  const { data } = ctx.getImageData(0, 0, size, size);
  const canvas = createCanvas(size);
  const outCtx = canvas.getContext('2d');
  const image = outCtx.createImageData(size, size);

  const lum = (x, y) => {
    const idx = (y * size + x) * 4;
    return (data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114) / 255;
  };
  const sample = (x, y) => lum((x + size) % size, (y + size) % size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = sample(x - 1, y - 1) + 2 * sample(x - 1, y) + sample(x - 1, y + 1) -
                 (sample(x + 1, y - 1) + 2 * sample(x + 1, y) + sample(x + 1, y + 1));
      const dy = sample(x - 1, y - 1) + 2 * sample(x, y - 1) + sample(x + 1, y - 1) -
                 (sample(x - 1, y + 1) + 2 * sample(x, y + 1) + sample(x + 1, y + 1));
      const nx = -(dx / 8) * strength;
      const ny = -(dy / 8) * strength;
      const len = Math.hypot(nx, ny, 1);
      const idx = (y * size + x) * 4;
      image.data[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      image.data[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      image.data[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      image.data[idx + 3] = 255;
    }
  }
  outCtx.putImageData(image, 0, 0);
  return canvas;
}

function generateAOMap(normalCanvas, { intensity = 0.6 } = {}) {
  const size = normalCanvas.width;
  const ctx = normalCanvas.getContext('2d');
  const { data } = ctx.getImageData(0, 0, size, size);
  const canvas = createCanvas(size);
  const outCtx = canvas.getContext('2d');
  const image = outCtx.createImageData(size, size);

  for (let i = 0; i < data.length; i += 4) {
    const flatness = data[i + 2] / 255;
    const ao = 1 - intensity * (1 - flatness);
    const val = Math.round(ao * 255);
    image.data[i] = val;
    image.data[i + 1] = val;
    image.data[i + 2] = val;
    image.data[i + 3] = 255;
  }
  outCtx.putImageData(image, 0, 0);
  return canvas;
}

export function createSkinMaterial(options = {}) {
  const { tone = [0.85, 0.72, 0.62], roughness = 0.7, clearcoat = 0.05 } = options;

  const colorCanvas = generateSkinTexture({ tone });
  const roughnessCanvas = generateRoughnessFromSkin(colorCanvas);
  const normalCanvas = generateNormalMap(colorCanvas);
  const aoCanvas = generateAOMap(normalCanvas);

  const material = new THREE.MeshPhysicalMaterial({
    map: new THREE.CanvasTexture(colorCanvas),
    normalMap: new THREE.CanvasTexture(normalCanvas),
    roughnessMap: new THREE.CanvasTexture(roughnessCanvas),
    aoMap: new THREE.CanvasTexture(aoCanvas),
    aoMapIntensity: 0.8,
    roughness,
    metalness: 0.01,
    clearcoat,
    clearcoatRoughness: 0.1,
    envMapIntensity: 0.8,
    sheen: 0.15,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color(0xffd9b3),
  });

  material.map.colorSpace = THREE.SRGBColorSpace;
  material.normalScale.set(0.6, 0.6);
  trackTexture(material.map);
  trackTexture(material.normalMap);
  trackTexture(material.roughnessMap);
  trackTexture(material.aoMap);

  return material;
}

export function createEyeMaterial(options = {}) {
  const { irisColor = [0.25, 0.45, 0.65], scleraTint = [0.94, 0.92, 0.88] } = options;

  const scleraCanvas = createCanvas(512);
  const scleraCtx = scleraCanvas.getContext('2d');
  const [sr, sg, sb] = scleraTint.map(c => Math.round(c * 255));
  scleraCtx.fillStyle = `rgb(${sr},${sg},${sb})`;
  scleraCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 30; i++) {
    scleraCtx.strokeStyle = `rgba(180,120,110,${0.02 + characterRandom() * 0.03})`;
    scleraCtx.lineWidth = 0.5 + characterRandom() * 1;
    scleraCtx.beginPath();
    scleraCtx.moveTo(characterRandom() * 512, characterRandom() * 512);
    scleraCtx.lineTo(characterRandom() * 512, characterRandom() * 512);
    scleraCtx.stroke();
  }

  const irisCanvas = createCanvas(512);
  const irisCtx = irisCanvas.getContext('2d');
  const [ir, ig, ib] = irisColor.map(c => Math.round(c * 255));
  const gradient = irisCtx.createRadialGradient(256, 256, 0, 256, 256, 200);
  gradient.addColorStop(0, `rgb(${Math.min(255, ir + 40)},${Math.min(255, ig + 40)},${Math.min(255, ib + 40)})`);
  gradient.addColorStop(0.5, `rgb(${ir},${ig},${ib})`);
  gradient.addColorStop(1, `rgb(${Math.max(0, ir - 60)},${Math.max(0, ig - 60)},${Math.max(0, ib - 60)})`);
  irisCtx.fillStyle = gradient;
  irisCtx.beginPath();
  irisCtx.arc(256, 256, 200, 0, Math.PI * 2);
  irisCtx.fill();
  for (let i = 0; i < 120; i++) {
    const angle = characterRandom() * Math.PI * 2;
    const radius = 40 + characterRandom() * 140;
    irisCtx.fillStyle = `rgba(0,0,0,${0.03 + characterRandom() * 0.05})`;
    irisCtx.beginPath();
    irisCtx.arc(256 + Math.cos(angle) * radius, 256 + Math.sin(angle) * radius, 1 + characterRandom() * 3, 0, Math.PI * 2);
    irisCtx.fill();
  }
  irisCtx.fillStyle = '#000000';
  irisCtx.beginPath();
  irisCtx.arc(256, 256, 80, 0, Math.PI * 2);
  irisCtx.fill();

  const scleraMap = new THREE.CanvasTexture(scleraCanvas);
  const irisMap = new THREE.CanvasTexture(irisCanvas);
  scleraMap.colorSpace = THREE.SRGBColorSpace;
  irisMap.colorSpace = THREE.SRGBColorSpace;
  trackTexture(scleraMap);
  trackTexture(irisMap);

  return {
    sclera: new THREE.MeshPhysicalMaterial({
      map: scleraMap,
      roughness: 0.95,
      metalness: 0,
      clearcoat: 0.3,
      clearcoatRoughness: 0.1,
      envMapIntensity: 0.6,
      transparent: true,
      opacity: 0.98,
    }),
    iris: new THREE.MeshPhysicalMaterial({
      map: irisMap,
      roughness: 0.2,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      envMapIntensity: 1.5,
    }),
    pupil: new THREE.MeshBasicMaterial({ color: 0x000000 }),
    cornea: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.01,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.005,
      envMapIntensity: 2,
      transparent: true,
      opacity: 0.15,
      transmission: 0.98,
      thickness: 0.5,
      ior: 1.376,
    }),
  };
}

export function createHairMaterial(options = {}) {
  const { color = [0.12, 0.08, 0.05], roughness = 0.45, sheen = 0.35 } = options;

  const canvas = createCanvas(512);
  const ctx = canvas.getContext('2d');
  const [r, g, b] = color.map(c => Math.round(c * 255));
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2000; i++) {
    const variance = (characterRandom() - 0.5) * 25;
    const cr = Math.max(0, Math.min(255, r + variance));
    const cg = Math.max(0, Math.min(255, g + variance * 0.9));
    const cb = Math.max(0, Math.min(255, b + variance * 0.7));
    ctx.fillStyle = `rgba(${cr},${cg},${cb},${0.03 + characterRandom() * 0.05})`;
    ctx.fillRect(characterRandom() * 512, characterRandom() * 512, 1 + characterRandom() * 4, 1 + characterRandom() * 2);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  trackTexture(map);

  return new THREE.MeshPhysicalMaterial({
    map,
    roughness,
    metalness: 0,
    sheen,
    sheenRoughness: 0.3,
    sheenColor: new THREE.Color(0xffd9b3),
    envMapIntensity: 0.7,
    transparent: true,
    opacity: 0.95,
    alphaTest: 0.1,
    side: THREE.DoubleSide,
  });
}

export function createFacialHairMaterial(options = {}) {
  return createHairMaterial({ ...options, roughness: Math.min(0.6, options.roughness + 0.1), sheen: Math.max(0.15, options.sheen - 0.1) });
}

export function createClothMaterial(options = {}) {
  const { color = [0.2, 0.2, 0.25], roughness = 0.85, weaveScale = 8 } = options;

  const canvas = createCanvas(512);
  const ctx = canvas.getContext('2d');
  const [r, g, b] = color.map(c => Math.round(c * 255));
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, 512, 512);

  const cell = 512 / weaveScale;
  for (let y = 0; y < weaveScale; y++) {
    for (let x = 0; x < weaveScale; x++) {
      const warp = (x + y) % 2 === 0;
      ctx.fillStyle = warp ? `rgba(255,255,255,${0.015 + characterRandom() * 0.02})` : `rgba(0,0,0,${0.02 + characterRandom() * 0.025})`;
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.repeat.set(4, 4);
  trackTexture(map);

  const normalCanvas = generateNormalMap(canvas, { strength: 0.15 });
  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.repeat.set(4, 4);
  trackTexture(normalMap);

  return new THREE.MeshStandardMaterial({
    map,
    normalMap,
    roughness,
    metalness: 0,
    envMapIntensity: 0.3,
  });
}

export function createMetalTrimMaterial(options = {}) {
  const { color = 0x14181d } = options;
  return new THREE.MeshStandardMaterial({ color, metalness: 0.75, roughness: 0.35, envMapIntensity: 1.1 });
}

export function disposeCharacterMaterials() {
  for (const texture of materialRegistry) texture.dispose();
  materialRegistry.clear();
}

// ============================================================================
// CHARACTER CLASS — Procedural humanoid with morph targets
// ============================================================================

export class Character {
  constructor(options = {}) {
    this.options = options;
    this.group = new THREE.Group();
    this.mesh = null;
    this.morphTargets = {};
    this.faceWeights = {};
    this.wardrobe = {};
    this.savedLooks = [];
    this.glbLoaded = false;
    this._buildPromise = null;

    for (const control of FACE_CONTROLS) {
      this.faceWeights[control.id] = control.default;
    }

    this.wardrobe = {
      head: 'head.none',
      face: 'face.none',
      upperBody: 'upperBody.tshirt',
      lowerBody: 'lowerBody.jeans',
      feet: 'feet.sneakers',
      hands: 'hands.none',
      accessories: 'accessories.none',
      outerwear: 'outerwear.none',
    };

    this.build();
  }

  async build() {
    // The constructor starts the build and the async factory awaits it. Reuse the
    // same promise so those two entry points cannot duplicate meshes or wardrobe.
    if (this._buildPromise) return this._buildPromise;
    this._buildPromise = (async () => {
      if (this.options.glbUrl) {
        await this.loadGLB(this.options.glbUrl);
      }

      if (!this.glbLoaded) {
        this.buildProcedural();
      }

      this.applyWardrobe();
      this.updateMorphTargets();
    })();
    return this._buildPromise;
  }

  async loadGLB(url) {
    try {
      const { scene: glbScene, report } = await loadGLB(url, { THREE });
      if (!report.ok) throw new Error(report.errors.join('; '));

      let skinnedMesh = null;
      glbScene.traverse(node => {
        if (node.isSkinnedMesh && node.morphTargetDictionary && Object.keys(node.morphTargetDictionary).length >= 24) {
          skinnedMesh = node;
        }
      });

      if (skinnedMesh) {
        this.mesh = skinnedMesh;
        this.mesh.castShadow = true;
        this.mesh.receiveShadow = true;
        this.group.add(this.mesh);
        this.glbLoaded = true;
        this.mapMorphTargets();
        return true;
      }
    } catch (error) {
      console.warn('GLB character load failed, falling back to procedural:', error.message);
    }
    return false;
  }

  mapMorphTargets() {
    if (!this.mesh || !this.mesh.morphTargetDictionary) return;

    const dict = this.mesh.morphTargetDictionary;
    const nameMap = {
      'eyeBlinkLeft': 'eyeBlinkLeft',
      'eyeBlinkRight': 'eyeBlinkRight',
      'eyeSquintLeft': 'eyeSquintLeft',
      'eyeSquintRight': 'eyeSquintRight',
      'eyeWideLeft': 'eyeWideLeft',
      'eyeWideRight': 'eyeWideRight',
      'browInnerUp': 'browInnerUp',
      'browOuterUpLeft': 'browOuterUpLeft',
      'browOuterUpRight': 'browOuterUpRight',
      'browDownLeft': 'browDownLeft',
      'mouthSmileLeft': 'mouthSmileLeft',
      'mouthSmileRight': 'mouthSmileRight',
      'mouthFrownLeft': 'mouthFrownLeft',
      'mouthFrownRight': 'mouthFrownRight',
      'mouthPucker': 'mouthPucker',
      'mouthOpen': 'mouthOpen',
      'mouthLeft': 'mouthLeft',
      'mouthRight': 'mouthRight',
      'mouthPressLeft': 'mouthPressLeft',
      'mouthPressRight': 'mouthPressRight',
      'jawOpen': 'jawOpen',
      'jawLeft': 'jawLeft',
      'jawRight': 'jawRight',
      'cheekPuff': 'cheekPuff',
    };

    for (const [gltfName, ourId] of Object.entries(nameMap)) {
      if (dict[gltfName] !== undefined) {
        this.morphTargets[ourId] = dict[gltfName];
      }
    }
  }

  buildProcedural() {
    const geometry = this.createProceduralGeometry();
    const material = createSkinMaterial(this.options.skinTone);

    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.group.add(this.mesh);

    this.createEyes();
    this.createHair();
    this.createMouthInterior();

    this.generateProceduralMorphTargets(geometry);
  }

  createProceduralGeometry() {
    const geometry = new THREE.BufferGeometry();
    const headRadius = 0.11;
    const headSegments = 32;
    const headGeometry = new THREE.SphereGeometry(headRadius, headSegments, headSegments, 0, Math.PI * 2, 0, Math.PI / 2);
    headGeometry.translate(0, 1.65, 0);

    const merged = new THREE.BufferGeometry();
    merged.copy(headGeometry);
    merged.morphAttributes.position = [];

    return merged;
  }

  createEyes() {
    const eyeMaterials = createEyeMaterial(this.options.eyeColor);

    const eyeGeometry = new THREE.SphereGeometry(0.014, 16, 12);
    eyeGeometry.scale(1, 0.9, 0.6);

    this.leftEye = new THREE.Group();
    const leftSclera = new THREE.Mesh(eyeGeometry, eyeMaterials.sclera);
    const leftIris = new THREE.Mesh(new THREE.SphereGeometry(0.007, 16, 12), eyeMaterials.iris);
    leftIris.position.z = 0.005;
    const leftCornea = new THREE.Mesh(new THREE.SphereGeometry(0.015, 16, 12), eyeMaterials.cornea);
    leftCornea.scale.set(1, 0.9, 0.6);
    this.leftEye.add(leftSclera, leftIris, leftCornea);
    this.leftEye.position.set(-0.032, 1.67, 0.105);
    this.group.add(this.leftEye);

    this.rightEye = new THREE.Group();
    const rightSclera = new THREE.Mesh(eyeGeometry, eyeMaterials.sclera);
    const rightIris = new THREE.Mesh(new THREE.SphereGeometry(0.007, 16, 12), eyeMaterials.iris);
    rightIris.position.z = 0.005;
    const rightCornea = new THREE.Mesh(new THREE.SphereGeometry(0.015, 16, 12), eyeMaterials.cornea);
    rightCornea.scale.set(1, 0.9, 0.6);
    this.rightEye.add(rightSclera, rightIris, rightCornea);
    this.rightEye.position.set(0.032, 1.67, 0.105);
    this.group.add(this.rightEye);

    this.createEyelids();
  }

  createEyelids() {
    const lidGeometry = new THREE.SphereGeometry(0.016, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    const skinMaterial = this.mesh.material;

    this.upperLidLeft = new THREE.Mesh(lidGeometry, skinMaterial);
    this.upperLidLeft.position.set(-0.032, 1.68, 0.105);
    this.upperLidLeft.rotation.x = -0.1;
    this.group.add(this.upperLidLeft);

    this.lowerLidLeft = new THREE.Mesh(lidGeometry, skinMaterial);
    this.lowerLidLeft.position.set(-0.032, 1.66, 0.105);
    this.lowerLidLeft.rotation.x = Math.PI / 2 + 0.1;
    this.group.add(this.lowerLidLeft);

    this.upperLidRight = new THREE.Mesh(lidGeometry, skinMaterial);
    this.upperLidRight.position.set(0.032, 1.68, 0.105);
    this.upperLidRight.rotation.x = -0.1;
    this.group.add(this.upperLidRight);

    this.lowerLidRight = new THREE.Mesh(lidGeometry, skinMaterial);
    this.lowerLidRight.position.set(0.032, 1.66, 0.105);
    this.lowerLidRight.rotation.x = Math.PI / 2 + 0.1;
    this.group.add(this.lowerLidRight);
  }

  createHair() {
    const hairMaterial = createHairMaterial({ color: this.options.hairColor || [0.12, 0.08, 0.05] });
    const hairGeometry = new THREE.SphereGeometry(0.12, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2.2);
    hairGeometry.translate(0, 1.68, 0);
    this.hair = new THREE.Mesh(hairGeometry, hairMaterial);
    this.hair.castShadow = true;
    this.group.add(this.hair);

    if (this.options.facialHair) {
      this.createFacialHair();
    }
  }

  createFacialHair() {
    const facialHairMaterial = createFacialHairMaterial({ color: this.options.hairColor || [0.12, 0.08, 0.05] });
    const stubbleGeometry = new THREE.SphereGeometry(0.045, 12, 8, 0, Math.PI * 2, Math.PI / 3, Math.PI / 3);
    stubbleGeometry.translate(0, 1.6, 0.11);
    this.facialHair = new THREE.Mesh(stubbleGeometry, facialHairMaterial);
    this.group.add(this.facialHair);
  }

  createMouthInterior() {
    const teethMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xf5f0e8,
      roughness: 0.3,
      metalness: 0,
      clearcoat: 0.5,
      clearcoatRoughness: 0.1,
      envMapIntensity: 0.8,
    });

    const toothGeometry = new THREE.BoxGeometry(0.008, 0.012, 0.006);
    this.teeth = [];
    for (let i = 0; i < 10; i++) {
      const tooth = new THREE.Mesh(toothGeometry, teethMaterial);
      tooth.position.set(-0.036 + i * 0.008, 1.58, 0.115);
      tooth.rotation.x = -0.1;
      this.group.add(tooth);
      this.teeth.push(tooth);
    }
    for (let i = 0; i < 10; i++) {
      const tooth = new THREE.Mesh(toothGeometry, teethMaterial);
      tooth.position.set(-0.036 + i * 0.008, 1.565, 0.112);
      tooth.rotation.x = 0.1;
      tooth.scale.y = 0.8;
      this.group.add(tooth);
      this.teeth.push(tooth);
    }

    const tongueMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xc86b6b,
      roughness: 0.8,
      metalness: 0,
      envMapIntensity: 0.2,
    });
    const tongueGeometry = new THREE.SphereGeometry(0.02, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
    tongueGeometry.translate(0, -0.01, 0);
    this.tongue = new THREE.Mesh(tongueGeometry, tongueMaterial);
    this.tongue.position.set(0, 1.57, 0.1);
    this.tongue.scale.set(1, 0.5, 0.6);
    this.group.add(this.tongue);
  }

  generateProceduralMorphTargets(baseGeometry) {
    const position = baseGeometry.attributes.position;
    const count = position.count;

    for (const control of FACE_CONTROLS) {
      const morphPositions = new Float32Array(count * 3);
      for (let i = 0; i < count * 3; i++) {
        morphPositions[i] = position.array[i];
      }

      this.applyMorphDeformation(morphPositions, control.id, position);

      baseGeometry.morphAttributes.position.push(new THREE.BufferAttribute(morphPositions, 3));
      this.morphTargets[control.id] = baseGeometry.morphAttributes.position.length - 1;
    }

    baseGeometry.morphTargetsRelative = true;
  }

  applyMorphDeformation(positions, controlId, basePosition) {
    const stride = 3;
    const vertexCount = positions.length / stride;

    for (let i = 0; i < vertexCount; i++) {
      const x = basePosition.array[i * stride];
      const y = basePosition.array[i * stride + 1];
      const z = basePosition.array[i * stride + 2];

      let dx = 0, dy = 0, dz = 0;

      if (y < 1.4) continue;

      const faceCenterZ = 0.1;
      const faceDepth = z - faceCenterZ;

      switch (controlId) {
        case 'eyeBlinkLeft':
          if (x < 0 && faceDepth > -0.02 && faceDepth < 0.02 && y > 1.64 && y < 1.7) {
            dy = -0.008 * (1 - Math.abs(x) / 0.04) * (1 - Math.abs(faceDepth) / 0.02);
          }
          break;
        case 'eyeBlinkRight':
          if (x > 0 && faceDepth > -0.02 && faceDepth < 0.02 && y > 1.64 && y < 1.7) {
            dy = -0.008 * (1 - Math.abs(x) / 0.04) * (1 - Math.abs(faceDepth) / 0.02);
          }
          break;
        case 'mouthOpen':
          if (Math.abs(x) < 0.035 && faceDepth > -0.01 && faceDepth < 0.03 && y > 1.55 && y < 1.62) {
            dy = -0.015 * (1 - Math.abs(x) / 0.035) * (1 - faceDepth / 0.03);
          }
          break;
        case 'mouthSmileLeft':
          if (x < -0.01 && faceDepth > -0.01 && faceDepth < 0.03 && y > 1.55 && y < 1.63) {
            dx = 0.006; dy = 0.004;
          }
          break;
        case 'mouthSmileRight':
          if (x > 0.01 && faceDepth > -0.01 && faceDepth < 0.03 && y > 1.55 && y < 1.63) {
            dx = -0.006; dy = 0.004;
          }
          break;
        case 'browInnerUp':
          if (Math.abs(x) < 0.025 && faceDepth > -0.02 && faceDepth < 0.01 && y > 1.68 && y < 1.72) {
            dy = 0.006 * (1 - Math.abs(x) / 0.025);
          }
          break;
        case 'jawOpen':
          if (y < 1.58 && faceDepth > -0.02 && faceDepth < 0.03) {
            dy = -0.02 * (1 - (y - 1.45) / 0.13);
          }
          break;
      }

      positions[i * stride] += dx;
      positions[i * stride + 1] += dy;
      positions[i * stride + 2] += dz;
    }
  }

  // ============================================================================
  // FACE CONTROL API
  // ============================================================================

  setFaceControl(controlId, weight) {
    const control = FACE_CONTROLS.find(c => c.id === controlId);
    if (!control) return false;

    const clamped = Math.max(control.min, Math.min(control.max, weight));
    this.faceWeights[controlId] = clamped;
    this.updateMorphTargets();
    return true;
  }

  getFaceControl(controlId) {
    return this.faceWeights[controlId] ?? 0;
  }

  setExpression(expressionName, blend = 1) {
    const expression = EXPRESSIONS[expressionName];
    if (!expression) return false;

    if (expressionName === 'neutral') {
      for (const control of FACE_CONTROLS) {
        this.faceWeights[control.id] = control.default;
      }
    } else {
      for (const [controlId, weight] of Object.entries(expression.weights)) {
        const control = FACE_CONTROLS.find(c => c.id === controlId);
        if (control) {
          const targetWeight = control.default + (weight - control.default) * blend;
          this.faceWeights[controlId] = Math.max(control.min, Math.min(control.max, targetWeight));
        }
      }
    }
    this.updateMorphTargets();
    return true;
  }

  updateMorphTargets() {
    if (!this.mesh || !this.mesh.morphTargetInfluences) return;

    for (const [controlId, index] of Object.entries(this.morphTargets)) {
      const weight = this.faceWeights[controlId] ?? 0;
      this.mesh.morphTargetInfluences[index] = weight;
    }

    const blinkLeft = this.faceWeights.eyeBlinkLeft ?? 0;
    const blinkRight = this.faceWeights.eyeBlinkRight ?? 0;
    const squintLeft = this.faceWeights.eyeSquintLeft ?? 0;
    const squintRight = this.faceWeights.eyeSquintRight ?? 0;

    if (this.upperLidLeft) this.upperLidLeft.scale.y = 1 - blinkLeft * 0.9 - squintLeft * 0.5;
    if (this.lowerLidLeft) this.lowerLidLeft.scale.y = 1 - blinkLeft * 0.3;
    if (this.upperLidRight) this.upperLidRight.scale.y = 1 - blinkRight * 0.9 - squintRight * 0.5;
    if (this.lowerLidRight) this.lowerLidRight.scale.y = 1 - blinkRight * 0.3;

    const jawOpen = this.faceWeights.jawOpen ?? 0;
    if (this.tongue) this.tongue.position.y = 1.57 - jawOpen * 0.015;
    if (this.teeth) {
      for (let i = 0; i < this.teeth.length; i++) {
        const tooth = this.teeth[i];
        if (i < 10) {
          tooth.position.y = 1.58 - jawOpen * 0.01;
        } else {
          tooth.position.y = 1.565 + jawOpen * 0.01;
        }
      }
    }
  }

  // ============================================================================
  // WARDROBE API
  // ============================================================================

  setWardrobeItem(category, itemId) {
    const item = WARDROBE_ITEMS[itemId];
    if (!item || item.category !== category) return false;

    this.wardrobe[category] = itemId;
    this.applyWardrobe();
    return true;
  }

  getWardrobeItem(category) {
    return this.wardrobe[category];
  }

  applyWardrobe() {
    for (const key of Object.keys(this.wardrobe)) {
      const oldMesh = this[`wardrobe_${key}`];
      if (oldMesh) {
        this.group.remove(oldMesh);
        if (oldMesh.geometry) oldMesh.geometry.dispose();
        if (oldMesh.material) {
          if (Array.isArray(oldMesh.material)) {
            oldMesh.material.forEach(m => m.dispose());
          } else {
            oldMesh.material.dispose();
          }
        }
      }
    }

    for (const [category, itemId] of Object.entries(this.wardrobe)) {
      const item = WARDROBE_ITEMS[itemId];
      if (!item || !item.meshName) continue;

      const mesh = this.createWardrobeMesh(category, item);
      if (mesh) {
        this[`wardrobe_${category}`] = mesh;
        this.group.add(mesh);
      }
    }
  }

  createWardrobeMesh(category, item) {
    let geometry, material;

    switch (category) {
      case 'head':
        if (item.meshName === 'cap') {
          geometry = new THREE.CylinderGeometry(0.11, 0.1, 0.04, 16);
          geometry.translate(0, 1.78, 0);
          material = createClothMaterial({ color: this.hexToRgb(item.defaultColor || 0x1a1a2e) });
        } else if (item.meshName === 'beanie') {
          geometry = new THREE.SphereGeometry(0.115, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.1);
          geometry.translate(0, 1.75, 0);
          material = createClothMaterial({ color: this.hexToRgb(item.defaultColor || 0x2d2d44) });
        }
        break;

      case 'face':
        if (item.meshName === 'sunglasses' || item.meshName === 'glasses') {
          const frameGeo = new THREE.TorusGeometry(0.035, 0.003, 8, 32);
          const leftFrame = new THREE.Mesh(frameGeo, createMetalTrimMaterial({ color: item.defaultColor || 0x0a0a0a }));
          leftFrame.position.set(-0.032, 1.67, 0.115);
          leftFrame.rotation.x = Math.PI / 2;

          const rightFrame = new THREE.Mesh(frameGeo, createMetalTrimMaterial({ color: item.defaultColor || 0x0a0a0a }));
          rightFrame.position.set(0.032, 1.67, 0.115);
          rightFrame.rotation.x = Math.PI / 2;

          const bridgeGeo = new THREE.CylinderGeometry(0.002, 0.002, 0.02, 8);
          const bridge = new THREE.Mesh(bridgeGeo, createMetalTrimMaterial({ color: item.defaultColor || 0x0a0a0a }));
          bridge.position.set(0, 1.67, 0.115);
          bridge.rotation.z = Math.PI / 2;

          const group = new THREE.Group();
          group.add(leftFrame, rightFrame, bridge);
          return group;
        }
        break;

      case 'upperBody':
        let upperGeo = new THREE.CylinderGeometry(0.19, 0.17, 0.5, 16);
        upperGeo.translate(0, 1.1, 0);
        if (item.meshName === 'hoodie' || item.meshName === 'jacket') {
          upperGeo = new THREE.CylinderGeometry(0.2, 0.18, 0.52, 16);
          upperGeo.translate(0, 1.1, 0);
        }
        material = createClothMaterial({ color: this.hexToRgb(item.defaultColor || 0x1a1a2e), weaveScale: item.meshName === 'tshirt' ? 12 : 6 });
        geometry = upperGeo;
        break;

      case 'lowerBody':
        const lowerGeo = new THREE.CylinderGeometry(0.11, 0.085, 0.8, 16);
        lowerGeo.translate(0, 0.6, 0);
        material = createClothMaterial({ color: this.hexToRgb(item.defaultColor || 0x1a2a4a), weaveScale: 8 });
        geometry = lowerGeo;
        break;

      case 'feet':
        const footGeo = new THREE.BoxGeometry(0.09, 0.05, 0.22);
        footGeo.translate(0, 0.025, 0.05);
        const leftFoot = new THREE.Mesh(footGeo, createClothMaterial({ color: this.hexToRgb(item.defaultColor || 0xffffff) }));
        leftFoot.position.set(-0.06, 0, 0);
        const rightFoot = new THREE.Mesh(footGeo, createClothMaterial({ color: this.hexToRgb(item.defaultColor || 0xffffff) }));
        rightFoot.position.set(0.06, 0, 0);
        const footGroup = new THREE.Group();
        footGroup.add(leftFoot, rightFoot);
        return footGroup;
    }

    if (geometry && material) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    }
    return null;
  }

  hexToRgb(hex) {
    const r = ((hex >> 16) & 255) / 255;
    const g = ((hex >> 8) & 255) / 255;
    const b = (hex & 255) / 255;
    return [r, g, b];
  }

  // ============================================================================
  // SAVED LOOKS API
  // ============================================================================

  saveLook(name, description = '') {
    const look = {
      id: `look-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name,
      description,
      timestamp: new Date().toISOString(),
      faceWeights: { ...this.faceWeights },
      wardrobe: { ...this.wardrobe },
      options: {
        skinTone: this.options.skinTone,
        eyeColor: this.options.eyeColor,
        hairColor: this.options.hairColor,
        facialHair: this.options.facialHair,
      },
    };

    this.savedLooks.push(look);
    this.persistLooks();
    return look;
  }

  loadLook(lookId) {
    const look = this.savedLooks.find(l => l.id === lookId);
    if (!look) return false;

    this.faceWeights = { ...look.faceWeights };
    this.wardrobe = { ...look.wardrobe };
    this.options.skinTone = look.options.skinTone;
    this.options.eyeColor = look.options.eyeColor;
    this.options.hairColor = look.options.hairColor;
    this.options.facialHair = look.options.facialHair;

    this.updateMorphTargets();
    this.applyWardrobe();
    this.rebuildAppearance();
    return true;
  }

  deleteLook(lookId) {
    const index = this.savedLooks.findIndex(l => l.id === lookId);
    if (index >= 0) {
      this.savedLooks.splice(index, 1);
      this.persistLooks();
      return true;
    }
    return false;
  }

  getSavedLooks() {
    return [...this.savedLooks].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }

  persistLooks() {
    try {
      localStorage.setItem('tgg.character.looks.v1', JSON.stringify(this.savedLooks));
    } catch { /* storage full */ }
  }

  loadPersistedLooks() {
    try {
      const raw = localStorage.getItem('tgg.character.looks.v1');
      if (raw) this.savedLooks = JSON.parse(raw);
    } catch { /* corrupt or unavailable */ }
  }

  rebuildAppearance() {
    if (this.hair) { this.group.remove(this.hair); this.hair.geometry.dispose(); this.hair.material.dispose(); }
    if (this.facialHair) { this.group.remove(this.facialHair); this.facialHair.geometry.dispose(); this.facialHair.material.dispose(); }

    this.createHair();
    if (this.options.facialHair) this.createFacialHair();
  }

  // ============================================================================
  // UTILITY
  // ============================================================================

  getGroup() {
    return this.group;
  }

  dispose() {
    this.group.traverse(obj => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
        else obj.material.dispose();
      }
    });
    disposeCharacterMaterials();
  }
}

// ============================================================================
// CHARACTER FACTORY
// ============================================================================

export async function createCharacter(presetName = 'local', options = {}) {
  const preset = CHARACTER_PRESETS[presetName] || CHARACTER_PRESETS.local;
  const character = new Character({ ...preset, ...options });
  await character.build();
  character.loadPersistedLooks();
  return character;
}

export function validateCharacterGLB(buffer) {
  return validateGLB(buffer, CHARACTER_GLB_LIMITS);
}