// Small WebAudio voice bank for the Studio 808 sequencer.
//
// Four synth voices, one per sequencer track. It is deliberately tiny: the
// route must stay usable on a phone and must not download samples. Nothing here
// touches save data or story state.

const VOICES = {
  drums: { type: 'sine', from: 150, to: 48, gain: 0.5, decay: 0.22 },
  bass: { type: 'triangle', from: 82, to: 78, gain: 0.24, decay: 0.34 },
  keys: { type: 'square', from: 220, to: 220, gain: 0.07, decay: 0.4 },
  vocal: { type: 'sine', from: 440, to: 438, gain: 0.1, decay: 0.5 },
};

export function createStudioAudio() {
  let context = null;

  function ensure() {
    const AudioCtor = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!AudioCtor) return null;
    if (!context) {
      try {
        context = new AudioCtor();
      } catch {
        return null;
      }
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
    return context;
  }

  function play(trackId, when = 0) {
    const voice = VOICES[trackId];
    const ctx = ensure();
    if (!voice || !ctx) return false;
    const start = Math.max(ctx.currentTime, when);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = voice.type;
    osc.frequency.setValueAtTime(voice.from, start);
    if (voice.to !== voice.from) {
      osc.frequency.exponentialRampToValueAtTime(voice.to, start + voice.decay);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(voice.gain, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + voice.decay);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + voice.decay + 0.02);
    return true;
  }

  function playChord(when = 0) {
    const ctx = ensure();
    if (!ctx) return false;
    play('keys', when);
    play('keys', when);
    return true;
  }

  function close() {
    if (!context) return;
    const closing = context;
    context = null;
    closing.close().catch(() => {});
  }

  return { ensure, play, playChord, close };
}
