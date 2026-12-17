import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACT2_CYPHER_SPOTS, normalizeAct2Radio, tuneAct2Radio, getAct2Broadcast,
  reactToAct2Broadcast, createAct2Cypher, act2CypherCues, act2CypherBarsDuration,
  tapAct2Cypher, endAct2CypherBars, answerAct2Cypher, settleAct2Cypher,
} from '../src/act2-radio-state.js';

test('Chester and Charlotte have different city scenes, DJs, beat and real-time rotation', () => {
  assert.deepEqual(ACT2_CYPHER_SPOTS.map(x => [x.id, x.sceneId]), [
    ['chester','scene-neighborhood'], ['charlotte','scene-district']
  ]);
  const chester = getAct2Broadcast('chester', 19_999);
  const after = getAct2Broadcast('chester', 20_000);
  const charlotte = getAct2Broadcast('charlotte', 19_999);
  assert.notEqual(chester.title, after.title);
  assert.notEqual(chester.id, after.id);
  assert.equal(chester.elapsedMs, 19_999);
  assert.equal(after.elapsedMs, 0);
  assert.notEqual(chester.dj, charlotte.dj);
  assert.notEqual(chester.bpm, charlotte.bpm);
  assert.notDeepEqual(chester.notes, charlotte.notes);
});

test('station rotation includes only bounded release titles for original synth arrangements', () => {
  const actual = getAct2Broadcast('chester', 60_000, [{ title: '\u0000 Local cut   ' }, {}, { title: 'Local cut' }]);
  assert.equal(actual.title, 'Local cut');
  assert.equal(actual.artist, 'Jordan');
  assert.match(actual.commentary, /station arrangement/);
  assert.ok(actual.notes.every(Number.isInteger));
  assert.ok(getAct2Broadcast('charlotte', Infinity, null).title);
});

test('career tuning and hype survive JSON round trip without repeated scoring on a slot', () => {
  const tuned = tuneAct2Radio(undefined, 'charlotte');
  const broadcast = getAct2Broadcast('charlotte', 240_000);
  const applauded = reactToAct2Broadcast(tuned, broadcast);
  assert.equal(applauded.ok, true);
  assert.equal(applauded.state.hype, 1);
  const hydrated = normalizeAct2Radio(JSON.parse(JSON.stringify(applauded.state)));
  assert.equal(hydrated.station, 'charlotte');
  assert.equal(reactToAct2Broadcast(hydrated, broadcast).ok, false);
  assert.equal(reactToAct2Broadcast(hydrated, { id: '<script>' }).ok, false);
});

test('cypher tap timing scores perfect or normal, consumes wrong cue, rejects repeated taps and bounds spamming', () => {
  const match = createAct2Cypher('chester', 104);
  const [first, second, third] = act2CypherCues(match);
  const perfect = tapAct2Cypher(match, first.token, first.at + 50);
  assert.equal(perfect.hits[first.index], 5);
  assert.equal(tapAct2Cypher(perfect, first.token, first.at + 60), perfect);
  const normal = tapAct2Cypher(perfect, second.token, second.at + 201);
  assert.equal(normal.hits[second.index], 3);
  const miss = tapAct2Cypher(normal, (third.token + 1) % 3, third.at);
  assert.equal(miss.hits[third.index], 0);
  assert.equal(tapAct2Cypher(miss, third.token, third.at), miss);
  const early = tapAct2Cypher(match, 0, 80);
  assert.equal(early.mistakes, 1);
  assert.equal(tapAct2Cypher(early, 0, 100), early);
  assert.equal(tapAct2Cypher(match, 0, -1), match);
});

function play(city, serial, full = true) {
  let game = createAct2Cypher(city, serial);
  for (let round = 0; round < 3; round++) {
    assert.equal(endAct2CypherBars(game, 1), game);
    if (full) for (const cue of act2CypherCues(game)) game = tapAct2Cypher(game, cue.token, cue.at);
    const before = game;
    assert.equal(answerAct2Cypher(before, 0), before);
    game = endAct2CypherBars(game, act2CypherBarsDuration(game));
    game = answerAct2Cypher(game, city === 'chester' ? round : [1,0,2][round]);
  }
  return game;
}

test('Chester and Charlotte both run all three rounds and settle independently, once each', () => {
  const chester = play('chester', 1000);
  const charlotte = play('charlotte', 1001, false);
  const first = settleAct2Cypher(undefined, chester);
  assert.equal(first.ok, true);
  assert.equal(first.verdict, 'win');
  assert.equal(first.player, 138);
  const second = settleAct2Cypher(first.state, charlotte);
  assert.equal(second.verdict, 'loss');
  assert.equal(second.player, 18);
  assert.notEqual(second.opponent, first.opponent);
  const hydrated = normalizeAct2Radio(JSON.parse(JSON.stringify(second.state)));
  assert.deepEqual(hydrated.cities.chester, { plays: 1, wins: 1, best: 138, lastScore: 138, lastOpponent: 97 });
  assert.deepEqual(hydrated.cities.charlotte, { plays: 1, wins: 0, best: 18, lastScore: 18, lastOpponent: 106 });
  assert.equal(hydrated.hype, 4);
  assert.equal(settleAct2Cypher(hydrated, charlotte).ok, false);
  assert.equal(settleAct2Cypher(hydrated, chester).ok, false);
  assert.equal(settleAct2Cypher(hydrated, play('chester', 999)).ok, false);
  assert.equal(settleAct2Cypher(hydrated, { ...chester, id: 'charlotte-3500' }).ok, false);
  const later = settleAct2Cypher(hydrated, play('chester', 1010));
  assert.equal(later.ok, true);
  assert.equal(later.state.cities.chester.wins, 2);
});

test('leaving early cannot count as completed or write results', () => {
  const match = createAct2Cypher('charlotte', 444);
  assert.equal(settleAct2Cypher(undefined,match).ok,false);
  const reply = endAct2CypherBars(match,act2CypherBarsDuration(match));
  assert.equal(settleAct2Cypher(undefined,reply).ok,false);
  assert.equal(settleAct2Cypher(undefined,{...reply,stage:'complete'}).ok,false);
});
