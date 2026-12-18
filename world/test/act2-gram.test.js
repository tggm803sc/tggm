import assert from 'node:assert/strict';
import test from 'node:test';
import { GRAM_FAN_POSTS, normalizeGramState, publishGramDirectorClip, setGramReaction } from '../src/act2-gram-state.js';

test('Gram starter clips are all fictional local scenes, with no saved player reaction by default', () => {
  assert.deepEqual(GRAM_FAN_POSTS.map((post) => post.place), ['Chester', 'Charlotte', 'Studio 808']);
  assert.deepEqual(normalizeGramState(null), { clips: [], reactions: {} });
});

test('Gram reaction is a single selectable vote per clip, round trips and can be switched or removed', () => {
  let state = setGramReaction(null, 'fan-chester', 'hype');
  state = normalizeGramState(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(state.reactions, { 'fan-chester': 'hype' });
  state = setGramReaction(state, 'fan-chester', 'respect');
  assert.deepEqual(state.reactions, { 'fan-chester': 'respect' });
  state = setGramReaction(state, 'fan-chester', 'respect');
  assert.deepEqual(state.reactions, {});
  assert.deepEqual(setGramReaction(state, 'not-a-post', 'hype'), state);
  assert.deepEqual(setGramReaction(state, 'fan-chester', 'wrong-emoji'), state);
});

test('Gram stores validated takes only, rejects cross-clip state, and deduplicates director title and take IDs', () => {
  const validate = (take) => take?.version === 1 ? { version: 1, durationMs: 1800, cues: [] } : null;
  const clip = { id: 'session-1', title: '  My Take\u0001 ', durationMs: 2200, url: 'https://example.invalid', take: { version: 1, looseData: true } };
  let state = publishGramDirectorClip(null, clip, validate);
  assert.deepEqual(state.clips, [{ id: 'director-session-1', title: 'My Take', durationMs: 1800, take: { version: 1, durationMs: 1800, cues: [] } }]);
  state = setGramReaction(state, state.clips[0].id, 'replay', validate);
  assert.deepEqual(publishGramDirectorClip(state, { ...clip, title: 'A duplicate' }, validate), state);
  assert.deepEqual(normalizeGramState(JSON.parse(JSON.stringify(state)), validate), state);
  assert.equal(normalizeGramState(state).clips[0].take, undefined);
});

test('Gram sanitizes references and bounds save payload and retained reactions', () => {
  let state = normalizeGramState({
    clips: [{ id: '__proto__', title: 'bad', durationMs: 900 }, { id: 'director-x', durationMs: '800' }],
    reactions: { 'fan-chester': 'no', 'fan-808': 'respect', 'director-x': 'hype' },
  });
  assert.deepEqual(state, { clips: [], reactions: { 'fan-808': 'respect' } });
  for (let i = 0; i < 15; i++) {
    state = publishGramDirectorClip(state, { id: `clip-${i}`, title: 'Frame'.repeat(60), durationMs: 999999 });
    state = setGramReaction(state, `director-clip-${i}`, 'hype');
  }
  assert.equal(state.clips.length, 12);
  assert.equal(state.clips[0].durationMs, 30_000);
  assert.equal(state.clips[0].title.length, 72);
  assert.equal(state.reactions['director-clip-0'], undefined);
  assert.equal(state.reactions['director-clip-14'], 'hype');
});
