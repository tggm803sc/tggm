import { POSITION_SCENES } from '../../src/world/world-position.js';
import { VENUES } from '../../src/world/venues.js';
import { CHESTER_ARCH_RECORDS, CHESTER_ARCH_STUDIO } from '../../src/world/game/chester-architecture-interiors.js';
import { CHESTER_STATE_PARK_SCENE_ID } from '../../src/world/game/chester-state-park.js';
import { storefrontSceneId } from '../../src/world/game/storefront-scene.js';
import { STOREFRONTS, UPTOWN_PENTHOUSE } from '../../src/world/storefront-empire.js';

import { PROFILES, SMOKE_CHECKS } from './playtest-scorecard.mjs';
export { PROFILES, scorecardMarkdown } from './playtest-scorecard.mjs';

export const SCENE_BANK = [
  ...POSITION_SCENES,
  'scene-studio', 'scene-wild-kingdom',
  CHESTER_STATE_PARK_SCENE_ID, CHESTER_ARCH_RECORDS, CHESTER_ARCH_STUDIO,
  ...VENUES.map(({ id }) => 'scene-venue-' + id),
  ...[...STOREFRONTS, UPTOWN_PENTHOUSE].map(({ id }) => storefrontSceneId(id)),
];

export const CHECKS = Object.freeze([
  ...SMOKE_CHECKS,
  ...SCENE_BANK
    .filter(id => !['scene-family-home', 'scene-neighborhood'].includes(id))
    .map(id => ({ id, scene:id, tier:'scene-bank', actions:'QA scene entry, render check, phone interaction and basic HUD geometry' })),
]);

export function loopbackPage(address) {
  const url = new URL(address);
  if (url.protocol !== 'http:' || !['127.0.0.1','localhost','[::1]'].includes(url.hostname) ||
      url.username || url.password || url.search || url.hash || !url.pathname.endsWith('/world.html')) {
    throw new Error('Use a plain HTTP loopback URL ending in /world.html.');
  }
  return url;
}

const rounded = value => Math.round(value * 100) / 100;
export function frameStats(intervals) {
  if (intervals.length < 3 || intervals.some(n => !Number.isFinite(n) || n <= 0)) return null;
  const sorted = [...intervals].sort((a,b) => a-b);
  return { intervals:intervals.length, sampleMs:rounded(sorted.reduce((sum,n)=>sum+n,0)),
    meanObservedFps:rounded(1000 * intervals.length / sorted.reduce((sum,n)=>sum+n,0)),
    p95FrameMs:rounded(sorted[Math.ceil(sorted.length*.95)-1]) };
}

export function overlap(a,b) {
  return Math.max(0, Math.min(a.right,b.right)-Math.max(a.left,b.left)) *
    Math.max(0, Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
}

export function availableChecks(profiles, all) {
  return Object.keys(PROFILES).flatMap(profile => CHECKS.map(check =>
    ({ ...check, profile, status:'untested',
      reason:!profiles.includes(profile) ? 'profile not selected'
        : !all && check.tier !== 'smoke' ? 'scene bank requires --all'
        : 'setup not completed' })));
}
