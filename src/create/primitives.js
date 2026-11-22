/**
 * Parametric primitives and a starter prop library. Every mesh remembers how
 * it was made (`userData.geo`) so projects stay editable, not baked blobs.
 */
import * as THREE from 'three';
import { commit, newId, registerObject, setSelection, newId as uid } from '../core/state.js';
import { view } from '../core/scene.js';
import { makeMaterial, presetMaterial } from './materials.js';

export const PRIMITIVE_DEFS = {
  box: { label: 'Cube', icon: '▣', params: { width: 1, height: 1, depth: 1, segments: 1 } },
  sphere: { label: 'Sphere', icon: '◉', params: { radius: 0.6, widthSegments: 40, heightSegments: 24 } },
  cylinder: {
    label: 'Cylinder',
    icon: '▮',
    params: { radiusTop: 0.35, radiusBottom: 0.35, height: 1.2, radialSegments: 32 },
  },
  cone: { label: 'Cone', icon: '▲', params: { radius: 0.5, height: 1.1, radialSegments: 32 } },
  torus: {
    label: 'Torus',
    icon: '◎',
    params: { radius: 0.55, tube: 0.16, radialSegments: 20, tubularSegments: 48 },
  },
  capsule: { label: 'Capsule', icon: '⬬', params: { radius: 0.3, length: 0.8, capSegments: 8, radialSegments: 24 } },
  plane: { label: 'Plane', icon: '▭', params: { width: 2, height: 2, segments: 4 } },
  ring: { label: 'Ring', icon: '◯', params: { innerRadius: 0.3, outerRadius: 0.55, thetaSegments: 48 } },
  ico: { label: 'Icosa', icon: '⬡', params: { radius: 0.6, detail: 1 } },
  octa: { label: 'Octa', icon: '◇', params: { radius: 0.6, detail: 0 } },
  dodeca: { label: 'Dodeca', icon: '⬢', params: { radius: 0.6, detail: 0 } },
  tube: {
    label: 'Sweep',
    icon: '⌁',
    params: { radius: 0.18, height: 1.4, radialSegments: 20 },
  },
};

export function normalizeParams(kind, params = {}) {
  const def = PRIMITIVE_DEFS[kind] || PRIMITIVE_DEFS.box;
  return { ...def.params, ...params };
}

export function makeGeometry(kind, rawParams = {}) {
  const params = normalizeParams(kind, rawParams);
  let geo;
  switch (kind) {
    case 'sphere':
      geo = new THREE.SphereGeometry(params.radius, params.widthSegments, params.heightSegments);
      break;
    case 'cylinder':
      geo = new THREE.CylinderGeometry(
        params.radiusTop,
        params.radiusBottom,
        params.height,
        params.radialSegments,
      );
      break;
    case 'cone':
      geo = new THREE.ConeGeometry(params.radius, params.height, params.radialSegments);
      break;
    case 'torus':
      geo = new THREE.TorusGeometry(params.radius, params.tube, params.radialSegments, params.tubularSegments);
      break;
    case 'capsule':
      geo = new THREE.CapsuleGeometry(params.radius, params.length, params.capSegments, params.radialSegments);
      break;
    case 'plane':
      geo = new THREE.PlaneGeometry(params.width, params.height, params.segments, params.segments);
      geo.rotateX(-Math.PI / 2);
      break;
    case 'ring':
      geo = new THREE.RingGeometry(params.innerRadius, params.outerRadius, params.thetaSegments);
      geo.rotateX(-Math.PI / 2);
      break;
    case 'ico':
      geo = new THREE.IcosahedronGeometry(params.radius, params.detail);
      break;
    case 'octa':
      geo = new THREE.OctahedronGeometry(params.radius, params.detail);
      break;
    case 'dodeca':
      geo = new THREE.DodecahedronGeometry(params.radius, params.detail);
      break;
    case 'tube': {
      const points = [];
      const segments = 24;
      for (let i = 0; i <= segments; i += 1) {
        const t = i / segments;
        points.push(
          new THREE.Vector3(
            Math.sin(t * Math.PI * 2) * 0.22,
            t * params.height - params.height / 2,
            Math.cos(t * Math.PI * 2) * 0.22,
          ),
        );
      }
      const curve = new THREE.CatmullRomCurve3(points);
      geo = new THREE.TubeGeometry(curve, 64, params.radius, params.radialSegments, false);
      break;
    }
    case 'box':
    default:
      geo = new THREE.BoxGeometry(params.width, params.height, params.depth, params.segments, params.segments, params.segments);
  }
  geo.computeBoundingBox();
  return geo;
}

