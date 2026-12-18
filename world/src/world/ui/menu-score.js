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
  let menuVolume = 0.65;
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
        if (menuVolume > 0) blip(146.83, 0.5, 0.018 * menuVolume);
      }, 3800);
    }
    if (master && ctx) master.gain.setTargetAtTime(0.5, ctx.currentTime, 1.6);
    if (padGain && ctx) padGain.gain.setTargetAtTime(0.8 * menuVolume, ctx.currentTime, 1.2);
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
    setVolume(value) {
      menuVolume = Math.max(0, Math.min(1, Number(value) || 0));
      if (wanted && chordTimer && ctx && padGain) padGain.gain.setTargetAtTime(0.8 * menuVolume, ctx.currentTime, 0.12);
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

/** The menu owns the media element and only ever receives user-selected local files. */
export function createMenuPlaylist({ audio, urls, score, render = () => {} }) {
  let files = [];
  let index = 0;
  let src = '';
  let requested = false;
  let mounted = false;
  let enabled = true;
  let volume = 0.65;
  let epoch = 0;
  let message = '';
  const state = () => ({ titles: files.map(file => file.name.replace(/\.[^.]+$/, '')), index, requested, enabled, volume, message });
  const emit = () => render(state());
  function unload() {
    epoch += 1; requested = false;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    if (src) urls.revokeObjectURL(src);
    src = '';
  }
  function play() {
    if (!enabled || !mounted || !files.length) return;
    if (!src) {
      src = urls.createObjectURL(files[index]);
      audio.src = src;
    }
    score.stop();
    requested = true; message = '';
    const attempt = ++epoch;
    emit();
    const failed = () => {
      if (attempt !== epoch) return;
      requested = false;
      message = 'Could not play this track. Try another local audio file.';
      emit();
    };
    try { Promise.resolve(audio.play()).catch(failed); } catch { failed(); }
  }
  function pick(value) {
    if (!Number.isInteger(value) || value < 0 || value >= files.length || value === index) return;
    const keepPlaying = requested;
    unload();
    index = value; message = '';
    if (keepPlaying) play();
    else emit();
  }
  audio.addEventListener('ended', () => {
    if (!mounted || !enabled || !requested) return;
    unload();
    index = (index + 1) % files.length;
    play();
  });
  return {
    state,
    mount(sound) {
      mounted = true; enabled = Boolean(sound);
      this.setVolume(volume);
      if (files.length) score.stop();
      emit();
    },
    leave() { mounted = false; unload(); },
    add(newFiles) {
      const accepted = Array.from(newFiles).filter(file =>
        file.size > 0 && (file.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac|flac|opus)$/i.test(file.name)));
      if (!accepted.length) { message = 'Choose a local audio file.'; emit(); return; }
      const wasEmpty = !files.length;
      files.push(...accepted);
      if (wasEmpty) play();
      else { message = ''; emit(); }
    },
    pick,
    next(delta) { if (files.length > 1) pick((index + delta + files.length) % files.length); },
    toggle() {
      if (!enabled) return;
      if (!requested) { play(); return; }
      epoch += 1; requested = false; audio.pause(); emit();
    },
    clear() {
      unload(); files = []; index = 0; message = '';
      if (mounted && enabled) score.start();
      emit();
    },
    setVolume(value) {
      const n = Number(value);
      if (!Number.isFinite(n)) return;
      volume = Math.max(0, Math.min(1, n));
      audio.volume = volume;
      score.setVolume(volume);
      emit();
    },
  };
}

let menuPlaylist;
let playlistPanel;
export function leaveMenuPlaylist() {
  playlistPanel = null;
  menuPlaylist?.leave();
}

export function mountMenuPlaylist(root, sound) {
  const host = root.querySelector('.tgg-hero');
  if (!host) return;
  const make = (tag, text) => {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    return el;
  };
  const details = make('details');
  details.className = 'tgg-info-card';
  details.setAttribute('aria-label', 'Menu music');
  details.append(make('summary', 'Menu music'));
  details.append(make('p', 'Choose songs from this device. Nothing is uploaded.'));
  const files = make('input');
  files.type = 'file'; files.accept = 'audio/*,.mp3,.wav,.m4a,.flac,.ogg,.opus'; files.multiple = true;
  files.setAttribute('aria-label', 'Add local songs');
  const tracks = make('select');
  tracks.setAttribute('aria-label', 'Menu soundtrack track');
  tracks.style.maxWidth = '100%';
  const buttons = make('div');
  const prev = make('button','Previous');
  const toggle = make('button','Play');
  const next = make('button','Next');
  const clear = make('button','Use built-in music');
  for (const b of [prev,toggle,next,clear]) { b.type = 'button'; b.className = 'w-btn'; }
  buttons.append(prev, toggle, next, clear);
  const label = make('label','Menu music volume ');
  const volume = make('input');
  volume.type = 'range'; volume.min = '0'; volume.max = '100';
  label.append(volume);
  const status = make('small');
  status.setAttribute('role','status');
  details.append(files, tracks, buttons, label, status);
  host.insertBefore(details, host.querySelector('nav'));
  playlistPanel = state => {
    if (tracks.options.length !== state.titles.length ||
        state.titles.some((title, i) => title !== tracks.options[i]?.textContent)) {
      tracks.replaceChildren(...state.titles.map((title,i) => {
        const option = make('option',title); option.value = String(i); return option;
      }));
    }
    tracks.value = String(state.index); volume.value = String(Math.round(state.volume * 100));
    toggle.textContent = state.requested ? 'Pause' : 'Play';
    toggle.disabled = !state.enabled || !state.titles.length;
    tracks.disabled = !state.titles.length;
    prev.disabled = next.disabled = state.titles.length < 2;
    clear.disabled = !state.titles.length;
    status.textContent = state.message || (!state.enabled ? 'Sound is off in Settings.' :
      state.titles.length ? state.titles[state.index] : 'Built-in score selected.');
  };
  if (!menuPlaylist) {
    const audio = new Audio();
    audio.preload = 'none';
    menuPlaylist = createMenuPlaylist({ audio, urls: URL, score: menuScore, render: s => playlistPanel?.(s) });
  }
  files.addEventListener('change', () => { menuPlaylist.add(files.files); files.value = ''; });
  tracks.addEventListener('change', () => menuPlaylist.pick(Number(tracks.value)));
  prev.onclick = () => menuPlaylist.next(-1);
  next.onclick = () => menuPlaylist.next(1);
  clear.onclick = () => menuPlaylist.clear();
  toggle.onclick = () => menuPlaylist.toggle();
  volume.oninput = () => menuPlaylist.setVolume(Number(volume.value) / 100);
  menuPlaylist.mount(sound);
}
