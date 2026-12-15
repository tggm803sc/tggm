import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tvRemoteEnabled, tvKey, tvWorldPrompt, tvInputEditor } from '../src/world/game/tv-remote.js';

test('TV profile is explicit or Samsung Tizen only, and keyboard mode restores the original bindings', () => {
  const samsung = { userAgent: 'Mozilla/5.0 (SMART-TV; Linux; Tizen 8.0) SamsungBrowser/6.0' };
  assert.equal(tvRemoteEnabled({search:''}, samsung), true);
  assert.equal(tvRemoteEnabled({search:'?controls=keyboard'}, samsung), false);
  assert.equal(tvRemoteEnabled({search:'?controls=tv'}, {userAgent:'Chrome'}), true);
  assert.equal(tvRemoteEnabled({pathname:'/tggm/world/play.html'}, {userAgent:'Chrome'}), true);
  assert.equal(tvRemoteEnabled({pathname:'/tggm/world/play.html',search:'?controls=keyboard'}, samsung), false);
  assert.equal(tvRemoteEnabled({search:''}, {userAgent:'Mozilla Tizen'}), false);
});

test('TV key mapping prefers standard semantics and only uses documented legacy fallback keys', () => {
  assert.equal(tvKey({ key: 'Enter', keyCode: 10009 }), 'Enter');
  assert.equal(tvKey({ key: 'Back', keyCode: 10009 }), 'Escape');
  assert.equal(tvKey({ key: 'BrowserBack' }), 'Escape');
  assert.equal(tvKey({ key: 'Unidentified', keyCode: 10009 }), 'Escape');
  assert.equal(tvKey({ key: 'Unidentified', keyCode: 38 }), 'ArrowUp');
  assert.equal(tvKey({ key: '', keyCode: 13 }), 'Enter');
  assert.equal(tvKey({ key: 'Backspace', keyCode: 8 }), 'Backspace');
  assert.equal(tvKey({ key: 'Unidentified', keyCode: 10182 }), '');
});

test('TV instruction wording changes only existing action labels, not street directions or arbitrary text', () => {
  assert.equal(tvWorldPrompt('Press E to get out · E to drive'), 'Press OK to get out · OK to drive');
  assert.equal(tvWorldPrompt('Hold E to load · Exit 78'), 'Hold OK to load · Exit 78');
  assert.equal(tvWorldPrompt(null), '');
  assert.equal(tvInputEditor({ tagName: 'INPUT' }), true);
  assert.equal(tvInputEditor({ tagName: 'DIV', isContentEditable: true }), true);
  assert.equal(!!tvInputEditor({ tagName: 'BUTTON' }), false);
});
