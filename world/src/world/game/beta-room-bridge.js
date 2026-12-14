export const SCOPE = 'tgg-beta-room-v1';
export const PULSE_MS = 220;
const actions = new Set(['w', 'a', 's', 'd', ' ', 'e']);
export const validBetaId = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);

export function betaCommand(event, { parent, origin, token }) {
  if (!validBetaId(token) || event.origin !== origin || event.source !== parent) return null;
  const p = event.data;
  if (!p || p.scope !== SCOPE || p.token !== token) return null;
  if (['grant', 'revoke'].includes(p.kind)) return { kind: p.kind };
  if (p.kind === 'pulse' && actions.has(p.key)) return { kind: 'pulse', key: p.key };
  return null;
}

export function installBetaRoom(session) {
  const token = new URLSearchParams(location.search).get('beta-room');
  if (window.parent === window || !validBetaId(token)) return () => {};
  const context = { parent: window.parent, origin: location.origin, token };
  let armed = false, sequence = 0;
  let stopActions = () => {};
  const emit = data => context.parent.postMessage({ ...data, scope: SCOPE, token, sequence: ++sequence }, context.origin);
  function revoke() {
    armed = false;
    stopActions(); stopActions = () => {};
    emit({ kind: 'state', armed: false });
  }
  function listen(event) {
    const cmd = betaCommand(event, context);
    if (!cmd) return;
    if (cmd.kind === 'revoke') { revoke(); return; }
    if (cmd.kind === 'grant') {
      revoke(); armed = true;
      emit({ kind: 'state', armed: true });
      return;
    }
    if (!armed || document.hidden || document.querySelector('dialog[open]')) return;
    stopActions(); stopActions = () => {};
    if (cmd.key === 'e') session.tapInteract();
    else stopActions = session.betaMove(cmd.key, PULSE_MS);
    emit({ kind: 'input', armed: true, key: cmd.key });
  }
  function heartbeat() {
    const info = session.betaReadout();
    emit({ kind: 'scene', ...info, armed });
  }
  const onVisibility = () => { if (document.hidden) revoke(); };
  window.addEventListener('message', listen);
  window.addEventListener('pagehide', revoke);
  document.addEventListener('visibilitychange', onVisibility);
  const ticks = setInterval(heartbeat, 1000);
  heartbeat();
  return () => { window.removeEventListener('message', listen); window.removeEventListener('pagehide', revoke); document.removeEventListener('visibilitychange', onVisibility); clearInterval(ticks); revoke(); };
}