export function createPrimitive(kind, opts = {}) {
  const params = normalizeParams(kind, opts.params);
  const geo = makeGeometry(kind, params);
  const material = opts.material
    ? opts.material
    : presetMaterial(opts.preset || 'studio', opts.materialDesc || {});
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = opts.name || PRIMITIVE_DEFS[kind]?.label || 'Object';
  mesh.userData.id = opts.id || newId('mesh');
  mesh.userData.geo = { kind, params };
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  geo.computeBoundingBox();
  const bbox = geo.boundingBox;
  if (opts.position) mesh.position.fromArray(opts.position);
  else mesh.position.set(view.controls.target.x, -bbox.min.y + 0.001, view.controls.target.z);
  if (opts.rotation) mesh.rotation.set(opts.rotation[0], opts.rotation[1], opts.rotation[2]);
  if (opts.scale) mesh.scale.fromArray(opts.scale);
  return mesh;
}

export function addPrimitive(kind, opts = {}) {
  const mesh = createPrimitive(kind, opts);
  view.world.add(mesh);
  registerObject(mesh);
  setSelection([mesh]);
  commit(`Add ${mesh.name}`);
  return mesh;
}

/* ------------------------------------------------------------------ *
 * Props — small kit-bashed groups that give AI prompts something real.
 * ------------------------------------------------------------------ */

