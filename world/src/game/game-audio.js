/** Short synthesized game cues; no audio assets and no work while sound is off. */
export const GAME_CUES = Object.freeze({
  jump: Object.freeze({ frequency: 260, endFrequency: 420, duration: 0.09, gain: 0.035, type: 'square' }),
  pickup: Object.freeze({ frequency: 620, endFrequency: 940, duration: 0.12, gain: 0.045, type: 'triangle' }),
  win: Object.freeze({ frequency: 520, endFrequency: 1040, duration: 0.42, gain: 0.05, type: 'sine' }),
});

export function cuePlan(name) {
  return GAME_CUES[name] || null;
}

export function createGameAudio({
  AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext,
  enabled = () => true,
} = {}) {
  let context = null;

  function cue(name) {
    const plan = cuePlan(name);
    if (!plan || !enabled() || !AudioContextClass) return false;
    try {
      context ||= new AudioContextClass();
      if (context.state === 'suspended') context.resume?.()?.catch?.(() => {});
      const start = context.currentTime || 0;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = plan.type;
      oscillator.frequency.setValueAtTime(plan.frequency, start);
      oscillator.frequency.linearRampToValueAtTime(plan.endFrequency, start + plan.duration);
      gain.gain.setValueAtTime(plan.gain, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + plan.duration);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + plan.duration);
      return true;
    } catch {
      return false;
    }
  }

  function close() {
    try {
      context?.close?.();
    } catch {
      // A closed or interrupted context is already silent.
    }
    context = null;
  }

  return { cue, close, get active() { return Boolean(context); } };
}
