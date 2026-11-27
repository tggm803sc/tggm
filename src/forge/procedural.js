/**
 * TGG local procedural asset generator.
 *
 * This is deliberately a rule-based mesh/rig builder, not a generative AI
 * model. It creates real geometry, UVs, PBR materials, a canvas texture and
 * authored transform animation clips. The generated node rig is exported as a
 * node hierarchy; it does not claim skinned or facial rigging.
 *
 * The prompts are keyword routing and palette seeds, not AI understanding.
 */
import * as THREE from 'three';

export const TEMPLATES = [
  {
    id: 'courier',
    name: 'TGG Courier Mech',
    kind: 'character',
    description: 'Stylised courier character with a node rig, Idle and Walk clips.',
    keywords: ['courier', 'mech', 'robot', 'character', 'npc', 'runner'],
    accent: 0x6fe7c2,
    base: 0x2c3540,
  },
  {
    id: 'beacon',
    name: 'TGG Relay Beacon',
    kind: 'prop',
    description: 'Sci-fi relay prop with a procedural Pulse clip.',
    keywords: ['beacon', 'relay', 'light', 'tower', 'prop', 'signal'],
    accent: 0x7cd8ff,
    base: 0x27323d,
  },
  {
    id: 'crate',
    name: 'TGG Cargo Crate',
    kind: 'prop',
    description: 'Game-ready cargo prop with panel texture and metal strapping.',
    keywords: ['crate', 'cargo', 'box', 'prop', 'container'],
    accent: 0xe8b45a,
    base: 0x3a3126,
  },
];

export const PROMPT_ROUTES = [
  { template: 'courier', words: ['courier', 'mech', 'robot', 'character', 'npc', 'runner', 'pilot'] },
  { template: 'beacon', words: ['beacon', 'relay', 'signal', 'tower', 'light'] },
  { template: 'crate', words: ['crate', 'cargo', 'box', 'container'] },
];

function hashSeed(input) {
  let hash = 2166136261;
  const text = String(input || 'tgg');
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed) {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let result = value;
    result = Math.imul(result ^ (result >>> 15), result | 1);
    result ^= result + Math.imul(result ^ (result >>> 7), result | 61);
    return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
  };
}

function pickTemplate(prompt, templateId) {
  if (templateId && TEMPLATES.some((template) => template.id === templateId)) {
    return TEMPLATES.find((template) => template.id === templateId);
  }
  const text = String(prompt || '').toLowerCase();
  for (const route of PROMPT_ROUTES) {
    if (route.words.some((word) => text.includes(word))) {
      return TEMPLATES.find((template) => template.id === route.template);
    }
  }
  return TEMPLATES[0];
}

function shiftColor(hex, amount, rng) {
  const color = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  color.getHSL(hsl);
  const hue = (hsl.h + (rng() - 0.5) * amount) % 1;
  const saturation = Math.min(1, Math.max(0, hsl.s + (rng() - 0.5) * 0.15));
  const lightness = Math.min(0.8, Math.max(0.12, hsl.l + (rng() - 0.5) * 0.1));
  return new THREE.Color().setHSL(hue < 0 ? hue + 1 : hue, saturation, lightness);
}

function makePanelTexture({ base = 0x2c3540, accent = 0x6fe7c2, seed = 1, label = 'TGG' } = {}) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const rng = mulberry32(seed);
  const baseColor = new THREE.Color(base);
  const accentColor = new THREE.Color(accent);
  ctx.fillStyle = `#${baseColor.getHexString()}`;
  ctx.fillRect(0, 0, 256, 256);
  const cell = 32;
  for (let y = 0; y < 256; y += cell) {
    for (let x = 0; x < 256; x += cell) {
      if (rng() > 0.58) {
        const mix = rng() * 0.22;
        const panel = baseColor.clone().lerp(new THREE.Color(0xffffff), mix);
        ctx.fillStyle = `#${panel.getHexString()}`;
        ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
      }
    }
  }
  ctx.strokeStyle = `rgba(0,0,0,0.34)`;
  ctx.lineWidth = 2;
  for (let x = 0; x <= 256; x += cell) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y <= 256; y += cell) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.strokeStyle = `#${accentColor.getHexString()}`;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(18, 214);
  ctx.lineTo(70, 214);
  ctx.stroke();
  ctx.fillStyle = `#${accentColor.getHexString()}`;
  ctx.font = 'bold 24px monospace';
  ctx.fillText(String(label).slice(0, 5).toUpperCase(), 18, 198);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.font = '10px monospace';
  ctx.fillText(`TGG LOCAL / ${seed.toString(16).toUpperCase()}`, 18, 244);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 1);
  texture.anisotropy = 4;
  texture.name = `${label.toLowerCase().replaceAll(' ', '-')}-panel`;
  return texture;
}

