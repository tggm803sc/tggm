import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mountMapReference } from '../game-studio/src/map-reference.js';

test('US map reference uses the official keyless link and leaves the original game page open', () => {
  const html = readFileSync(new URL('../game-studio/index.html', import.meta.url), 'utf8');
  assert.match(html, /action="https:\/\/www\.google\.com\/maps\/search\/" method="get" target="_blank" rel="noopener noreferrer"/);
  assert.match(html, /name="api" value="1"/);
  assert.match(html, /name="query" type="search" required maxlength="120" value="Chester, South Carolina"/);
  assert.match(html, /type="button" data-new-map-blueprint/);
  assert.doesNotMatch(html, /<iframe.*google/);
});
test('starting a blueprint pre-fills the location without saving or replacing another draft field', () => {
  const nodes = {};
  let opened = 0, invalid = 0, handle;
  const location = { value:'' }, title = { value:'Original level' };
  nodes['#us-map-reference input[name="query"]'] = {value:'   ',setCustomValidity(){},reportValidity(){invalid++;}};
  nodes['[data-new-map-blueprint]'] = {addEventListener(k,fn){assert.equal(k,'click');handle=fn;}};
  nodes['#level-dialog'] = {open:false,showModal(){this.open=true;opened++;}};
  nodes['#level-form'] = {elements:{namedItem(k){assert.equal(k,'location');return location;}},submit(){assert.fail('Unexpected save');}};
  mountMapReference({querySelector:k=>nodes[k]});
  handle();
  assert.equal(invalid,1);
  assert.equal(opened,0);
  nodes['#us-map-reference input[name="query"]'].value = '  Chester, South Carolina  ';
  handle();
  assert.equal(opened,1);
  assert.equal(location.value,'Chester, South Carolina');
  assert.equal(title.value,'Original level');
  nodes['#us-map-reference input[name="query"]'].value = 'Columbia, South Carolina';
  handle();
  assert.equal(location.value,'Chester, South Carolina');
});
