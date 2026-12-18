/** One car-space pigment layer on the existing PBR paint surface. */
import { BufferAttribute, Box3, Color, DoubleSide, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { releaseNextgenMaterialDetail } from '../reality/nextgen-materials.js';

const PATTERNS = new Map([['duo-stripe', 1], ['sweep', 2], ['two-tone', 3], ['numbered', 4]]);
const bindings = new WeakMap();
const colorValue = value => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value.toLowerCase() : null;
const attributes = 'tggWrapPosition';

function normalized(input) {
  if (!PATTERNS.has(input?.pattern)) return null;
  const primary = colorValue(input.primary), accent = colorValue(input.accent);
  if (!primary || !accent) return null;
  return { pattern: input.pattern, primary, accent,
    number: Number.isFinite(input.number) ? Math.min(99, Math.max(0, Math.trunc(input.number))) : 0 };
}

const VERTEX_DECLARATIONS = `
attribute vec3 tggWrapPosition;
varying vec3 vTggWrap;
`;

const FRAGMENT_DECLARATIONS = `
varying vec3 vTggWrap;
uniform vec3 tggWrapPrimary;
uniform vec3 tggWrapAccent;
uniform float tggWrapPattern;
uniform float tggWrapNumber;

// Analytic seven-segment digits: no extra decal geometry or texture.
float tggWrapRect(vec2 p, vec2 center, vec2 halfSize) {
  vec2 d = abs(p - center);
  return 1.0 - smoothstep(0.0, 0.028, max(d.x - halfSize.x, d.y - halfSize.y));
}
float tggWrapDigit(vec2 p, float digit) {
  if (abs(p.x) > 0.4 || abs(p.y) > 0.52) return 0.0;
  float ink = 0.0;
  if (digit != 1.0 && digit != 4.0) ink += tggWrapRect(p, vec2(0., .42), vec2(.21,.043));
  if (digit != 5.0 && digit != 6.0) ink += tggWrapRect(p, vec2(.26,.22), vec2(.043,.15));
  if (digit != 2.0) ink += tggWrapRect(p, vec2(.26,-.22), vec2(.043,.15));
  if (digit != 1.0 && digit != 4.0 && digit != 7.0) ink += tggWrapRect(p, vec2(0.,-.42), vec2(.21,.043));
  if (digit == 0.0 || digit == 2.0 || digit == 6.0 || digit == 8.0) ink += tggWrapRect(p, vec2(-.26,-.22), vec2(.043,.15));
  if (digit != 1.0 && digit != 2.0 && digit != 3.0 && digit != 7.0) ink += tggWrapRect(p, vec2(-.26,.22), vec2(.043,.15));
  if (digit != 0.0 && digit != 1.0 && digit != 7.0) ink += tggWrapRect(p, vec2(0.,0.), vec2(.21,.043));
  return clamp(ink, 0.0, 1.0);
}
vec3 tggWrapPigment(vec3 p) {
  float ax = abs(p.x);
  float accent = 1.0 - smoothstep(.054, .065, abs(ax - .16));
  if (tggWrapPattern == 2.0) {
    float sweep = abs((p.y - .42) + .46 * (p.z + .05) + .13 * (1.0 - ax));
    accent = 1.0 - smoothstep(.079,.088,sweep);
  } else if (tggWrapPattern == 3.0) {
    accent = smoothstep(.515,.533,p.y);
  } else if (tggWrapPattern == 4.0) {
    accent = max(accent, 1.0 - smoothstep(.025,.038,abs(p.y-.3)));
    if (ax > .70) {
      // Mirror the projection basis, not the digits, on the opposite door.
      vec2 panel = vec2((p.z - .22) * sign(p.x) / .19, (p.y - .47) / .22);
      float panelMask = tggWrapRect(panel, vec2(0.,0.), vec2(.92,.66));
      if (panelMask > 0.0) {
        float tens = floor(tggWrapNumber / 10.0);
        float ones = mod(tggWrapNumber, 10.0);
        float mark = max(tggWrapDigit(vec2((panel.x+.42)*1.12,panel.y),tens),
          tggWrapDigit(vec2((panel.x-.42)*1.12,panel.y),ones));
        bool light = dot(tggWrapAccent, vec3(.2126,.7152,.0722)) > .33;
        vec3 ink = light ? vec3(.018) : vec3(.96);
        return mix(mix(tggWrapPrimary,tggWrapAccent,accent),mix(tggWrapAccent,ink,mark),panelMask);
      }
    }
  }
  return mix(tggWrapPrimary,tggWrapAccent,accent);
}
`;

/** Gather source vertices in the car's rest pose, not in world/camera space. */
function collectPaint(root, paint) {
  const surfaces = [];
  const sources = new Set();
  // The loft creates its own double-sided clone of the factory finish.
  // Don’t pick up the unrelated spoiler, glass, trim or factory vinyl stripes.
  const bodyPaint = m => m === paint || (m?.side === DoubleSide && m.userData?.tggNextgenSurface === 'metallic-coat');
  const bounds = new Box3();
  const point = new Vector3();
  const euler = new Euler();
  const quat = new Quaternion();
  const hinged = new Set(Object.values(root.userData.doors || {}).map(door => door?.group));
  const shell = root.userData.motionRig?.body;
  function visit(node, parent) {
    if (node.matrixAutoUpdate) node.updateMatrix();
    const transform = new Matrix4();
    if (node === shell) {
      transform.compose(node.position, quat.identity(), node.scale);
    } else if (hinged.has(node)) {
      euler.copy(node.rotation);
      euler.y = 0;
      transform.compose(node.position, quat.setFromEuler(euler), node.scale);
    } else transform.copy(node.matrix);
    transform.premultiply(parent);
    const position = node.geometry?.getAttribute('position');
    const paintHere = (Array.isArray(node.material) ? node.material : [node.material]).filter(bodyPaint);
    if (node.isMesh && !node.isInstancedMesh && !node.isSkinnedMesh && paintHere.length && position?.count) {
      for (const part of paintHere) sources.add(part);
      const xyz = new Float32Array(position.count * 3);
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i).applyMatrix4(transform);
        bounds.expandByPoint(point);
        point.toArray(xyz, i * 3);
      }
      surfaces.push({ node, xyz, originalGeometry: node.geometry, originalMaterial: node.material });
    }
    for (const child of node.children) visit(child, transform);
  }
  const identity = new Matrix4();
  for (const child of root.children) visit(child, identity);
  return { surfaces, bounds, sources };
}