function box(w, h, d, material, name = '') {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function cyl(rTop, rBottom, height, segments, material, name = '') {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, height, segments), material);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function quatTrack(nodeName, times, eulers) {
  const values = [];
  for (const euler of eulers) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(euler[0], euler[1], euler[2], 'XYZ'));
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${nodeName}.quaternion`, times, values);
}

function buildCourier({ rng, accent, base, seed }) {
  const root = new THREE.Group();
  root.name = 'courier-root';
  const texture = makePanelTexture({ base, accent, seed, label: 'TGG COURIER' });
  const suit = new THREE.MeshStandardMaterial({
    name: 'courier-panel',
    map: texture || null,
    color: texture ? 0xffffff : base,
    roughness: 0.54,
    metalness: 0.3,
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x11161c, roughness: 0.5, metalness: 0.45 });
  const accentMaterial = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 1.8,
    roughness: 0.25,
    metalness: 0.2,
  });

  const hips = new THREE.Group();
  hips.name = 'courier_hips';
  hips.position.set(0, 0.92, 0);
  hips.userData.rigJoint = true;
  hips.add(box(0.42, 0.24, 0.28, dark, 'pelvis'));
  root.add(hips);

  const spine = new THREE.Group();
  spine.name = 'courier_spine';
  spine.position.set(0, 0.15, 0);
  spine.userData.rigJoint = true;
  spine.add(box(0.48, 0.28, 0.3, suit, 'torso'));
  hips.add(spine);

  const chest = new THREE.Group();
  chest.name = 'courier_chest';
  chest.position.set(0, 0.3, 0);
  chest.userData.rigJoint = true;
  chest.add(box(0.56, 0.25, 0.34, suit, 'chest'));
  const chestLight = box(0.1, 0.1, 0.025, accentMaterial, 'chest-light');
  chestLight.position.set(0, 0.02, 0.18);
  chest.add(chestLight);
  spine.add(chest);

  const neck = new THREE.Group();
  neck.name = 'courier_neck';
  neck.position.set(0, 0.22, 0);
  neck.userData.rigJoint = true;
  chest.add(neck);

  const head = new THREE.Group();
  head.name = 'courier_head';
  head.position.set(0, 0.15, 0);
  head.userData.rigJoint = true;
  head.add(box(0.3, 0.26, 0.3, suit, 'helmet'));
  const visor = box(0.22, 0.07, 0.025, accentMaterial, 'visor');
  visor.position.set(0, 0.02, 0.16);
  head.add(visor);
  const antenna = box(0.025, 0.22, 0.025, accentMaterial, 'antenna');
  antenna.position.set(0.11, 0.23, -0.04);
  head.add(antenna);
  neck.add(head);

  function arm(side) {
    const sign = side === 'L' ? 1 : -1;
    const shoulder = new THREE.Group();
    shoulder.name = `courier_shoulder_${side}`;
    shoulder.position.set(sign * 0.34, 0.05, 0);
    shoulder.userData.rigJoint = true;
    shoulder.add(box(0.14, 0.3, 0.16, suit, `upper-arm-${side}`));
    const elbow = new THREE.Group();
    elbow.name = `courier_elbow_${side}`;
    elbow.position.set(0, -0.3, 0);
    elbow.userData.rigJoint = true;
    elbow.add(box(0.12, 0.27, 0.14, dark, `forearm-${side}`));
    const hand = new THREE.Group();
    hand.name = `courier_hand_${side}`;
    hand.position.set(0, -0.28, 0);
    hand.userData.rigJoint = true;
    hand.add(box(0.12, 0.12, 0.14, accentMaterial, `hand-${side}`));
    elbow.add(hand);
    shoulder.add(elbow);
    chest.add(shoulder);
    return { shoulder, elbow, hand };
  }

  function leg(side) {
    const sign = side === 'L' ? 1 : -1;
    const hip = new THREE.Group();
    hip.name = `courier_hip_${side}`;
    hip.position.set(sign * 0.13, -0.08, 0);
    hip.userData.rigJoint = true;
    hip.add(box(0.16, 0.4, 0.18, suit, `thigh-${side}`));
    const knee = new THREE.Group();
    knee.name = `courier_knee_${side}`;
    knee.position.set(0, -0.4, 0);
    knee.userData.rigJoint = true;
    knee.add(box(0.14, 0.36, 0.16, dark, `shin-${side}`));
    const foot = new THREE.Group();
    foot.name = `courier_foot_${side}`;
    foot.position.set(0, -0.35, 0);
    foot.userData.rigJoint = true;
    const boot = box(0.16, 0.1, 0.28, dark, `boot-${side}`);
    boot.position.set(0, -0.04, 0.05);
    foot.add(boot);
    knee.add(foot);
    hip.add(knee);
    hips.add(hip);
    return { hip, knee, foot };
  }

  const leftArm = arm('L');
  const rightArm = arm('R');
  const leftLeg = leg('L');
  const rightLeg = leg('R');
  const pack = box(0.38, 0.36, 0.16, dark, 'backpack');
  pack.position.set(0, 0.02, -0.2);
  chest.add(pack);
  const packLight = box(0.18, 0.025, 0.02, accentMaterial, 'pack-light');
  packLight.position.set(0, 0.1, -0.29);
  chest.add(packLight);

  const joints = [
    hips, spine, chest, neck, head,
    leftArm.shoulder, leftArm.elbow, leftArm.hand,
    rightArm.shoulder, rightArm.elbow, rightArm.hand,
    leftLeg.hip, leftLeg.knee, leftLeg.foot,
    rightLeg.hip, rightLeg.knee, rightLeg.foot,
  ];
  root.userData.rig = {
    type: 'node',
    joints: joints.map((joint) => joint.name),
    skinning: false,
    facial: false,
  };

  const idleTimes = [0, 1, 2];
  const walkTimes = [0, 0.25, 0.5, 0.75, 1];
  const idle = new THREE.AnimationClip('Idle', 2, [
    new THREE.VectorKeyframeTrack('courier_hips.position', idleTimes, [0, 0.92, 0, 0, 0.94, 0, 0, 0.92, 0]),
    quatTrack('courier_chest', idleTimes, [[0, 0, 0], [0.04, 0.03, 0], [0, 0, 0]]),
    quatTrack('courier_head', idleTimes, [[0, 0, 0], [0.02, -0.08, 0], [0, 0, 0]]),
    quatTrack('courier_shoulder_L', idleTimes, [[0.06, 0, 0.08], [0.12, 0, 0.08], [0.06, 0, 0.08]]),
    quatTrack('courier_shoulder_R', idleTimes, [[0.06, 0, -0.08], [0.12, 0, -0.08], [0.06, 0, -0.08]]),
  ]);
  const walk = new THREE.AnimationClip('Walk', 1, [
    new THREE.VectorKeyframeTrack('courier_hips.position', walkTimes, [
      0, 0.92, 0,
      0, 0.96, 0,
      0, 0.92, 0,
      0, 0.96, 0,
      0, 0.92, 0,
    ]),
    quatTrack('courier_shoulder_L', walkTimes, [[0.6, 0, 0.08], [0, 0, 0.08], [-0.6, 0, 0.08], [0, 0, 0.08], [0.6, 0, 0.08]]),
    quatTrack('courier_shoulder_R', walkTimes, [[-0.6, 0, -0.08], [0, 0, -0.08], [0.6, 0, -0.08], [0, 0, -0.08], [-0.6, 0, -0.08]]),
    quatTrack('courier_hip_L', walkTimes, [[-0.55, 0, 0], [0, 0, 0], [0.55, 0, 0], [0, 0, 0], [-0.55, 0, 0]]),
    quatTrack('courier_hip_R', walkTimes, [[0.55, 0, 0], [0, 0, 0], [-0.55, 0, 0], [0, 0, 0], [0.55, 0, 0]]),
    quatTrack('courier_knee_L', walkTimes, [[0.1, 0, 0], [0.5, 0, 0], [0.1, 0, 0], [0.5, 0, 0], [0.1, 0, 0]]),
    quatTrack('courier_knee_R', walkTimes, [[0.1, 0, 0], [0.5, 0, 0], [0.1, 0, 0], [0.5, 0, 0], [0.1, 0, 0]]),
    quatTrack('courier_chest', walkTimes, [[0, 0.04, 0], [0, 0, 0], [0, -0.04, 0], [0, 0, 0], [0, 0.04, 0]]),
  ]);
  root.userData.clips = [idle, walk];
  root.userData.assetTemplate = 'courier';
  root.userData.promptRoute = 'local-keyword-router';
  root.userData.notes = 'Node-rigged character. Rigid segments; no skin weights or facial rig.';
  return { root, texture, clips: [idle, walk], kind: 'character' };
}

function buildBeacon({ rng, accent, base, seed }) {
  const root = new THREE.Group();
  root.name = 'relay-beacon-root';
  const texture = makePanelTexture({ base, accent, seed, label: 'TGG RELAY' });
  const shell = new THREE.MeshStandardMaterial({
    name: 'beacon-shell',
    map: texture || null,
    color: texture ? 0xffffff : base,
    roughness: 0.48,
    metalness: 0.52,
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0d1218, roughness: 0.45, metalness: 0.6 });
  const glow = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 2.4,
    roughness: 0.2,
    metalness: 0.1,
  });
  const baseMesh = cyl(0.7, 0.9, 0.18, 16, dark, 'beacon-base');
  baseMesh.position.y = 0.09;
  root.add(baseMesh);
  const column = cyl(0.22, 0.36, 1.35, 12, shell, 'beacon-column');
  column.position.y = 0.86;
  root.add(column);
  const cap = cyl(0.44, 0.3, 0.14, 12, shell, 'beacon-cap');
  cap.position.y = 1.6;
  root.add(cap);
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.23, 1), glow);
  core.name = 'beacon-core';
  core.position.y = 1.86;
  root.add(core);
  const rings = [];
  for (let index = 0; index < 3; index += 1) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34 + index * 0.1, 0.018, 8, 32), glow);
    ring.name = `beacon-ring-${index}`;
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.12 + index * 0.22;
    root.add(ring);
    rings.push(ring);
  }
  const pulse = new THREE.AnimationClip('Pulse', 2, rings.flatMap((ring, index) => [
    new THREE.VectorKeyframeTrack(`${ring.name}.scale`, [0, 1, 2], [
      1, 1, 1,
      1.18 + index * 0.04, 1.18 + index * 0.04, 1.18 + index * 0.04,
      1, 1, 1,
    ]),
  ]));
  root.userData.clips = [pulse];
  root.userData.assetTemplate = 'beacon';
  root.userData.notes = 'Prop with an authored scale Pulse clip. No skeleton.';
  return { root, texture, clips: [pulse], kind: 'prop' };
}

function buildCrate({ rng, accent, base, seed }) {
  const root = new THREE.Group();
  root.name = 'cargo-crate-root';
  const texture = makePanelTexture({ base, accent, seed, label: 'TGG CARGO' });
  const shell = new THREE.MeshStandardMaterial({
    name: 'crate-panel',
    map: texture || null,
    color: texture ? 0xffffff : base,
    roughness: 0.62,
    metalness: 0.24,
  });
  const metal = new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.4, metalness: 0.72 });
  const body = box(1.1, 0.95, 1.1, shell, 'crate-body');
  body.position.y = 0.475;
  root.add(body);
  const lid = box(1.16, 0.1, 1.16, metal, 'crate-lid');
  lid.position.y = 0.99;
  root.add(lid);
  for (const sign of [-1, 1]) {
    const strap = box(0.1, 1.0, 0.08, metal, `strap-${sign}`);
    strap.position.set(sign * 0.4, 0.5, 0.57);
    root.add(strap);
    const strapBack = box(0.1, 1.0, 0.08, metal, `strap-back-${sign}`);
    strapBack.position.set(sign * 0.4, 0.5, -0.57);
    root.add(strapBack);
  }
  const badge = box(0.3, 0.1, 0.02, new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 1.2,
    roughness: 0.3,
  }), 'crate-badge');
  badge.position.set(0, 0.55, 0.56);
  root.add(badge);
  root.userData.clips = [];
  root.userData.assetTemplate = 'crate';
  root.userData.notes = 'Static prop. No rig and no clip.';
  return { root, texture, clips: [], kind: 'prop' };
}

export function generateProceduralAsset({
  templateId = null,
  prompt = '',
  seed = 7,
} = {}) {
  const template = pickTemplate(prompt, templateId);
  const resolvedSeed = Number(seed) || hashSeed(prompt || template.id);
  const rng = mulberry32(hashSeed(`${template.id}:${resolvedSeed}`));
  const accent = new THREE.Color(shiftColor(template.accent, 0.08, rng));
  const base = new THREE.Color(shiftColor(template.base, 0.06, rng));
  const build = template.id === 'beacon' ? buildBeacon : template.id === 'crate' ? buildCrate : buildCourier;
  const built = build({ rng, accent, base, seed: resolvedSeed });
  const name = template.id === 'courier'
    ? `Courier Mech ${String(resolvedSeed).slice(-3)}`
    : template.id === 'beacon'
      ? `Relay Beacon ${String(resolvedSeed).slice(-3)}`
      : `Cargo Crate ${String(resolvedSeed).slice(-3)}`;
  built.root.userData.templateName = name;
  built.root.userData.prompt = String(prompt || '').slice(0, 500);
  built.root.userData.provider = 'tgg-local-procedural';
  built.root.userData.license = {
    name: 'TGG Procedural Output — project use',
    commercialUse: 'permitted-for-tgg-generated-output',
    restrictions: 'No third-party model or source asset rights are granted by this local generator. Review TGG terms before external distribution.',
  };
  return {
    root: built.root,
    name,
    kind: built.kind,
    template: template.id,
    templateName: template.name,
    clips: built.clips,
    texture: built.texture,
    provider: 'tgg-local-procedural',
    prompt: String(prompt || ''),
    seed: resolvedSeed,
    source: {
      type: 'local-procedural',
      name: 'TGG Local Procedural',
      url: null,
    },
    license: built.root.userData.license,
    notes: template.description,
  };
}

/**
 * Local image-to-relief. The supplied image drives luminance displacement on a
 * textured plane. This is not AI multiview reconstruction.
 */
export function generateReliefAsset(image, {
  name = 'Image Relief',
  seed = 7,
  depth = 0.34,
  size = 2,
} = {}) {
  const canvas = document.createElement('canvas');
  const resolution = 96;
  canvas.width = resolution;
  canvas.height = resolution;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0, resolution, resolution);
  const pixels = ctx.getImageData(0, 0, resolution, resolution).data;
  const geometry = new THREE.PlaneGeometry(size, size, resolution - 1, resolution - 1);
  const position = geometry.attributes.position;
  for (let y = 0; y < resolution; y += 1) {
    for (let x = 0; x < resolution; x += 1) {
      const pixel = (y * resolution + x) * 4;
      const luminance = (pixels[pixel] * 0.2126 + pixels[pixel + 1] * 0.7152 + pixels[pixel + 2] * 0.0722) / 255;
      const index = y * resolution + x;
      position.setZ(index, (luminance - 0.5) * depth);
    }
  }
  geometry.computeVertexNormals();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.name = `${name.toLowerCase().replaceAll(' ', '-')}-relief-texture`;
  const material = new THREE.MeshStandardMaterial({
    name: 'relief-material',
    map: texture,
    roughness: 0.62,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const root = new THREE.Group();
  root.name = 'image-relief-root';
  const plane = new THREE.Mesh(geometry, material);
  plane.name = 'relief-surface';
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0.5;
  root.add(plane);
  const backing = box(size + 0.08, 0.08, size + 0.08, new THREE.MeshStandardMaterial({
    color: 0x12171e,
    roughness: 0.55,
    metalness: 0.4,
  }), 'relief-backing');
  backing.position.y = 0.02;
  root.add(backing);
  root.userData.clips = [];
  root.userData.assetTemplate = 'relief';
  root.userData.assetsource = 'local-relief';
  return {
    root,
    name,
    kind: 'prop',
    template: 'relief',
    templateName: 'TGG Local Image Relief',
    clips: [],
    texture,
    provider: 'tgg-local-relief',
    source: {
      type: 'local-image-relief',
      name: 'TGG Local Image Relief',
      url: null,
    },
    license: {
      name: 'User-supplied image — verify rights',
      commercialUse: 'depends-on-source-image',
      restrictions: 'The output inherits the supplied image rights. TGG does not grant rights to the source image.',
    },
    notes: 'Luminance displacement, not AI multiview reconstruction.',
    seed,
  };
}

export function defaultTemplateId(prompt = '') {
  return pickTemplate(prompt, null).id;
}
