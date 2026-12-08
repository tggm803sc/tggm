/**
 * TGG World 2027 — adaptive menu score and interface cues.
 *
 * Original, synthesized, and no files: a slow four-chord pad with a filtered
 * shimmer that opens up while the player moves through the menu, plus short
 * selection cues. The AudioContext is only built after a real gesture, so the
 * browser autoplay policy is respected and a silent tab never pretends to play.
 *
 * `setEnabled(false)` (the Sound setting) ramps the score down immediately.
 * Gameplay keeps its own procedural audio; this bed stops when the world starts.
 */

const CHORDS = Object.freeze([
  { root: 110, notes: [220, 261.63, 329.63, 392], label: 'Am9' },
  { root: 87.31, notes: [174.61, 220, 261.63, 329.63], label: 'Fmaj7' },
  { root: 130.81, notes: [261.63, 329.63, 392, 493.88], label: 'Cmaj7' },
  { root: 98, notes: [196, 246.94, 293.66, 392], label: 'G6' },
]);

function createMenuScore() {
  let ctx = null;
  let master = null;
  let padFilter = null;
  let padGain = null;
  let chordTimer = null;
  let pulseTimer = null;
  let chordIndex = 0;
  let wanted = false;
  let enabled = true;
  let gestureBound = false;
  let lastBlip = 0;
  let intensity = 0.62;
  let unlocked = false;
  let nodes = [];
  let visibilityBound = false;

  function ensure() {
    if (!enabled) return null;
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    const AudioCtor = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
    if (!AudioCtor) return null;
    try {
      ctx = new AudioCtor();
      master = ctx.createGain();
      master.gain.value = 0.0001;
      padFilter = ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.value = 900;
      padFilter.Q.value = 0.6;
      padGain = ctx.createGain();
      padGain.gain.value = 0.001;
      padGain.connect(padFilter).connect(master).connect(ctx.destination);
      if (!visibilityBound && typeof document !== 'undefined') {
        visibilityBound = true;
        document.addEventListener('visibilitychange', () => {
          if (!ctx) return;
          if (document.hidden) ctx.suspend?.().catch(() => {});
          else if (wanted && enabled) ctx.resume?.().catch(() => {});
        });
      }
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function blip(frequency = 760, duration = 0.055, volume = 0.05) {
    if (!enabled) return;
    const now = Date.now();
    if (now - lastBlip < 70) return;
    // Before a real gesture the page is not allowed to make sound. Do not build
    // a suspended context just because the menu focused its first row.
    if (!ctx && !unlocked) return;
    lastBlip = now;
    const context = ensure();
    if (!context) return;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = 'triangle';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(volume, context.currentTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + duration);
    osc.connect(gain).connect(master);
    osc.start();
    osc.stop(context.currentTime + duration + 0.02);
  }

  function playChord(index = 0) {
    const context = ensure();
    if (!context || !enabled) return;
    const chord = CHORDS[index % CHORDS.length];
    const when = context.currentTime + 0.02;
    const hold = 7.6;
    const voiceGain = context.createGain();
    voiceGain.gain.setValueAtTime(0.0001, when);
    voiceGain.gain.linearRampToValueAtTime(0.05 * intensity, when + 1.4);
    voiceGain.gain.linearRampToValueAtTime(0.0001, when + hold);
    voiceGain.connect(padGain);
    const voices = chord.notes.map((frequency, i) => {
      const osc = context.createOscillator();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = frequency;
      osc.detune.value = (i - 1.5) * 3;
      osc.connect(voiceGain);
      osc.start(when);
      osc.stop(when + hold + 0.1);
      return osc;
    });
    const sub = context.createOscillator();
    const subGain = context.createGain();
    sub.type = 'sine';
    sub.frequency.value = chord.root / 2;
    subGain.gain.setValueAtTime(0.0001, when);
    subGain.gain.linearRampToValueAtTime(0.045 * intensity, when + 1.8);
    subGain.gain.linearRampToValueAtTime(0.0001, when + hold);
    sub.connect(subGain).connect(padGain);
    sub.start(when);
    sub.stop(when + hold + 0.1);
    nodes.push(...voices, sub);
    // Keep the graph tidy on long menu sessions.
    if (nodes.length > 24) nodes = nodes.slice(-24);
    if (padFilter) {
      padFilter.frequency.cancelScheduledValues(when);
      padFilter.frequency.setTargetAtTime(780 + intensity * 900, when, 0.8);
    }
  }

  function bindGesture() {
    if (gestureBound || typeof window === 'undefined') return;
    gestureBound = true;
    const unlock = () => {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      unlocked = true;
      if (!wanted || !enabled) return;
      const context = ensure();
      context?.resume?.().catch(() => {});
      beginPads();
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
  }

  function beginPads() {
    if (!ctx || !enabled || !wanted) return;
    if (!chordTimer) {
      playChord(chordIndex);
      chordIndex += 1;
      chordTimer = setInterval(() => {
        if (!wanted || !enabled) return;
        playChord(chordIndex);
        chordIndex += 1;
      }, 7600);
    }
    if (!pulseTimer) {
      pulseTimer = setInterval(() => {
        if (!wanted || !enabled) return;
        // A soft heartbeat under the pad, at the edge of hearing.
        blip(146.83, 0.5, 0.018);
      }, 3800);
    }
    if (master && ctx) master.gain.setTargetAtTime(0.5, ctx.currentTime, 1.6);
    if (padGain && ctx) padGain.gain.setTargetAtTime(0.8, ctx.currentTime, 1.2);
  }

  function stopPads({ keepContext = true } = {}) {
    if (chordTimer) clearInterval(chordTimer);
    if (pulseTimer) clearInterval(pulseTimer);
    chordTimer = null;
    pulseTimer = null;
    if (ctx && master) master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.35);
    for (const node of nodes) {
      try {
        node.stop();
      } catch {
        // already stopped
      }
    }
    nodes = [];
    if (!keepContext && ctx) {
      try {
        ctx.close();
      } catch {
        // ignore
      }
      ctx = null;
      master = null;
      padFilter = null;
      padGain = null;
    }
  }

  return {
    /** Begin the bed on the menu. Silent until the first gesture. */
    start() {
      wanted = true;
      if (!enabled) return;
      bindGesture();
      if (ctx) beginPads();
    },
    /** Leave the menu for the world. */
    stop() {
      wanted = false;
      stopPads();
    },
    setEnabled(value) {
      enabled = !!value;
      if (!enabled) {
        stopPads();
        if (master && ctx) master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2);
        return false;
      }
      if (wanted) {
        const context = ensure();
        context?.resume?.().catch(() => {});
        beginPads();
      }
      return true;
    },
    /** Menu movement briefly opens the pad instead of adding a second loop. */
    focus() {
      intensity = Math.min(1, intensity + 0.08);
      if (padFilter && ctx) padFilter.frequency.setTargetAtTime(900 + intensity * 700, ctx.currentTime, 0.5);
      blip(880, 0.045, 0.035);
    },
    /** Selection cue, also used by the pause and settings menus. */
    select() {
      blip(660, 0.07, 0.05);
    },
    blip,
    get enabled() {
      return enabled;
    },
    get running() {
      return !!ctx && !!chordTimer && ctx.state === 'running';
    },
    get chord() {
      return CHORDS[(chordIndex + CHORDS.length - 1) % CHORDS.length].label;
    },
  };
}

export const menuScore = createMenuScore();

const wiredRoots = new WeakSet();

/** Delegated selection cues for a menu root; safe to call on every remount. */
export function attachMenuAudio(root) {
  if (!root || wiredRoots.has(root)) return;
  wiredRoots.add(root);
  root.addEventListener(
    'pointerdown',
    (event) => {
      const target = event.target?.closest?.('button, a');
      if (!target || target.disabled) return;
      if (target.classList.contains('tgg-nav-item')) menuScore.focus();
      else menuScore.select();
    },
    true,
  );
  root.addEventListener('focusin', (event) => {
    const target = event.target;
    if (target?.classList?.contains('tgg-nav-item')) menuScore.focus();
  });
}
