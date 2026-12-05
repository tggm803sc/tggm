import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const rain = await readFile(new URL('../src/rain.js', import.meta.url), 'utf8');
const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');

test('rain streaks respond to changing wind gusts', () => {
  assert.ok(rain.includes('this.windX = 3.2 + Math.sin(this.elapsed * 0.21) * 1.4'));
  assert.ok(rain.includes('this.windZ = -1.1 + Math.cos(this.elapsed * 0.16) * 0.8'));
  assert.ok(rain.includes('const gust = 1 + Math.sin(this.elapsed * 0.43 + index * 0.17) * 0.28'));
  assert.ok(rain.includes('const driftZ = this.windZ * 0.025 * gust'));
});

test('rain intensity can be bounded for mobile and desktop', () => {
  assert.ok(rain.includes('setIntensity(value = 1)'));
  assert.ok(rain.includes('THREE.MathUtils.clamp(Number(value) || 0, 0, 1)'));
  assert.ok(rain.includes('this.lines.visible = this.intensity > 0.01 && this.count > 0'));
  assert.ok(main.includes('rain.setIntensity(smallScreen ? 0.72 : 1)'));
});
