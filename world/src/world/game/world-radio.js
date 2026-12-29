import {
  DEFAULT_WORLD_RADIO_STATION, worldRadioHeadlines, worldRadioNotes, worldRadioProgram, worldRadioStation,
} from './world-radio-program.js';

const MIX = Object.freeze({
  car:Object.freeze({ gain:.22, lowpass:4300 }),
  house:Object.freeze({ gain:.15, lowpass:3400 }),
  court:Object.freeze({ gain:.13, lowpass:5200 }),
  outside:Object.freeze({ gain:0, lowpass:2200 }),
});
const MAX_VOICES = 30;
const deadline = .13;
const systemClock = () => globalThis.performance?.now?.() ?? Date.now();

/**
 * One station transport per game session, never per room, vehicle or panel.
 * Selecting a station does not start sound. After one explicit Listen gesture
 * the source changes the mix only; the same program clock continues.
 */
export function createWorldRadio({ getSave = () => null, station, onStation, now = systemClock,
  createContext, media = globalThis, startInterval = setInterval, stopInterval = clearInterval,
} = {}) {
  let id = worldRadioStation(station)?.id ?? DEFAULT_WORLD_RADIO_STATION;
  let tunedAt = now();
  let listening = false;
  let transientStation = null;
  let zone = 'outside';
  let muted = false;
  let paused = false;
  let catalogActive = false;
  let disposed = false;
  let activeError = '';
  let bassPulses=[];
  let currentSave;
  let headlines = worldRadioHeadlines();
  let ctx = null, gain = null, filter = null, timer = null;
  let cursor = null, published = null;
  let voiceWanted = false, spoken = null, utterance = null;
  const voices = new Set();
  const listeners = new Set();

  function program() {
    if (id === 'cordell-talk') {
      const save = getSave();
      if (save !== currentSave) {
        currentSave = save;
        headlines = worldRadioHeadlines(save);
      }
    }
    return worldRadioProgram(id,(now()-tunedAt)/1000,headlines);
  }

  function snapshot() {
    const play = program();
    return { ...play, id, listening, zone, muted, paused, catalogActive,
      audible:listening && !muted && !paused && !catalogActive && MIX[zone].gain > 0,
      audioState:ctx?.state || 'idle', liveVoices:voices.size, error:activeError, voiceWanted,
    };
  }

  function notify() {
    const state = snapshot();
    for (const listener of listeners) listener(state);
    return state;
  }
  function subscribe(listener) {
    if (typeof listener !== 'function' || disposed) return () => {};
    listeners.add(listener);
    listener(snapshot());
    return () => listeners.delete(listener);
  }

  function ensureAudio() {
    if (ctx) return true;
    const Audio = media.AudioContext || media.webkitAudioContext;
    if (!createContext && typeof Audio !== 'function') return false;
    try {
      ctx = createContext ? createContext() : new Audio();
      gain = ctx.createGain();
      gain.gain.value = 0;
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 4300;
      filter.connect(gain); gain.connect(ctx.destination);
      return true;
    } catch {
      if (ctx) void ctx.close().catch(() => {});
      ctx = gain = filter = null;
      return false;
    }
  }

  function mix() {
    if (!ctx || !gain || !filter) return;
    const mix = MIX[zone];
    if (catalogActive) {
      // A local catalog file opens from the same click. Cut the radio before
      // starting media, with no crossfade, while leaving tuning and time alone.
      gain.gain.cancelScheduledValues?.(ctx.currentTime);
      gain.gain.setValueAtTime(0, ctx.currentTime);
    } else {
      gain.gain.setTargetAtTime(listening && !paused && !muted ? mix.gain : 0,ctx.currentTime,.027);
    }
    filter.frequency.setTargetAtTime(mix.lowpass,ctx.currentTime,.08);
  }

  function dropScheduled() {
    cursor = null;
    bassPulses=[];
    for (const voice of voices) {
      try { voice.stop(); } catch { /* already ending */ }
    }
  }

  function playTone(when, note) {
    if (voices.size >= MAX_VOICES) return;
    const node = ctx.createOscillator(), env = ctx.createGain();
    node.type = note.shape;
    node.frequency.setValueAtTime(note.frequency,when);
    if (note.end !== note.frequency) node.frequency.exponentialRampToValueAtTime(note.end,when+note.seconds*.83);
    env.gain.setValueAtTime(.0001,when);
    env.gain.exponentialRampToValueAtTime(note.gain,when+.008);
    env.gain.exponentialRampToValueAtTime(.0001,when+note.seconds);
    node.connect(env); env.connect(filter);
    if(note.frequency<140){
      const cutoff=ctx.currentTime-.45;
      bassPulses=bassPulses.filter(p=>p.end>cutoff).slice(-20);
      bassPulses.push({at:when,end:when+note.seconds,weight:Math.min(1,note.gain/.12)});
    }
    voices.add(node);
    node.onended = () => { voices.delete(node); node.disconnect(); env.disconnect(); };
    node.start(when);
    node.stop(when+note.seconds+.012);
  }

  function speak(play) {
    if (!voiceWanted || !play.story || play.elapsed < 2 || play.elapsed > 10 || spoken === play.segment) return;
    const speech = media.speechSynthesis;
    const local = speech?.getVoices?.().find(voice => voice.localService === true && /^en(?:-|$)/i.test(voice.lang));
    if (!local || typeof media.SpeechSynthesisUtterance !== 'function' || speech.speaking || speech.pending) return;
    spoken = play.segment;
    const note = new media.SpeechSynthesisUtterance(play.commentary);
    note.voice = local; note.rate = .94; note.pitch = .82;
    note.volume = zone === 'car' ? .42 : .29;
    note.onend = note.onerror = () => { if (utterance === note) utterance = null; };
    utterance = note;
    try { speech.speak(note); } catch { utterance = null; }
  }

  function stopVoice() {
    if (!utterance) return;
    utterance = null;
    // Never cancel other apps' or accessibility audio unless we own the
    // currently speaking in-game utterance.
    media.speechSynthesis?.cancel?.();
  }

  function tick() {
    if (disposed || !listening) return;
    const play = snapshot();
    if (published !== play.segment) {
      published = play.segment;
      notify();
    }
    if (!play.audible || ctx?.state !== 'running') return;
    speak(play);
    const stepSeconds = 15/play.station.bpm;
    const step = Math.floor(play.elapsed/stepSeconds);
    if (!cursor || cursor.segment !== play.segment || cursor.index<step-1) {
      cursor = { segment:play.segment, index:Math.ceil(play.elapsed/stepSeconds) };
    }
    const t = ctx.currentTime;
    for (let count=0; count<6; count++) {
      const heat = cursor.index*stepSeconds-play.elapsed;
      if (heat > deadline || cursor.index*stepSeconds>=play.duration) break;
      for (const note of worldRadioNotes(play,cursor.index)) playTone(t+Math.max(.006,heat),note);
      cursor.index++;
    }
  }

  function toggle(value = !listening) {
    if (disposed) return snapshot();
    if (!value) {
      listening = false;
      if (timer !== null) stopInterval(timer);
      timer = null;
      dropScheduled(); stopVoice(); mix();
      return notify();
    }
    if (!ensureAudio()) {
      activeError = 'Audio is unavailable on this device. Station titles and Cordell’s captions still work.';
      return notify();
    }
    listening = true; activeError = '';
    mix();
    if (timer === null) timer = startInterval(tick,44);
    const reject = () => {
      if (disposed || !listening) return;
      activeError = 'Tap Listen again; the browser did not unlock audio.';
      toggle(false);
    };
    try {
      // This call, not its promise continuation, must run on the user gesture.
      Promise.resolve(ctx.resume()).then(() => { if (!disposed && listening) { tick(); notify(); } }).catch(reject);
    } catch { reject(); }
    return notify();
  }

  function tune(next) {
    if (disposed || transientStation || !worldRadioStation(next) || next === id) return snapshot();
    let accepted = true;
    try { if (onStation) accepted = onStation(next) !== false; } catch { accepted = false; }
    if (!accepted) {
      activeError = 'Could not save that station. Try again.';
      return notify();
    }
    id = next; tunedAt = now(); activeError = '';
    spoken = null; published = null;
    dropScheduled(); stopVoice();
    return notify();
  }

  // The passenger selects an existing station only after an explicit AUX
  // grant. The driver preference and its live broadcast clock are untouched.
  function beginTransientStation(next) {
    if(disposed||transientStation||catalogActive||!worldRadioStation(next)||next===id)return null;
    const token={};
    transientStation={token,id,tunedAt};
    id=next;tunedAt=now();activeError='';spoken=null;published=null;
    dropScheduled();stopVoice();notify();
    return token;
  }
  function endTransientStation(token) {
    if(!transientStation||transientStation.token!==token)return false;
    const previous=transientStation;transientStation=null;
    id=previous.id;tunedAt=previous.tunedAt;spoken=null;published=null;
    dropScheduled();stopVoice();notify();
    return true;
  }

  function setMix(next = {}) {
    if (disposed) return;
    const proposedZone = Object.hasOwn(MIX,next.zone) ? next.zone : zone;
    const nextMuted = next.muted == null ? muted : next.muted === true;
    const nextPaused = next.paused == null ? paused : next.paused === true;
    if (zone===proposedZone && muted===nextMuted && paused===nextPaused) return;
    zone=proposedZone; muted=nextMuted; paused=nextPaused;
    if (muted || paused || !MIX[zone].gain) { dropScheduled(); stopVoice(); }
    mix();
    notify();
  }

  function setCatalogActive(value) {
    if (disposed || catalogActive === (value === true)) return;
    catalogActive = value === true;
    if (catalogActive) { dropScheduled(); stopVoice(); }
    mix();
    notify();
  }

  function setVoiceWanted(value) {
    voiceWanted = value === true;
    if (!voiceWanted) stopVoice();
    return notify();
  }

  function destroy() {
    if (disposed) return;
    toggle(false);
    disposed = true;
    listeners.clear();
    if (ctx) {
      const closing = ctx;
      ctx = null;
      try { gain?.disconnect(); filter?.disconnect(); } catch { /* no connection */ }
      void closing.close().catch(() => {});
    }
  }

  function bassLevel(){
    if(!ctx||ctx.state!=='running'||!listening||muted||paused||catalogActive||zone!=='car')return 0;
    let level=0;
    for(const p of bassPulses)if(ctx.currentTime>=p.at&&ctx.currentTime<p.end)
      level=Math.max(level,p.weight*(p.end-ctx.currentTime)/(p.end-p.at));
    return level;
  }

  return { snapshot, subscribe, tune, beginTransientStation, endTransientStation, toggle, setMix, setCatalogActive, setVoiceWanted, bassLevel, destroy };
}
