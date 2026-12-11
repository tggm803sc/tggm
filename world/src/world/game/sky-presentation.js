import { Color } from 'three';

/**
 * A cached dome must still belong to the current scene, not a disposed district.
 *
 * The dome is background, not scenery. It used to depth-test against a camera
 * far plane shorter than its own 150 m radius (Mobile Low: 90 m draw distance
 * + 80 = 147.5 m after one adaptive step), so the whole sphere was clipped and
 * the sky collapsed to one flat colour. Pinning it to the background lane —
 * drawn first, no depth test, no depth write — means no far plane can cut it.
 */
export function resolveSceneSky(scene, cached) {
  let dome = null;
  for (let node = cached; node; node = node.parent) {
    if (node === scene) { dome = cached; break; }
  }
  if (!dome) dome = scene?.getObjectByName?.('sky-dome') || null;
  if (dome?.material) {
    dome.material.depthTest = false;
    dome.material.depthWrite = false;
    dome.renderOrder = -1000;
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
