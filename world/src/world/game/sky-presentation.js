import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry } from 'three';

/**
 * A cached dome must still belong to the current scene, not a disposed district.
 *
 * The dome is background, not scenery. It used to depth-test against a camera
 * far plane shorter than its own 150 m radius (Mobile Low: 90 m draw distance
 * + 80 = 147.5 m after one adaptive step), so the whole sphere was clipped and
 * the sky collapsed to one flat colour. A true background additionally projects
 * at clip-space far depth (see buildRegionalSky); draw order alone does not
 * stop the GPU from clipping geometry.
 */
export function resolveSceneSky(scene, cached) {
  let dome = null;
  for (let node = cached; node; node = node.parent) {
    if (node === scene) { dome = cached; break; }
  }
  if (!dome) dome = scene?.getObjectByName?.('sky-dome') || null;
  if (dome?.material) {
    const opaqueOcclusion = dome.userData.opaqueOcclusion === true;
    dome.material.depthTest = opaqueOcclusion;
    dome.material.depthWrite = false;
    dome.renderOrder = opaqueOcclusion ? 1000 : -1000;
    dome.frustumCulled = false;
  }
  return dome;
}

/** Keep the authored gradient but make its colours follow the actual blended
 * clock and weather. Overcast hides the celestial disc and stars. */
export function skyPalette({ mode = 'night', sky = '#0b131f', fog = '#101a27',
  sun = '#c3d1f2', cloudCover = 0 } = {}) {
  const cloud = Math.max(0, Math.min(1, Number(cloudCover) || 0));
  const day = mode === 'day', night = mode === 'night';
  const blend = (a,b,t) => '#' + new Color(a).lerp(new Color(b),t).getHexString();
  const skyWeight = 0.25 + cloud * 0.65;
  return {
    zenith: blend(night ? '#04070d' : day ? '#2f6cae' : '#221a30', sky, skyWeight),
    middle: blend(night ? '#0d1725' : day ? '#6ba3d2' : '#4a3446', sky, skyWeight),
    horizon: blend(night ? '#16222f' : day ? '#a9c8e2' : '#7a5250', fog, 0.35 + cloud * 0.55),
    ground: blend(night ? '#070a10' : day ? '#5b6a72' : '#2a1e22', fog, cloud * 0.35),
    disc: sun,
    celestialVisibility: (1 - cloud) ** 2,
  };
}

// A camera-centred background, not scenery: robust to every moving far plane,
// zoom and AO budget. Translation is removed from viewMatrix and projected
// depth is forced to w, so the horizon doesn't move with the garage handoff.
export function buildRegionalSky({ opaqueOcclusion = false } = {}) {
  const uniforms = {
    zenith: { value: new Color() }, middle: { value: new Color() },
    horizon: { value: new Color() }, ground: { value: new Color() },
  };
  const material = new ShaderMaterial({
    uniforms, side: BackSide, depthTest: opaqueOcclusion, depthWrite: false, fog: false, toneMapped: false,
    vertexShader: `
      varying vec3 worldDirection;
      void main() {
        worldDirection = position;
        vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        gl_Position = clip.xyww;
      }`,
    fragmentShader: `
      uniform vec3 zenith, middle, horizon, ground;
      varying vec3 worldDirection;
      void main() {
        float y = normalize(worldDirection).y;
        vec3 sky = mix(horizon, middle, smoothstep(0.015, 0.31, y));
        sky = mix(sky, zenith, smoothstep(0.25, 0.93, y));
        sky = mix(sky, ground, 1.0 - smoothstep(-0.19, -0.03, y));
        gl_FragColor = vec4(sky, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const dome = new Mesh(new SphereGeometry(1, 32, 16), material);
  dome.name = 'sky-dome';
  // Depth is already pegged to the far plane, so opaque walls can reject
  // sky fragments before the shader runs. The opaque queue still precedes
  // windows and all other transparent draws; they see the same backdrop.
  dome.userData.opaqueOcclusion = opaqueOcclusion;
  dome.renderOrder = opaqueOcclusion ? 1000 : -1000;
  dome.frustumCulled = false;
  let paintedKey;
  dome.userData.paint = (options) => {
    const key = [options.mode, options.sky, options.fog, options.cloudCover || 0].join("|");
    if (key === paintedKey) return;
    paintedKey = key;
    const palette = skyPalette(options);
    for (const color of Object.keys(uniforms)) uniforms[color].value.set(palette[color]);
    if (options.fog) uniforms.horizon.value.lerp(new Color(options.fog), 0.65);
  };
  dome.userData.paint({ mode: 'day', sky: '#97accc', fog: '#a8b6c6' });
  return dome;
}
