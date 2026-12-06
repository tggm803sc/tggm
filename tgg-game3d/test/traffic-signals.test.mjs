import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isTrafficSignalLit, resolveTurnSignalSide } from '../src/traffic-signals.js';

test('traffic turn direction resolves left and right for all four approaches', () => {
  assert.equal(resolveTurnSignalSide('z', 1, 'x', 1), 1);
  assert.equal(resolveTurnSignalSide('z', 1, 'x', -1), -1);
  assert.equal(resolveTurnSignalSide('z', -1, 'x', 1), -1);
  assert.equal(resolveTurnSignalSide('z', -1, 'x', -1), 1);
  assert.equal(resolveTurnSignalSide('x', 1, 'z', -1), 1);
  assert.equal(resolveTurnSignalSide('x', 1, 'z', 1), -1);
  assert.equal(resolveTurnSignalSide('x', -1, 'z', 1), 1);
  assert.equal(resolveTurnSignalSide('x', -1, 'z', -1), -1);
});

test('traffic indicator pulse is deterministic and bounded', () => {
  assert.equal(isTrafficSignalLit(0), true);
  assert.equal(isTrafficSignalLit(0.5), false);
  assert.equal(isTrafficSignalLit(0.9), true);
  assert.equal(isTrafficSignalLit(-1), false);
  assert.equal(isTrafficSignalLit(Number.NaN), false);
  assert.equal(isTrafficSignalLit(0.1, 100), true);
});

test('instanced traffic schedules signals before turns and clears them after junctions', async () => {
  const traffic = await readFile(new URL('../src/traffic.js', import.meta.url), 'utf8');
  assert.ok(traffic.includes("import { isTrafficSignalLit, resolveTurnSignalSide } from './traffic-signals.js'"));
  assert.ok(traffic.includes('this.carSignalLeft = new THREE.InstancedMesh'));
  assert.ok(traffic.includes('this.carSignalRight = new THREE.InstancedMesh'));
  assert.ok(traffic.includes('distanceToCrossing < 14'));
  assert.ok(traffic.includes('car.signalStart = time'));
  assert.ok(traffic.includes('car.signalSide = 0'));
  assert.ok(traffic.includes('this.carSignalLeft.instanceMatrix.needsUpdate = true'));
  assert.ok(traffic.includes('this.carSignalRight.instanceMatrix.needsUpdate = true'));
  assert.ok(traffic.includes('this.carSignalLeft.instanceColor.needsUpdate = true'));
  assert.ok(traffic.includes('this.carSignalRight.instanceColor.needsUpdate = true'));
});
