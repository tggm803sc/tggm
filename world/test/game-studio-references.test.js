import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mountReferences, parseReference } from '../game-studio/src/references.js';

test('references preserve the fixed native help and one opt-in player', () => {
  const html = readFileSync(new URL('../game-studio/index.html', import.meta.url), 'utf8');
  assert.equal((html.match(/id="references"/g) || []).length, 1);
  assert.equal((html.match(/id="studio-references"/g) || []).length, 1);
  assert.match(html, /data-browser-reference.*t=2954s/);
  assert.match(html, /data-native-reference hidden/);
  assert.ok(html.includes('data-reference-preset="https://www.youtube.com/watch?v=Kt_JlRAzB0Q"'));
  assert.doesNotMatch(html, /<iframe[^>]*Kt_JlRAzB0Q/);
  assert.match(html, /id="shared-test-room" data-beta-room/);
  assert.match(html, /src="\.\/src\/references\.js"/);
});

test('an opt-in reference opens and closes without touching the playtest', () => {
  const mk = () => ({ hidden:true, listeners:{}, children:[], addEventListener(k, f){this.listeners[k]=f;},
    replaceChildren(){this.children=[];}, removeAttribute(k){delete this[k];},
    append(x){this.children.push(x);}, style:{} });
  const map = Object.fromEntries(['form','input','[role=status]','[data-reference-player]',
    '[data-reference-link]','[data-reference-stop]','[data-reference-copy]','[data-reference-preset]'].map(k=>[k,mk()]));
  const doc = {getElementById(k){assert.equal(k,'studio-references');return {querySelector:s=>map[s]};},
    createElement(k){assert.equal(k,'iframe');return mk();}};
  const player=map['[data-reference-player]'];
  mountReferences(doc);
  assert.equal(player.children.length,0);
  map.input.value='https://not-youtube.example/watch?v=bJE2dUhmun8';
  map.form.listeners.submit({preventDefault(){}});
  assert.equal(player.children.length,0);
  map.input.value='https://youtu.be/bJE2dUhmun8?t=2954s';
  map.form.listeners.submit({preventDefault(){}});
  assert.equal(player.children[0].src,'https://www.youtube-nocookie.com/embed/bJE2dUhmun8?start=2954');
  assert.doesNotMatch(player.children[0].src,/autoplay/);
  assert.equal(map['[data-reference-link]'].href,'https://www.youtube.com/watch?v=bJE2dUhmun8&t=2954s');
  map['[data-reference-stop]'].listeners.click();
  assert.equal(player.children.length,0);
  assert.equal(map['[data-reference-link]'].hidden,true);
  const preset = map['[data-reference-preset]'];
  preset.dataset = {referencePreset:'https://www.youtube.com/watch?v=Kt_JlRAzB0Q'};
  preset.listeners.click({currentTarget:preset});
  assert.equal(player.children[0].src, 'https://www.youtube-nocookie.com/embed/Kt_JlRAzB0Q');
  assert.equal(map['[data-reference-link]'].href, 'https://www.youtube.com/watch?v=Kt_JlRAzB0Q');
  map['[data-reference-stop]'].listeners.click();
  assert.equal(player.children.length,0);
  assert.equal(parseReference('http://youtu.be/bJE2dUhmun8'),null);
});