// Mirror only physical paint settings. Preserve the original material, its
// shared texture/maps, existing compile hooks, and all non-paint materials.
const FINISH_FIELDS = [
  'map','bumpMap','bumpScale','roughnessMap','roughness','metalness','envMapIntensity',
  'clearcoat','clearcoatRoughness','clearcoatMap','clearcoatRoughnessMap','clearcoatNormalMap',
  'normalMap','metalnessMap','envMap','iridescence','iridescenceIOR','sheen','sheenRoughness',
];
function syncFinish(material, paint) {
  // Let the existing shader bindings keep environment/texture bookkeeping on
  // both paint materials. Touch only fields that have actually changed.
  let programChanged = false;
  for (const field of FINISH_FIELDS) {
    if (material[field] === paint[field]) continue;
    if (field.endsWith('Map') || field === 'map' || field === 'clearcoat' || field === 'sheen' || field === 'iridescence') {
      programChanged ||= Boolean(material[field]) !== Boolean(paint[field]);
    }
    material[field] = paint[field];
  }
  if (programChanged) material.needsUpdate = true;
}

function install(root, paint) {
  const { surfaces, bounds, sources } = collectPaint(root, paint);
  if (!surfaces.length || bounds.isEmpty()) return null;
  const size = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());
  const width = Math.max(.001, size.x / 2), height = Math.max(.001, size.y), length = Math.max(.001, size.z / 2);
  const uniforms = {
    tggWrapPrimary: { value: new Color() }, tggWrapAccent: { value: new Color() },
    tggWrapPattern: { value: 0 }, tggWrapNumber: { value: 0 },
  };
  const variants = new Map();
  for (const original of sources) {
    const material = original.clone();
    material.name = 'tgg-livery-paint';
    material.onBeforeCompile = function(shader, renderer) {
      original.onBeforeCompile?.call(this, shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = VERTEX_DECLARATIONS + shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nvTggWrap = tggWrapPosition;');
      shader.fragmentShader = FRAGMENT_DECLARATIONS + shader.fragmentShader.replace('#include <map_fragment>',
        '#include <map_fragment>\ndiffuseColor.rgb = tggWrapPigment(vTggWrap);');
    };
    material.customProgramCacheKey = () => `${original.customProgramCacheKey?.call(original) ?? ''}:tgg-paint-wrap-v1`;
    variants.set(original, material);
  }

  for (const entry of surfaces) {
    const { node, xyz, originalGeometry, originalMaterial } = entry;
    for (let i = 0; i < xyz.length; i += 3) {
      xyz[i] = (xyz[i] - center.x) / width;
      xyz[i + 1] = (xyz[i + 1] - bounds.min.y) / height;
      xyz[i + 2] = (xyz[i + 2] - center.z) / length;
    }
    entry.geometry = originalGeometry.clone();
    entry.geometry.setAttribute(attributes, new BufferAttribute(xyz, 3));
    entry.material = Array.isArray(originalMaterial) ? originalMaterial.map(part => variants.get(part) || part) : variants.get(originalMaterial);
    node.geometry = entry.geometry;
    node.material = entry.material;
    delete entry.xyz;
  }
  const binding = { paint, variants, surfaces, uniforms, livery: null };
  bindings.set(root, binding);
  // If the game disposes the current vehicle directly, restore detached
  // surfaces and free the wrap resources without assuming ownership of stock.
  for (const material of variants.values()) {
    material.addEventListener('dispose', () => detach(root, binding, material));
  }
  return binding;
}

