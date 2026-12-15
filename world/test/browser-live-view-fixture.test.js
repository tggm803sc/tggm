import test from 'node:test';
import assert from 'node:assert/strict';
import { createBrowserViewFixture } from '../game-studio/src/browser-live-view-fixture.mjs';

const checkInput = (f, actor, action, state = f.state()) => actor.input(action, state.epoch, state.sequence + 1);
const pass = (f) => { assert.equal(f.owner.offer(), true); assert.equal(f.guest.accept(f.state().offer), true); };
test('watch-only guest until explicit owner offer and guest accept; exactly one writes', () => {
  const f = createBrowserViewFixture();
  assert.equal(checkInput(f, f.guest, 'lamp'), false);
  assert.equal(f.guest.accept(0), false);
  f.owner.offer();
  assert.equal(f.state().holder, 'owner');
  assert.equal(f.owner.offer(), false);
  assert.equal(checkInput(f, f.guest, 'lamp'), false);
  f.guest.accept(f.state().offer);
  assert.equal(f.state().holder, 'guest');
  assert.equal(checkInput(f, f.owner, 'lamp'), false);
  assert.equal(checkInput(f, f.guest, 'lamp'), true);
  assert.equal(f.state().lamp, true);
});
test('Take Back cuts queued guest commands; old epoch and repeated sequence cannot replay', () => {
  const f = createBrowserViewFixture(); pass(f);
  const stale = f.state();
  assert.equal(checkInput(f, f.guest, 'checks', stale), true);
  assert.equal(checkInput(f, f.guest, 'lamp', stale), false);
  f.owner.takeBack();
  assert.equal(f.state().holder, 'owner');
  assert.equal(checkInput(f, f.guest, 'lamp', stale), false);
  pass(f);
  assert.equal(checkInput(f, f.guest, 'lamp', stale), false);
  assert.equal(f.state().lamp, false);
});
test('cancelled offer, offer expiry, lease expiry and a fresh grant are separate', () => {
  let t = 0; const f = createBrowserViewFixture({ clock: () => t });
  f.owner.offer(); const cancelled = f.state().offer; f.owner.takeBack();
  f.owner.offer(); assert.equal(f.guest.accept(cancelled), false);
  t = 15000; assert.equal(f.guest.accept(f.state().offer), false);
  pass(f); const stale = f.state();
  t += 45000;
  assert.equal(checkInput(f, f.guest, 'desk', stale), false);
  assert.equal(f.state().holder, 'owner');
  assert.equal(f.state().offer, null);
  assert.equal(checkInput(f, f.owner, 'checks'), true);
});
test('only fixed named fixture actions; no raw selectors, URLs or arbitrary input', () => {
  const f = createBrowserViewFixture();
  for (const action of ['https://fixture.invalid/', '#lamp', 'type', {action:'lamp'}, 'constructor'])
    assert.equal(checkInput(f, f.owner, action), false);
  assert.equal(f.state().sequence, 0);
  assert.equal(f.owner.input('desk', f.state().epoch, 2), false);
});
test('closed sample cannot reopen or replay; nonmonotonic clock fails closed', () => {
  let t = 1; const f = createBrowserViewFixture({ clock: () => t });
  pass(f); f.owner.close();
  assert.equal(f.state().holder, null);
  assert.equal(f.owner.offer(), false);
  assert.equal(f.owner.takeBack(), false);
  assert.equal(checkInput(f, f.guest, 'lamp'), false);
  const other = createBrowserViewFixture({ clock: () => t });
  pass(other); t = 0;
  assert.equal(checkInput(other, other.guest, 'checks'), false);
  assert.equal(other.state().closed, true);
});