function part(geo, material, position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1]) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.fromArray(position);
  mesh.rotation.fromArray(rotation);
  mesh.scale.fromArray(scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function mat(name, overrides) {
  return presetMaterial(name, overrides);
}

const MATERIAL_CACHE = new Map();
function sharedMat(name, overrides) {
  const key = `${name}:${JSON.stringify(overrides || {})}`;
  if (!MATERIAL_CACHE.has(key)) {
    const material = mat(name, overrides);
    material.userData.shared = true;
    MATERIAL_CACHE.set(key, material);
  }
  return MATERIAL_CACHE.get(key);
}

const PROP_BUILDERS = {
  tree: () => {
    const g = new THREE.Group();
    g.add(part(new THREE.CylinderGeometry(0.12, 0.2, 1.6, 10), sharedMat('bark'), [0, 0.8, 0]));
    const leaf = sharedMat('leaf');
    g.add(part(new THREE.IcosahedronGeometry(0.85, 1), leaf, [0, 1.95, 0], [0, 0, 0], [1, 1.1, 1]));
    g.add(part(new THREE.IcosahedronGeometry(0.6, 1), leaf, [0.55, 1.65, 0.2], [0, 0.6, 0], [0.9, 0.9, 0.9]));
    g.add(part(new THREE.IcosahedronGeometry(0.52, 1), leaf, [-0.5, 1.6, -0.15], [0, 1.2, 0]));
    return g;
  },
  rock: () => {
    const g = new THREE.Group();
    const geo = new THREE.IcosahedronGeometry(0.65, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const f = 0.82 + Math.sin(i * 12.9898) * 0.22;
      pos.setXYZ(i, pos.getX(i) * f, pos.getY(i) * f * 0.72, pos.getZ(i) * f);
    }
    geo.computeVertexNormals();
    const material = sharedMat('concrete', { roughness: 1 });
    material.flatShading = true;
    g.add(part(geo, material, [0, 0.34, 0]));
    return g;
  },
  crystal: () => {
    const g = new THREE.Group();
    const glow = sharedMat('jade', { emissive: '#1de9b6', emissiveIntensity: 0.9, roughness: 0.15 });
    g.add(part(new THREE.OctahedronGeometry(0.42, 0), glow, [0, 0.55, 0], [0, 0.4, 0], [0.8, 1.8, 0.8]));
    g.add(part(new THREE.OctahedronGeometry(0.24, 0), glow, [0.34, 0.28, 0.1], [0, 1.1, 0.2], [0.7, 1.2, 0.7]));
    return g;
  },
  building: () => {
    const g = new THREE.Group();
    const shell = sharedMat('concrete');
    const glass = sharedMat('glass', { opacity: 0.35 });
    g.add(part(new THREE.BoxGeometry(2.4, 5.2, 2.2), shell, [0, 2.6, 0]));
    g.add(part(new THREE.BoxGeometry(2.46, 0.18, 2.26), sharedMat('obsidian'), [0, 3.5, 0]));
    for (let i = 0; i < 4; i += 1) {
      g.add(part(new THREE.BoxGeometry(2.0, 0.55, 0.04), glass, [0, 1.0 + i * 1.05, 1.12]));
    }
    g.add(part(new THREE.BoxGeometry(0.5, 1.0, 0.06), sharedMat('neon'), [0, 2.4, 1.15]));
    return g;
  },
  tower: () => {
    const g = new THREE.Group();
    const shell = sharedMat('metal', { roughness: 0.6 });
    g.add(part(new THREE.CylinderGeometry(0.5, 0.9, 4.5, 12), shell, [0, 2.25, 0]));
    g.add(part(new THREE.CylinderGeometry(1.1, 1.1, 0.3, 16), sharedMat('neon'), [0, 4.1, 0]));
    g.add(part(new THREE.ConeGeometry(0.35, 1.2, 8), sharedMat('metal'), [0, 4.9, 0]));
    return g;
  },
  car: () => {
    const g = new THREE.Group();
    const paint = sharedMat('fabric', { color: '#d64545', metalness: 0.5, roughness: 0.3 });
    const dark = sharedMat('obsidian');
    g.add(part(new THREE.BoxGeometry(1.9, 0.5, 4.0), paint, [0, 0.55, 0]));
    g.add(part(new THREE.BoxGeometry(1.65, 0.55, 1.9), sharedMat('glass', { opacity: 0.55 }), [0, 0.98, 0.15]));
    const wheel = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 20);
    [-0.92, 0.92].forEach((x) => {
      [-1.25, 1.25].forEach((z) => {
        g.add(part(wheel, dark, [x, 0.36, z], [0, 0, Math.PI / 2]));
      });
    });
    g.add(part(new THREE.BoxGeometry(0.4, 0.16, 0.06), sharedMat('neon', { color: '#fff3c4' }), [-0.55, 0.62, 2.02]));
    g.add(part(new THREE.BoxGeometry(0.4, 0.16, 0.06), sharedMat('neon', { color: '#fff3c4' }), [0.55, 0.62, 2.02]));
    return g;
  },
  stage: () => {
    const g = new THREE.Group();
    const deck = sharedMat('wood');
    const truss = sharedMat('metal');
    g.add(part(new THREE.BoxGeometry(5.5, 0.3, 3.4), deck, [0, 0.15, 0]));
    [-2.6, 2.6].forEach((x) => {
      g.add(part(new THREE.BoxGeometry(0.12, 3.2, 0.12), truss, [x, 1.8, -1.5]));
    });
    g.add(part(new THREE.BoxGeometry(5.3, 0.14, 0.14), truss, [0, 3.35, -1.5]));
    const light = sharedMat('ember');
    [-1.8, 0, 1.8].forEach((x) => {
      g.add(part(new THREE.CylinderGeometry(0.16, 0.24, 0.34, 14), light, [x, 3.1, -1.4], [0.4, 0, 0]));
    });
    g.add(part(new THREE.BoxGeometry(0.9, 1.3, 0.8), sharedMat('obsidian'), [-2.1, 0.95, -0.9]));
    g.add(part(new THREE.BoxGeometry(0.9, 1.3, 0.8), sharedMat('obsidian'), [2.1, 0.95, -0.9]));
    return g;
  },
  microphone: () => {
    const g = new THREE.Group();
    g.add(part(new THREE.CylinderGeometry(0.035, 0.05, 0.28, 14), sharedMat('metal'), [0, 0.14, 0]));
    g.add(part(new THREE.SphereGeometry(0.13, 20, 14), sharedMat('metal', { roughness: 0.25, metalness: 1 }), [0, 0.38, 0]));
    g.add(part(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 8), sharedMat('obsidian'), [0, -0.25, 0]));
    return g;
  },
  guitar: () => {
    const g = new THREE.Group();
    const body = sharedMat('wood', { color: '#8a4b2a' });
    const neck = sharedMat('wood', { color: '#2c1a10' });
    g.add(part(new THREE.BoxGeometry(0.62, 0.14, 0.86), body, [0, 0.5, 0], [0.25, 0, 0.15]));
    g.add(part(new THREE.BoxGeometry(0.14, 0.1, 1.15), neck, [0, 1.16, 0.46], [0.25, 0, 0.15]));
    g.add(part(new THREE.BoxGeometry(0.2, 0.08, 0.3), neck, [0, 1.62, 0.75], [0.25, 0, 0.15]));
    g.add(part(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 16), sharedMat('gold'), [0, 0.48, 0.08], [Math.PI / 2, 0, 0]));
    return g;
  },
  sword: () => {
    const g = new THREE.Group();
    g.add(part(new THREE.BoxGeometry(0.1, 1.35, 0.03), sharedMat('chrome'), [0, 0.95, 0]));
    g.add(part(new THREE.BoxGeometry(0.46, 0.07, 0.09), sharedMat('gold'), [0, 0.26, 0]));
    g.add(part(new THREE.CylinderGeometry(0.045, 0.045, 0.3, 10), sharedMat('leather'), [0, 0.08, 0]));
    g.add(part(new THREE.SphereGeometry(0.07, 12, 8), sharedMat('gold'), [0, -0.1, 0]));
    return g;
  },
  lamp: () => {
    const g = new THREE.Group();
    g.add(part(new THREE.CylinderGeometry(0.05, 0.09, 2.4, 12), sharedMat('metal'), [0, 1.2, 0]));
    g.add(part(new THREE.CylinderGeometry(0.3, 0.18, 0.24, 16), sharedMat('metal'), [0, 2.45, 0]));
    g.add(part(new THREE.SphereGeometry(0.12, 16, 10), sharedMat('neon', { color: '#ffe0a3' }), [0, 2.33, 0]));
    const light = new THREE.PointLight('#ffd9a0', 12, 7, 2);
    light.position.set(0, 2.3, 0);
    g.add(light);
    return g;
  },
  neon: () => {
    const g = new THREE.Group();
    g.add(part(new THREE.BoxGeometry(0.12, 2.2, 0.12), sharedMat('metal'), [-0.9, 1.1, 0]));
    g.add(part(new THREE.BoxGeometry(0.12, 2.2, 0.12), sharedMat('metal'), [0.9, 1.1, 0]));
    const glow = sharedMat('neon', { color: '#ff4fa3', emissive: '#ff4fa3', emissiveIntensity: 3 });
    g.add(part(new THREE.TorusGeometry(0.62, 0.05, 12, 48), glow, [0, 1.7, 0]));
    g.add(part(new THREE.BoxGeometry(1.5, 0.07, 0.06), glow, [0, 1.7, 0]));
    return g;
  },
  speaker: () => {
    const g = new THREE.Group();
    const cab = sharedMat('obsidian');
    g.add(part(new THREE.BoxGeometry(0.9, 1.6, 0.75), cab, [0, 0.8, 0]));
    const cone = sharedMat('metal', { color: '#3a3f4a' });
    g.add(part(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 24), cone, [0, 1.0, 0.39], [Math.PI / 2, 0, 0]));
    g.add(part(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 20), cone, [0, 0.42, 0.39], [Math.PI / 2, 0, 0]));
    return g;
  },
  drum: () => {
    const g = new THREE.Group();
    const skin = sharedMat('porcelain', { color: '#efe7d5' });
    g.add(part(new THREE.CylinderGeometry(0.45, 0.45, 0.55, 24), sharedMat('metal', { color: '#8c1f2b' }), [0, 0.55, 0]));
    g.add(part(new THREE.CylinderGeometry(0.46, 0.46, 0.04, 24), skin, [0, 0.84, 0]));
    g.add(part(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 8), sharedMat('chrome'), [0.32, 1.25, 0.2], [0.4, 0, 0.2]));
    return g;
  },
  bench: () => {
    const g = new THREE.Group();
    g.add(part(new THREE.BoxGeometry(2.0, 0.12, 0.55), sharedMat('wood'), [0, 0.48, 0]));
    g.add(part(new THREE.BoxGeometry(2.0, 0.5, 0.1), sharedMat('wood'), [0, 0.8, -0.25]));
    [-0.8, 0.8].forEach((x) => {
      g.add(part(new THREE.BoxGeometry(0.1, 0.46, 0.48), sharedMat('metal'), [x, 0.23, 0]));
    });
    return g;
  },
  portal: () => {
    const g = new THREE.Group();
    const glow = sharedMat('neon', { color: '#4fd1c5', emissive: '#4fd1c5', emissiveIntensity: 2.6 });
    g.add(part(new THREE.TorusGeometry(0.95, 0.08, 16, 64), glow, [0, 1.1, 0]));
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.9, 48),
      new THREE.MeshBasicMaterial({ color: '#0c3e42', transparent: true, opacity: 0.7, side: THREE.DoubleSide }),
    );
    disc.position.set(0, 1.1, 0);
    g.add(disc);
    return g;
  },
  drone: () => {
    const g = new THREE.Group();
    g.add(part(new THREE.SphereGeometry(0.22, 16, 12), sharedMat('obsidian'), [0, 1.2, 0]));
    const arm = sharedMat('metal');
    g.add(part(new THREE.BoxGeometry(1.0, 0.06, 0.08), arm, [0, 1.2, 0]));
    g.add(part(new THREE.BoxGeometry(0.08, 0.06, 1.0), arm, [0, 1.2, 0]));
    [-0.45, 0.45].forEach((x) => {
      [-0.45, 0.45].forEach((z) => {
        g.add(part(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 20), sharedMat('metal', { color: '#2a2e36' }), [x, 1.24, z]));
      });
    });
    g.add(part(new THREE.SphereGeometry(0.07, 10, 8), sharedMat('neon'), [0, 1.16, 0.2]));
    return g;
  },
  spaceship: () => {
    const g = new THREE.Group();
    g.add(part(new THREE.CylinderGeometry(0.3, 0.55, 2.6, 18), sharedMat('chrome'), [0, 1.6, 0], [Math.PI / 2, 0, 0]));
    g.add(part(new THREE.ConeGeometry(0.55, 1.0, 18), sharedMat('metal'), [0, 1.6, 1.8], [Math.PI / 2, 0, 0]));
    g.add(part(new THREE.BoxGeometry(2.1, 0.08, 0.7), sharedMat('metal'), [0, 1.6, -0.4]));
    g.add(part(new THREE.ConeGeometry(0.28, 0.7, 12), sharedMat('neon', { color: '#4fd1c5' }), [0, 1.6, -1.5], [-Math.PI / 2, 0, 0]));
    return g;
  },
  planet: () => {
    const g = new THREE.Group();
    g.add(part(new THREE.SphereGeometry(1.4, 48, 32), sharedMat('jade', { emissive: '#0a2a25', roughness: 0.8 }), [0, 2.4, 0]));
    g.add(part(new THREE.RingGeometry(1.8, 2.5, 64), sharedMat('sand', { transparent: true, opacity: 0.45, side: 'double' }), [0, 2.4, 0], [-Math.PI / 2.4, 0.2, 0]));
    return g;
  },
  plant: () => {
    const g = new THREE.Group();
    g.add(part(new THREE.CylinderGeometry(0.24, 0.18, 0.42, 14), sharedMat('clay'), [0, 0.21, 0]));
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      g.add(
        part(
          new THREE.ConeGeometry(0.11, 0.9, 8),
          sharedMat('leaf'),
          [Math.cos(a) * 0.14, 0.78, Math.sin(a) * 0.14],
          [Math.cos(a) * 0.45, 0, -Math.sin(a) * 0.45],
        ),
      );
    }
    return g;
  },
  pillar: () => {
    const g = new THREE.Group();
    g.add(part(new THREE.CylinderGeometry(0.32, 0.36, 2.6, 20), sharedMat('concrete'), [0, 1.3, 0]));
    g.add(part(new THREE.BoxGeometry(0.86, 0.14, 0.86), sharedMat('concrete'), [0, 2.67, 0]));
    g.add(part(new THREE.BoxGeometry(0.86, 0.14, 0.86), sharedMat('concrete'), [0, 0.07, 0]));
    g.add(part(new THREE.TorusGeometry(0.2, 0.03, 8, 30), sharedMat('gold'), [0, 2.1, 0.35]));
    return g;
  },
};

