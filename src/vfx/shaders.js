/**
 * Animated shader materials used by the VFX workspace. Each preset remembers
 * its own uniforms and is rebuilt from its preset id when a project reloads.
 */
import * as THREE from 'three';
import { commit, getSelectedObject } from '../core/state.js';
import { view } from '../core/scene.js';

const LIVE = new Set();

const VERT = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vViewDir;
  varying vec2 vUv;
  varying vec3 vPosition;
  void main() {
    vUv = uv;
    vPosition = position;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - world.xyz);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const SHADERS = {
  hologram: {
    label: 'Hologram',
    transparent: true,
    fragment: /* glsl */ `
      uniform float uTime; uniform vec3 uColor; uniform vec3 uAccent; uniform float uOpacity;
      varying vec3 vNormalW; varying vec3 vViewDir; varying vec2 vUv; varying vec3 vPosition;
      float line(float v, float count, float w) {
        float f = fract(v * count);
        return smoothstep(0.0, w, f) * smoothstep(1.0, 1.0 - w, f);
      }
      void main() {
        float fres = pow(1.0 - abs(dot(normalize(vNormalW), normalize(vViewDir))), 2.2);
        float scan = 0.5 + 0.5 * sin((vPosition.y * 40.0) - uTime * 5.0);
        float bands = line(vPosition.y + uTime * 0.08, 24.0, 0.08);
        float flicker = 0.86 + 0.14 * sin(uTime * 31.0) * sin(uTime * 7.3);
        vec3 col = mix(uColor, uAccent, scan * 0.5) * (fres * 1.6 + 0.18 + bands * 0.25);
        float alpha = clamp(fres * 0.9 + 0.15 + bands * 0.12, 0.0, 1.0) * uOpacity * flicker;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  },
  energy: {
    label: 'Energy',
    transparent: true,
    fragment: /* glsl */ `
      uniform float uTime; uniform vec3 uColor; uniform vec3 uAccent; uniform float uOpacity;
      varying vec3 vNormalW; varying vec3 vViewDir; varying vec3 vPosition;
      void main() {
        float fres = pow(1.0 - abs(dot(normalize(vNormalW), normalize(vViewDir))), 1.6);
        float pulse = 0.6 + 0.4 * sin(uTime * 3.0 - vPosition.y * 6.0);
        float noise = fract(sin(dot(floor(vPosition * 26.0), vec3(12.9898,78.233,37.719))) * 43758.5453);
        vec3 col = mix(uColor, uAccent, noise * 0.35) * (0.6 + fres * 2.2) * pulse;
        gl_FragColor = vec4(col, clamp(fres * 0.95 + 0.15, 0.0, 1.0) * uOpacity);
      }
    `,
  },
  forcefield: {
    label: 'Force Field',
    transparent: true,
    doubleSide: true,
    fragment: /* glsl */ `
      uniform float uTime; uniform vec3 uColor; uniform vec3 uAccent; uniform float uOpacity;
      varying vec3 vNormalW; varying vec3 vViewDir; varying vec2 vUv;
      void main() {
        float fres = pow(1.0 - abs(dot(normalize(vNormalW), normalize(vViewDir))), 2.0);
        vec2 grid = abs(fract(vUv * 24.0 - 0.5) - 0.5) / fwidth(vUv * 24.0);
        float line = 1.0 - min(min(grid.x, grid.y), 1.0);
        float ripple = 0.5 + 0.5 * sin(uTime * 2.0 + length(vUv - 0.5) * 30.0);
        vec3 col = mix(uColor, uAccent, ripple) * (0.45 + fres * 1.8 + line * 0.5);
        gl_FragColor = vec4(col, (0.08 + fres * 0.65 + line * 0.35) * uOpacity);
      }
    `,
  },
  lava: {
    label: 'Lava',
    transparent: false,
    fragment: /* glsl */ `
      uniform float uTime; uniform vec3 uColor; uniform vec3 uAccent; uniform float uOpacity;
      varying vec3 vNormalW; varying vec3 vViewDir; varying vec3 vPosition;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float noise(vec3 p) {
        vec3 i = floor(p); vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
          f.z);
      }
      void main() {
        float n = noise(vPosition * 3.0 + vec3(0.0, uTime * 0.25, 0.0));
        n += 0.5 * noise(vPosition * 7.0 - vec3(uTime * 0.15));
        float glow = pow(n, 2.2);
        float cracks = smoothstep(0.55, 0.72, n);
        vec3 col = mix(vec3(0.04) + uColor * 0.15, uAccent, cracks * 0.9 + glow * 0.35);
        col *= 0.6 + glow * 1.4;
        gl_FragColor = vec4(col, uOpacity);
      }
    `,
  },
  water: {
    label: 'Water',
    transparent: true,
    fragment: /* glsl */ `
      uniform float uTime; uniform vec3 uColor; uniform vec3 uAccent; uniform float uOpacity;
      varying vec3 vNormalW; varying vec3 vViewDir; varying vec3 vPosition;
      void main() {
        float wave = sin(vPosition.x * 6.0 + uTime * 1.4) * cos(vPosition.z * 5.0 - uTime * 1.1);
        float fres = pow(1.0 - abs(dot(normalize(vNormalW), normalize(vViewDir))), 2.4);
        vec3 col = mix(uColor, uAccent, 0.35 + wave * 0.25) * (0.7 + fres * 1.3);
        col += vec3(0.2) * pow(max(wave, 0.0), 3.0);
        gl_FragColor = vec4(col, (0.35 + fres * 0.55) * uOpacity);
      }
    `,
  },
  wireframeGlow: {
    label: 'Wire Glow',
    transparent: true,
    wireframe: true,
    fragment: /* glsl */ `
      uniform float uTime; uniform vec3 uColor; uniform vec3 uAccent; uniform float uOpacity;
      varying vec3 vPosition;
      void main() {
        float pulse = 0.7 + 0.3 * sin(uTime * 2.0 + vPosition.y * 4.0);
        vec3 col = mix(uColor, uAccent, pulse * 0.5) * 1.6;
        gl_FragColor = vec4(col, uOpacity * pulse);
      }
    `,
  },
};

export const SHADER_PRESETS = Object.entries(SHADERS).map(([id, def]) => ({ id, label: def.label }));

export function createShaderMaterial(preset = 'hologram', opts = {}) {
  const def = SHADERS[preset] || SHADERS.hologram;
  const color = new THREE.Color(opts.color || '#4fd1c5');
  const accent = new THREE.Color(opts.accent || '#f5b544');
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: def.fragment,
    transparent: def.transparent ?? true,
    depthWrite: def.transparent ? false : true,
    side: def.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    wireframe: !!def.wireframe,
    blending: opts.blending === 'additive' ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: color },
      uAccent: { value: accent },
      uOpacity: { value: opts.opacity ?? 0.85 },
    },
  });
  material.name = `TGG ${def.label}`;
  material.userData.shaderPreset = preset;
  material.userData.shaderParams = { color: `#${color.getHexString()}`, accent: `#${accent.getHexString()}` };
  LIVE.add(material);
  return material;
}

