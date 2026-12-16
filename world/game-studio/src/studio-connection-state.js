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

export const FEED_TIMEOUT_MS = 3500;
export const CURRENT_INPUT_MS = 500;
export const isStudioId = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);

export function freshStudioTimestamp(value, now, maxAge = FEED_TIMEOUT_MS) {
  return Number.isSafeInteger(value) && Number.isSafeInteger(now) && value <= now + 250 && now - value < maxAge;
}

// WindowProxy is stable when an iframe navigates. Only the document's own
// marker can establish an instance; feed loss itself never resets ordering.
export function acceptStudioMessage(message, { expectedInstance, lastSequence, now }) {
  return isStudioId(expectedInstance) && message?.instance === expectedInstance &&
    Number.isSafeInteger(message.sequence) && message.sequence > lastSequence &&
    freshStudioTimestamp(message.sentAt, now);
}

export function canUseStudioInput({ currentGrant, message, now }) {
  return isStudioId(currentGrant) && message.grantId === currentGrant &&
    freshStudioTimestamp(message.sentAt, now, CURRENT_INPUT_MS);
}

export function currentStudioDeadline({ expectedRoom, expectedEpoch, room, epoch }) {
  return Boolean(expectedRoom) && expectedRoom === room && expectedEpoch === epoch;
}

export function confirmsPendingGrant(message, {grantId,expiresAt,now}) {
  return Number.isSafeInteger(expiresAt) && Number.isSafeInteger(now) && now < expiresAt && confirmsGameControl(message,grantId);
}
