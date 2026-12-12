/**
 * TGG Human Reality — conversation system.
 *
 * Face-to-face NPC interaction: gaze targeting, gesture state, dialogue lines
 * with speaker tags, and a proximity-based interaction prompt. Two figures
 * turn toward each other, their faces animate (lip sync from audio level,
 * expression from dialogue tone), and the HUD shows who is speaking.
 *
 * Pure data + callbacks: the renderer draws the figures, this module owns the
 * conversation state.
 */
import * as THREE from 'three';
export const CONVERSATION_STATES = Object.freeze({
  idle: 'idle',
  approaching: 'approaching',
  talking: 'talking',
  listening: 'listening',
  walkingAway: 'walking-away',
});

/** Dialogue line: who says it, what they say, the tone for facial expression. */
export function dialogueLine({ speaker, text, tone = 'neutral', duration = 3 } = {}) {
  return Object.freeze({
    speaker: String(speaker || ''),
    text: String(text || ''),
    tone: String(tone),
    duration: Number(duration) || 3,
  });
}

/**
 * One conversation between two participants. Tracks state, the current line,
 * who is speaking, and elapsed time within the line.
 */
export function createConversation({ participantA, participantB, onLineChange } = {}) {
  let state = CONVERSATION_STATES.idle;
  let lines = [];
  let lineIndex = 0;
  let lineElapsed = 0;
  let currentLine = null;
  let speaker = null;
  let tone = 'neutral';
  let proximity = 0; // 0..1, how close the participants are
  let gazeTarget = null; // which participant is being looked at

  function start(lineList) {
    lines = lineList || [];
    lineIndex = 0;
    lineElapsed = 0;
    state = CONVERSATION_STATES.talking;
    advance();
  }

  function advance() {
    if (lineIndex >= lines.length) {
      state = CONVERSATION_STATES.idle;
      currentLine = null;
      speaker = null;
      tone = 'neutral';
      if (onLineChange) onLineChange(null);
      return false;
    }
    currentLine = lines[lineIndex];
    speaker = currentLine.speaker;
    tone = currentLine.tone;
    lineElapsed = 0;
    state = CONVERSATION_STATES.talking;
    if (onLineChange) onLineChange(currentLine);
    return true;
  }

  /** Advance one frame. Returns true when a line changed. */
  function update(delta) {
    if (state !== CONVERSATION_STATES.talking || !currentLine) return false;
    lineElapsed += delta;
    if (lineElapsed >= currentLine.duration) {
      lineIndex += 1;
      return advance();
    }
    return false;
  }

  function end() {
    state = CONVERSATION_STATES.idle;
    lines = [];
    lineIndex = 0;
    currentLine = null;
    speaker = null;
    tone = 'neutral';
    proximity = 0;
    gazeTarget = null;
    if (onLineChange) onLineChange(null);
  }

  return {
    participantA,
    participantB,
    get state() { return state; },
    get currentLine() { return currentLine; },
    get speaker() { return speaker; },
    get tone() { return tone; },
    get lineElapsed() { return lineElapsed; },
    get lineDuration() { return currentLine ? currentLine.duration : 0; },
    get progress() { return currentLine ? lineElapsed / currentLine.duration : 0; },
    get proximity() { return proximity; },
    set proximity(v) { proximity = Math.max(0, Math.min(1, v)); },
    get gazeTarget() { return gazeTarget; },
    set gazeTarget(v) { gazeTarget = v; },
    start,
    advance,
    update,
    end,
    isTalking: () => state === CONVERSATION_STATES.talking,
  };
}

/**
 * Gaze target helper: makes one figure look at another's head position.
 * Returns a quaternion looking from `from` toward `to`, with an optional head
 * pitch clamp so the figure doesn't look straight up/down.
 */
export function gazeAt(from, to, { pitchClamp = Math.PI / 6 } = {}) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const yaw = Math.atan2(dx, dz);
  const dist = Math.hypot(dx, dz);
  const pitch = Math.max(-pitchClamp, Math.min(pitchClamp, Math.atan2(dy, Math.max(dist, 0.01))));
  const q = new THREE.Quaternion();
  q.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
  return q;
}
