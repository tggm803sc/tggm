// Invoked by accept-act2-batch-b.mjs <loopback URL> circuit. The local
// driver prepares a repeatable keyboard trace, then actually dispatches
// those keys to the browser dialog and checks the persisted UI result.
import assert from 'node:assert/strict';
import { EXIT78_CIRCUIT, circuitGhost, circuitLength } from '../src/world/exit78-circuit.js';
import { driveTrial, startTrial } from '../src/world/game/exit78-drive.js';

function tourInputs() {
  let attempt = startTrial({ route: EXIT78_CIRCUIT.id, rolling: true, tuned: false });
  const dt = 1 / 60, runs = [];
  const step = (keys, frames = 1) => {
    for (let i = 0; i < frames; i++) attempt = driveTrial(attempt, {
      flash: keys.includes('h'), accelerate: keys.includes('w'), brake: keys.includes('s'),
      left: keys.includes('a'), right: keys.includes('d'),
    }, dt);
    if (runs.at(-1)?.[0] === keys) runs.at(-1)[1] += frames;
    else runs.push([keys, frames]);
  };
  step('w', 38);
  step('wh');
  let distance = 0;
  for (let i = 0; i < 6000 && attempt.race.phase === 'running'; i++) {
    const { car } = attempt;
    let closest = Infinity, nextDistance = distance;
    for (let delta = -2; delta <= 7; delta += .25) {
      const at = Math.max(0, Math.min(circuitLength, distance + delta));
      const p = circuitGhost(at / circuitLength, 0);
      const error = Math.hypot(car.x - p.x, car.z - p.z);
      if (error < closest) { nextDistance = at; closest = error; }
    }
    distance = Math.max(distance, nextDistance);
    const ahead = distance + 7;
    const p = ahead <= circuitLength ? circuitGhost(ahead / circuitLength, 0)
      : { x: EXIT78_CIRCUIT.start.x, z: EXIT78_CIRCUIT.start.z - ahead + circuitLength };
    const desired = Math.atan2(p.x - car.x, p.z - car.z);
    const steer = Math.atan2(Math.sin(desired - car.heading), Math.cos(desired - car.heading));
    step((car.speed < 15 ? 'w' : car.speed > 15.5 ? 's' : '') + (steer > .045 ? 'a' : steer < -.045 ? 'd' : ''));
  }
  assert.equal(attempt.race.phase, 'finished');
  return runs;
}

export async function exerciseGoldlineCircuit({ page, openPhone, resume }) {
  await openPhone('garage');
  const before = await page.evaluate(() => JSON.stringify(window.__TGG_WORLD__.save.world.garage));

  // A deterministic clock for the modal's own RAF loop. Lap updates still
  // run the actual fixed-timestep code, with real DOM key bindings. Advance
  // at most six frames per draw to stay under its elapsed clamp.
  await page.evaluate(() => {
    let scheduled = new Map(), serial = 0, tick = 0, base = performance.now() + 100;
    const original = [window.requestAnimationFrame, window.cancelAnimationFrame];
    window.requestAnimationFrame = callback => { scheduled.set(++serial, callback); return serial; };
    window.cancelAnimationFrame = id => { scheduled.delete(id); };
    window.__goldlineQA = {
      advance(frames) {
        tick += frames;
        const pending = scheduled;
        scheduled = new Map();
        for (const callback of pending.values()) callback(base + tick * (1000 / 60 + .00001));
      },
      restore() {
        [window.requestAnimationFrame, window.cancelAnimationFrame] = original;
        for (const callback of scheduled.values()) requestAnimationFrame(callback);
        delete window.__goldlineQA;
      },
    };
  });
  await page.getByRole('button', { name: 'Open Exit 78 time trial' }).click();
  const dialog = page.getByRole('dialog', { name: 'I-77 / Exit 78' });
  const summary = dialog.getByText('Midnight Rivals · Pink Slip & Beat Slip');
  const stage = async () => {
    if (!(await dialog.getByLabel('Rival boss').isVisible())) await summary.click();
    await dialog.getByLabel('Rival boss').selectOption('switchback');
    await dialog.getByLabel('Wager type').selectOption('stem');
    await dialog.getByLabel('Eligible stake').selectOption('jordan-midnight');
    await dialog.getByText(/Goldline Circuit · Prize: Last Lap/).waitFor();
    await dialog.getByRole('button', { name: 'Review wager' }).click();
    const backUp = dialog.getByRole('button', { name: 'Back up career & stage wager' });
    assert.equal(await backUp.isEnabled(), false);
    await dialog.getByLabel('I understand the in-game stake and the result.').check();
    await backUp.click();
    await dialog.getByText(/Career backup verified.*Switchback/).waitFor();
  };

  await stage();
  await dialog.getByRole('button', { name: 'Cancel staged wager' }).click();
  await dialog.getByText('Staged wager canceled. No stake was transferred.').waitFor();
  assert.equal(await page.evaluate(() => window.__TGG_WORLD__.save.world.midnightRivals?.results?.length || 0), 0);
  await stage();
  const final = await page.evaluate(async runs => {
    const target = document.querySelector('.w-exit78 canvas');
    const send = (key, type) => target.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true }));
    let held = '';
    const counters = new Set();
    window.__goldlineQA.advance(1);
    for (const [keys, frames] of runs) {
      for (const key of held) if (!keys.includes(key)) send(key, 'keyup');
      for (const key of keys) if (!held.includes(key)) send(key, 'keydown');
      held = keys;
      for (let i = 0; i < frames; i += 5) {
        window.__goldlineQA.advance(Math.min(5, frames - i));
        counters.add(document.querySelector('[data-stats]').textContent.split(' ')[0]);
        // Allow Chromium to draw between legal batches so the loop is not
        // treated as one very long browser task on software-rendered CI.
        if (i % 30 === 0) await new Promise(resolve => setTimeout(resolve, 0));
      }
    }
    for (const key of held) send(key, 'keyup');
    return { counters: [...counters], ledger: window.__TGG_WORLD__.save.world.midnightRivals };
  }, tourInputs());
  assert.deepEqual(final.counters, ['0/5','1/5','2/5','3/5','4/5','5/5']);
  await dialog.getByText('Rival beaten. The prize was saved and your stake stayed yours.').waitFor();
  assert.deepEqual(final.ledger.results.map(({ route, outcome }) => ({ route, outcome })),
    [{ route: EXIT78_CIRCUIT.id, outcome: 'won' }]);
  assert.deepEqual(final.ledger.stems, ['jordan-midnight', 'switchback-last-lap']);
  assert.equal(await page.evaluate(() => JSON.stringify(window.__TGG_WORLD__.save.world.garage)), before);
  await dialog.getByRole('button', { name: 'Back to Garage' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await page.evaluate(() => window.__goldlineQA.restore());
  await resume();
  assert.deepEqual(await page.evaluate(() => window.__TGG_WORLD__.save.world.midnightRivals), final.ledger);
  return 'GOLDLINE_CIRCUIT_PASS rendered five ordered checkpoints, Beat Slip win, staged cancellation, save and Continue';
}
