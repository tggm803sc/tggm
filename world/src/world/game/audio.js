/**
 * Procedural WebAudio for TGG World.
 *
 * No audio files: the engine hum, latch, UI prompts, ambience and the studio
 * sequencer are synthesized. The context is created only after a user gesture
 * and every method degrades to a no-op when audio is unavailable.
 */

import { ambienceFor, ambienceRain } from '../ambience.js';
import { vehicleAudioState as describeVehicleAudio } from './vehicle-audio.js';
import { FOLEY_VOICES, isWorldFoley, renderWorldFoley } from './world-foley.js';

const AMBIENCE_BLEND_SECONDS = 0.42;

const BASS_NOTES = [55, 65.41, 73.42, 61.74, 55, 82.41, 73.42, 49];
const CHORD_NOTES = [
  [220, 261.63, 329.63],
  [196, 246.94, 293.66],
  [174.61, 220, 261.63],
  [196, 246.94, 329.63],
];
const MELODY_NOTES = [440, 523.25, 493.88, 587.33, 440, 392, 523.25, 659.25];

export function createAudio({ enabled = true, createContext = null } = {}) {
  let ctx = null;
  let master = null;
  let engine = null;
  // Tyre scrub and brake squeal are long-lived nodes that follow the vehicle
  // descriptors; the engine nodes are created by startEngine.
  let vehicle = null;
  let latestVehicleAudio = null;
  let ambience = null;
  let ambienceKey = null;
  let retiringAmbience = null;
  let ambienceBuffers = null;
  let rainLevel = 0;
  let latestWeather = null;
  let ambienceRequest = null;
  let muted = !enabled;
  // Adaptive score: one procedural bed per mood, rebuilt on scene or story
  // changes. It is not a music file, so the loop never seams.
  let score = null;
  let scoreMode = null;
  let scoreTimer = null;
  let scorePulseTimer = null;
  const foleyBuffers=new Map();
  const foleyVoices=new Set();

  const SCORE_MODES = {
    intro: { root: 55, chord: [220, 261.63, 329.63], cutoff: 520, pulse: 1.9, level: 0.9 },
    home: { root: 65.41, chord: [261.63, 329.63, 392], cutoff: 760, pulse: 2.4, level: 0.55 },
    tender: { root: 49, chord: [196, 246.94, 293.66], cutoff: 620, pulse: 3.0, level: 0.5 },
    road: { root: 73.42, chord: [293.66, 369.99, 440], cutoff: 980, pulse: 1.1, level: 0.7 },
    city: { root: 82.41, chord: [329.63, 415.3, 493.88], cutoff: 1100, pulse: 1.4, level: 0.65 },
    mission: { root: 61.74, chord: [246.94, 311.13, 369.99], cutoff: 900, pulse: 1.0, level: 0.8 },
    resolve: { root: 65.41, chord: [261.63, 329.63, 523.25], cutoff: 860, pulse: 2.2, level: 0.6 },
    explore: { root: 65.41, chord: [261.63, 329.63, 392], cutoff: 820, pulse: 1.8, level: 0.5 },
  };

  function ensure() {
    if (muted) return null;
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    const AudioCtor = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
    if (!createContext && !AudioCtor) return null;
    try {
      ctx = createContext ? createContext() : new AudioCtor();
      if (!ctx) return null;
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
    }
    return ctx;
  }

  // Original in-car rhythm; the woofer follows the actual scheduled low
  // notes, not a fake pulse when Web Audio is muted or unavailable.
  let radioTimer=null,radioBeat=0,radioBeatAt=-Infinity,radioWanted=false;
  function stopVehicleRadio(){
    if(radioTimer!==null)clearInterval(radioTimer);
    radioTimer=null;radioBeatAt=-Infinity;
  }
  function setVehicleRadio(enabled){
    radioWanted=!!enabled;
    if(!radioWanted||muted){stopVehicleRadio();return radioWanted;}
    if(radioTimer!==null)return true;
    const context=ensure();
    if(!context)return false;
    context.resume?.().catch(()=>{});
    const tick=()=>{
      if(muted||context.state==='suspended')return;
      const bar=radioBeat++%16;
      if([0,3,6,8,11,14].includes(bar)){
        radioBeatAt=context.currentTime;
        blip(BASS_NOTES[Math.floor(bar/2)],.24,'sine',.076);
      }
      if(bar%2===1)noise(.035,.013,5200);
      if(bar%4===0)blip(CHORD_NOTES[Math.floor(bar/4)][1],.12,'triangle',.032);
    };
    tick();radioTimer=setInterval(tick,184);return true;
  }
  function vehicleRadioBass(){
    if(!radioWanted||muted||ctx?.state==='suspended'||radioTimer===null)return 0;
    return Math.max(0,1-(ctx.currentTime-radioBeatAt)/.25);
  }

  function unlock() {
    const context = ensure();
    if (!context) return;
    // iOS requires the resume to happen inside the gesture.
    context.resume?.().catch(() => {});
    // A score requested before the first gesture (the opening ident) starts
    // here, inside the gesture that created the context.
    if (scoreMode && !score) startScore(scoreMode);
    if (ambienceRequest && !ambience) startAmbience(ambienceRequest);
  }

  function blip(frequency = 660, duration = 0.08, type = 'sine', volume = 0.12) {
    const context = ensure();
    if (!context) return;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + duration);
    osc.connect(gain).connect(master);
    osc.start();
    osc.stop(context.currentTime + duration + 0.02);
  }

  function noise(duration = 0.2, volume = 0.14, frequency = 900) {
    const context = ensure();
    if (!context) return;
    const length = Math.max(1, Math.floor(context.sampleRate * duration));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(master);
    source.start();
  }

  function startEngine() {
    const context = ensure();
    if (!context || engine) return;
    const osc = context.createOscillator();
    const sub = context.createOscillator();
    const gain = context.createGain();
    const filter = context.createBiquadFilter();
    osc.type = 'sawtooth';
    sub.type = 'sine';
    osc.frequency.value = 48;
    sub.frequency.value = 26;
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 2.5;
    gain.gain.value = 0.0001;
    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain).connect(master);
    osc.start();
    sub.start();
    engine = { osc, sub, gain, filter };
  }

  function engineSpeed(speed = 0, active = true) {
    if (!engine) return;
    const context = ensure();
    if (!context) return;
    const amount = Math.min(Math.abs(speed) / 24, 1);
    const target = active ? 0.05 + amount * 0.14 : 0.0001;
    engine.gain.gain.setTargetAtTime(target, context.currentTime, 0.08);
    engine.osc.frequency.setTargetAtTime(46 + amount * 92, context.currentTime, 0.12);
    engine.sub.frequency.setTargetAtTime(24 + amount * 40, context.currentTime, 0.12);
    engine.filter.frequency.setTargetAtTime(360 + amount * 900, context.currentTime, 0.15);
  }

  function stopEngine() {
    stopVehicleAudio();
    if (!engine) return;
    const context = ensure();
    if (context) engine.gain.gain.setTargetAtTime(0.0001, context.currentTime, 0.15);
    setTimeout(() => {
      try {
        engine.osc.stop();
        engine.sub.stop();
      } catch {
        // already stopped
      }
      engine = null;
    }, 400);
  }

  function ensureVehicleNodes() {
    const context = ensure();
    if (!context) return null;
    if (vehicle) return vehicle;
    // Rolling tyres are a looping band of noise, not a tone: gain and cutoff
    // come from the descriptor, so speed widens and lifts the band.
    const tyreSource = context.createBufferSource();
    tyreSource.buffer = noiseBuffer(context, { brown: false, seconds: 2 });
    tyreSource.loop = true;
    const tyreFilter = context.createBiquadFilter();
    tyreFilter.type = 'bandpass';
    tyreFilter.frequency.value = 1000;
    tyreFilter.Q.value = 0.8;
    const tyreGain = context.createGain();
    tyreGain.gain.value = 0.0001;
    tyreSource.connect(tyreFilter).connect(tyreGain).connect(master);
    tyreSource.start();

    // Brake squeal is a high triangle, silent until the descriptor says the
    // pedal is hard down and the car is still moving.
    const brakeOsc = context.createOscillator();
    brakeOsc.type = 'triangle';
    brakeOsc.frequency.value = 2400;
    const brakeGain = context.createGain();
    brakeGain.gain.value = 0.0001;
    brakeOsc.connect(brakeGain).connect(master);
    brakeOsc.start();

    vehicle = { tyreSource, tyreFilter, tyreGain, brakeOsc, brakeGain };
    return vehicle;
  }

  /**
   * Bind the headless vehicle descriptors to the audio graph. The engine note,
   * tyre band and brake squeal all read from `vehicle-audio.js`, so what is
   * heard is the same state a test asserts on. Returns the descriptors even
   * when there is no context, so a headless driver loop can record them.
   */
  function vehicleAudio(state = {}) {
    const descriptors = describeVehicleAudio(state);
    latestVehicleAudio = descriptors;
    const context = ensure();
    if (!context) return descriptors;
    const nodes = ensureVehicleNodes();
    if (!nodes) return descriptors;
    const now = context.currentTime;
    if (engine) {
      engine.gain.gain.setTargetAtTime(Math.max(0.0001, descriptors.engine.gain), now, 0.08);
      engine.osc.frequency.setTargetAtTime(Math.max(20, descriptors.engine.frequency), now, 0.05);
      engine.sub.frequency.setTargetAtTime(Math.max(20, descriptors.engine.frequency / 2), now, 0.05);
      engine.filter.frequency.setTargetAtTime(Math.max(80, descriptors.engine.cutoffHz), now, 0.1);
    }
    nodes.tyreGain.gain.setTargetAtTime(Math.max(0.0001, descriptors.tyre.gain), now, 0.12);
    nodes.tyreFilter.frequency.setTargetAtTime(descriptors.tyre.cutoffHz, now, 0.15);
    nodes.brakeGain.gain.setTargetAtTime(Math.max(0.0001, descriptors.brake.gain), now, 0.06);
    nodes.brakeOsc.frequency.setTargetAtTime(descriptors.brake.frequency, now, 0.08);
    return descriptors;
  }

  function stopVehicleAudio() {
    latestVehicleAudio = null;
    if (!vehicle) return;
    const context = ensure();
    if (context) {
      vehicle.tyreGain.gain.setTargetAtTime(0.0001, context.currentTime, 0.12);
      vehicle.brakeGain.gain.setTargetAtTime(0.0001, context.currentTime, 0.06);
    }
    const nodes = vehicle;
    vehicle = null;
    setTimeout(() => {
      try {
        nodes.tyreSource.stop();
        nodes.brakeOsc.stop();
      } catch {
        // already stopped
      }
    }, 300);
  }

  /** What the driver loop is actually driving, for the QA hook and tests. */
  function vehicleAudioSnapshot() {
    return {
      context: ctx ? ctx.state : 'none',
      muted,
      engine: engine
        ? {
          frequency: engine.osc.frequency.value,
          gain: engine.gain.gain.value,
          cutoff: engine.filter.frequency.value,
        }
        : null,
      tyre: vehicle
        ? { gain: vehicle.tyreGain.gain.value, cutoff: vehicle.tyreFilter.frequency.value }
        : null,
      brake: vehicle
        ? { gain: vehicle.brakeGain.gain.value, frequency: vehicle.brakeOsc.frequency.value }
        : null,
      descriptors: latestVehicleAudio,
    };
  }

  function noiseBuffer(context, { brown = true, seconds = 3 } = {}) {
    const length = Math.max(1, Math.floor(context.sampleRate * seconds));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      if (brown) {
        last = last * 0.985 + white * 0.015;
        data[i] = last;
      } else {
        data[i] = white;
      }
    }
    return buffer;
  }

  function releaseAmbience(bed) {
    if (!bed) return;
    for (const node of bed.sources) {
      try { node.stop(); } catch { /* already stopped */ }
    }
    bed.bus.disconnect();
    if (retiringAmbience === bed) retiringAmbience = null;
  }

  function fadeOutAmbience(bed, now) {
    if (!bed) return;
    releaseAmbience(retiringAmbience);
    retiringAmbience = bed;
    // On a rapid boundary reversal the current bed may still be fading in.
    // Hold its interpolated gain instead of jumping to its eventual target.
    const level = Math.min(1, Math.max(0, (now - bed.startedAt) / bed.fadeIn));
    bed.bus.gain.cancelScheduledValues(now);
    bed.bus.gain.setValueAtTime(level, now);
    bed.bus.gain.linearRampToValueAtTime(0, now + AMBIENCE_BLEND_SECONDS);
    bed.sources[0].onended = () => {
      if (retiringAmbience === bed) {
        bed.bus.disconnect();
        retiringAmbience = null;
      }
    };
    for (const node of bed.sources) node.stop(now + AMBIENCE_BLEND_SECONDS + 0.02);
  }

  /**
   * Scene loads already pass their real scene ID. Keep the score and vehicle
   * mix untouched and crossfade only the place bed at the handoff.
   */
  function startAmbience(request = {}) {
    const { city = true, sceneId = null, venueId = null, roomId = null, weather = null } = request;
    ambienceRequest = { ...request };
    const resolvedScene = sceneId || (city ? 'scene-district' : 'scene-studio');
    const profile = ambienceFor({ venueId, sceneId: resolvedScene, roomId });
    if (weather) latestWeather = weather;
    if (ambience && ambienceKey === profile.key) {
      setWeather(latestWeather);
      return profile.key;
    }
    const context = ensure();
    if (!context) {
      // A room can change while muted. Never restore the previous scene on
      // unmute, and hold only the latest request while no audio can play.
      clearAmbienceBeds();
      return null;
    }
    if (!ambienceBuffers) {
      ambienceBuffers = {
        room: noiseBuffer(context),
        texture: noiseBuffer(context, { brown: false, seconds: 2 }),
      };
    }
    const startedAt = context.currentTime;
    const fadeIn = ambience ? AMBIENCE_BLEND_SECONDS : 0.12;
    const previous = ambience;
    const bus = context.createGain();
    bus.gain.setValueAtTime(0, startedAt);
    bus.gain.linearRampToValueAtTime(1, startedAt + fadeIn);
    bus.connect(master);

    const source = context.createBufferSource();
    source.buffer = ambienceBuffers.room;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = profile.filter;
    const gain = context.createGain();
    gain.gain.value = profile.gain;
    source.connect(filter).connect(gain).connect(bus);

    const hum = context.createOscillator();
    hum.type = 'sine';
    hum.frequency.value = profile.hum;
    const humGain = context.createGain();
    humGain.gain.value = profile.humGain;
    hum.connect(humGain).connect(bus);

    const rainSource = context.createBufferSource();
    rainSource.buffer = ambienceBuffers.texture;
    rainSource.loop = true;
    const rainFilter = context.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = profile.rainFilter ?? 1600;
    rainFilter.Q.value = 0.7;
    const rainGain = context.createGain();
    rainGain.gain.value = 0;
    rainSource.connect(rainFilter).connect(rainGain).connect(bus);
    if (profile.air) {
      // Reuse the rain source as a filtered dry-air texture. Outdoor beds get
      // an extra branch but no extra samples or loop voices.
      const airFilter = context.createBiquadFilter();
      airFilter.type = 'bandpass';
      airFilter.frequency.value = profile.air.frequency;
      airFilter.Q.value = profile.air.q;
      const airGain = context.createGain();
      airGain.gain.value = profile.air.gain;
      rainSource.connect(airFilter).connect(airGain).connect(bus);
    }

    const sources = [source, hum, rainSource];
    for (const node of sources) node.start();
    ambience = { profile, sources, bus, rainGain, startedAt, fadeIn };
    ambienceKey = profile.key;
    setWeather(latestWeather);
    fadeOutAmbience(previous, startedAt);
    return profile.key;
  }

  /** Rain on the roof, scaled by the room and the current precipitation. */
  function setWeather(weather) {
    latestWeather = weather || latestWeather;
    if (!ambience) return rainLevel;
    rainLevel = ambienceRain(ambience.profile, latestWeather);
    if (ctx) ambience.rainGain.gain.setTargetAtTime(rainLevel * 0.18, ctx.currentTime, 0.4);
    return rainLevel;
  }

  function spatialNode(pan = 0) {
    const context = ensure();
    if (!context) return null;
    if (!context.createStereoPanner) return master;
    const panner = context.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, Number(pan) || 0));
    panner.connect(master);
    return panner;
  }

  function stopScoreNodes() {
    if (scoreTimer) clearInterval(scoreTimer);
    if (scorePulseTimer) clearInterval(scorePulseTimer);
    scoreTimer = null;
    scorePulseTimer = null;
    if (score) {
      score.oscillators.forEach((osc) => {
        try { osc.stop(); } catch { /* already stopped */ }
      });
      try { score.gain.disconnect(); } catch { /* already detached */ }
    }
    score = null;
  }

  /**
   * Adaptive score. The mood is chosen by the scene or the cinematic; the
   * filter and the pulse rate are the only things that change, so a transition
   * is a colour change rather than a new song.
   */
  function startScore(mode = 'explore') {
    const nextMode = SCORE_MODES[mode] ? mode : 'explore';
    scoreMode = nextMode;
    const context = ensure();
    if (!context) return null;
    if (score && score.mode === nextMode) return nextMode;
    stopScoreNodes();
    scoreMode = nextMode;
    const spec = SCORE_MODES[nextMode];
    const gain = context.createGain();
    gain.gain.value = 0.028 * (spec.level || 1);
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = spec.cutoff;
    filter.Q.value = 0.7;
    filter.connect(gain).connect(master);
    const oscillators = [];
    [spec.root, spec.root * 1.5, spec.chord[2] / 4].forEach((frequency, index) => {
      const osc = context.createOscillator();
      osc.type = index === 2 ? 'triangle' : 'sawtooth';
      osc.frequency.value = frequency;
      osc.detune.value = index === 0 ? -4 : 3;
      const voice = context.createGain();
      voice.gain.value = index === 2 ? 0.25 : 0.16;
      osc.connect(voice).connect(filter);
      osc.start();
      oscillators.push(osc);
    });
    // Slow filter drift, so the pad breathes instead of sitting still.
    const lfo = context.createOscillator();
    const lfoGain = context.createGain();
    lfo.frequency.value = 0.055;
    lfoGain.gain.value = 130;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();
    oscillators.push(lfo);
    score = { mode: nextMode, gain, filter, oscillators, spec };
    // Low heartbeat pulse. Each beat is scheduled from the audio clock, so a
    // throttled tab does not stack them.
    scorePulseTimer = setInterval(() => {
      const ctxNow = ensure();
      if (!ctxNow || muted) return;
      const specNow = SCORE_MODES[scoreMode] || spec;
      const osc = ctxNow.createOscillator();
      const beat = ctxNow.createGain();
      const time = ctxNow.currentTime;
      osc.frequency.setValueAtTime(specNow.root * 1.4, time);
      osc.frequency.exponentialRampToValueAtTime(specNow.root * 0.7, time + 0.22);
      beat.gain.setValueAtTime(0.0001, time);
      beat.gain.exponentialRampToValueAtTime(0.055, time + 0.02);
      beat.gain.exponentialRampToValueAtTime(0.0001, time + 0.45);
      osc.connect(beat).connect(master);
      osc.start(time);
      osc.stop(time + 0.5);
    }, Math.max(520, (spec.pulse || 1.8) * 1000));
    scoreTimer = setInterval(() => {
      const ctxNow = ensure();
      if (!ctxNow || muted) return;
      const chord = (SCORE_MODES[scoreMode] || spec).chord;
      const note = chord[Math.floor(Math.random() * chord.length)] / 2;
      const osc = ctxNow.createOscillator();
      const voice = ctxNow.createGain();
      osc.type = 'sine';
      osc.frequency.value = note;
      voice.gain.setValueAtTime(0.0001, ctxNow.currentTime);
      voice.gain.exponentialRampToValueAtTime(0.04, ctxNow.currentTime + 0.08);
      voice.gain.exponentialRampToValueAtTime(0.0001, ctxNow.currentTime + 2.2);
      osc.connect(voice).connect(filter);
      osc.start();
      osc.stop(ctxNow.currentTime + 2.3);
    }, 3600);
    return nextMode;
  }

  function stopScore() {
    stopScoreNodes();
    scoreMode = null;
  }

  function setScore(mode, { intensity = 0.5 } = {}) {
    const started = startScore(mode);
    if (score) {
      const level = 0.55 + Math.max(0, Math.min(1, Number(intensity) || 0)) * 0.45;
      score.gain.gain.setTargetAtTime(0.028 * (score.spec.level || 1) * level, ensure()?.currentTime || 0, 0.6);
      score.filter.frequency.setTargetAtTime((score.spec.cutoff || 800) * (0.8 + level * 0.5), ensure()?.currentTime || 0, 0.8);
    }
    return started;
  }

  function stopFoleyVoices(){
    for(const entry of foleyVoices){
      try{entry.source.stop();}catch{ /* already ended */ }
      entry.finish();
    }
  }

  function playWorldFoley(context,kind,pan,gain,variation){
    if(gain<=0)return;
    const recordedVariant=variation===1?1:0;
    const key=kind+':'+recordedVariant;
    let buffer=foleyBuffers.get(key);
    if(!buffer){
      const wave=renderWorldFoley(kind,{variation:recordedVariant});
      if(!wave)return;
      buffer=context.createBuffer(1,wave.samples.length,wave.sampleRate);
      buffer.getChannelData(0).set(wave.samples);
      foleyBuffers.set(key,buffer);
    }
    // Explicit feature-local budget. Ordinary engine, dialogue, radio and
    // score nodes are unaffected by a burst of events.
    if(foleyVoices.size>=FOLEY_VOICES){
      const oldest=foleyVoices.values().next().value;
      try{oldest.source.stop();}catch{ /* already ended */ }
      oldest.finish();
    }
    const source=context.createBufferSource();
    const voice=context.createGain();
    const panner=spatialNode(pan)||master;
    const finish=()=>{
      if(!foleyVoices.delete(entry))return;
      source.onended=null;
      try{source.disconnect();voice.disconnect();if(panner!==master)panner.disconnect();}catch{ /* context closed */ }
    };
    const entry={source,finish};
    source.buffer=buffer;
    voice.gain.value=.57*gain;
    source.connect(voice).connect(panner);
    source.onended=finish;
    foleyVoices.add(entry);
    try{source.start();}catch{finish();}
  }

  /** One-shot diegetic cue used by cinematics and interactions. */
  const livingBuffers=new Map();
  function cue(kind, { pan = 0, gain = 1, muffled = false, variation = 0 } = {}) {
    const context = ensure();
    if (!context) return;
    if(isWorldFoley(kind)){
      const foleyGain=Number.isFinite(gain)?Math.max(0,Math.min(1.5,gain)):1;
      playWorldFoley(context,kind,pan,foleyGain,variation);
      return;
    }
    const level = Math.max(0.05, Math.min(1.5, Number(gain) || 1));
    if (kind === 'kitchen-sizzle' || kind === 'kitchen-chop' || kind === 'kitchen-rinse') {
      const panner = spatialNode(pan) || master;
      const isSizzle=kind==='kitchen-sizzle', isChop=kind==='kitchen-chop';
      const seconds=isSizzle?.32:isChop?.085:.34;
      const length=Math.max(1,Math.floor(context.sampleRate*seconds));
      const buffer=context.createBuffer(1,length,context.sampleRate);
      const data=buffer.getChannelData(0);
      for(let i=0,seed=78321;i<length;i++){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        const t=i/context.sampleRate,white=seed/2147483648-1;
        const crackle=isSizzle?.22+.78*Math.pow(.5+.5*Math.sin(t*61),6):1;
        const envelope=isChop?Math.exp(-t*60):Math.sin(Math.PI*i/length)*.75+.25*(1-i/length);
        data[i]=white*crackle*envelope;
      }
      const source=context.createBufferSource();
      source.buffer=buffer;
      const filter=context.createBiquadFilter();
      filter.type='bandpass';
      filter.frequency.value=isSizzle?3350:isChop?810:1740;
      filter.Q.value=isSizzle?.65:isChop?1.3:.55;
      const voice=context.createGain();
      voice.gain.value=(isSizzle?.095:isChop?.13:.08)*level;
      source.connect(filter).connect(voice).connect(panner);
      source.start();
      return;
    }
    if (kind === 'engine') {
      startEngine();
      engineSpeed(6, true);
      return;
    }
    if (typeof kind==='string'&&kind.startsWith('living-')) {
      const durations={'living-bounce':.23,'living-crickets':.91,'living-highway':3.4,'living-city':1.8};
      const seconds=durations[kind];
      if(!seconds)return;
      let buffer=livingBuffers.get(kind);
      if(!buffer){
        const length=Math.floor(context.sampleRate*seconds);
        buffer=context.createBuffer(1,length,context.sampleRate);
        const data=buffer.getChannelData(0);
        let brown=0,seed=1859;
        for(let i=0;i<length;i++){
          const t=i/context.sampleRate;
          seed=(Math.imul(seed,1664525)+1013904223)>>>0;
          const white=(seed/0xffffffff)*2-1;
          brown=.966*brown+.034*white;
          const envelope=Math.sin(Math.PI*i/length)**1.25;
          if(kind==='living-bounce')data[i]=(.55*Math.sin(2*Math.PI*(102*t-77*t*t))+.09*white)*Math.exp(-25*t)*Math.min(1,350*t);
          else if(kind==='living-crickets'){
            const tck=(t*14)%1,burst=Math.sin(Math.PI*tck)**4;
            data[i]=.29*Math.sin(2*Math.PI*3430*t)*burst*envelope;
          }else{
            const city=kind==='living-city';
            const motor=.10*Math.sin(2*Math.PI*((city?53:43)*t-1.5*t*t));
            data[i]=(motor+brown*1.45+(city?.06:.11)*white)*envelope;
          }
        }
        livingBuffers.set(kind,buffer);
      }
      const source=context.createBufferSource();
      const lowpass=context.createBiquadFilter();
      lowpass.type='lowpass';lowpass.frequency.value=muffled?(kind==='living-crickets'?1900:430):kind==='living-highway'?900:4400;
      const voice=context.createGain();voice.gain.value=.16*level;
      const panner=context.createStereoPanner?.();
      source.buffer=buffer;source.connect(lowpass).connect(voice);
      if(panner){panner.pan.value=Math.max(-1,Math.min(1,Number(pan)||0));voice.connect(panner).connect(master);}
      else voice.connect(master);
      source.onended=()=>{source.disconnect();lowpass.disconnect();voice.disconnect();panner?.disconnect();};
      source.start();
      return;
    }
    if (kind === 'traffic' || kind === 'whoosh') {
      const panner = spatialNode(pan);
      if (!panner) return;
      const length = Math.floor(context.sampleRate * 0.8);
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = context.createBufferSource();
      source.buffer = buffer;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(kind === 'whoosh' ? 320 : 700, context.currentTime);
      filter.frequency.exponentialRampToValueAtTime(kind === 'whoosh' ? 1800 : 380, context.currentTime + 0.7);
      const voice = context.createGain();
      voice.gain.value = 0.16 * level;
      source.connect(filter).connect(voice).connect(panner);
      source.start();
      return;
    }
    if (kind === 'horn') {
      const panner = spatialNode(pan) || master;
      [0, 0.18].forEach((offset) => {
        const osc = context.createOscillator();
        const voice = context.createGain();
        osc.type = 'square';
        osc.frequency.value = 392;
        voice.gain.setValueAtTime(0.0001, context.currentTime + offset);
        voice.gain.exponentialRampToValueAtTime(0.05 * level, context.currentTime + offset + 0.01);
        voice.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + offset + 0.16);
        osc.connect(voice).connect(panner);
        osc.start(context.currentTime + offset);
        osc.stop(context.currentTime + offset + 0.2);
      });
      return;
    }
    if (kind === 'clock') {
      blip(880, 0.06, 'sine', 0.08);
      setTimeout(() => blip(660, 0.08, 'sine', 0.07), 160);
      return;
    }
    if (kind === 'keys') {
      const panner = spatialNode(pan) || master;
      [0, 0.05, 0.11].forEach((offset, index) => {
        const osc = context.createOscillator();
        const voice = context.createGain();
        osc.type = 'triangle';
        osc.frequency.value = 1800 + index * 420;
        voice.gain.setValueAtTime(0.0001, context.currentTime + offset);
        voice.gain.exponentialRampToValueAtTime(0.035 * level, context.currentTime + offset + 0.005);
        voice.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + offset + 0.1);
        osc.connect(voice).connect(panner);
        osc.start(context.currentTime + offset);
        osc.stop(context.currentTime + offset + 0.12);
      });
      return;
    }
    if (kind==='undertow-drip') {
      const panner=spatialNode(pan)||master;
      for(const [delay,levelScale,frequency] of [[0,1,720],[.086,.5,560],[.174,.28,460],[.291,.13,380]]){
        const voice=context.createGain(),drop=context.createOscillator(),at=context.currentTime+delay;
        drop.type='sine';
        drop.frequency.setValueAtTime(frequency,at);
        drop.frequency.exponentialRampToValueAtTime(frequency*.54,at+.13);
        voice.gain.setValueAtTime(.001,at);
        voice.gain.exponentialRampToValueAtTime(.06*level*levelScale,at+.012);
        voice.gain.exponentialRampToValueAtTime(.0001,at+.15);
        drop.connect(voice).connect(panner);drop.start(at);drop.stop(at+.16);
      }
      return;
    }
    if (kind === 'birds') {
      const panner = spatialNode(pan) || master;
      [0, 0.14, 0.32].forEach((offset, index) => {
        const osc = context.createOscillator();
        const voice = context.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1500 + index * 220, context.currentTime + offset);
        osc.frequency.exponentialRampToValueAtTime(2300 + index * 120, context.currentTime + offset + 0.09);
        voice.gain.setValueAtTime(0.0001, context.currentTime + offset);
        voice.gain.exponentialRampToValueAtTime(0.03 * level, context.currentTime + offset + 0.01);
        voice.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + offset + 0.12);
        osc.connect(voice).connect(panner);
        osc.start(context.currentTime + offset);
        osc.stop(context.currentTime + offset + 0.16);
      });
      return;
    }
    if (kind === 'apartment-box') {
      noise(0.16, 0.15 * level, 230);
      blip(83, 0.13, 'triangle', 0.1 * level);
      return;
    }
    if (kind === 'apartment-studio-ready') {
      noise(0.07, 0.08 * level, 740);
      blip(440, 0.07, 'sine', 0.06 * level);
      return;
    }
    if (kind === 'door') {
      noise(0.25, 0.16 * level, 260);
      return;
    }
    if (kind === 'latch') {
      noise(0.12, 0.3 * level, 320);
      blip(90, 0.18, 'square', 0.2 * level);
      return;
    }
    if (kind === 'success') {
      blip(523.25, 0.12, 'triangle', 0.14 * level);
      setTimeout(() => blip(659.25, 0.16, 'triangle', 0.14 * level), 110);
      setTimeout(() => blip(783.99, 0.22, 'triangle', 0.12 * level), 230);
      return;
    }
    if (kind === 'skip') return blip(240, 0.12, 'triangle', 0.1);
    blip(440, 0.08, 'sine', 0.06 * level);
  }

  function clearAmbienceBeds() {
    releaseAmbience(ambience);
    releaseAmbience(retiringAmbience);
    ambience = null;
    ambienceKey = null;
    rainLevel = 0;
  }

  function stopAmbience() {
    clearAmbienceBeds();
    ambienceRequest = null;
  }

  function step(kind, index = 0, when = 0, channelGain = 1) {
    const level=Number.isFinite(channelGain)?Math.min(1,Math.max(0,channelGain)):1;
    if(!level)return;
    const context = ensure();
    if (!context) return;
    const time = when || context.currentTime;
    if (kind === 'kick') {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.frequency.setValueAtTime(150, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.16);
      gain.gain.setValueAtTime(0.9 * level, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.25);
      osc.connect(gain).connect(master);
      osc.start(time);
      osc.stop(time + 0.28);
      return;
    }
    if (kind === 'bass') {
      const osc = context.createOscillator();
      const gain = context.createGain();
      const filter = context.createBiquadFilter();
      osc.type = 'triangle';
      osc.frequency.value = BASS_NOTES[index % BASS_NOTES.length];
      filter.type = 'lowpass';
      filter.frequency.value = 480;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(0.4 * level, time + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.42);
      osc.connect(filter).connect(gain).connect(master);
      osc.start(time);
      osc.stop(time + 0.46);
      return;
    }
    if (kind === 'chord') {
      const chord = CHORD_NOTES[index % CHORD_NOTES.length];
      chord.forEach((frequency) => {
        const osc = context.createOscillator();
        const gain = context.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = frequency;
        const filter = context.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 950;
        gain.gain.setValueAtTime(0.0001, time);
        gain.gain.exponentialRampToValueAtTime(0.11 * level, time + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.5);
        osc.connect(filter).connect(gain).connect(master);
        osc.start(time);
        osc.stop(time + 0.54);
      });
      return;
    }
    if (kind === 'melody') {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'square';
      osc.frequency.value = MELODY_NOTES[index % MELODY_NOTES.length];
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(0.09 * level, time + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.22);
      osc.connect(gain).connect(master);
      osc.start(time);
      osc.stop(time + 0.25);
    }
  }

  return {
    unlock,
    blip,
    latch() {
      noise(0.16, 0.25, 420);
      blip(120, 0.1, 'square', 0.16);
    },
    success() {
      blip(523.25, 0.12, 'triangle', 0.14);
      setTimeout(() => blip(659.25, 0.16, 'triangle', 0.14), 110);
      setTimeout(() => blip(783.99, 0.22, 'triangle', 0.12), 230);
    },
    fail() {
      blip(180, 0.2, 'sawtooth', 0.14);
    },
    door() {
      noise(0.25, 0.16, 260);
    },
    cargoLatch() {
      noise(0.12, 0.3, 320);
      blip(90, 0.18, 'square', 0.2);
    },
    startEngine,
    setVehicleRadio,
    vehicleRadioBass,
    engineSpeed,
    stopEngine,
    vehicleAudio,
    stopVehicleAudio,
    vehicleAudioState: vehicleAudioSnapshot,
    startAmbience,
    stopAmbience,
    setWeather,
    startScore,
    stopScore,
    setScore,
    cue,
    spatial: cue,
    step,
    get ambienceKey() {
      return ambienceKey;
    },
    get rainLevel() {
      return rainLevel;
    },
    setMuted(value) {
      muted = !!value;
      if (master) master.gain.value = muted ? 0 : 0.5;
      if(muted)stopVehicleRadio();
      else if(radioWanted)setVehicleRadio(true);
      if(muted)stopFoleyVoices();
      // Audio created while muted never built its nodes. Restore the room bed
      // on unmute instead of waiting for the next door transition.
      if (!muted && !ambience && ambienceRequest) startAmbience(ambienceRequest);
      if (!muted && scoreMode && !score) startScore(scoreMode);
    },
    get muted() {
      return muted;
    },
    dispose() {
      setVehicleRadio(false);
      stopEngine();
      stopAmbience();
      stopScoreNodes();
      stopFoleyVoices();
      foleyBuffers.clear();
      try {
        ctx?.close();
      } catch {
        // ignore
      }
      ambienceBuffers = null;
      ctx = null;
    },
  };
}
