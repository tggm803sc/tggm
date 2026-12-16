import { canUseStudioInput, freshStudioTimestamp } from '../../../game-studio/src/studio-connection-state.js';
import { normalizeLayoutState } from '../../../game-studio/src/beta-layout-versions.js';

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
  if (p.kind === 'grant') {
    if (p.grantId === undefined) return { kind: 'grant' }; // Existing same-origin test clients.
    return validBetaId(p.grantId) ? { kind: 'grant', grantId: p.grantId, instance:p.instance, sentAt: p.sentAt } : null;
  }
  if (p.kind === 'revoke') return {kind:'revoke',...(p.instance===undefined?{}:{instance:p.instance})};
  if (p.kind === 'update-checkpoint' && validBetaId(p.key)) return { kind: p.kind, nonce: p.key };
  if (p.kind === 'corridor-layout') {
    const layout = normalizeLayoutState(p.key);
    return layout && { kind: p.kind, layout };
  }
  if (p.kind === 'corridor-look' && lookChoices.get(p.key?.target)?.includes(p.key?.variant)) return { kind: p.kind, target: p.key.target, variant: p.key.variant };
  if (p.kind === 'exit-guide-contrast' && typeof p.key === 'boolean') return { kind: p.kind, key: p.key };
  if (p.kind === 'drive' && driveKeys.has(p.key)) return { kind: 'drive', key: p.key, ...(p.grantId === undefined ? {} : { grantId: p.grantId, instance:p.instance, sentAt:p.sentAt }) };
  if (p.kind === 'pulse' && actions.has(p.key)) return { kind: 'pulse', key: p.key, ...(p.grantId === undefined ? {} : { grantId: p.grantId, instance:p.instance, sentAt:p.sentAt }) };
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
  const instance=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
  document.documentElement.dataset.tggBetaRoomInstance = instance;
  let armed = false, sequence = 0, activeGrant = null, disposing = false;
  let stopActions = () => {};
  const emit = data => context.parent.postMessage({ ...data, scope: SCOPE, token, instance, sentAt: Date.now(), sequence: ++sequence }, context.origin);
  function revoke() {
    armed = false; activeGrant = null;
    stopActions(); stopActions = () => {};
    emit({ kind: 'state', armed: false });
  }
  function listen(event) {
    const cmd = betaCommand(event, context);
    if (!cmd || disposing) return;
    if (cmd.kind==='revoke'){if(cmd.instance===undefined||cmd.instance===instance)revoke();return;}
    if (cmd.kind === 'grant') {
      if (document.hidden || (cmd.grantId && (cmd.instance!==instance||!freshStudioTimestamp(cmd.sentAt,Date.now())))) return;
      revoke(); armed = true; activeGrant = cmd.grantId ?? null;
      emit({ kind: 'state', armed: true, ...(cmd.grantId ? { grantId: cmd.grantId } : {}) });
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
    if (!armed || document.hidden || document.querySelector('dialog[open]')) return;
    if ((activeGrant || cmd.grantId !== undefined) && (cmd.instance!==instance||!canUseStudioInput({currentGrant:activeGrant,message:cmd,now:Date.now()}))) return;
    stopActions(); stopActions = () => {};
    if (cmd.kind === 'drive') {
      if (session.betaReadout().mode !== 'vehicle') return;
      const releases = driveKeys.get(cmd.key).map(key => session.betaMove(key, DRIVE_PULSE_MS));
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
  return () => {
    if(disposing)return;disposing=true;
    window.removeEventListener('message', listen); window.removeEventListener('pagehide', revoke);
    document.removeEventListener('visibilitychange', onVisibility);clearInterval(ticks);revoke();
    if(document.documentElement.dataset.tggBetaRoomInstance===instance)delete document.documentElement.dataset.tggBetaRoomInstance;
  };
}
