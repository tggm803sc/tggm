import { Group } from 'three';
import { buildStudioCharacter } from './character-2026.js';
import { animateAvatar } from './meshes.js';

const KEY = /^[a-f0-9]{32}$/;
const PATH = '/__tgg/coop/';
const POLL = 240;

/** Render-only guests. No colliders, no save/profile writes, no inventory. */
export function createCoopGuests({ mount, dispose }) {
  const guests = new Map();
  const root = new Group();
  root.name = 'tgg-coop-guests';
  let activeScene = null;
  function remove(id, guest) {
    guest.figure.removeFromParent();
    dispose(guest.figure);
    guests.delete(id);
  }
  function clear() {
    for (const [id, guest] of guests) remove(id, guest);
    root.removeFromParent();
    activeScene = null;
  }
  return {
    clear,
    snapshot: () => [...guests.values()].map(({figure}) => ({ x: figure.position.x, z: figure.position.z })),
    update(view, list, delta, elapsed) {
      if (!view?.scene || !list.length) { if (guests.size) clear(); return; }
      if (activeScene !== view.scene) { clear(); activeScene = view.scene; mount(root); }
      const present = new Set();
      for (const peer of list) {
        if (peer.scene !== view.scene || !peer.onFoot) continue;
        present.add(peer.id);
        let guest = guests.get(peer.id);
        if (!guest) {
          const figure = buildStudioCharacter({ outfit: 'workwear' }, { detail: 'mobile' });
          figure.name = 'private-coop-guest';
          figure.position.set(peer.x, peer.y, peer.z);
          figure.rotation.y = peer.heading;
          root.add(figure);
          guest = { figure };
          guests.set(peer.id, guest);
        }
        const { figure } = guest;
        // Short interpolation makes the 4 Hz presence stream readable.
        const blend = 1 - Math.exp(-Math.max(0, delta) * 12);
        figure.position.x += (peer.x - figure.position.x) * blend;
        figure.position.y += (peer.y - figure.position.y) * blend;
        figure.position.z += (peer.z - figure.position.z) * blend;
        const turn = peer.heading - figure.rotation.y;
        figure.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * blend;
        animateAvatar(figure, { speed: peer.speed, time: elapsed, delta });
      }
      for (const [id, guest] of guests) if (!present.has(id)) remove(id, guest);
    },
  };
}

export function mountCoopPanel(container, session) {
  const panel = document.createElement('details');
  panel.className = 'w-coop-panel';
  panel.innerHTML = '<summary>Private co-op</summary><div><p>Walk together at the family home or in Chester. Your saves stay separate.</p><button type="button" data-action="create">Create room</button><label>Invite code <input aria-label="Invite code" autocomplete="off" spellcheck="false" maxlength="32"></label><button type="button" data-action="join">Join room</button><button type="button" data-action="leave" hidden>Leave room</button><output role="status">Not connected</output></div>';
  container.append(panel);
  const field = panel.querySelector('input');
  const out = panel.querySelector('output');
  const button = name => panel.querySelector('[data-action="' + name + '"]');
  let entered = null;
  let timer = null;
  let generation = 0;
  let destroyed = false;
  let lastGood = 0;

  async function call(operation, payload) {
    const res = await fetch(PATH + operation, {
      method: 'POST', headers: {'Content-Type':'application/json'},
      body: JSON.stringify(payload), cache: 'no-store', signal: AbortSignal.timeout(3500),
    });
    if (!res.headers.get('content-type')?.includes('application/json')) throw Error('This build has no room server.');
    const answer = await res.json();
    if (!res.ok) throw Error(answer.error || 'Room unavailable.');
    return answer;
  }

  function leave(notify = true) {
    generation++;
    clearTimeout(timer);
    const old = entered;
    entered = null;
    session.coopGuests([]);
    if (old) void call('leave', old).catch(() => {});
    for (const name of ['create','join']) button(name).disabled = false;
    button('leave').hidden = true;
    if (notify) out.textContent = 'Not connected';
  }

  async function pulse(g) {
    if (!entered || g !== generation || destroyed) return;
    try {
      const answer = await call('pulse', { ...entered, pose: session.coopPose() });
      if (g !== generation || destroyed) return;
      lastGood = performance.now();
      session.coopGuests(answer.peers);
      out.textContent = 'In room · ' + answer.count + ' / 4';
    } catch (e) {
      if (g !== generation || destroyed) return;
      session.coopGuests([]);
      if (performance.now() - lastGood > 5000) { leave(false); out.textContent = e.message; return; }
      out.textContent = 'Reconnecting…';
    }
    if (g === generation && !destroyed) timer = setTimeout(() => pulse(g), POLL);
  }

  async function activate(operation) {
    if (destroyed || entered || button('create').disabled) return;
    const value = field.value.trim().toLowerCase();
    if (operation === 'join' && !KEY.test(value)) { out.textContent = 'Enter the 32-character invite code.'; return; }
    for (const name of ['create','join']) button(name).disabled = true;
    const g = ++generation;
    out.textContent = 'Connecting…';
    try {
      const result = await call(operation, { room: value });
      if (destroyed || g !== generation) { void call('leave', result).catch(() => {}); return; }
      entered = result;
      field.value = result.room;
      button('leave').hidden = false;
      lastGood = performance.now();
      void pulse(g);
    } catch (e) {
      if (destroyed || g !== generation) return;
      leave(false);
      out.textContent = e.message;
    }
  }
  button('create').onclick = () => activate('create');
  button('join').onclick = () => activate('join');
  button('leave').onclick = () => leave();
  return () => { destroyed = true; leave(false); panel.remove(); };
}
