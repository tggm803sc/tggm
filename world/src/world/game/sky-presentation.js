import { Color } from 'three';

/** A cached dome must still belong to the current scene, not a disposed district. */
export function resolveSceneSky(scene, cached) {
  for (let node = cached; node; node = node.parent) {
    if (node === scene) return cached;
  }
  return scene?.getObjectByName?.('sky-dome') || null;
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
