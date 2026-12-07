/**
 * Procedural WebAudio for TGG World.
 *
 * No audio files: the engine hum, latch, UI prompts, ambience and the studio
 * sequencer are synthesized. The context is created only after a user gesture
 * and every method degrades to a no-op when audio is unavailable.
 */

import { ambienceFor, ambienceRain } from '../ambience.js';
import { vehicleAudioState as describeVehicleAudio } from './vehicle-audio.js';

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
  let rainLevel = 0;
  let latestWeather = null;
  let ambienceRequest = null;
  let muted = !enabled;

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

  function unlock() {
    const context = ensure();
    if (!context) return;
    // iOS requires the resume to happen inside the gesture.
    context.resume?.().catch(() => {});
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

  /**
   * Start the room tone for a place. The key is the venue id, so walking from
   * the diner into the live room rebuilds the bed instead of keeping the street.
   */
  function startAmbience(request = {}) {
    const { city = true, sceneId = null, venueId = null, weather = null } = request;
    ambienceRequest = { ...request };
    const resolvedScene = sceneId || (city ? 'scene-district' : 'scene-studio');
    const profile = ambienceFor({ venueId, sceneId: resolvedScene });
    if (weather) latestWeather = weather;
    if (ambience && ambienceKey === profile.key) {
      setWeather(latestWeather);
      return profile.key;
    }
    const context = ensure();
    if (!context) return null;
    stopAmbience();
    const source = context.createBufferSource();
    source.buffer = noiseBuffer(context);
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = profile.filter;
    const gain = context.createGain();
    gain.gain.value = profile.gain;
    source.connect(filter).connect(gain).connect(master);
    source.start();

    const hum = context.createOscillator();
    hum.type = 'sine';
    hum.frequency.value = profile.hum;
    const humGain = context.createGain();
    humGain.gain.value = profile.humGain;
    hum.connect(humGain).connect(master);
    hum.start();

    const rainSource = context.createBufferSource();
    rainSource.buffer = noiseBuffer(context, { brown: false, seconds: 2 });
    rainSource.loop = true;
    const rainFilter = context.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1600;
    rainFilter.Q.value = 0.7;
    const rainGain = context.createGain();
    rainGain.gain.value = 0.0001;
    rainSource.connect(rainFilter).connect(rainGain).connect(master);
    rainSource.start();

    ambience = { key: profile.key, profile, source, gain, hum, humGain, rainSource, rainGain };
    ambienceKey = profile.key;
    setWeather(weather);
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

  function stopAmbience() {
    if (!ambience) return;
    for (const node of [ambience.source, ambience.hum, ambience.rainSource]) {
      try {
        node.stop();
      } catch {
        // already stopped
      }
    }
    ambience = null;
    ambienceKey = null;
  }

  function step(kind, index = 0, when = 0) {
    const context = ensure();
    if (!context) return;
    const time = when || context.currentTime;
    if (kind === 'kick') {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.frequency.setValueAtTime(150, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.16);
      gain.gain.setValueAtTime(0.9, time);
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
      gain.gain.exponentialRampToValueAtTime(0.4, time + 0.01);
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
        gain.gain.exponentialRampToValueAtTime(0.11, time + 0.03);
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
      gain.gain.exponentialRampToValueAtTime(0.09, time + 0.01);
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
    engineSpeed,
    stopEngine,
    vehicleAudio,
    stopVehicleAudio,
    vehicleAudioState: vehicleAudioSnapshot,
    startAmbience,
    stopAmbience,
    setWeather,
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
      // Audio created while muted never built its nodes. Restore the room bed
      // on unmute instead of waiting for the next door transition.
      if (!muted && !ambience && ambienceRequest) startAmbience(ambienceRequest);
    },
    get muted() {
      return muted;
    },
    dispose() {
      stopEngine();
      stopAmbience();
      try {
        ctx?.close();
      } catch {
        // ignore
      }
      ctx = null;
    },
  };
}
