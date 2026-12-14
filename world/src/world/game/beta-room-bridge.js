export const SCOPE = 'tgg-beta-room-v1';
export const PULSE_MS = 220;
export const LEASE_MS = 2 * 60 * 60 * 1000;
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
  let until = 0, timer, sequence = 0;
  let stopActions = () => {};
  const emit = data => context.parent.postMessage({ ...data, scope: SCOPE, token, sequence: ++sequence }, context.origin);
  function revoke() {
    clearTimeout(timer); until = 0;
    stopActions(); stopActions = () => {};
    emit({ kind: 'state', armed: false });
  }
  function listen(event) {
    const cmd = betaCommand(event, context);
    if (!cmd) return;
    if (cmd.kind === 'revoke') { revoke(); return; }
    if (cmd.kind === 'grant') {
      revoke(); until = Date.now() + LEASE_MS;
      timer = setTimeout(revoke, LEASE_MS);
      emit({ kind: 'state', armed: true });
      return;
    }
    if (!until || Date.now() >= until || document.hidden || document.querySelector('dialog[open]')) return;
    stopActions(); stopActions = () => {};
    if (cmd.key === 'e') session.tapInteract();
    else stopActions = session.betaMove(cmd.key, PULSE_MS);
    emit({ kind: 'input', armed: true, key: cmd.key });
  }
  function heartbeat() {
    const info = session.betaReadout();
    emit({ kind: 'scene', armed: until > Date.now(), ...info });
  }
  window.addEventListener('message', listen);
  const ticks = setInterval(heartbeat, 1000);
  heartbeat();
  return () => { window.removeEventListener('message', listen); clearInterval(ticks); revoke(); };
}
