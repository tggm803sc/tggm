import { SCOPE, LEASE_MS } from '../../src/world/game/beta-room-bridge.js';

export function mountBetaRoom() {
  const host = document.querySelector('[data-beta-room]');
  if (!host) return;
  host.innerHTML = `
  <div class="section-head"><div><p class="eyebrow">TGG GAME STUDIO / PRIVATE BETA</p><h2>Shared Test Room</h2>
  <p>Play or watch the same Digital Mindset game here. This room cannot control your desktop, publish, or read your regular career.</p></div></div>
  <button type="button" class="button primary" data-open-room>Open disposable game</button>
  <div class="beta-game" hidden>
    <iframe title="TGG World beta gameplay"></iframe>
    <div class="beta-controls">
      <p role="status" data-beta-status>Waiting for the game…</p>
      <button type="button" class="button primary" data-beta-grant>Hand over game controls</button>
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
      <p class="note">Handoff lasts up to two hours. Take back controls anytime. You can still use your own keyboard in the game. The test career autosaves every minute. Reopen the room and choose Continue to resume.</p>
    </div>
  </div>`;
  const room = host.querySelector('.beta-game');
  const frame = host.querySelector('iframe');
  const open = host.querySelector('[data-open-room]');
  const grant = host.querySelector('[data-beta-grant]');
  const stop = host.querySelector('[data-beta-stop]');
  const status = host.querySelector('[data-beta-status]');
  const buttons = [...host.querySelectorAll('[data-key]')];
  let token = '', armed = false, ready = false, ttl, rpt;
  const post = (kind, key) => frame.contentWindow?.postMessage({ scope: SCOPE, token, kind, key }, location.origin);
  const update = () => {
    grant.disabled = !ready || armed;
    stop.disabled = !armed;
    for (const b of buttons) b.disabled = !armed;
    if (!armed) { clearInterval(rpt); rpt = null; }
  };
  const disarm = () => { clearTimeout(ttl); armed = false; post('revoke'); update(); };
  open.onclick = () => {
    token = Array.from(crypto.getRandomValues(new Uint8Array(16)), v => v.toString(16).padStart(2, '0')).join('');
    ready = false; armed = false;
    const url = new URL('../world.html', location.href);
    url.searchParams.set('mission-preview', 'digital-mindset');
    url.searchParams.set('beta-room', token);
    frame.src = url.href;
    status.textContent = 'Start or continue your separate test career to enable handoff.';
    room.hidden = false; open.disabled = true; update();
  };
  grant.onclick = () => {
    if (!ready) return;
    post('grant');
    clearTimeout(ttl); ttl = setTimeout(disarm, LEASE_MS);
  };
  stop.onclick = disarm;
  host.querySelector('[data-beta-close]').onclick = () => {
    disarm(); ready = false; token = ''; frame.removeAttribute('src');
    room.hidden = true; open.disabled = false; update();
  };
  window.addEventListener('message', e => {
    const m = e.data;
    if (!token || e.origin !== location.origin || e.source !== frame.contentWindow ||
      m?.scope !== SCOPE || m.token !== token) return;
    ready = true; armed = m.armed === true; update();
    if (m.kind === 'scene') {
      status.textContent = `${armed ? 'Handoff active' : 'Your controls'} · ${m.scene} · ${m.mode}`;
    }
  });
  for (const button of buttons) {
    function stopRepeat() { clearInterval(rpt); rpt = null; }
    button.addEventListener('pointerdown', e => {
      if (!armed || button.dataset.key === 'e') return;
      button.setPointerCapture(e.pointerId);
      stopRepeat(); const send = () => post('pulse', button.dataset.key);
      send(); rpt = setInterval(send, 125);
    });
    for (const event of ['pointerup','pointercancel','lostpointercapture']) button.addEventListener(event, stopRepeat);
    button.addEventListener('click', e => {
      if (armed && (e.detail === 0 || button.dataset.key === 'e')) post('pulse', button.dataset.key);
    });
  }
  window.addEventListener('pagehide', disarm);
  document.addEventListener('visibilitychange', () => { if (document.hidden) disarm(); });
  update();
}