function detach(root, binding, disposedMaterial = null) {
  if (bindings.get(root) !== binding) return false;
  bindings.delete(root);
  for (const { node, geometry, material, originalGeometry, originalMaterial } of binding.surfaces) {
    if (node.geometry === geometry) node.geometry = originalGeometry;
    if (node.material === material) node.material = originalMaterial;
    geometry.dispose();
  }
  for (const material of binding.variants.values()) {
    if (material === disposedMaterial) continue;
    releaseNextgenMaterialDetail(material);
    material.dispose();
  }
  return true;
}

/** Apply an owned/preview wrap. Caller already resolved which car may use it. */
export function applyVehicleLivery(root, requested) {
  if (!root?.isObject3D) return false;
  let binding = bindings.get(root);
  if (requested == null) return binding ? detach(root, binding) : false;
  const livery = normalized(requested);
  const paint = root.userData?.paint;
  if (!livery || !paint?.isMeshStandardMaterial) return false;
  if (binding && binding.paint !== paint) {
    detach(root, binding);
    binding = null;
  }
  binding ||= install(root, paint);
  if (!binding) return false;
  for (const [original, material] of binding.variants) syncFinish(material, original);
  const { uniforms } = binding;
  uniforms.tggWrapPrimary.value.set(livery.primary);
  uniforms.tggWrapAccent.value.set(livery.accent);
  uniforms.tggWrapPattern.value = PATTERNS.get(livery.pattern);
  uniforms.tggWrapNumber.value = livery.number;
  binding.livery = livery;
  return true;
}

export function vehicleLiveryState(root) {
  const binding = bindings.get(root);
  return binding ? { livery: { ...binding.livery }, surfaces: binding.surfaces.length } : null;
}