export function applyShaderToSelection(preset, opts = {}) {
  const targets = view ? collectMeshes() : [];
  if (!targets.length) return { ok: false, message: 'Select a mesh first.' };
  let replaced = 0;
  targets.forEach((mesh) => {
    if (mesh.isSkinnedMesh) return;
    const material = createShaderMaterial(preset, opts);
    const old = mesh.material;
    mesh.material = material;
    if (Array.isArray(old)) old.forEach((m) => m?.dispose?.());
    else old?.dispose?.();
    replaced += 1;
  });
  commit(`Shader: ${preset}`);
  return {
    ok: replaced > 0,
    message: replaced
      ? `Applied ${preset} to ${replaced} mesh${replaced === 1 ? '' : 'es'}.`
      : 'Skinned characters use PBR materials — select a prop or scanned mesh.',
  };
}

function collectMeshes() {
  const selected = [];
  const visit = (obj) => {
    if (!obj) return;
    if (obj.isMesh && !obj.userData?.helper) selected.push(obj);
    obj.children?.forEach(visit);
  };
  const base = getSelectedObject();
  if (base) visit(base);
  return selected;
}

export function tickShaders(elapsed) {
  LIVE.forEach((material) => {
    if (!material.userData?.shaderPreset) return;
    material.uniforms.uTime.value = elapsed;
  });
}
