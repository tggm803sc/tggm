import test from 'node:test';
import assert from 'node:assert/strict';
import { gameTarget, modelName, playerAction, LIVE, LOCAL } from '../scripts/tgg-vision-qa.mjs';

test('Studio QA accepts the official game and loopback previews only', () => {
  assert.equal(gameTarget(), LOCAL);
  assert.equal(gameTarget(LIVE), LIVE);
  for (const input of ['https://example.org/world.html', LIVE + '?debug=1', 'http://127.0.0.1:11434/api/tags', 'file:///world.html'])
    assert.throws(() => gameTarget(input));
});

test('Vision action allowlist rejects invalid and out-of-viewport input', () => {
  const parse = object => playerAction(JSON.stringify(object), 390, 844);
  assert.deepEqual(parse({ type: 'click', x: 389, y: 843, command: 'no effect' }), { type: 'click', x: 389, y: 843 });
  assert.deepEqual(parse({ type: 'key', key: 'Enter' }), { type: 'key', key: 'Enter' });
  assert.deepEqual(parse({ type: 'stop' }), { type: 'stop' });
  for (const bad of [null, { type: 'shell' }, { type: 'type', text: 'hello' }, { type: 'key', key: 'Control+L' },
    { type: 'click', x: 390, y: 1 }, { type: 'click', x: -1, y: 1 }, { type: 'click', x: 1.5, y: 1 }])
    assert.equal(parse(bad), null);
  assert.equal(playerAction('not json', 390, 844), null);
});

test('Vision and critic model names accept local tags, not URLs or shell strings', () => {
  for (const name of ['qwen3.5:4b','tgg:latest','tgg-agent-work:latest']) assert.equal(modelName(name), name);
  for (const name of ['https://example.org/tgg', 'tgg;whoami', '', undefined]) assert.throws(() => modelName(name));
});
