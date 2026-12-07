import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyLiveSetting, syncInterfaceSave } from '../src/world/interface-live-state.js';

test('settings reach the current renderer, audio and touch controls', () => {
  const calls = [];
  const runtime = {
    session: {
      applyProfile: value => calls.push(['profile', value]),
      applyDisplayProfile: value => calls.push(['displayProfile', value]),
      setTimeOfDay: value => calls.push(['timeOfDay', value]),
      setWeatherFx: value => calls.push(['weatherFx', value]),
    },
    audio: { setMuted: value => calls.push(['muted', value]) },
    hud: { setTouchVisible: value => calls.push(['touch', value]) },
  };
  for (const [key, value] of [['profile','mobile-low'],['displayProfile','mobile'],['timeOfDay','day'],['weatherFx',false],['sound',false],['touchControls',true]]) applyLiveSetting(runtime,key,value);
  assert.deepEqual(calls,[['profile','mobile-low'],['displayProfile','mobile'],['timeOfDay','day'],['weatherFx',false],['muted',true],['touch',true]]);
});
test('immutable interface save updates the session before refreshing the phone', () => {
  const save = {profile:{cash:975},settings:{sound:false},revision:7};
  const calls = [];
  const session = { syncSave: next => calls.push(next), syncPhone: () => calls.push('phone') };
  syncInterfaceSave(session,save);
  assert.equal(calls[0],save);
  assert.equal(calls[1],'phone');
  assert.equal(save.revision,7);
});
test('opening settings on the main menu does not require a game session', () => {
  assert.doesNotThrow(() => applyLiveSetting({},'sound',false));
  assert.doesNotThrow(() => applyLiveSetting({},'reducedMotion',true));
  assert.doesNotThrow(() => syncInterfaceSave(null,{}));
});
