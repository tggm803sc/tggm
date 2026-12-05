/**
 * Jump buffering and coyote time (W5-39, W5-40).
 *
 * The exported controller samples input once per frame, so a press just before
 * landing (or just after stepping off a ledge) is otherwise lost. A jump is
 * buffered for 120 ms and ground grace lasts 100 ms; both are embedded in the
 * game so the exported file needed no studio modules.
 */

export const JUMP_BUFFER_MS = 120;
export const COYOTE_MS = 100;

export const MOVEMENT_SOURCE = `
function jumpBufferActive(queuedAt, now, buffer = ${JUMP_BUFFER_MS}) {
  return Number.isFinite(queuedAt) && now - queuedAt <= buffer;
}
function coyoteActive(leftGroundAt, now, grace = ${COYOTE_MS}) {
  return Number.isFinite(leftGroundAt) && now - leftGroundAt <= grace;
}
function shouldJump(grounded, queuedAt, leftGroundAt, now) {
  return (grounded || coyoteActive(leftGroundAt, now)) && jumpBufferActive(queuedAt, now);
}
`;
