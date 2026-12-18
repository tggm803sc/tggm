import test from 'node:test';
import assert from 'node:assert/strict';
import { createNeedsHud, needRingValue, showWorldTouchHud } from '../src/world/ui/console-hud.js';
import { createCareerSave } from '../src/world/save.js';
import { readActivities, writeActivities } from '../src/world/life/city-activities.js';
import { installDocument, MiniNode } from './fixtures/mini-dom.mjs';

test('five distinct icon rings map native need values, including zero, without changing the save', () => {
  const { document, teardown } = installDocument();
  const originalNode = globalThis.Node;
  globalThis.Node = MiniNode;
  document.createElementNS = (_ns, tag) => new MiniNode(tag);
  try {
    const { element, update } = createNeedsHud();
    const seed = createCareerSave({ profile: { id: 'console-hud', name: 'Jordan', careerId: 'producer' } }).save;
    const current = writeActivities(seed, { stats: { ...readActivities(seed).stats, hunger: 0, energy: 28, hygiene: 71 } }, 'hud-fixture');
    const before = JSON.stringify(current);
    update(current);
    assert.equal(element.hidden, false);
    assert.equal(element.getAttribute('aria-label'), 'Needs and mood');
    const rows = element.querySelectorAll('.w-needs-row');
    assert.equal(rows.length, 5);
    assert.deepEqual(rows.map(row => row.querySelector('meter').getAttribute('aria-label')),
      ['Hunger', 'Energy', 'Hygiene', 'Social', 'Inspiration']);
    const svg = rows.map(row => row.querySelector('svg'));
    assert.ok(svg.every(item => item.getAttribute('aria-hidden') === 'true'));
    assert.equal(new Set(svg.map(item => item.querySelector('path').getAttribute('d'))).size, 5);
    assert.deepEqual(rows.slice(0, 3).map(row => row.dataset.level), ['critical', 'low', 'steady']);
    assert.deepEqual(rows.slice(0, 3).map(row => row.find(node => node.getAttribute('class') === 'w-needs-fill')
      .getAttribute('stroke-dashoffset')), ['100', '72', '29']);
    assert.equal(rows[0].querySelector('meter').getAttribute('aria-valuetext'), '0%');
    assert.equal(JSON.stringify(current), before);
    update(null);
    assert.equal(element.hidden, true);
  } finally {
    teardown();
    if (originalNode === undefined) delete globalThis.Node;
    else globalThis.Node = originalNode;
  }
});

test('need arcs stay bounded; fine pointer, wide viewport, TV, and controller each suppress the mobile pad', () => {
  assert.deepEqual(needRingValue(106), { percent:100, offset:0, level:'steady' });
  assert.deepEqual(needRingValue(-4), { percent:0, offset:100, level:'critical' });
  assert.deepEqual(needRingValue(44.9), { percent:45, offset:55, level:'steady' });
  assert.equal(showWorldTouchHud({ requested:true }), true);
  assert.equal(showWorldTouchHud({ requested:false }), false);
  for (const flag of ['finePointer','wideViewport','television','controller']) {
    assert.equal(showWorldTouchHud({ requested:true, [flag]:true }), false);
    assert.equal(showWorldTouchHud({ requested:true, [flag]:false }), true);
  }
});