export const PROP_LIBRARY = Object.keys(PROP_BUILDERS).map((id) => ({
  id,
  label: id.charAt(0).toUpperCase() + id.slice(1),
}));

export function createProp(kind, opts = {}) {
  const builder = PROP_BUILDERS[kind];
  if (!builder) throw new Error(`Unknown prop: ${kind}`);
  const group = builder();
  group.name = opts.name || kind.charAt(0).toUpperCase() + kind.slice(1);
  group.userData.id = opts.id || uid('prop');
  group.userData.prop = kind;
  group.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  const box = new THREE.Box3().setFromObject(group);
  if (opts.position) group.position.fromArray(opts.position);
  else {
    group.position.set(
      view.controls.target.x + (opts.offsetX ?? 0),
      Number.isFinite(box.min.y) ? -box.min.y : 0,
      view.controls.target.z + (opts.offsetZ ?? 0),
    );
  }
  if (opts.rotation) group.rotation.y = opts.rotation;
  if (opts.scale) group.scale.setScalar(opts.scale);
  return group;
}

export function addProp(kind, opts = {}) {
  const prop = createProp(kind, opts);
  view.world.add(prop);
  registerObject(prop);
  setSelection([prop]);
  commit(`Add ${prop.name}`);
  return prop;
}

export function latestMaterialColor(mesh) {
  const m = mesh?.material;
  if (!m) return '#c8c2b6';
  if (Array.isArray(m)) return `#${m[0].color?.getHexString?.() || 'c8c2b6'}`;
  return `#${m.color?.getHexString?.() || 'c8c2b6'}`;
}

export function createStudioMaterial(color) {
  return makeMaterial({ color });
}
