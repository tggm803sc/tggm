/** Local oscillator-only grooves. No microphone, media downloads, or voice service. */
export function makeAct2RadioAudio() {
  let audio = null;
  let bus = null;
  let interval = null;
  let clock = 0;
  let beat = 0;
  let groove = null;
  let generation = 0;
  let onFailure = null;

  function tone(when, { type = 'sine', frequency, end = frequency, seconds, gain }) {
    const voice = audio.createOscillator();
    const envelope = audio.createGain();
    voice.type = type;
    voice.frequency.setValueAtTime(frequency, when);
    if (end !== frequency) voice.frequency.exponentialRampToValueAtTime(end, when + seconds * 0.82);
    envelope.gain.setValueAtTime(gain, when);
    envelope.gain.exponentialRampToValueAtTime(0.0001, when + seconds);
    voice.connect(envelope); envelope.connect(bus);
    voice.onended = () => { voice.disconnect(); envelope.disconnect(); };
    voice.start(when);
    voice.stop(when + seconds + 0.01);
  }

  function tick() {
    if (!audio || !groove || audio.state !== 'running') return;
    if (clock < audio.currentTime - 0.08) clock = audio.currentTime + 0.03;
    const step = 30 / groove.bpm;
    while (clock < audio.currentTime + 0.12) {
      const off = beat % 8;
      const notes = groove.notes;
      const midi = notes[Math.floor(beat / 4) % notes.length];
      if (off === 0 || off === 3 || off === 6) tone(clock, { frequency: 170, end: 42, seconds: 0.18, gain: 0.44 });
      if (off === 2 || off === 6) {
        tone(clock, { type:'triangle', frequency: 211, end: 100, seconds: 0.09, gain: 0.16 });
        tone(clock, { type:'square', frequency: 2770, end: 1830, seconds: 0.04, gain: 0.045 });
      }
      tone(clock, { type: 'square', frequency: 4250 + (off % 3) * 950, end: 3600,
        seconds: 0.024, gain: off % 2 ? 0.031 : 0.019 });
      if (off === 0 || off === 4 || (groove.city === 'charlotte' && off === 7)) {
        tone(clock, { type: groove.city === 'charlotte' ? 'triangle' : 'sine',
          frequency: 440 * 2 ** ((midi - 69) / 12), seconds: step * 1.55, gain: 0.27 });
      }
      beat += 1;
      clock += step;
    }
  }

  function stop() {
    generation += 1;
    if (interval !== null) clearInterval(interval);
    interval = null;
    groove = null;
    if (bus) {
      bus.disconnect();
      bus = null;
    }
    if (audio) void audio.close().catch(() => {});
    audio = null;
  }

  function start(program, options = {}) {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (typeof Audio !== 'function') return false;
    onFailure = options.onFailure ?? null;
    try {
      if (!audio) audio = new Audio();
      if (bus) bus.disconnect();
      bus = audio.createGain();
      bus.gain.value = 0.22;
      bus.connect(audio.destination);
      groove = program;
      beat = 0;
      clock = audio.currentTime + Math.max(0.03, (options.delayMs ?? 0) / 1000);
      if (interval === null) interval = setInterval(tick, 35);
      const current = ++generation;
      void audio.resume().then(() => { if (current === generation) tick(); }).catch(() => {
        if (current === generation) { stop(); onFailure?.(); }
      });
      return true;
    } catch {
      stop();
      return false;
    }
  }
  return { start, stop };
}
