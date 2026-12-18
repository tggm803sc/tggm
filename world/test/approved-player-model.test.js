import test from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { resolvePlayableIdentity, selectPlayableAvatar, loadPlayableFigure } from '../src/world/game/identity-library.js';

test('legacy body choices map to the approved 3D figure without mutating saves', () => {
  const old = Object.freeze({ name: 'Casey', identityId: 'studio-2026', bodySource: 'procedural', outfit: 'workwear' });
  assert.equal(resolvePlayableIdentity(old).id, 'casual-man-cc0');
  const next = selectPlayableAvatar(old);
  assert.equal(next.identityId, 'casual-man-cc0');
  assert.equal(next.bodySource, 'licensed');
  assert.equal(next.outfit, 'workwear');
  assert.equal(next.name, 'Casey');
  assert.equal(old.bodySource, 'procedural');
});

test('mobile retries the same rig and switches only to the matching full variant', async () => {
  const attempted = [];
  const resource = { id:'casual-man-cc0', scene: new Group(), scale:1, roleClip: () => null };
  const figure = await loadPlayableFigure({ mobile:true, load: ({ mobile }) => {
    attempted.push(mobile);
    if (mobile) throw Error('network');
    return resource;
  } });
  assert.deepEqual(attempted,[true,true,false]);
  assert.equal(figure.variant,'full');
  assert.equal(figure.identity,'casual-man-cc0');
  assert.equal(figure.lod.autoUpdate,false);
  assert.deepEqual(figure.lod.levels.map(l=>l.object.visible),[true,false,false]);
  figure.dispose();
});

test('total asset failure refuses to substitute any different body', async () => {
  const attempted = [];
  await assert.rejects(loadPlayableFigure({ load: ({ mobile }) => {
    attempted.push(mobile);
    throw Error('offline');
  } }), /offline/);
  assert.deepEqual(attempted,[false,false,true]);
});
