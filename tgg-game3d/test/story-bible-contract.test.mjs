import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (path) => readFile(resolve(root, path), 'utf8');

test('official Story Bible defines the five canonical acts in order', async () => {
  const bible = await read('docs/TGG-WORLD-STORY-BIBLE.md');
  const headings = [
    'Act I — New Beginning',
    'Act II — First Opportunity',
    'Act III — Building a Name',
    'Act IV — Rise',
    'Act V — Legacy',
  ];
  let previous = -1;
  for (const heading of headings) {
    const index = bible.indexOf(heading);
    assert.ok(index > previous, `missing or out-of-order act: ${heading}`);
    previous = index;
  }
});

test('Story Bible preserves the seven careers and the airport-before-Maya dependency', async () => {
  const bible = await read('docs/TGG-WORLD-STORY-BIBLE.md');
  for (const career of [
    'Music Artist', 'Music Producer', 'DJ', 'Actor / Filmmaker',
    'Content Creator', 'Entertainment Entrepreneur', 'Event Promoter / Event Manager',
  ]) assert.ok(bible.includes(career), `missing career: ${career}`);
  assert.match(bible, /Maya's story begins\./);
  assert.match(bible, /airport cargo mission and van return must happen before Maya's story begins/);
  assert.match(bible, /Tariq approaches/);
  assert.match(bible, /Deadline at Gate 9/);
  assert.match(bible, /The Room/);
  assert.match(bible, /review; only then does it proceed to release/);
  assert.match(bible, /Protagonist:\*\* Local/);
});

test('legacy design bible points back to the official narrative authority', async () => {
  const legacy = await read('docs/TGG-WORLD-DESIGN-BIBLE.md');
  assert.match(legacy, /TGG-WORLD-STORY-BIBLE\.md/);
  assert.match(legacy, /superseded/);
});

test('machine-readable story canon matches the Story Bible mission gates and career list', async () => {
  const canon = JSON.parse(await read('game/world/story-canon-v1.json'));
  assert.equal(canon.schema, 'tgg.world.story-canon.v1');
  assert.equal(canon.protagonist, 'Local');
  assert.equal(canon.acts.length, 5);
  assert.deepEqual(canon.careerPaths, [
    'Music Artist',
    'Music Producer',
    'DJ',
    'Actor / Filmmaker',
    'Content Creator',
    'Entertainment Entrepreneur',
    'Event Promoter / Event Manager',
  ]);
  const gate = canon.gates.find((item) => item.id === 'maya-story');
  assert.deepEqual(gate.requires, [
    'airport-cargo:van-collected',
    'airport-cargo:cargo-loaded',
    'airport-cargo:cargo-delivered',
    'airport-cargo:van-returned',
  ]);
  assert.equal(canon.rules.mayaStoryBeforeAirportReturn, false);
  assert.equal(canon.rules.careerChoiceIsPermanentLock, false);
});
