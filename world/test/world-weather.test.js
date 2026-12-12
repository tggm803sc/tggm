import assert from 'node:assert/strict';
import test from 'node:test';
import {
  roadSurface,
  rainParticleCount,
  snowParticleCount,
  weatherAt,
  weatherBlock,
  weatherNotice,
  weatherSummary,
  WEATHER_BLOCK_HOURS,
  WEATHER_TYPES,
} from '../src/world/weather.js';
import { ambienceFor, ambienceRain, AMBIENCE_PROFILES } from '../src/world/ambience.js';

test('weather is deterministic and stays inside its ranges', () => {
  for (let day = 1; day <= 8; day += 1) {
    for (let hour = 0; hour < 24; hour += 0.5) {
      const a = weatherAt({ day, hour, seed: 17 });
      const b = weatherAt({ day, hour, seed: 17 });
      assert.deepEqual(a, b, `${day}/${hour} should be stable`);
      assert.ok(WEATHER_TYPES[a.id], `known weather id at ${day}/${hour}`);
      for (const key of ['rain', 'wetness', 'cloud', 'fog', 'wind', 'exposure', 'skyMix']) {
        assert.ok(Number.isFinite(a[key]), `${key} is numeric`);
      }
      assert.ok(a.rain >= 0 && a.rain <= 1, 'rain is a fraction');
      assert.ok(a.wetness >= 0 && a.wetness <= 1, 'wetness is a fraction');
      assert.ok(a.fog >= 0.8 && a.fog <= 1.7, 'fog stays readable');
    }
  }
});

test('weather transitions continuously across a block boundary', () => {
  let worst = 0;
  for (let day = 1; day <= 6; day += 1) {
    for (let hour = 0; hour < 23.95; hour += 0.25) {
      const a = weatherAt({ day, hour, seed: 23 });
      const b = weatherAt({ day, hour: hour + 0.01, seed: 23 });
      worst = Math.max(worst, Math.abs(a.rain - b.rain));
    }
  }
  assert.ok(worst < 0.02, `rain changed by ${worst} in a hundredth of an hour`);
});

test('roads stay wet after rain and dry through a clear block', () => {
  let found = null;
  for (let seed = 0; seed < 80 && !found; seed += 1) {
    for (let day = 1; day <= 20 && !found; day += 1) {
      const wetBlock = weatherBlock(day, 0, seed);
      const dryBlock = weatherBlock(day, 1, seed);
      if (wetBlock.rain > 0.4 && dryBlock.rain === 0) found = { seed, day };
    }
  }
  assert.ok(found, 'a rainy block followed by a dry block exists');
  const afterRain = weatherAt({ ...found, hour: WEATHER_BLOCK_HOURS + 1 });
  const later = weatherAt({ ...found, hour: WEATHER_BLOCK_HOURS + 4.5 });
  assert.equal(afterRain.id, 'clear');
  assert.ok(afterRain.wetness > 0.1, 'roads remember the rain');
  assert.ok(later.wetness < afterRain.wetness, 'roads dry when it stops');
});

test('a rainy transition keeps the blended condition in label, summary and toast', () => {
  let found = null;
  for (let seed = 0; seed < 100 && !found; seed += 1) {
    for (let day = 1; day <= 20 && !found; day += 1) {
      const leaving = weatherBlock(day, 0, seed);
      const arriving = weatherBlock(day, 1, seed);
      if (leaving.rain < 0.5 || arriving.rain > 0) continue;
      const weather = weatherAt({ day, hour: WEATHER_BLOCK_HOURS + 0.05, seed });
      if (weather.rain > 0.15) found = weather;
    }
  }
  assert.ok(found, 'a rain-to-dry transition exists');
  assert.equal(found.id, 'rain', 'still reports rain while the blended amount is falling');
  assert.equal(found.label, 'Rain');
  assert.match(weatherSummary(found), /^Rain · \d+% · roads \d+% wet$/);
  assert.equal(weatherNotice(found), `${weatherSummary(found)} · Midtown`);
});

test('condition, rain amount and summary agree at every sampled hour', () => {
  for (let seed = 0; seed < 40; seed += 1) {
    for (let day = 1; day <= 5; day += 1) {
      for (let hour = 0; hour < 24; hour += 0.25) {
        const weather = weatherAt({ day, hour, seed });
        const summary = weatherSummary(weather);
        assert.ok(summary.startsWith(weather.label), `${weather.label} names the summary`);
        if (weather.rain > 0.08) {
          assert.ok(['rain', 'storm'].includes(weather.id), `${weather.id} cannot hide ${weather.rain} rain`);
          assert.match(summary, /· \d+% · roads/);
        }
        if (weather.id === 'clear') assert.ok(weather.rain <= 0.08, 'clear means no meaningful rain');
        if (weather.wetness > 0.05 && weather.rain <= 0.08) {
          assert.doesNotMatch(summary, /· dry$/, 'wet roads are still reported as wet');
        }
      }
    }
  }
});

