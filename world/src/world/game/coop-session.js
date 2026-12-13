import { Group } from 'three';
import { createPlayerIdentityFigure, loadPlayerIdentity } from './player-identity.js';
import { COOP_OUTFITS, DEFAULT_COOP_PROFILE, sanitizeCoopProfile } from './coop-profile.mjs';

const KEY = /^[a-f0-9]{32}$/;
const PATH = '/__tgg/coop/';
const POLL = 240;

/** Render-only guests. No colliders, no save/profile writes, no inventory. */
const GUEST_RANGE_METRES = 26;

// Both device profiles share the same approved mobile skinned asset. Only the
// rig model is mounted, never the separate procedural LOD proxy.
async function loadGuestFigure(profile) {
  const resource = await loadPlayerIdentity({ mobile: true });
  return createPlayerIdentityFigure({ resource, avatar: { outfit: profile.outfit } });
}

export function createCoopGuests({ mount, loadFigure = loadGuestFigure }) {
  const guests = new Map();
  const root = new Group();
  root.name = 'tgg-coop-guests';
  let activeScene = null;
  function remove(id, guest) {
    guest.anchor.removeFromParent();
    guest.figure?.dispose();
    guests.delete(id);
  }
  function clear() {
    for (const [id, guest] of guests) remove(id, guest);
    root.removeFromParent();
    activeScene = null;
  }

  function prepare(id, guest, elapsed) {
    if (guest.loading || guest.figure || elapsed < guest.retryAt) return;
    guest.loading = true;
    Promise.resolve().then(() => loadFigure(guest.profile)).then(figure => {
      if (guests.get(id) !== guest) { figure.dispose(); return; }
      let skinnedMeshes = 0;
      figure.model.traverse(node => {
        if (node.isSkinnedMesh) skinnedMeshes += 1;
        if (node.isMesh) node.castShadow = false;
      });
      if (figure.identity !== 'casual-man-cc0' || !skinnedMeshes) {
        figure.dispose();
        throw new Error('Guest rig is unavailable.');
      }
      guest.modelKind = figure.identity;
      guest.skinnedMeshes = skinnedMeshes;
      guest.anchor.add(figure.model);
      guest.figure = figure;
    }).catch(() => {
      // No blocky human or alternate asset while the approved asset is absent.
      // Back off after a load error to avoid repeated requests every frame.
      guest.retryAt = elapsed + 5;
    }).finally(() => { guest.loading = false; });
  }

  return {
    clear,
    snapshot: () => [...guests.values()].filter(guest => guest.figure).map(guest => ({
      x: guest.anchor.position.x, z: guest.anchor.position.z,
      identity: guest.modelKind, skinnedMeshes: guest.skinnedMeshes,
      alias: guest.profile.alias, outfit: guest.profile.outfit,
    })),
    update(view, list, delta, elapsed) {
      if (!view?.onFoot || !view.scene || !list.length) { if (activeScene) clear(); return; }
      if (activeScene !== view.scene) { clear(); activeScene = view.scene; mount(root); }
      const present = new Set();
      for (const peer of list) {
        if (peer.scene !== view.scene || !peer.onFoot ||
            Math.hypot(view.x - peer.x, view.z - peer.z) > GUEST_RANGE_METRES) continue;
        present.add(peer.id);
        let guest = guests.get(peer.id);
        if (!guest) {
          const anchor = new Group();
          anchor.name = 'private-coop-guest';
          anchor.position.set(peer.x, peer.y, peer.z);
          anchor.rotation.y = peer.heading;
          root.add(anchor);
          guest = { anchor, figure: null, loading: false, retryAt: 0,
            profile: sanitizeCoopProfile(peer.profile) ?? DEFAULT_COOP_PROFILE };
          guests.set(peer.id, guest);
        }
        prepare(peer.id, guest, elapsed);
        const { anchor, figure } = guest;
        // Short interpolation makes the 4 Hz presence stream readable.
        const blend = 1 - Math.exp(-Math.max(0, delta) * 12);
        anchor.position.x += (peer.x - anchor.position.x) * blend;
        anchor.position.y += (peer.y - anchor.position.y) * blend;
        anchor.position.z += (peer.z - anchor.position.z) * blend;
        const turn = peer.heading - anchor.rotation.y;
        anchor.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * blend;
        if (figure) {
          figure.setRole(peer.speed > 0.22 ? 'walk' : 'idle');
          figure.mixer.update(delta);
        }
      }
      for (const [id, guest] of guests) if (!present.has(id)) remove(id, guest);
    },
  };
}

