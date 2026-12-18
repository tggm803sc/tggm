import { POSITION_SCENES } from '../../src/world/world-position.js';
import { VENUES } from '../../src/world/venues.js';
import { CHESTER_ARCH_RECORDS, CHESTER_ARCH_STUDIO } from '../../src/world/game/chester-architecture-interiors.js';
import { CHESTER_STATE_PARK_SCENE_ID } from '../../src/world/game/chester-state-park.js';
import { storefrontSceneId } from '../../src/world/game/storefront-scene.js';
import { STOREFRONTS, UPTOWN_PENTHOUSE } from '../../src/world/storefront-empire.js';

export const PROFILES = Object.freeze({
  'tv-1080p': { width:1920, height:1080, input:'keyboard', quality:'mobile-low' },
  'desktop-720p': { width:1280, height:720, input:'keyboard', quality:'mobile-low' },
  'mobile': { width:390, height:844, input:'touch', quality:'mobile-low' },
  'xbox': { width:1280, height:720, input:'gamepad', quality:'mobile-low' },
});

export const SCENE_BANK = [
  ...POSITION_SCENES,
  'scene-studio', 'scene-wild-kingdom',
  CHESTER_STATE_PARK_SCENE_ID, CHESTER_ARCH_RECORDS, CHESTER_ARCH_STUDIO,
  ...VENUES.map(({ id }) => 'scene-venue-' + id),
  ...[...STOREFRONTS, UPTOWN_PENTHOUSE].map(({ id }) => storefrontSceneId(id)),
];

export const CHECKS = Object.freeze([
  { id:'title', scene:'title-screen', tier:'smoke', actions:'Native Continue opens a disposable Chester career' },
  { id:'house', scene:'scene-family-home', tier:'smoke', actions:'Walk in the house, check HUD, open and close phone home' },
  { id:'driving', scene:'scene-neighborhood', tier:'smoke', actions:'Continue in car, accelerate, check instruments and clear windshield' },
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

export function scorecardMarkdown(report) {
  const esc = value => String(value ?? '').replace(/[\r\n]/g,' ').replace(/\|/g,'\\|').replace(/</g,'&lt;');
  const lines = ['# TGG Playtest device scorecard', '', `Mode: ${report.mode}. ${report.summary.passed} passed, ${report.summary.failed} failed, ${report.summary.untested} untested.`,
    ...(report.inProgress ? ['', 'Partial report; the run has not finished.'] : []),
    ...(report.setupError ? ['', 'Setup error: '+esc(report.setupError)] : []),
    '', 'Chromium viewport/input emulation only. FPS is measured requestAnimationFrame cadence in this runner, not a physical device benchmark.',
    'Scene-bank checks use the existing QA scene-entry hook. They do not verify every quest, transition, or interaction in a scene.',
    '', '| Profile | Scene / check | Outcome | Measured FPS | Evidence / notes |', '|---|---|---|---:|---|'];
  for (const row of report.rows) lines.push(
    `| ${esc(row.profile)} | ${esc(row.scene)} / ${esc(row.id)} | ${row.status} | ${row.frames?.meanObservedFps ?? '—'} | ${[row.screenshot,row.reason,...(row.errors || [])].filter(Boolean).map(esc).join('; ')} |`
  );
  return lines.join('\n')+'\n';
}
