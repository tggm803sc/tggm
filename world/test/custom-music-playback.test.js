import test from 'node:test';
import assert from 'node:assert/strict';
import { createCustomMusicPlayback, customMusicAudioURL, linkCatalogToWorldRadio } from '../src/world/game/custom-music-playback.js';

import { superstarReleaseRotationFor } from '../src/world/story/superstar-release-rotation.js';

const app = 'https://example.invalid/tggm/world/world.html?test=1';
const track = { id: 'fixture', title: 'Generated tone only', audioPath: './audio/tgg-catalog/Synthetic%20tone.wav' };
const fixture = () => {
  let muted = false;
  const items = [], allocated = [], released = [];
  const player = createCustomMusicPlayback({
    baseURL: app, isMuted: () => muted,
    createObjectURL: file => {
      const url = `blob:https://example.invalid/test-${allocated.length + 1}`;
      allocated.push({ file, url });
      return url;
    },
    revokeObjectURL: url => released.push(url),
    createMedia: () => {
    let succeed, fail;
    const item = Object.assign(new EventTarget(), {
      play() { return new Promise((resolve, reject) => { succeed = resolve; fail = reject; }); },
      pause() { this.paused = true; },
      removeAttribute(key) { delete this[key]; },
      load() { this.reset = true; },
      succeed: () => succeed(),
      fail: () => fail(new Error('missing or blocked')),
    });
    items.push(item);
    return item;
  } });
  return { player, items, allocated, released, setMuted: value => { muted = value; } };
};

test('music resolves only to the packaged catalog in the game deployment directory', () => {
  assert.equal(customMusicAudioURL(track.audioPath, app), 'https://example.invalid/tggm/world/audio/tgg-catalog/Synthetic%20tone.wav');
  assert.equal(customMusicAudioURL('tone.wav', 'http://localhost:3000/world.html'), 'http://localhost:3000/audio/tgg-catalog/tone.wav');
  for (const path of ['../tone.wav', '%2e%2e%2ftone.wav', 'https://media.invalid/tone.wav',
    '/audio/tgg-catalog/tone.wav', 'audio/tgg-catalog/../tone.wav', 'data:audio/wav,abc',
    'folder\\tone.wav', 'tone.wav?token=hidden', 'tone.wav#clip', 'tone.svg',
    './audio/tgg-catalog/x%2Fy.wav', './audio/tgg-catalog/%252e.wav', 'song%3F.wav', undefined]) {
    assert.equal(customMusicAudioURL(path, app), null, String(path));
  }
  assert.equal(customMusicAudioURL(track.audioPath, 'file:///tmp/world.html'), null);
  assert.equal(customMusicAudioURL(track.audioPath, 'https://player:password@example.invalid/world.html'), null);
});

test('does not create or request an audio element before explicit play or while muted', async () => {
  const { player, items, setMuted } = fixture();
  assert.equal(player.state.state, 'idle');
  assert.equal(items.length, 0);
  assert.equal(player.play(track, 'outside'), false);
  setMuted(true);
  assert.equal(player.play(track, 'car'), false);
  assert.equal(player.state.state, 'muted');
  assert.equal(items.length, 0);
  setMuted(false);
  assert.equal(items.length, 0, 'unmute does not resume or request anything');
  assert.equal(player.play(track, 'car'), true);
  assert.equal(items.length, 1);
  assert.equal(player.state.state, 'loading');
  items[0].succeed(); await Promise.resolve();
  assert.equal(player.state.state, 'playing');
  assert.equal(items[0].disableRemotePlayback, true);
});

test('changing source detaches old media; late play successes or failures cannot win', async () => {
  const { player, items } = fixture();
  player.play(track, 'car');
  player.play(track, 'studio');
  assert.equal(items[0].paused, true);
  assert.equal(items[0].src, undefined);
  assert.equal(items[0].reset, true);
  items[0].succeed(); await Promise.resolve();
  assert.equal(player.state.source, 'studio');
  assert.equal(player.state.state, 'loading');
  player.stop('car');
  assert.equal(player.state.source, 'studio', 'stale car cleanup must not stop the studio');
  player.stop('studio');
  items[1].fail(); await Promise.resolve();
  assert.equal(player.state.state, 'idle', 'late rejection must not resurrect the stopped source');
});

test('missing media is a recoverable error and an ended stage never auto-repeats', async () => {
  const { player, items } = fixture();
  assert.equal(player.play({ title: 'Invalid', audioPath: '../bad.wav' }, 'station'), false);
  assert.equal(items.length, 0);
  assert.equal(player.state.state, 'unavailable');
  player.play(track, 'station');
  items[0].dispatchEvent(new Event('error')); await Promise.resolve();
  assert.equal(player.state.state, 'unavailable');
  assert.equal(items[0].src, undefined);
  player.play(track, 'stage');
  items[1].succeed(); await Promise.resolve();
  items[1].dispatchEvent(new Event('ended'));
  assert.equal(player.state.state, 'idle');
  assert.equal(items.length, 2);
});

test('a sound setting change during a load stops the source without autoplay on unmute', async () => {
  const { player, items, setMuted } = fixture();
  const states = [];
  const unsubscribe = player.subscribe(({ state }) => states.push(state));
  player.play(track, 'boombox');
  setMuted(true);
  items[0].succeed(); await Promise.resolve();
  setMuted(false);
  unsubscribe();
  assert.deepEqual(states, ['idle', 'loading', 'idle']);
  assert.equal(items[0].src, undefined);
  assert.equal(items[0].paused, true);
});

