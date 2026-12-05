import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { careerHud, readCareerProgress, readSelectedCareer } from '../src/career-save.js';
import { CAREER_OPTIONS, createPlayerProfile, savePlayerProfile } from '../src/player-profile.js';
import { SAVE_KEY, defaultProgress, setCareerProgression, serializeProgress } from '../src/progress.js';
import { emptyCareerProgression, careerStatusLabel } from '../src/career-progression.js';

// The HUD line is the only place the career level is visible while playing, so a
// markup or stylesheet edit must not be able to hide or clip it. These checks run
// without a browser; the real pixel measurements live in tools/mobile-smoke.mjs,
// which drives 390x844, 320x568 and a 1280x900 desktop viewport.

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

const HUD_ROUTES = [
  { file: 'index.html', css: 'style.css', label: 'world' },
  { file: 'cargo-mission.html', css: 'cargo-mission.css', label: 'cargo' },
];

const html = Object.fromEntries(
  await Promise.all(HUD_ROUTES.map(async (route) => [route.file, await readFile(resolve(root, route.file), 'utf8')])),
);
const css = Object.fromEntries(
  await Promise.all(HUD_ROUTES.map(async (route) => [route.file, await readFile(resolve(root, route.css), 'utf8')])),
);

function ruleBody(stylesheet, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Rules may start a line (formatted CSS) or follow another rule's closing
  // brace (the minified HUD stylesheets).
  const match = new RegExp(`(?:^|[}\\n])\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(stylesheet);
  return match ? match[1] : null;
}

function store(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  };
}

function profile(careerId) {
  return createPlayerProfile({
    alias: 'Local',
    career: careerId,
    background: 'independent',
    avatar: 'streetwear',
    id: 'local-player',
    createdAt: '2026-12-03T00:00:00.000Z',
  }).profile;
}

test('every route HUD carries the career progress line inside the mission panel', () => {
  for (const route of HUD_ROUTES) {
    const source = html[route.file];
    const missionStart = source.indexOf('class="mission"');
    const missionEnd = source.indexOf('</section>', missionStart);
    const mission = source.slice(missionStart, missionEnd >= 0 ? missionEnd : source.indexOf('</div>', missionStart));
    assert.ok(missionStart >= 0, `${route.label}: the mission panel is gone`);
    assert.match(mission, /id="careerStatus"/, `${route.label}: no career line in the mission panel`);
    assert.match(mission[1], /class="[^"]*career-status/, `${route.label}: the career line has no class`);
  }
});

test('the career line wraps inside the HUD instead of clipping or widening it', () => {
  for (const route of HUD_ROUTES) {
    const body = ruleBody(css[route.file], '.mission span.career-status');
    assert.ok(body, `${route.label}: no .mission span.career-status rule`);
    assert.match(body, /white-space:\s*normal/, `${route.label}: the career line cannot wrap`);
    assert.match(body, /overflow-wrap:\s*anywhere/, `${route.label}: long numbers cannot break`);
    assert.match(body, /font-size:\s*(8|9|10)px/, `${route.label}: the career line is not HUD-sized`);
    assert.match(body, /line-height/, `${route.label}: the career line has no line height`);

    // The mission panel itself must stay width-bounded, or a long career label
    // would push the minimap and the status block off a phone.
    if (route.file === 'index.html') {
      assert.match(ruleBody(css[route.file], '.mission'), /max-width:\s*min\(/);
    } else {
      assert.match(ruleBody(css[route.file], '.mission'), /min-width:\s*min\(/);
      assert.match(css[route.file], /@media\(max-width:560px\)/, `${route.label}: no phone breakpoint`);
      assert.match(css[route.file], /max-width:58vw/, `${route.label}: the HUD is not bounded on a phone`);
    }
  }
});

test('no career can produce a career line longer than the HUD can wrap', () => {
  for (const career of CAREER_OPTIONS) {
    const line = careerStatusLabel(emptyCareerProgression(), career.id);
    assert.match(line, /LVL 1 · 0 XP · 0 REP$/);
    // 64 characters is at most two wrapped lines in a 58vw HUD column at 320px,
    // which is what the mobile smoke measures on the real page.
    assert.ok(line.length <= 64, `${career.id}: ${line.length} chars — ${line}`);
  }
});

test('the HUD reads the career chosen in the local profile, and says so when there is none', () => {
  const empty = store();
  assert.equal(readSelectedCareer(empty), null);
  assert.match(careerHud(empty).text, /No career selected/);
  assert.equal(careerHud(empty).summary, null);

  const withProfile = store();
  savePlayerProfile(withProfile, profile('dj'));
  assert.equal(readSelectedCareer(withProfile), 'dj');
  assert.equal(careerHud(withProfile).text, 'DJ · LVL 1 · 0 XP · 0 REP');

  withProfile.setItem(SAVE_KEY, serializeProgress(setCareerProgression(defaultProgress(), {
    ...emptyCareerProgression(),
    dj: { xp: 290, reputation: 26, level: 1, completedMilestones: ['dj:maya:release-complete'] },
  })));
  const view = readCareerProgress(withProfile, 'dj');
  assert.equal(view.summary.level, 3);
  assert.equal(view.summary.reputation, 26);
  assert.equal(view.summary.milestoneCount, 1);
  assert.equal(view.next.eventId, 'maya:met', 'the next DJ milestone is the first unearned one');
  assert.equal(view.text, 'DJ · LVL 3 · 290 XP · 26 REP');
  assert.equal(careerHud(withProfile).text, view.text);
});

test('a corrupt or newer save still yields a readable HUD line', () => {
  const corrupt = store({ [SAVE_KEY]: '{broken' });
  savePlayerProfile(corrupt, profile('producer'));
  const read = readCareerProgress(corrupt);
  assert.equal(read.status, 'corrupt');
  assert.equal(read.summary.level, 1);
  assert.equal(read.text, 'MUSIC PRODUCER · LVL 1 · 0 XP · 0 REP');

  const newer = store({ [SAVE_KEY]: JSON.stringify({ version: 4, career: { producer: { xp: 900 } } }) });
  savePlayerProfile(newer, profile('producer'));
  const readNewer = readCareerProgress(newer);
  assert.equal(readNewer.status, 'newer');
  assert.equal(readNewer.summary.level, 5, 'the read-only save is reported, not overwritten');
});
