// Local Game Studio connection labels. Never infer control from network reachability.
export function confirmsGameControl(message, grantId) {
  return typeof grantId === 'string' && /^[a-f0-9]{32}$/.test(grantId) &&
    message?.kind === 'state' && message.armed === true && message.grantId === grantId;
}

export function connectionState({ open, fresh, lost, requested, confirmed, viewing }) {
  if (!open) return { id: 'idle', label: 'No test session' };
  if (!fresh) return lost
    ? { id: 'lost', label: 'Connection lost · game controls off' }
    : { id: 'waiting', label: 'Waiting for the game · controls off' };
  if (requested && confirmed) return { id: 'control', label: 'Game control active · test game only' };
  if (viewing) return { id: 'view', label: 'View-only · game controls off' };
  if (requested) return { id: 'request', label: 'Handoff requested · waiting for confirmation' };
  return { id: 'ready', label: 'Studio reachable · your controls' };
}
