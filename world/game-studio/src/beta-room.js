import { isPrivateViewerConnection, mountPrivateTeamViewerHost, mountPrivateTeamViewerWatch } from './private-team-viewer.js';
import { mountTeamViewer } from './team-viewer.js';
import { installPreviewUpdater } from './beta-preview-update.js';
import { mountLayoutPanel } from './beta-layout-panel.js';
import { SCOPE } from '../../src/world/game/beta-room-bridge.js';

export function mountBetaRoom() {
  const host = document.querySelector('[data-beta-room]');
  if (!host) return;
  // Only a separately approved private ingress may opt this view in. No URL switch.
  const privateViewerEnabled = isPrivateViewerConnection(window.location, host.getAttribute('data-private-team-viewer'));
  if (mountPrivateTeamViewerWatch(host, privateViewerEnabled)) return;
  host.innerHTML = `
  <div class="section-head"><div><p class="eyebrow">TGG GAME STUDIO / PRIVATE BETA</p><h2>Shared Test Room</h2>
  <p>Play or watch the same Digital Mindset game here. This room cannot control your desktop, publish, or read your regular career.</p></div></div>
  <section aria-label="Viewing and build status" class="note">
    <p data-qa-local-view>Local viewer: this device only. Open the disposable game to use Live Share.</p>
    <p data-qa-private-view>${privateViewerEnabled ? 'Private watch: enabled on this approved connection. Sign-in is checked when you start.'
      : 'Private watch: not configured on this connection. Use Live Share here, or open Studio on an approved private connection.'}</p>
    <p>Preview build: <code data-qa-preview-build>Not reported</code></p>
  </section>
  <div data-preview-updater hidden>
    <label><input type="checkbox" data-preview-auto> Update automatically when parked</label>
    <p role="status" data-update-message></p>
  </div>
  <button type="button" class="button primary" data-open-room>Open disposable game</button>
  <div class="beta-game" hidden>
    <iframe title="TGG World beta gameplay"></iframe>
    <div class="beta-presentation-rail" aria-label="TV presentation">
      <button type="button" class="button secondary" data-beta-tv aria-pressed="false">TV fullscreen</button>
      <button type="button" class="button secondary" data-beta-tv-controls aria-expanded="false" hidden>Show game controls</button>
      <button type="button" class="button primary" data-beta-tv-stop hidden>Take back controls</button>
      <span data-beta-tv-message role="status"></span>
    </div>
    <div class="beta-controls">
      <p role="status" data-beta-status>Waiting for the game…</p>
      <p data-live-vehicle aria-label="Live vehicle readout" hidden></p>
      <button type="button" class="button primary" data-beta-grant>Hand over game controls</button>
      <label><input type="checkbox" data-beta-auto-grant> Auto-approve game control for this room</label>
      <button type="button" class="button secondary" data-beta-stop>Take back controls</button>
      <button type="button" class="button secondary" data-beta-close>End test session</button>
      <section data-team-viewer aria-labelledby="beta-team-viewer-title">
        <h3 id="beta-team-viewer-title">TGG Team Viewer</h3>
        <p class="note">Live Share shows only this disposable game’s picture on this computer. It does not share sound, your desktop, or controls.</p>
        <button type="button" class="button secondary" data-team-viewer-start disabled>Start Live Share</button>
        <button type="button" class="button secondary" data-team-viewer-stop disabled>Stop Live Share</button>
        <p role="status" data-team-viewer-status>Not sharing.</p>
        <div data-team-viewer-picture></div>
        <div data-private-view-host hidden>
          <p class="note">Private Link shares only this disposable game’s picture with one separate authenticated session.</p>
          <button type="button" class="button secondary" data-private-view-start disabled>Start Private Share</button>
          <button type="button" class="button secondary" data-private-view-stop disabled>Stop Private Share</button>
          <label data-private-view-invite-label for="private-view-invite" hidden>One-use private watch link</label>
          <input id="private-view-invite" data-private-view-invite readonly hidden>
          <p role="status" data-private-view-status>Not sharing privately.</p>
        </div>
      </section>
      <div class="beta-pad" aria-label="Game controls">
        <button type="button" class="button secondary" data-key="w">Forward</button>
        <button type="button" class="button secondary" data-key="a">Left</button>
        <button type="button" class="button secondary" data-key="d">Right</button>
        <button type="button" class="button secondary" data-key="s">Reverse</button>
        <button type="button" class="button secondary" data-key=" ">Brake</button>
        <button type="button" class="button secondary" data-key="e">Interact</button>
      </div>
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
  const GAME_FEED_TIMEOUT_MS = 3500;
  let sceneExpiry;
  const guides = host.querySelector('[data-exit-guides]');
  const guideResult = host.querySelector('[data-guide-result]');
  const buttons = [...host.querySelectorAll('[data-key]')];
  const vehiclePad = host.querySelector('[aria-label="Vehicle controls"]');
  const driveButtons = [...host.querySelectorAll('[data-drive]')];
  let token = '', armed = false, requested = false, ready = false, vehicle = false, rpt;
  const post = (kind, key) => frame.contentWindow?.postMessage({ scope: SCOPE, token, kind, key }, location.origin);
  const layout = mountLayoutPanel(host.querySelector('[data-layout-panel]'), post);
  let currentScene = '', parkedSince = null, lastSceneAt = null, unsaved = false;
  let autoResume = new URLSearchParams(location.search).get('resume-test') === '1';
  const build = host.querySelector('[data-qa-preview-build]');
  const updateAck = installPreviewUpdater({
    read: () => ({ open:!room.hidden, armed, unsaved, parkedSince, lastSceneAt }),
    onCurrentBuild: commit => { build.textContent = commit; },
    post, status:host.querySelector('[data-preview-updater]'), toggle:host.querySelector('[data-preview-auto]'),
  });
  const feedFresh = () => lastSceneAt != null &&
    Date.now() - lastSceneAt < GAME_FEED_TIMEOUT_MS && !document.hidden && !room.hidden;
  const gameCanvas = () => {
    if (!feedFresh() || presenting()) return null;
    return frame.contentDocument?.querySelector('.w-canvas-host canvas');
  };
  const localViewer = mountTeamViewer(host.querySelector('[data-team-viewer]'), gameCanvas);
  const privateViewer = privateViewerEnabled
    ? mountPrivateTeamViewerHost(host.querySelector('[data-private-view-host]'), gameCanvas)
    : null;
  const teamViewer = {
    setReady(value) { localViewer.setReady(value); privateViewer?.setReady(value); },
  };
  frame.addEventListener('load', () => teamViewer.setReady(false));
  document.addEventListener('fullscreenchange', () => teamViewer.setReady(feedFresh() && !presenting()));
  const canDrive = () => armed && feedFresh();
  const update = () => {
    teamViewer.setReady(feedFresh() && !presenting());
    grant.disabled = !ready || requested;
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
  const arm = () => {
    if (!ready || !token || requested || !feedFresh()) return;
    requested = true;
    post('grant');
    update();
  };
  const disarm = (clearApproval = false) => {
    if (clearApproval) autoGrant.checked = false;
    requested = false; armed = false;
    if (token) post('revoke');
    update();
  };
  const loseFeed = () => {
    clearTimeout(sceneExpiry);
    lastSceneAt = null; parkedSince = null; ready = false;
    disarm();
    if (!room.hidden) status.textContent = 'Game feed paused · waiting to reconnect';
  };
  open.onclick = () => {
    clearTimeout(sceneExpiry);
    lastSceneAt = null; parkedSince = null;
    token = Array.from(crypto.getRandomValues(new Uint8Array(16)), v => v.toString(16).padStart(2, '0')).join('');
    ready = false; armed = false; requested = false; vehicle = false; autoGrant.checked = false;
    const url = new URL('../world.html', location.href);
    url.searchParams.set('mission-preview', 'digital-mindset');
    url.searchParams.set('beta-room', token);
    if (autoResume) url.searchParams.set('resume-beta-update','1');
    autoResume = false;
    frame.src = url.href;
    status.textContent = 'Start or continue your separate test career to enable handoff.';
    room.hidden = false; open.disabled = true; update();
  };
  host.querySelector('[data-guide-fog]').onclick = () => post('exit-guide-contrast', false);
  host.querySelector('[data-guide-clear]').onclick = () => post('exit-guide-contrast', true);
  for (const button of guides.querySelectorAll('[data-look]')) button.onclick = () => {
    const [target, variant] = button.dataset.look.split(':');
    post('corridor-look', { target, variant });
  };
  grant.onclick = arm;
  autoGrant.onchange = () => {
    if (autoGrant.checked) arm();
    else disarm(true);
  };
  stop.onclick = () => disarm(true);
  host.querySelector('[data-beta-close]').onclick = () => {
    if (presenting()) void document.exitFullscreen().catch(() => {});
    clearTimeout(sceneExpiry);
    disarm(true); ready = false; token = ''; currentScene = ''; parkedSince = null; lastSceneAt = null; unsaved = false; layout.resetRoom(); frame.removeAttribute('src');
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
      ready = true;
      sceneExpiry = setTimeout(loseFeed, GAME_FEED_TIMEOUT_MS);
    }
    armed = requested && feedFresh() && m.armed === true;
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
      status.textContent = `${armed ? 'Handoff active' : 'Your controls'} · ${m.scene} · ${m.mode}`;
    }
  });
  for (const button of buttons) {
    function stopRepeat() { clearInterval(rpt); rpt = null; }
    button.addEventListener('pointerdown', e => {
      if (!canDrive() || button.dataset.key === 'e') return;
      button.setPointerCapture(e.pointerId);
      stopRepeat(); const send = () => { if (canDrive()) post('pulse', button.dataset.key); };
      send(); rpt = setInterval(send, 125);
    });
    for (const event of ['pointerup','pointercancel','lostpointercapture']) button.addEventListener(event, stopRepeat);
    button.addEventListener('click', e => {
      if (canDrive() && (e.detail === 0 || button.dataset.key === 'e')) post('pulse', button.dataset.key);
    });
  }
  for (const button of driveButtons) button.onclick = () => {
    if (canDrive() && vehicle) post('drive', button.dataset.drive);
  };
  window.addEventListener('pagehide', () => { clearTimeout(sceneExpiry); teamViewer.setReady(false); disarm(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) loseFeed(); });
  update();
  if (autoResume) {
    const cleaned = new URL(location.href);
    cleaned.searchParams.delete('resume-test');
    history.replaceState(history.state, '', cleaned);
    open.click();
  }
}