test('21 distinct Yung Superstar release titles are visible at all four approved surfaces without asset mapping', () => {
  const rows = superstarReleaseRotationFor('car');
  assert.equal(rows.length, 21);
  assert.equal(new Set(rows.map(row => row.id)).size, 21);
  assert.equal(new Set(rows.map(row => row.title)).size, 21);
  assert.deepEqual([...new Set(rows.map(row => row.category))],
    ['Story Missions', 'Side Gigs / Cyphers / Club Shows', 'Radio & Boombox']);
  for (const source of ['studio', 'station', 'boombox', 'stage']) {
    assert.deepEqual(superstarReleaseRotationFor(source), rows);
  }
  for (const source of ['stream', 'other', null]) assert.deepEqual(superstarReleaseRotationFor(source), []);
  assert.ok(rows.every(row => row.artist === 'Yung Superstar' && row.localOnly && !Object.hasOwn(row, 'audioPath')));
  for (const title of ['Dark Spirits', 'Demons Never Die', 'Superstar Status', 'The Demon Inside',
    'Star & Money', 'Family Ties 2', 'Free Me', 'Turn Your Demons 2 Diamonds']) {
    assert.ok(rows.some(row => row.title === title), title);
  }
});

test('metadata never probes guessed URLs; one bounded user file stays local and starts only with Play', async () => {
  const { player, items, allocated, released, setMuted } = fixture();
  const [first, second] = superstarReleaseRotationFor('studio');
  assert.equal(player.play({ ...first, audioPath: 'guessed.wav' }, 'studio'), false);
  assert.equal(items.length, 0);
  assert.equal(player.attachLocal('not-verified', new File(['tone'], 'test.wav', { type: 'audio/wav' })), false);
  assert.equal(player.attachLocal(first.id, { name: 'test.wav', type: 'audio/wav', size: 4 }), false);
  assert.equal(player.attachLocal(first.id, new File(['text'], 'test.wav', { type: 'text/plain' })), false);
  assert.equal(player.attachLocal(first.id, new File(['tone'], 'test.txt', { type: 'audio/wav' })), false);
  assert.equal(player.attachLocal(first.id, new File([], 'test.wav', { type: 'audio/wav' })), false);
  const oversized = Object.defineProperty(new File(['fixture'], 'test.wav', { type: 'audio/wav' }), 'size', { value: 64 * 1024 * 1024 + 1 });
  assert.equal(player.attachLocal(first.id, oversized), false);
  const audio = new File(['simulated WAV'], 'owner-synthetic.wav', { type: 'audio/wav' });
  assert.equal(player.attachLocal(first.id, audio), true);
  assert.equal(player.hasLocal(first.id), true);
  assert.equal(items.length, 0);
  assert.deepEqual(allocated, []);
  assert.equal(player.play(second, 'studio'), false);
  setMuted(true);
  assert.equal(player.play(first, 'studio'), false);
  assert.deepEqual(allocated, []);
  setMuted(false);
  assert.equal(player.play(first, 'studio'), true);
  assert.equal(items[0].src, allocated[0].url);
  assert.strictEqual(allocated[0].file, audio);
  assert.equal(JSON.stringify(player.state).includes(audio.name), false);
  assert.equal(items[0].disableRemotePlayback, true);
  items[0].succeed(); await Promise.resolve();
  assert.equal(player.attachLocal(second.id, audio), true);
  assert.equal(items[0].paused, true);
  assert.deepEqual(released, [allocated[0].url]);
  assert.equal(player.hasLocal(first.id), false);
  assert.equal(player.hasLocal(second.id), true);
  assert.equal(player.state.state, 'idle');
  assert.equal(items.length, 1, 'replacing a file never plays it');
  player.forgetLocal(first.id);
  assert.equal(player.hasLocal(second.id), true);
  player.forgetLocal();
  assert.equal(player.hasLocal(second.id), false);
  assert.equal(fixture().player.hasLocal(second.id), false, 'another game session never inherits local audio');
});

test('all four attached-file sources hold live radio synchronously and revoke on stop, failure, or natural end', async () => {
  const { player, items, allocated, released } = fixture();
  const [release] = superstarReleaseRotationFor('car');
  let held = false;
  const unlink = linkCatalogToWorldRadio(player, { setCatalogActive: value => { held = value; } });
  player.attachLocal(release.id, new File(['generated test audio'], 'fake.wav', { type: 'audio/wav' }));
  assert.equal(held, false);
  for (const source of ['car', 'studio', 'boombox', 'stage']) {
    assert.equal(player.play(release, source), true);
    assert.equal(held, true);
    const media = items.at(-1);
    assert.equal(media.src, allocated.at(-1).url);
    if (source === 'car') {
      player.stop('studio');
      assert.equal(held, true, 'unrelated source cleanup cannot stop active playback');
      player.stop('car');
    } else if (source === 'studio') {
      media.fail();
      await Promise.resolve();
      assert.equal(player.state.state, 'unavailable');
    } else if (source === 'boombox') {
      media.dispatchEvent(new Event('error'));
      assert.equal(player.state.state, 'unavailable');
    } else {
      media.succeed();
      await Promise.resolve();
      media.dispatchEvent(new Event('ended'));
      assert.equal(player.state.state, 'idle');
    }
    assert.equal(held, false);
    assert.equal(media.src, undefined);
    assert.equal(media.paused, true);
    assert.equal(released.at(-1), allocated.at(-1).url);
  }
  assert.deepEqual(released, allocated.map(({ url }) => url));
  unlink();
});
