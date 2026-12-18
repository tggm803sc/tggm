import test from 'node:test';
import assert from 'node:assert/strict';
import { createCustomMusicPlayback, customMusicAudioURL } from '../src/world/game/custom-music-playback.js';

const app = 'https://example.invalid/tggm/world/world.html?test=1';
const track = { id: 'fixture', title: 'Generated tone only', audioPath: './audio/tgg-catalog/Synthetic%20tone.wav' };
const fixture = () => {
  let muted = false;
  const items = [];
  const player = createCustomMusicPlayback({ baseURL: app, isMuted: () => muted, createMedia: () => {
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
  return { player, items, setMuted: value => { muted = value; } };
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
