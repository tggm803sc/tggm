import { PAD } from './controller.js';

export const SPARRING_SPOTS = Object.freeze([
  Object.freeze({ id:'uptown-boxing-gym', title:'Uptown Boxing Gym', label:'Gym exhibition', opponent:'Uptown Sparring Partner', x:83, z:-113.3, radius:2.0, difficulty:0 }),
  Object.freeze({ id:'static-order-turf', title:'Static Order · Turf Defense', label:'Rival exhibition', opponent:'Static Order Challenger', x:-73.6, z:36.65, radius:1.8, difficulty:1 }),
]);
export const BOXING_ACTIONS = Object.freeze([
  Object.freeze({id:'jab', pad:PAD.X, button:'X', key:'j', label:'Jab'}),
  Object.freeze({id:'hook', pad:PAD.Y, button:'Y', key:'k', label:'Hook'}),
  Object.freeze({id:'guard', pad:PAD.B, button:'B', key:'l', label:'Dodge / block'}),
  Object.freeze({id:'counter', pad:PAD.A, button:'A', key:'i', label:'Counter'}),
]);

export function boxingPadEdges(pad, previous = 0) {
  let mask = 0;
  const raised = [];
  for (const [index, action] of BOXING_ACTIONS.entries()) {
    if (!pad?.buttons?.[action.pad]?.pressed) continue;
    const bit = 1 << index;
    mask |= bit;
    if (!(previous & bit)) raised.push(action.id);
  }
  return { mask, raised };
}

const TICK = 1 / 60;
const ROUND_SECONDS = 45;
export function createSparring(spot) {
  const config = SPARRING_SPOTS.find(row => row.id === spot?.id) || SPARRING_SPOTS[0];
  const rival = config.difficulty === 1;
  let step = 0, phaseAt = 54, player = 100, opponent = 100, result = null;
  let phase = 'wait', combo = 0, pending = 0, guardStep = -1, flash = 0, action = null, cooldown = 0, held = 0;
  let note = 'Watch the cue. Block on FLASH, then counter on OPEN.';
  function limit(value) { return Math.max(0, Math.min(100, value)); }
  function finish() {
    if (player && opponent && step < ROUND_SECONDS / TICK) return;
    result = player === opponent ? 'draw' : player > opponent ? 'win' : 'loss';
    phase = 'result';
    note = result === 'win' ? 'Exhibition won.' : result === 'loss' ? 'Exhibition lost.' : 'Exhibition tied.';
  }
  function press(id) {
    if (result || !BOXING_ACTIONS.some(entry => entry.id === id)) return false;
    if (id === 'guard') {
      guardStep = step + 21; action = 'guard'; flash = 12;
      note = phase === 'tell' ? 'Guard ready.' : 'Guard up. Watch the next cue.';
      return true;
    }
    if (step < cooldown) return false;
    action = id; flash = 16;
    cooldown = step + (id === 'hook' ? 19 : 11);
    if (id === 'counter') {
      if (phase === 'open') { opponent = limit(opponent - 14); combo += 1; note = 'Counter connects!'; }
      else { note = 'Counter needs the OPEN cue.'; combo = 0; }
    } else if (phase === 'open' || phase === 'wait' || (phase === 'tell' && id === 'jab')) {
      const linked = id === 'hook' && combo > 0;
      opponent = limit(opponent - (id === 'jab' ? 5 : linked ? 11 : 8));
      combo += 1; note = linked ? 'Jab + hook combo!' : id === 'jab' ? 'Jab connects.' : 'Hook connects.';
    } else { combo = 0; note = 'Hook missed the cue.'; }
    finish();
    return true;
  }
  function frame(dt, pad) {
    if (result) return;
    const sampled = boxingPadEdges(pad, held); held = sampled.mask;
    for (const id of sampled.raised) press(id);
    pending += Math.max(0, Math.min(.10, Number(dt) || 0));
    while (!result && pending + 1e-9 >= TICK) {
      pending -= TICK; step++;
      if (flash > 0) flash--;
      if (step >= phaseAt) {
        if (phase === 'wait') {
          phase = 'tell'; phaseAt = step + (rival ? 24 : 34); note = 'FLASH · Dodge / block';
        } else if (phase === 'tell') {
          if (step <= guardStep) {
            phase = 'open'; phaseAt = step + (rival ? 26 : 38); note = 'OPEN · Counter!';
          } else {
            player = limit(player - (rival ? 13 : 9));
            combo = 0; phase = 'wait'; phaseAt = step + (rival ? 30 : 43); note = 'Missed the guard cue.';
          }
        } else {
          phase = 'wait'; phaseAt = step + (rival ? 34 : 47); note = 'Watch the next cue.';
        }
      }
      finish();
    }
  }
  return {
    press, frame, prime: pad => { held = boxingPadEdges(pad).mask; },
    snapshot: () => ({ id:config.id, title:config.title, opponentName:config.opponent, player, opponent, phase,
      note, result, combo, action, flash:flash / 16, seconds:Math.max(0, ROUND_SECONDS - step*TICK) }),
  };
}
