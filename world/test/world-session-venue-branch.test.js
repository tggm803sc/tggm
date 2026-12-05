import test from 'node:test';
import assert from 'node:assert/strict';

import { runVenueActivityBranch } from '../src/world/venue-activity-branch.js';
import { planVenueActivity } from '../src/world/venue-activity-run.js';
import { emptyVenueState } from '../src/world/venues.js';

function fakeHud() {
  const toasts = [];
  return { showToast: (message) => toasts.push(message), toasts };
}

function dialoguePlan() {
  return {
    status: 'ready',
    kind: 'dialogue',
    action: 'rehearse',
    script: {
      kind: 'dialogue',
      action: 'rehearse',
      lines: [
        { speakerId: null, line: 'Line one.' },
        { speakerId: null, line: 'Line two.' },
      ],
      prompt: 'How do you run the room?',
      options: [
        { id: 'tight', label: 'Call every cue' },
        { id: 'loose', label: 'Let the band find it' },
      ],
    },
  };
}

function base(overrides = {}) {
  const hud = fakeHud();
  const calls = { pay: 0, commit: [], open: 0, dialogue: 0 };
  const venue = { id: 'west-depot', name: 'West Depot', activity: { prompt: 'run the rehearsal' } };
  return {
    hud,
    calls,
    venue,
    args: {
      plan: dialoguePlan(),
      venue,
      hud,
      speakerName: () => 'Dee',
      openSequencer: () => { calls.open += 1; },
      playDialogue: async () => { calls.dialogue += 1; return 'tight'; },
      pay: () => { calls.pay += 1; return { cash: 140 }; },
      commit: (result, action, success) => { calls.commit.push({ result, action, success }); },
      ...overrides,
    },
  };
}

test('session branch opens the sequencer and does not take the dialogue payout path', async () => {
  let paid = false;
  const { calls, args } = base({
    plan: planVenueActivity('neon-room', emptyVenueState(), 3),
    venue: { id: 'neon-room', name: 'The Neon Room', activity: { prompt: 'run the midnight set' } },
    pay: () => { paid = true; return { cash: 180 }; },
  });
  const result = await runVenueActivityBranch(args);
  assert.equal(result.status, 'sequencer');
  assert.equal(calls.open, 1);
  assert.equal(calls.dialogue, 0);
  assert.equal(paid, false, 'the branch does not pay before the sequencer saves');
  assert.equal(calls.commit.length, 0);
});

test('session dialogue branch plays the choice, pays once and records success', async () => {
  const { calls, args } = base();
  const result = await runVenueActivityBranch(args);
  assert.equal(result.status, 'paid');
  assert.equal(result.choice, 'tight');
  assert.equal(calls.dialogue, 1);
  assert.equal(calls.pay, 1);
  assert.equal(calls.commit.length, 1);
  assert.equal(calls.commit[0].action, 'rehearse');
  assert.equal(calls.commit[0].success, true);
  assert.equal(calls.commit[0].result.cash, 140);
});

test('closing a dialogue without a choice still records a failed career outcome', async () => {
  const { calls, args } = base({ playDialogue: async () => null });
  const result = await runVenueActivityBranch(args);
  assert.equal(result.status, 'paid');
  assert.equal(calls.commit[0].success, false);
});

test('a stale scene does not pay or commit after the dialogue', async () => {
  const { calls, args } = base({ isLive: () => false });
  const result = await runVenueActivityBranch(args);
  assert.equal(result.status, 'stale');
  assert.equal(calls.pay, 0);
  assert.equal(calls.commit.length, 0);
});

test('locked, missing and invalid-day plans never open a sequence or pay', async () => {
  for (const [status, message] of [
    ['locked', 'done today'],
    ['missing', 'no activity script'],
    ['invalid-day', 'clock'],
  ]) {
    const { hud, calls, args } = base({ plan: { status, script: null, action: null } });
    const result = await runVenueActivityBranch(args);
    assert.equal(result.status, status);
    assert.equal(calls.open, 0);
    assert.equal(calls.pay, 0);
    assert.equal(calls.commit.length, 0);
    assert.match(hud.toasts[0], new RegExp(message, 'i'));
  }
});

test('a refused payout does not commit a career result', async () => {
  const { calls, args } = base({ pay: () => null });
  const result = await runVenueActivityBranch(args);
  assert.equal(result.status, 'no-pay');
  assert.equal(calls.commit.length, 0);
});
