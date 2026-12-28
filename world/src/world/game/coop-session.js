import { Group } from 'three';
import { createPlayerIdentityFigure, loadPlayerIdentity } from './player-identity.js';
import { COOP_OUTFITS, DEFAULT_COOP_PROFILE, sanitizeCoopProfile } from './coop-profile.mjs';
import { mountStudioRecordingPanel } from './studio-coop-panel.js';

const KEY = /^[a-f0-9]{32}$/;
const PATH = '/__tgg/coop/';
const POLL = 240;
const CUE_LABELS = { 'count-in':'Count-in', ready:'Ready', encore:'Encore',
  'pad-low':'Low pad', 'pad-mid':'Mid pad', 'pad-high':'High pad' };
const PAD_HZ = { 'pad-low':130.81, 'pad-mid':196, 'pad-high':261.63 };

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
  panel.innerHTML = `<summary>Private co-op</summary><div>
    <p>Private lobby: invite friends to a city hangout, studio jam, or group recording. Your career stays separate. <a href="./film-studio/studio-clips.html" target="_blank" rel="noopener">Open TGG Video Creator</a>.</p>
    <label>Room nickname (optional)<input data-room-alias maxlength="24" placeholder="Guest" autocomplete="off" spellcheck="false"></label>
    <label>Room outfit<select data-room-outfit></select></label>
    <label>Room type<select data-room-kind><option value="city">City hangout</option><option value="jam">Studio jam</option><option value="recording">Studio 808 recording</option></select></label>
    <label>Room seats<select data-room-capacity><option value="4">4 players</option><option value="2">2 players</option></select></label>
    <small>Room profile and scores are temporary. Nothing is written to either career.</small>
    <button type="button" data-action="create">Create room</button>
    <label>Invite code <input data-room-code autocomplete="off" spellcheck="false" maxlength="32"></label>
    <button type="button" data-action="join">Join room</button>
    <button type="button" data-action="leave" hidden>Leave room</button>
    <output role="status">Not connected</output>
    <div data-room-occupants hidden><small>Other players here</small><ul aria-label="Players here"></ul></div>
    <div data-room-tools hidden>
      <small>Room moderation</small><ul aria-label="Room moderation"></ul>
      <div data-jam-cues hidden><small>Jam cues</small>
        <button type="button" data-cue="count-in">Count-in</button>
        <button type="button" data-cue="ready">Ready</button>
        <button type="button" data-cue="encore">Encore</button>
        <small>Jam pads use short synth tones. No microphone or voice chat.</small>
        <button type="button" data-action="sound" aria-pressed="false">Enable jam sound</button>
        <div aria-label="Jam pads">
          <button type="button" data-cue="pad-low">Low pad</button>
          <button type="button" data-cue="pad-mid">Mid pad</button>
          <button type="button" data-cue="pad-high">High pad</button>
        </div>
        <p data-cue-feed aria-live="polite"></p>
      </div>
      <div data-round-tools>
        <button type="button" data-action="round" hidden>Start race round</button>
        <button type="button" data-action="play" hidden>Checkpoint</button>
        <p data-round-readout aria-live="polite"></p>
        <ol aria-label="Room results"></ol>
      </div>
      <p data-room-feedback aria-live="polite"></p>
    </div>
  </div>`;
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
  const kindField = panel.querySelector('[data-room-kind]');
  const capacityField = panel.querySelector('[data-room-capacity]');
  const tools = panel.querySelector('[data-room-tools]');
  const moderation = tools.querySelector('ul');
  const jam = tools.querySelector('[data-jam-cues]');
  const cueFeed = jam.querySelector('[data-cue-feed]');
  const readout = tools.querySelector('[data-round-readout]');
  const feedback = tools.querySelector('[data-room-feedback]');
  const results = tools.querySelector('ol');
  let rosterKey = '';
  let round = null;
  let actionPending = false;
  let padAudio = null;
  const sounded = new Map();
  function muteJamSound() {
    const old = padAudio;
    padAudio = null;
    sounded.clear();
    if (old) void old.close().catch(() => {});
    button('sound').textContent = 'Enable jam sound';
    button('sound').setAttribute('aria-pressed','false');
  }
  function playPad(cue) {
    const hz = cue && PAD_HZ[cue.type];
    if (!hz || cue.ageMs > 650 || sounded.has(cue.id)) return;
    const now = performance.now();
    for (const [id, at] of sounded) if (now-at > 1300) sounded.delete(id);
    sounded.set(cue.id, now);
    if (!padAudio || padAudio.state !== 'running') return;
    const note = padAudio.createOscillator();
    const volume = padAudio.createGain();
    const t = padAudio.currentTime;
    note.type = 'sine';
    note.frequency.value = hz;
    volume.gain.setValueAtTime(0,t);
    volume.gain.linearRampToValueAtTime(.045,t+.018);
    volume.gain.exponentialRampToValueAtTime(.001,t+.20);
    note.connect(volume).connect(padAudio.destination);
    note.start(t);
    note.stop(t+.22);
  }
  function showTools(answer) {
    const { roster = [], cues = [] } = answer ?? {};
    const key = JSON.stringify(roster);
    if (key !== rosterKey) {
      rosterKey = key;
      moderation.replaceChildren(...roster.map(peer => {
        const row = document.createElement('li');
        const label = document.createElement('span');
        label.textContent = peer.profile.alias;
        row.append(label);
        for (const mode of ['mute','block']) {
          const active = mode === 'mute' ? peer.muted : peer.blocked;
          const control = document.createElement('button');
          control.type = 'button';
          control.textContent = active ? 'Un' + mode : mode[0].toUpperCase() + mode.slice(1);
          control.setAttribute('aria-label', control.textContent + ' ' + peer.profile.alias);
          control.setAttribute('aria-pressed', String(active));
          control.onclick = () => command('moderate',{ peer:peer.id, mode, enabled:!active });
          row.append(control);
        }
        return row;
      }));
    }
    tools.hidden = !answer;
    jam.hidden = answer?.kind !== 'jam';
    studioRecording.sync(answer?.kind==='recording'?answer.studio:null);
    tools.querySelector('[data-round-tools]').hidden=answer?.kind==='recording';
    for (const cue of cues) playPad(cue);
    const cueText = cues.map(cue => cue.alias + ': ' + CUE_LABELS[cue.type]).join(' · ');
    if (cueFeed.textContent !== cueText) cueFeed.textContent = cueText;
    const start = button('round');
    start.hidden = !answer?.host;
    start.disabled = actionPending || answer?.count < 2 || Boolean(answer?.round && !answer.round.receipt);
    start.textContent = answer?.kind === 'jam' ? 'Start show round' : 'Start race round';
    round = answer?.round ?? null;
    const play = button('play');
    play.hidden = !round?.joined || Boolean(round?.receipt);
    play.disabled = actionPending || !round?.active || (round?.kind==='race' ? round.progress>=3 : round?.beatStep===null);
    play.textContent = round?.kind === 'show' ? 'Tap beat' : 'Checkpoint';
    const label = !round ? '' : round.receipt ? 'Round settled by the room server.' :
      round.untilStartMs > 0 ? 'Round about to start' : round.kind === 'show' ?
        (round.beatStep === null ? 'Show finishing · score ' + round.score :
          'Beat ' + round.beatStep + ' · ' + (round.nextBeatMs > 120 ? 'wait' : 'tap now') + ' · score ' + round.score) :
        'Checkpoint ' + round.progress + ' / 3';
    if (readout.textContent !== label) readout.textContent = label;
    const verdicts = (round?.receipt ?? []).map(row => row.place + '. ' + row.alias + ' · ' + row.score +
      (row.elapsedMs === null ? ' · incomplete' : ' · ' + (row.elapsedMs/1000).toFixed(2) + ' s')).join('\n');
    if (results.dataset.rows !== verdicts) {
      results.dataset.rows = verdicts;
      results.replaceChildren(...(verdicts ? verdicts.split('\n').map(line => {
        const row = document.createElement('li');
        row.textContent = line;
        return row;
      }) : []));
    }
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
    kindField.disabled = locked;
    capacityField.disabled = locked;
  }
  const out = panel.querySelector('output');
  const button = name => panel.querySelector('[data-action="' + name + '"]');
  let entered = null;
  let timer = null;
  let generation = 0;
  let destroyed = false;
  let lastGood = 0;

  const studioRecording=mountStudioRecordingPanel(tools,{pose:()=>session.coopPose(),transport:async(operation,payload)=>{
    if(!entered||destroyed)throw Error('Recording room disconnected.');
    const g=generation;const answer=await call(operation,{room:entered.room,member:entered.member,...payload});
    if(g!==generation||destroyed)throw Error('Recording room changed.');
    return answer;
  }});

  async function call(operation, payload) {
    const res = await fetch(PATH + operation, {
      method: 'POST', headers: {'Content-Type':'application/json'},
      body: JSON.stringify(payload), cache: 'no-store', signal: AbortSignal.timeout(3500),
    });
    if (!res.headers.get('content-type')?.includes('application/json')) throw Error('This build has no room server.');
    const answer = await res.json();
    if (!res.ok) throw Object.assign(Error(answer.error || 'Room unavailable.'), { status: res.status });
    return answer;
  }

  function leave(notify = true) {
    generation++;
    clearTimeout(timer);
    const old = entered;
    entered = null;
    session.coopGuests([]);
    showPeers([]);
    showTools(null);
    studioRecording.reset();
    muteJamSound();
    feedback.textContent = '';
    actionPending = false;
    if (old) void call('leave', { room:old.room, member:old.member }).catch(() => {});
    for (const name of ['create','join']) button(name).disabled = false;
    button('leave').hidden = true;
    lockProfile(false);
    if (notify) out.textContent = 'Not connected';
  }

  async function command(operation, payload = {}) {
    if (!entered || destroyed || actionPending) return;
    const g = generation;
    actionPending = true;
    feedback.textContent = '';
    try {
      const result = await call(operation,{ room:entered.room, member:entered.member, ...payload });
      if (g === generation && !destroyed) return result;
    } catch (e) {
      if (g === generation && !destroyed) feedback.textContent = e.message;
    } finally {
      if (g === generation) actionPending = false;
    }
  }

  async function pulse(g) {
    if (!entered || g !== generation || destroyed) return;
    try {
      const answer = await call('pulse', { room:entered.room, member:entered.member, pose: session.coopPose() });
      if (g !== generation || destroyed) return;
      lastGood = performance.now();
      session.coopGuests(answer.peers);
      showPeers(answer.peers);
      showTools(answer);
      out.textContent = 'In room · ' + answer.count + ' / ' + answer.capacity;
    } catch (e) {
      if (g !== generation || destroyed) return;
      session.coopGuests([]);
      showPeers([]);
      showTools(null);
      if (e.status === 404 || performance.now() - lastGood > 12000) { leave(false); out.textContent = e.message; return; }
      out.textContent = 'Reconnecting…';
      if (!e.status) {
        try {
          const renewed = await call('resume', { room:entered.room, resume:entered.resume });
          if (g !== generation || destroyed) {
            void call('leave',{ room:renewed.room, member:renewed.member }).catch(() => {});
            return;
          }
          entered = renewed;
        } catch (retry) {
          if (g !== generation || destroyed) return;
          if (retry.status === 404) { leave(false); out.textContent = retry.message; return; }
        }
      }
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
      const result = await call(operation, { room: value, profile, kind:kindField.value, capacity:Number(capacityField.value) });
      if (destroyed || g !== generation) { void call('leave', { room:result.room, member:result.member }).catch(() => {}); return; }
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
  button('round').onclick = () => command('round');
  button('play').onclick = () => {
    if (!round?.active) return;
    if (round.kind === 'show') void command('action',{ round:round.id, input:'beat', step:round.beatStep });
    else void command('action',{ round:round.id, input:'checkpoint', step:round.progress+1 });
  };
  button('sound').onclick = async () => {
    if (padAudio) { muteJamSound(); return; }
    const g = generation;
    try {
      const context = new AudioContext();
      padAudio = context;
      await context.resume();
      if (g !== generation || destroyed || context !== padAudio) return;
      button('sound').textContent = 'Mute jam sound';
      button('sound').setAttribute('aria-pressed','true');
    } catch {
      if (g === generation && !destroyed) {
        muteJamSound();
        feedback.textContent = 'Jam sound is not available in this browser.';
      }
    }
  };
  for (const cue of jam.querySelectorAll('[data-cue]')) cue.onclick = async () => {
    const answer = await command('jam',{ cue:cue.dataset.cue });
    playPad(answer?.cue);
  };

  return () => { destroyed = true; leave(false); studioRecording.destroy(); panel.remove(); };
}

