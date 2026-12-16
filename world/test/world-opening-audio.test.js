import test from 'node:test';
import assert from 'node:assert/strict';
import { ambienceFor } from '../src/world/ambience.js';
import { familyGarageAudibleAt, HOME_ROOMS } from '../src/world/game/family-home.js';
import { createAudio } from '../src/world/game/audio.js';

const HOME = 'scene-family-home';
const STREET = 'scene-neighborhood';
const ROAD = 'scene-corridor';
const APARTMENT = 'scene-apartments';

function fixture(enabled = true) {
  const sources = [];
  const buffers = [];
  const params = [];
  const makeParam = () => {
    const events = [];
    const p = {
      value: 0,
      events,
      setValueAtTime(...args) { events.push(['at', ...args]); },
      linearRampToValueAtTime(...args) { events.push(['ramp', ...args]); },
      cancelScheduledValues(...args) { events.push(['cancel', ...args]); },
      setTargetAtTime(...args) { events.push(['target', ...args]); },
    };
    params.push(p);
    return p;
  };
  const node = () => ({
    outputs: [],
    disconnected: false,
    connect(other) { this.outputs.push(other); return other; },
    disconnect() { this.disconnected = true; },
  });
  const source = () => {
    const n = {
      ...node(),
      frequency: makeParam(),
      starts: 0,
      stops: [],
      start() { this.starts += 1; },
      stop(time = 0) { this.stops.push(time); },
    };
    sources.push(n);
    return n;
  };
  let created = 0;
  const ctx = {
    sampleRate: 100,
    currentTime: 1,
    state: 'running',
    destination: node(),
    resume: async () => {},
    close: async () => {},
    createGain: () => ({ ...node(), gain: makeParam() }),
    createBiquadFilter: () => ({ ...node(), frequency: makeParam(), Q: makeParam() }),
    createOscillator: source,
    createBufferSource: source,
    createBuffer: (_channels, length) => {
      const data = new Float32Array(length);
      const buffer = { getChannelData: () => data };
      buffers.push(buffer);
      return buffer;
    },
  };
  const audio = createAudio({ enabled, createContext: () => { created += 1; return ctx; } });
  return { audio, ctx, sources, buffers, params, created: () => created };
}
const busOf = (source) => source.outputs[0].outputs[0].outputs[0];

test('the actual opening route resolves four authored beds with outdoor air and interior rain attenuation', () => {
  const profiles = [HOME, STREET, ROAD, APARTMENT].map(sceneId => ambienceFor({ sceneId }));
  assert.deepEqual(profiles.map(p => p.key), [
    'stackhouse-interior', 'chester-main-street', 'i77-open-road', '721-east-residential',
  ]);
  assert.equal(new Set(profiles.map(p => p.hum)).size, 4);
  assert.deepEqual(profiles.map(p => !!p.air), [false, true, true, false]);
  assert.ok(profiles[0].rainScale < profiles[1].rainScale);
  assert.ok(profiles[3].rainScale < profiles[2].rainScale);
  assert.equal(ambienceFor({ sceneId: STREET, venueId: 'meridian-diner' }).key, 'meridian-diner');
  assert.equal(ambienceFor({ sceneId: 'constructor', venueId: 'toString' }).key, 'city');
});

test('real scene IDs crossfade a bounded three-voice bed, reusing the two buffers', () => {
  const { audio, ctx, sources, buffers } = fixture();
  assert.equal(audio.startAmbience({ sceneId: HOME, weather: { rain: 0.5 } }), 'stackhouse-interior');
  const homeBus = busOf(sources[0]);
  assert.deepEqual(homeBus.gain.events.at(-1), ['ramp', 1, 1.12]);
  assert.equal(audio.rainLevel, 0.12);
  assert.equal(sources.length, 3);
  ctx.currentTime = 2;
  assert.equal(audio.startAmbience({ sceneId: STREET }), 'chester-main-street');
  const streetBus = busOf(sources[3]);
  assert.deepEqual(homeBus.gain.events.slice(-3), [['cancel', 2], ['at', 1, 2], ['ramp', 0, 2.42]]);
  assert.deepEqual(streetBus.gain.events.at(-1), ['ramp', 1, 2.42]);
  assert.equal(sources[5].outputs.length, 2); // rain plus dry-air branch
  assert.equal(audio.rainLevel, 0.475);
  assert.equal(buffers.length, 2);
  assert.equal(sources[0].buffer, sources[3].buffer);
  assert.equal(sources[2].buffer, sources[5].buffer);

  ctx.currentTime = 2.1;
  audio.startAmbience({ sceneId: ROAD });
  assert.equal(homeBus.disconnected, true);
  assert.equal(sources[0].stops.at(-1), 0);
  assert.ok(Math.abs(streetBus.gain.events.at(-2)[1] - 0.1 / 0.42) < 1e-9);
  sources[3].onended();
  assert.equal(streetBus.disconnected, true);
  const roadBus = busOf(sources[6]);
  ctx.currentTime = 3;
  audio.startAmbience({ sceneId: APARTMENT, weather: { rain: 0.5 } });
  assert.equal(audio.rainLevel, 0.21);
  assert.equal(sources[11].outputs.length, 1);
  assert.equal(buffers.length, 2);
  assert.equal(roadBus.gain.events.at(-1)[1], 0);
  assert.equal(sources.length, 12);
  audio.dispose();
  assert.equal(roadBus.disconnected, true);
  assert.equal(busOf(sources[9]).disconnected, true);
  assert.equal(audio.rainLevel, 0);
});

