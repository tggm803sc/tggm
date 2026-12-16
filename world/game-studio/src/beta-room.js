import { installPreviewUpdater } from './beta-preview-update.js';
import { mountLayoutPanel } from './beta-layout-panel.js';
import { createBetaRoomHandoff } from './beta-room-handoff.js';
import { SCOPE } from '../../src/world/game/beta-room-bridge.js';

const randomHex = bytes => Array.from(crypto.getRandomValues(new Uint8Array(bytes)),
  value => value.toString(16).padStart(2, '0')).join('');

export function mountBetaRoom() {
  const host = document.querySelector('[data-beta-room]');
  if (!host) return;
  host.innerHTML = `
  <div class="section-head"><div><p class="eyebrow">TGG GAME STUDIO / PRIVATE BETA</p><h2>Shared Test Room</h2>
  <p>Play or watch the same Digital Mindset game here. This room cannot control your desktop, publish, or read your regular career.</p></div></div>
  <div data-preview-updater hidden>
    <label><input type="checkbox" data-preview-auto> Update automatically when parked</label>
    <p role="status" data-update-message></p>
  </div>
  <button type="button" class="button primary" data-open-room>Open disposable game</button>
  <div class="beta-game" hidden>
    <iframe title="TGG World beta gameplay"></iframe>
    <div class="beta-presentation-rail" aria-label="Game presentation">
      <button type="button" class="button secondary" data-beta-android aria-pressed="false">Android-sized live preview</button>
      <span data-beta-android-note hidden>390 × 844 target viewport. Browser simulation, not a connected Android device.</span>
      <button type="button" class="button secondary" data-beta-tv aria-pressed="false">TV fullscreen</button>
      <button type="button" class="button secondary" data-beta-tv-controls aria-expanded="false" hidden>Show game controls</button>
      <button type="button" class="button primary" data-beta-tv-stop hidden>Take back controls</button>
      <span data-beta-tv-message role="status"></span>
      <div role="status" aria-live="polite" data-qa-session-status></div>
      <span data-qa-package-build></span>
      <span data-qa-last-result></span>
    </div>
    <div class="beta-controls">
      <p role="status" data-beta-status>Waiting for the game…</p>
      <p class="note" data-beta-codex-scope>Codex game-only link: not connected. This handoff enables only the TGG controls in this room.</p>
      <p data-live-vehicle aria-label="Live vehicle readout" hidden></p>
      <button type="button" class="button primary" data-beta-grant>Hand over game controls</button>
      <label><input type="checkbox" data-beta-auto-grant> Auto-approve game control for this room</label>
      <button type="button" class="button secondary" data-beta-stop>Take back controls</button>
      <button type="button" class="button secondary" data-beta-close>End test session</button>
      <div class="beta-pad" aria-label="Game controls">
        <button type="button" class="button secondary" data-key="w">Forward</button>
        <button type="button" class="button secondary" data-key="a">Left</button>
        <button type="button" class="button secondary" data-key="d">Right</button>
        <button type="button" class="button secondary" data-key="s">Reverse</button>
        <button type="button" class="button secondary" data-key=" ">Brake</button>
        <button type="button" class="button secondary" data-key="e">Interact</button>
      </div>
      <fieldset data-tgg-input disabled>
        <legend>TGG Mouse and Keyboard</legend>
        <button type="button" class="button secondary" data-tgg-keyboard aria-describedby="tgg-keyboard-help">Focus TGG Keyboard</button>
        <p class="note" id="tgg-keyboard-help">Only while focused: arrows or W A S D to move, E to interact. Tab or Escape leaves the pad.</p>
        <button type="button" class="button secondary" data-tgg-mouse style="touch-action:none" aria-describedby="tgg-mouse-help">TGG Mouse drag pad</button>
        <p class="note" id="tgg-mouse-help">Hold and drag to move. Release to stop. Game only; no Windows input.</p>
      </fieldset>
      <div class="beta-pad" aria-label="Vehicle controls" hidden>
        <button type="button" class="button secondary" data-drive="wa">Drive left</button>
        <button type="button" class="button secondary" data-drive="w">Drive straight</button>
        <button type="button" class="button secondary" data-drive="wd">Drive right</button>
        <button type="button" class="button secondary" data-drive="s">Back up</button>
      </div>
      <div data-exit-guides hidden>
        <p><strong>Live Editor · I-77</strong></p>
        <button type="button" class="button secondary" data-guide-fog>Compare with haze</button>
        <button type="button" class="button secondary" data-guide-clear>Show clearer signs</button>
        <div class="beta-pad" aria-label="Live visual comparisons">
          <button type="button" class="button secondary" data-look="trees:tall">Taller roadside pines</button>
          <button type="button" class="button secondary" data-look="lamps:white">Cooler streetlamps</button>
          <button type="button" class="button secondary" data-look="store:brick">Brick-colored store</button>
          <button type="button" class="button secondary" data-look="traffic:free-flow">Free-flow traffic</button>
          <button type="button" class="button secondary" data-look="traffic:busy">Busy traffic</button>
          <button type="button" class="button secondary" data-look="traffic:original">Original traffic</button>
          <button type="button" class="button secondary" data-look="reset:default">Reset live edits</button>
        </div>
        <p class="note">Private previews only. Traffic presets change NPC pace and following distance, not the road layout or your saved game.</p>
        <p role="status" data-guide-result></p>
        <div data-layout-panel></div>
      </div>
      <p class="note">No countdown while the test room is visible. Take back controls or end the session anytime. You can still use your own keyboard in the game. The test career autosaves every minute. Reopen the room and choose Continue to resume.</p>
    </div>
  </div>`;
  const room = host.querySelector('.beta-game');
  const frame = host.querySelector('iframe');
  const open = host.querySelector('[data-open-room]');
  const grant = host.querySelector('[data-beta-grant]');
  const stop = host.querySelector('[data-beta-stop]');
  const android = host.querySelector('[data-beta-android]');
  const androidNote = host.querySelector('[data-beta-android-note]');
  android.onclick = () => {
    if (room.hidden || document.fullscreenElement === room) return;
    const enabled = room.classList.toggle('beta-android-preview');
    android.setAttribute('aria-pressed', String(enabled));
    androidNote.hidden = !enabled;
  };
  const tv = host.querySelector('[data-beta-tv]');
  const tvControls = host.querySelector('[data-beta-tv-controls]');
  const tvStop = host.querySelector('[data-beta-tv-stop]');
  const tvMessage = host.querySelector('[data-beta-tv-message]');
  const panel = host.querySelector('.beta-controls');
  panel.id = 'beta-handoff-controls';
  tvControls.setAttribute('aria-controls', panel.id);
  const presenting = () => document.fullscreenElement === room;
  function resetPresentation() {
    const active = presenting();
    room.classList.remove('beta-show-controls');
    tv.setAttribute('aria-pressed', String(active));
    tv.textContent = active ? 'Exit TV fullscreen' : 'TV fullscreen';
    tvControls.hidden = tvStop.hidden = !active;
    android.hidden = active;
    androidNote.hidden = active || !room.classList.contains('beta-android-preview');
    tvControls.setAttribute('aria-expanded', 'false');
    tvControls.textContent = 'Show game controls';
    if (!active) tvMessage.textContent = '';
  }
  document.addEventListener('fullscreenchange', resetPresentation);
  tv.onclick = async () => {
    if (room.hidden) return;
    try {
      if (presenting()) await document.exitFullscreen();
      else if (room.requestFullscreen) await room.requestFullscreen();
      else throw new Error('Fullscreen unavailable');
    } catch {
      tvMessage.textContent = 'TV fullscreen is unavailable in this window. The game is still running.';
    }
  };
  tvControls.onclick = () => {
    const shown = room.classList.toggle('beta-show-controls');
    tvControls.setAttribute('aria-expanded', String(shown));
    tvControls.textContent = shown ? 'Hide game controls' : 'Show game controls';
  };
  tvStop.onclick = () => stop.click();
  const autoGrant = host.querySelector('[data-beta-auto-grant]');
  autoGrant.checked = false;
  const status = host.querySelector('[data-beta-status]');
  const live = host.querySelector('[data-live-vehicle]');
  const sessionStatus = host.querySelector('[data-qa-session-status]');
  const packageBuild = host.querySelector('[data-qa-package-build]');
  const lastResult = host.querySelector('[data-qa-last-result]');
  let feedLost = false, lastOutcome = 'No handoff result yet';
  const setText = (el, value) => { if (el.textContent !== value) el.textContent = value; };
  const loadPackageBuild = async session => {
    let label = 'Studio package build unavailable';
    try {
      const url = new URL('../tgg-preview-build.json', location.href);
      const response = await fetch(url, { cache:'no-store', credentials:'omit', redirect:'error' });
      const metadata = response.ok ? await response.json() : null;
      if (typeof metadata?.commit === 'string' && /^[a-f0-9]{40}$/i.test(metadata.commit))
        label = 'Studio package build: ' + metadata.commit;
    } catch { /* missing metadata cannot prove a build */ }
    if (token === session) setText(packageBuild, label);
  };
  const GAME_FEED_TIMEOUT_MS = 3500;
  let sceneExpiry;
  const guides = host.querySelector('[data-exit-guides]');
  const guideResult = host.querySelector('[data-guide-result]');
  const buttons = [...host.querySelectorAll('[data-key]')];
  const vehiclePad = host.querySelector('[aria-label="Vehicle controls"]');
  const driveButtons = [...host.querySelectorAll('[data-drive]')];
  let token = '', roomId = '', receiverProof = '', handoff = null;
  let armed = false, requested = false, pendingApprove = false, ready = false, vehicle = false, rpt;
  let currentScene = '', currentMode = '', parkedSince = null, lastSceneAt = null, unsaved = false;
  let autoResume = new URLSearchParams(location.search).get('resume-test') === '1';
  const postToGame = (kind, key) => frame.contentWindow?.postMessage({ scope: SCOPE, token, kind, key }, location.origin);
  const feedFresh = () => lastSceneAt != null &&
    Date.now() - lastSceneAt < GAME_FEED_TIMEOUT_MS && !document.hidden && !room.hidden;
  const canDrive = () => feedFresh() && handoff?.status().connected === true;
  const sendCommand = (kind, key) => canDrive() && handoff?.command(kind, key) === true;
  const layout = mountLayoutPanel(host.querySelector('[data-layout-panel]'), sendCommand);
  const updateAck = installPreviewUpdater({
    read: () => ({ open:!room.hidden, armed, unsaved, parkedSince, lastSceneAt }),
    post: postToGame, status:host.querySelector('[data-preview-updater]'), toggle:host.querySelector('[data-preview-auto]'),
  });
  const inputPanel = host.querySelector('[data-tgg-input]');
  const keyboardPad = host.querySelector('[data-tgg-keyboard]');
  const mousePad = host.querySelector('[data-tgg-mouse]');
  const keys = new Map([['ArrowUp','w'],['ArrowLeft','a'],['ArrowDown','s'],['ArrowRight','d'],
    ['w','w'],['a','a'],['s','s'],['d','d'],['e','e']]);
  let inputRepeat = null, held = '', pointer = null;
  function releaseInput() {
    clearInterval(inputRepeat);
    inputRepeat = null;
    held = '';
  }
  function clearTggInput() {
    releaseInput();
    if (pointer && mousePad.hasPointerCapture(pointer.id)) mousePad.releasePointerCapture(pointer.id);
    pointer = null;
  }
  function beginInput(key) {
    if (key === held) return;
    releaseInput();
    if (!key || !canDrive()) return;
    held = key;
    const send = () => { if (canDrive() && held === key) sendCommand('pulse', key); };
    send();
    if (key !== 'e') inputRepeat = setInterval(send, 125);
  }
  keyboardPad.addEventListener('keydown', e => {
    if (e.key === 'Escape') { releaseInput(); keyboardPad.blur(); return; }
    if (document.activeElement !== keyboardPad || !canDrive() || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.isComposing) return;
    const key = keys.get(e.key);
    if (!key) return;
    e.preventDefault();
    if (!e.repeat && !pointer) beginInput(key);
  });
  keyboardPad.addEventListener('keyup', e => {
    if (keys.get(e.key) === held) releaseInput();
  });
  keyboardPad.addEventListener('blur', releaseInput);
  mousePad.addEventListener('pointerdown', e => {
    if (!canDrive() || !e.isPrimary || e.button !== 0 || pointer) return;
    releaseInput();
    mousePad.setPointerCapture(e.pointerId);
    pointer = { id:e.pointerId, x:e.clientX, y:e.clientY };
  });
  mousePad.addEventListener('pointermove', e => {
    if (pointer?.id !== e.pointerId || !canDrive()) return;
    const dx = e.clientX-pointer.x, dy = e.clientY-pointer.y;
    beginInput(Math.max(Math.abs(dx),Math.abs(dy)) < 12 ? '' :
      Math.abs(dx)>Math.abs(dy) ? (dx>0?'d':'a') : (dy>0?'s':'w'));
  });
  for (const event of ['pointerup','pointercancel','lostpointercapture','blur'])
    mousePad.addEventListener(event, e => {
      if (e.type === 'blur' || pointer?.id === e.pointerId) clearTggInput();
    });
  window.addEventListener('blur', clearTggInput);
  const update = () => {
    const active = handoff?.status();
    if (active?.closed) {
      requested = false; armed = false; pendingApprove = false;
      autoGrant.checked = false;
    } else {
      armed = active?.connected === true;
    }
    const connected = feedFresh();
    const guidesActive = connected && armed;
    inputPanel.disabled = !guidesActive;
    guides.toggleAttribute('inert', !guidesActive);
    guides.setAttribute('aria-disabled', String(!guidesActive));
    if (inputPanel.disabled) clearTggInput();
    setText(sessionStatus, room.hidden ? 'No QA session' : feedLost ? 'Connection lost · Remote game controls off' :
      !connected ? 'QA session · Waiting for game feed' : armed ? 'Game control active · Disposable QA' :
      requested ? 'QA session · Waiting for game confirmation' : 'Studio game reachable · View only');
    setText(lastResult, 'Last handoff result: ' + lastOutcome);
    grant.disabled = !connected || requested;
    autoGrant.disabled = !ready;
    stop.disabled = tvStop.disabled = !armed && !requested && !autoGrant.checked;
    if (!armed && !requested && ready) status.textContent = 'Your controls';
    for (const b of buttons) b.disabled = !armed;
    vehiclePad.hidden = !vehicle;
    for (const b of driveButtons) b.disabled = !armed || !vehicle;
    if (!armed) {
      clearInterval(rpt); rpt = null;
      live.hidden = true; live.textContent = '';
    }
  };
  const refreshSceneStatus = () => {
    if (!currentScene || room.hidden || feedLost) return;
    status.textContent = `${armed ? 'Handoff active (Studio controls only)' : 'Your controls'} · ${currentScene} · ${currentMode}`;
  };
  const closeHandoff = () => {
    const active = handoff;
    handoff = null;
    if (active) {
      try { active.close(); } catch { /* Closing must not block the room. */ }
    }
  };
  const ensureHandoff = () => {
    if (!token || !roomId || !receiverProof) return null;
    if (handoff && !handoff.status().closed) return handoff;
    closeHandoff();
    handoff = createBetaRoomHandoff({
      roomId, token, proof: receiverProof,
      sendToGame: (kind, key) => {
        if (!token) return false;
        postToGame(kind, key);
        return true;
      },
      onOffer: () => {
        if (!pendingApprove || !handoff) return;
        pendingApprove = false;
        if (!handoff.approve()) {
          requested = false;
          update();
        }
      },
      onReady: () => {
        lastOutcome = 'Game confirmed the handoff';
        update();
        refreshSceneStatus();
      },
      onRevoked: ({ reason } = {}) => {
        requested = false; armed = false; pendingApprove = false;
        if (reason === 'room-disconnected' || reason === 'expired-or-feed-lost' || reason === 'fresh-room-required') {
          autoGrant.checked = false;
          if (!feedLost) lastOutcome = 'Game feed lost; handoff revoked';
        }
        update();
        refreshSceneStatus();
      },
    });
    if (feedFresh()) handoff.roomFeed();
    return handoff;
  };
  const arm = () => {
    if (!ready || !token || requested || !feedFresh()) return;
    const active = ensureHandoff();
    if (!active) return;
    requested = true;
    pendingApprove = true;
    if (!active.offerGrant()) {
      requested = false;
      pendingApprove = false;
    }
    update();
  };
  const disarm = (clearApproval = false, reason = 'take-back') => {
    if (clearApproval) autoGrant.checked = false;
    requested = false; armed = false; pendingApprove = false;
    handoff?.takeBack(reason);
    update();
    refreshSceneStatus();
  };
  const loseFeed = () => {
    clearTimeout(sceneExpiry);
    feedLost = true; lastOutcome = 'Game feed lost; handoff revoked';
    lastSceneAt = null; parkedSince = null; ready = false;
    autoGrant.checked = false;
    requested = false; armed = false; pendingApprove = false;
    closeHandoff();
    update();
    if (!room.hidden) status.textContent = 'Game feed paused · waiting to reconnect';
  };
  open.onclick = () => {
    clearTimeout(sceneExpiry);
    closeHandoff();
    lastSceneAt = null; parkedSince = null;
    token = randomHex(16);
    roomId = 'room-' + randomHex(8);
    receiverProof = randomHex(16);
    ready = false; armed = false; requested = false; pendingApprove = false;
    vehicle = false; autoGrant.checked = false;
    feedLost = false; lastOutcome = 'No handoff result yet';
    currentScene = ''; currentMode = '';
    setText(packageBuild, 'Checking Studio package build…');
    void loadPackageBuild(token);
    const url = new URL('../world.html', location.href);
    url.searchParams.set('mission-preview', 'digital-mindset');
    url.searchParams.set('beta-room', token);
    if (autoResume) url.searchParams.set('resume-beta-update','1');
    autoResume = false;
    frame.src = url.href;
    status.textContent = 'Start or continue your separate test career to enable handoff.';
    room.hidden = false; open.disabled = true;
    ensureHandoff();
    update();
  };
  host.querySelector('[data-guide-fog]').onclick = () => sendCommand('exit-guide-contrast', false);
  host.querySelector('[data-guide-clear]').onclick = () => sendCommand('exit-guide-contrast', true);
  for (const button of guides.querySelectorAll('[data-look]')) button.onclick = () => {
    const [target, variant] = button.dataset.look.split(':');
    sendCommand('corridor-look', { target, variant });
  };
  grant.onclick = arm;
  autoGrant.onchange = () => {
    if (autoGrant.checked) arm();
    else disarm(true, 'auto-approve-off');
  };
  stop.onclick = () => { lastOutcome = 'You took back game control'; disarm(true, 'take-back'); };
  host.querySelector('[data-beta-close]').onclick = () => {
    if (presenting()) void document.exitFullscreen().catch(() => {});
    clearTimeout(sceneExpiry);
    autoGrant.checked = false;
    requested = false; armed = false; pendingApprove = false;
    closeHandoff();
    ready = false; token = ''; roomId = ''; receiverProof = '';
    currentScene = ''; currentMode = ''; parkedSince = null; lastSceneAt = null; unsaved = false;
    layout.resetRoom(); frame.removeAttribute('src');
    room.hidden = true; open.disabled = false; update();
  };
  window.addEventListener('message', e => {
    const m = e.data;
    if (!token || e.origin !== location.origin || e.source !== frame.contentWindow ||
      m?.scope !== SCOPE || m.token !== token) return;
    if (document.hidden || room.hidden) return;
    if (m.kind === 'scene') {
      clearTimeout(sceneExpiry);
      const now = Date.now();
      const fresh = lastSceneAt != null && now - lastSceneAt < GAME_FEED_TIMEOUT_MS;
      parkedSince = m.updateParked === true && !requested && !m.armed ? (fresh && parkedSince != null ? parkedSince : now) : null;
      lastSceneAt = now;
      feedLost = false;
      ready = true;
      sceneExpiry = setTimeout(loseFeed, GAME_FEED_TIMEOUT_MS);
    }
    if (m.kind === 'scene' || m.kind === 'state') handoff?.receiveGameMessage(m);
    if (m.kind === 'update-checkpoint') { updateAck(m); return; }
    if (m.kind === 'corridor-layout') { unsaved = true; layout.acknowledge(m.layout); }
    if (m.kind === 'corridor-look' || m.kind === 'exit-guide-contrast') unsaved = true;
    if (m.kind === 'corridor-look') guideResult.textContent = ({
      trees: 'Roadside pines changed live.', lamps: 'Streetlamps changed live.',
      traffic: ({'free-flow':'Free-flow traffic applied.',busy:'Busy traffic applied.',original:'Original traffic restored.'})[m.variant], store: 'Store facade changed live.', reset: 'Original graphics restored.',
    })[m.target] || '';
    if (m.kind === 'exit-guide-contrast') guideResult.textContent = m.enabled ? 'Clearer signs applied live.' : 'Haze comparison applied live.';
    if (m.kind === 'scene') {
      vehicle = m.mode === 'vehicle';
      currentMode = m.mode;
      if (currentScene !== m.scene) { currentScene = m.scene; if (m.scene !== 'scene-corridor') layout.resetRoom(); }
      guides.hidden = m.scene !== 'scene-corridor';
      if (guides.hidden) guideResult.textContent = '';
    }
    update();
    if (m.kind === 'scene') {
      if (autoGrant.checked) arm();
      const v = m.vehicle;
      if (armed && vehicle && v && [v.x, v.z, v.heading, v.speed].every(Number.isFinite)) {
        live.hidden = false;
        live.textContent = `Live truck · x ${v.x} · z ${v.z} · heading ${v.heading}° · speed ${v.speed} m/s`;
        // A stale game feed revokes control, not just the truck label.
      } else {
        live.hidden = true;
        live.textContent = '';
      }
      refreshSceneStatus();
    }
  });
  for (const button of buttons) {
    function stopRepeat() { clearInterval(rpt); rpt = null; }
    button.addEventListener('pointerdown', e => {
      if (!canDrive() || button.dataset.key === 'e') return;
      button.setPointerCapture(e.pointerId);
      stopRepeat(); const send = () => { if (canDrive()) sendCommand('pulse', button.dataset.key); };
      send(); rpt = setInterval(send, 125);
    });
    for (const event of ['pointerup','pointercancel','lostpointercapture']) button.addEventListener(event, stopRepeat);
    button.addEventListener('click', e => {
      if (canDrive() && (e.detail === 0 || button.dataset.key === 'e')) sendCommand('pulse', button.dataset.key);
    });
  }
  for (const button of driveButtons) button.onclick = () => {
    if (canDrive() && vehicle) sendCommand('drive', button.dataset.drive);
  };
  window.addEventListener('pagehide', () => {
    clearTimeout(sceneExpiry);
    autoGrant.checked = false;
    requested = false; armed = false; pendingApprove = false;
    closeHandoff();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) loseFeed(); });
  update();
  if (autoResume) {
    const cleaned = new URL(location.href);
    cleaned.searchParams.delete('resume-test');
    history.replaceState(history.state, '', cleaned);
    open.click();
  }
}
