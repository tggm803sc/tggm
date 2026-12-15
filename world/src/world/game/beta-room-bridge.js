import { normalizeLayoutState } from '../../../game-studio/src/beta-layout-versions.js';
import { mountDisposablePhoneRemote } from './phone-game-handoff.mjs';

export const SCOPE = 'tgg-beta-room-v1';
export const PULSE_MS = 220;
export const DRIVE_PULSE_MS = 900;
const driveKeys = new Map([
  ['w', ['w']], ['wa', ['w', 'a']], ['wd', ['w', 'd']], ['s', ['s']],
]);
const lookChoices = new Map([
  ['signs', ['clear', 'haze']], ['trees', ['default', 'tall']],
  ['lamps', ['default', 'white']], ['traffic', ['original', 'free-flow', 'busy']], ['store', ['default', 'brick']], ['reset', ['default']],
]);
const actions = new Set(['w', 'a', 's', 'd', ' ', 'e']);
export const validBetaId = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);

export function betaCommand(event, { parent, origin, token }) {
  if (!validBetaId(token) || event.origin !== origin || event.source !== parent) return null;
  const p = event.data;
  if (!p || p.scope !== SCOPE || p.token !== token) return null;
  if (['grant', 'revoke'].includes(p.kind)) return { kind: p.kind };
  if (p.kind === 'update-checkpoint' && validBetaId(p.key)) return { kind: p.kind, nonce: p.key };
  if (p.kind === 'corridor-layout') {
    const layout = normalizeLayoutState(p.key);
    return layout && { kind: p.kind, layout };
  }
  if (p.kind === 'corridor-look' && lookChoices.get(p.key?.target)?.includes(p.key?.variant)) return { kind: p.kind, target: p.key.target, variant: p.key.variant };
  if (p.kind === 'exit-guide-contrast' && typeof p.key === 'boolean') return { kind: p.kind, key: p.key };
  if (['drive','remote-drive'].includes(p.kind) && driveKeys.has(p.key)) return { kind:p.kind,key:p.key };
  if (p.kind === 'remote-stop') return { kind:'remote-stop' };
  if (p.kind === 'pulse' && actions.has(p.key)) return { kind: 'pulse', key: p.key };
  return null;
}

export function liveVehicleReadout(value) {
  if (!value) return null;
  const { x, z, heading, speed } = value;
  if (![x, z, heading, speed].every(Number.isFinite)) return null;
  return { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10,
    heading: (Math.round(heading * 180 / Math.PI) % 360 + 360) % 360,
    speed: Math.round(speed * 10) / 10 };
}

export function installBetaRoom(session, saveCheckpoint = () => false) {
  const token = new URLSearchParams(location.search).get('beta-room');
  if (window.parent === window || !validBetaId(token)) return () => {};
  const context = { parent: window.parent, origin: location.origin, token };
  let armed = false, sequence = 0;
  let stopActions = () => {};
  const disposePhoneRemote=mountDisposablePhoneRemote({
    canvas:document.querySelector('.w-canvas-host canvas'),session,armed:()=>armed,
  });
  const emit = data => context.parent.postMessage({ ...data, scope: SCOPE, token, sequence: ++sequence }, context.origin);
  function revoke() {
    armed = false;
    disposePhoneRemote.stop?.();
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
    if (cmd.kind === 'update-checkpoint') {
      const parked = !armed && !document.hidden && !document.querySelector('dialog[open]') && session.betaParkedForUpdate?.() === true;
      let saved = false;
      try { if (parked) saved = saveCheckpoint() === true; } catch { /* don't switch without a persisted checkpoint */ }
      emit({ kind: 'update-checkpoint', nonce: cmd.nonce, saved, armed });
      return;
    }
    if (cmd.kind === 'corridor-layout') {
      if (!document.hidden) {
        const layout = session.betaApplyCorridorLayout?.(cmd.layout);
        if (layout) emit({ kind: 'corridor-layout', layout, armed });
      }
      return;
    }
    if (cmd.kind === 'corridor-look') {
      if (!document.hidden && session.betaSetCorridorLook?.(cmd.target, cmd.variant)) {
        emit({ kind: 'corridor-look', target: cmd.target, variant: cmd.variant, armed });
      }
      return;
    }
    if (cmd.kind === 'exit-guide-contrast') {
      if (!document.hidden && session.betaSetExitGuideContrast?.(cmd.key)) {
        emit({ kind: 'exit-guide-contrast', enabled: cmd.key, armed });
      }
      return;
    }
    if (cmd.kind === 'remote-stop') {
      stopActions(); stopActions = () => {}; return;
    }
    if (!armed || document.hidden || document.querySelector('dialog[open]')) return;
    stopActions(); stopActions = () => {};
    if (cmd.kind === 'drive' || cmd.kind === 'remote-drive') {
      if (session.betaReadout().mode !== 'vehicle') return;
      const releases = driveKeys.get(cmd.key).map(key => session.betaMove(key, cmd.kind === 'remote-drive' ? 180 : DRIVE_PULSE_MS));
      stopActions = () => { for (const release of releases) release(); };
    } else if (cmd.key === 'e') session.tapInteract();
    else stopActions = session.betaMove(cmd.key, PULSE_MS);
    emit({ kind: 'input', armed: true, key: cmd.key });
  }
  function heartbeat() {
    const { scene, mode, vehicle } = session.betaReadout();
    const updateParked = !armed && !document.hidden && !document.querySelector('dialog[open]') && session.betaParkedForUpdate?.() === true;
    emit({ kind: 'scene', scene, mode, armed, updateParked,
      vehicle: armed && mode === 'vehicle' ? liveVehicleReadout(vehicle) : null });
  }
  const onVisibility = () => { if (document.hidden) revoke(); };
  window.addEventListener('message', listen);
  window.addEventListener('pagehide', revoke);
  document.addEventListener('visibilitychange', onVisibility);
  const ticks = setInterval(heartbeat, 1000);
  heartbeat();
  return () => { window.removeEventListener('message', listen); window.removeEventListener('pagehide', revoke); document.removeEventListener('visibilitychange', onVisibility); clearInterval(ticks); revoke(); disposePhoneRemote(); };
}