test('wet asphalt gets smoother, darker and more reflective', () => {
  const dry = roadSurface(0);
  const wet = roadSurface(1);
  assert.ok(wet.roughness < dry.roughness);
  assert.ok(wet.metalness > dry.metalness);
  assert.notEqual(wet.color, dry.color);
  assert.equal(wet.color, '#252e39');
});

test('rain particle budgets respect the render profile and the toggle', () => {
  assert.equal(rainParticleCount('pc', 0.8), 880);
  assert.equal(rainParticleCount('mobile', 0.8), 290);
  assert.equal(rainParticleCount('pc', 0.8, false), 0);
  assert.equal(rainParticleCount('pc', 0), 0);
  assert.ok(rainParticleCount('mobile', 1) < rainParticleCount('pc', 1));
});

test('every room resolves to its own ambience profile', () => {
  const venues = ['neon-room', 'the-current', 'vega-casting', 'the-vault', 'meridian-diner', 'crown-records', 'harborline', 'west-depot'];
  const keys = new Set(venues.map((venueId) => ambienceFor({ venueId }).key));
  assert.equal(keys.size, venues.length);
  assert.equal(ambienceFor({ sceneId: 'scene-district' }).key, 'city');
  assert.equal(ambienceFor({ sceneId: 'scene-studio' }).key, 'studio');
  assert.equal(ambienceFor({ venueId: 'unknown-room' }).key, 'city');
  assert.equal(ambienceFor({ venueId: 'the-vault' }).label, AMBIENCE_PROFILES['the-vault'].label);
});

test('rain ambience follows the weather and the effects toggle', () => {
  const profile = ambienceFor({ venueId: 'west-depot' });
  assert.equal(ambienceRain(profile, { rain: 0.5 }), 0.275);
  assert.equal(ambienceRain(profile, { rain: 0.5 }, { enabled: false }), 0);
  assert.equal(ambienceRain(profile, { rain: 0 }), 0);
});

test('weather summary names the condition and road wetness', () => {
  assert.match(weatherSummary({ id: 'rain', label: 'Rain', rain: 0.5, wetness: 0.7 }), /Rain · 50% · roads 70% wet/);
  assert.match(weatherSummary({ id: 'clear', label: 'Clear', rain: 0, wetness: 0 }), /Clear · dry/);
});

test('snow is a known weather type', () => {
  assert.ok(WEATHER_TYPES.snow);
  assert.equal(WEATHER_TYPES.snow.label, 'Snow');
  assert.equal(WEATHER_TYPES.snow.rain, 0);
  assert.ok(WEATHER_TYPES.snow.snow > 0);
});

test('snow weather is deterministic and stays inside its ranges', () => {
  for (let day = 1; day <= 8; day += 1) {
    for (let hour = 0; hour < 24; hour += 0.5) {
      const a = weatherAt({ day, hour, seed: 41 });
      const b = weatherAt({ day, hour, seed: 41 });
      assert.deepEqual(a, b, `${day}/${hour} should be stable`);
      assert.ok(WEATHER_TYPES[a.id], `known weather id at ${day}/${hour}`);
      if (a.id === 'snow') {
        assert.ok(a.snow > 0, 'snow block carries snow intensity');
        assert.equal(a.rain, 0, 'snow block has no rain');
        assert.ok(a.snow <= 1, 'snow is a fraction');
      }
    }
  }
});

test('snow particle budgets respect the render profile and the toggle', () => {
  assert.equal(snowParticleCount('pc', 0.8), 560);
  assert.equal(snowParticleCount('mobile', 0.8), 190);
  assert.equal(snowParticleCount('pc', 0.8, false), 0);
  assert.equal(snowParticleCount('pc', 0), 0);
  assert.ok(snowParticleCount('mobile', 1) < snowParticleCount('pc', 1));
});

test('snowy roads are lighter, rougher and less reflective than dry asphalt', () => {
  const dry = roadSurface(0);
  const snowy = roadSurface(0, 1);
  assert.ok(snowy.roughness > dry.roughness, 'snow roughens the road');
  assert.ok(snowy.metalness <= dry.metalness, 'snow dulls reflections');
  assert.notEqual(snowy.color, dry.color, 'snow lightens the road');
  assert.equal(snowy.snow, 1);
});

test('snow summary names the condition', () => {
  assert.match(weatherSummary({ id: 'snow', label: 'Snow', snow: 0.7, wetness: 0 }), /^Snow/);
});