export function mountCoopPanel(container, session) {
  const panel = document.createElement('details');
  panel.className = 'w-coop-panel';
  panel.innerHTML = '<summary>Private co-op</summary><div><p>Walk together at the family home or in Chester. Your saves stay separate.</p><label>Room nickname (optional)<input data-room-alias maxlength="24" placeholder="Guest" autocomplete="off" spellcheck="false"></label><label>Room outfit<select data-room-outfit></select></label><small>Only room peers see this nickname and outfit. Neither is copied from or saved to your career.</small><button type="button" data-action="create">Create room</button><label>Invite code <input data-room-code autocomplete="off" spellcheck="false" maxlength="32"></label><button type="button" data-action="join">Join room</button><button type="button" data-action="leave" hidden>Leave room</button><output role="status">Not connected</output><div data-room-occupants hidden><small>Other players here</small><ul aria-label="Players here"></ul></div></div>';
  container.append(panel);
  const field = panel.querySelector('[data-room-code]');
  const aliasField = panel.querySelector('[data-room-alias]');
  const outfitField = panel.querySelector('[data-room-outfit]');
  for (const { id, label } of COOP_OUTFITS) {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = label;
    outfitField.append(option);
  }
  const occupants = panel.querySelector('[data-room-occupants]');
  const occupantsList = occupants.querySelector('ul');
  let shown = '';
  function showPeers(peers) {
    const labels = peers.map(peer => {
      const profile = sanitizeCoopProfile(peer.profile) ?? DEFAULT_COOP_PROFILE;
      const label = COOP_OUTFITS.find(option => option.id === profile.outfit).label;
      return profile.alias + ' · ' + label;
    });
    const key = JSON.stringify(labels);
    if (shown !== key) {
      shown = key;
      occupantsList.replaceChildren(...labels.map(label => {
        const line = document.createElement('li');
        line.textContent = label;
        return line;
      }));
    }
    occupants.hidden = labels.length === 0;
  }
  function lockProfile(locked) {
    aliasField.disabled = locked;
    outfitField.disabled = locked;
  }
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
    showPeers([]);
    if (old) void call('leave', old).catch(() => {});
    for (const name of ['create','join']) button(name).disabled = false;
    button('leave').hidden = true;
    lockProfile(false);
    if (notify) out.textContent = 'Not connected';
  }

  async function pulse(g) {
    if (!entered || g !== generation || destroyed) return;
    try {
      const answer = await call('pulse', { ...entered, pose: session.coopPose() });
      if (g !== generation || destroyed) return;
      lastGood = performance.now();
      session.coopGuests(answer.peers);
      showPeers(answer.peers);
      out.textContent = 'In room · ' + answer.count + ' / 4';
    } catch (e) {
      if (g !== generation || destroyed) return;
      session.coopGuests([]);
      showPeers([]);
      if (performance.now() - lastGood > 5000) { leave(false); out.textContent = e.message; return; }
      out.textContent = 'Reconnecting…';
    }
    if (g === generation && !destroyed) timer = setTimeout(() => pulse(g), POLL);
  }

  async function activate(operation) {
    if (destroyed || entered || button('create').disabled) return;
    const value = field.value.trim().toLowerCase();
    if (operation === 'join' && !KEY.test(value)) { out.textContent = 'Enter the 32-character invite code.'; return; }
    const profile = sanitizeCoopProfile({ alias: aliasField.value, outfit: outfitField.value });
    if (!profile) { out.textContent = 'Use up to 24 letters, numbers, spaces, hyphens, or underscores for the room nickname.'; return; }
    lockProfile(true);
    for (const name of ['create','join']) button(name).disabled = true;
    const g = ++generation;
    out.textContent = 'Connecting…';
    try {
      const result = await call(operation, { room: value, profile });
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