test('same-place weather updates never allocate a new bed and disabling rain drives its gain to zero', () => {
  const { audio, sources } = fixture();
  audio.startAmbience({ sceneId: ROAD, weather: { rain: 1 } });
  const rain = sources[2].outputs[0].outputs[0].gain;
  assert.equal(rain.events.at(-1)[1], 0.18);
  audio.startAmbience({ sceneId: ROAD, weather: { rain: 0 } });
  assert.equal(audio.rainLevel, 0);
  assert.equal(rain.events.at(-1)[1], 0);
  assert.equal(sources.length, 3);
  audio.dispose();
});

test('opening with audio off is lazy and a scene change while muted restores only the latest destination', () => {
  const { audio, sources, created } = fixture(false);
  audio.startAmbience({ sceneId: HOME });
  assert.equal(created(), 0);
  assert.equal(audio.ambienceKey, null);
  audio.setMuted(false);
  assert.equal(created(), 1);
  assert.equal(audio.ambienceKey, 'stackhouse-interior');
  const homeBus = busOf(sources[0]);
  audio.setMuted(true);
  audio.startAmbience({ sceneId: STREET });
  audio.startAmbience({ sceneId: APARTMENT });
  assert.equal(homeBus.disconnected, true);
  assert.equal(sources.length, 3);
  assert.equal(audio.ambienceKey, null);
  audio.setMuted(false);
  assert.equal(audio.ambienceKey, '721-east-residential');
  assert.equal(sources.length, 6);
  audio.stopAmbience();
  audio.setMuted(true);
  audio.setMuted(false);
  assert.equal(audio.ambienceKey, null);
  assert.equal(sources.length, 6);
  audio.dispose();
});


test('garage occupancy uses the room footprint and holds through threshold jitter', () => {
  const { minX, maxZ } = HOME_ROOMS.find(room => room.id === 'garage');
  assert.equal(familyGarageAudibleAt(-6, -4.4), false); // bedroom
  assert.equal(familyGarageAudibleAt(11.4, 2.6), true); // parked spawn
  assert.equal(familyGarageAudibleAt(minX + 0.1, 3.25, false), false);
  assert.equal(familyGarageAudibleAt(minX + 0.3, 3.25, false), true);
  assert.equal(familyGarageAudibleAt(minX - 0.1, 3.25, true), true);
  assert.equal(familyGarageAudibleAt(minX - 0.3, 3.25, true), false);
  assert.equal(familyGarageAudibleAt(12, maxZ + 0.1, true), true);
  assert.equal(familyGarageAudibleAt(12, maxZ + 0.3, true), false); // driveway apron
  assert.equal(ambienceFor({ sceneId: STREET, familyGarage: true }).key, 'chester-main-street');
});

test('the in-scene garage bed crossfades, reuses buffers, and respects mute during movement', () => {
  const { audio, ctx, sources, buffers } = fixture();
  assert.equal(audio.startAmbience({ sceneId: HOME, weather: { rain: 0.5 } }), 'stackhouse-interior');
  ctx.currentTime = 2;
  const garage = { sceneId: HOME, familyGarage: true };
  assert.equal(audio.startAmbience(garage), 'stackhouse-garage');
  assert.equal(audio.rainLevel, 0.215);
  assert.deepEqual(busOf(sources[0]).gain.events.at(-1), ['ramp', 0, 2.42]);
  assert.deepEqual(busOf(sources[3]).gain.events.at(-1), ['ramp', 1, 2.42]);
  for (let i = 0; i < 20; i++) audio.startAmbience(garage);
  assert.equal(sources.length, 6);
  assert.equal(buffers.length, 2);
  audio.setMuted(true);
  audio.startAmbience({ sceneId: HOME });
  assert.equal(audio.ambienceKey, null);
  assert.equal(sources.length, 6);
  audio.setMuted(false);
  assert.equal(audio.ambienceKey, 'stackhouse-interior');
  assert.equal(sources.length, 9);
  assert.equal(buffers.length, 2);
  audio.dispose();
});
