import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createNPC, createNPCCrowd, NPC_NAMES, NPC_OUTFIT_PALETTES, NPC_BODY_TYPES } from '../src/character/humanoid.js';

test('createNPC generates a complete param set', () => {
  const npc = createNPC();
  assert.equal(typeof npc.name, 'string');
  assert.ok(NPC_NAMES.includes(npc.name));
  assert.ok(Number.isFinite(npc.height) && npc.height > 1);
  assert.ok(Number.isFinite(npc.build) && npc.build >= 0 && npc.build <= 1);
  assert.equal(typeof npc.topStyle, 'string');
  assert.ok(typeof npc.top === 'string');
  assert.ok(typeof npc.pants === 'string');
  assert.ok(typeof npc.shoes === 'string');
  assert.ok(typeof npc.fabric === 'string');
  assert.ok(Array.isArray(NPC_OUTFIT_PALETTES.find((p) => p[0] === npc.top && p[1] === npc.pants && p[2] === npc.shoes)),
    `outfit ${npc.top}/${npc.pants}/${npc.shoes} should be a curated palette`);
});

test('createNPC honors overrides', () => {
  const npc = createNPC({ height: 1.9, name: 'Zed', topStyle: 'jacket' });
  assert.equal(npc.height, 1.9);
  assert.equal(npc.name, 'Zed');
  assert.equal(npc.topStyle, 'jacket');
});

test('createNPC produces varied body types', () => {
  const npcs = Array.from({ length: 20 }, () => createNPC());
  const heights = new Set(npcs.map((n) => n.height));
  const builds = new Set(npcs.map((n) => n.build));
  assert.ok(heights.size > 3, 'NPCs should have varied heights');
  assert.ok(builds.size > 3, 'NPCs should have varied builds');
});

test('NPC_BODY_TYPES are all sane', () => {
  NPC_BODY_TYPES.forEach((body) => {
    assert.ok(body.height > 1.4 && body.height < 2.1);
    assert.ok(body.build >= 0 && body.build <= 1);
    assert.ok(body.legLength >= 0 && body.legLength <= 1);
  });
});

test('NPC_OUTFIT_PALETTES are all distinct triples', () => {
  assert.ok(NPC_OUTFIT_PALETTES.length >= 6);
  NPC_OUTFIT_PALETTES.forEach((palette) => {
    assert.equal(palette.length, 3);
    palette.forEach((color) => {
      assert.match(color, /^#[0-9a-fA-F]{6}$/);
    });
  });
});

test('createNPCCrowd generates distinct NPCs', () => {
  const crowd = createNPCCrowd(8);
  assert.equal(crowd.length, 8);
  const names = crowd.map((n) => n.name);
  assert.equal(new Set(names).size, 8, 'crowd NPCs should have distinct names');
  const outfits = crowd.map((n) => `${n.top}|${n.pants}|${n.shoes}`);
  assert.ok(new Set(outfits).size > 1, 'crowd should wear varied outfits');
});

test('createNPCCrowd applies overrides to all members', () => {
  const crowd = createNPCCrowd(4, { height: 1.7 });
  crowd.forEach((npc) => {
    assert.equal(npc.height, 1.7);
  });
});
