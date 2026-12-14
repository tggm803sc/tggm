import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCorridorTrafficCar } from '../src/world/game/corridor-traffic-car.js';

test('I-77 cars and trucks have grounded tires and correctly oriented lights within collider dimensions', () => {
  for (const truck of [false,true]) {
    const car = createCorridorTrafficCar('#8c4a45', truck);
    const b = new THREE.Box3().setFromObject(car);
    assert.ok(Math.abs(b.min.y) < .0001);
    assert.ok(b.max.x <= (truck ? 1.3 : 1.05));
    assert.ok(b.max.z <= (truck ? 3.4 : 2.25));
    assert.ok(b.min.z >= (truck ? -3.4 : -2.25));
    assert.ok(b.max.y <= (truck ? 2.8 : 1.5));
    assert.equal(car.children.length, truck ? 7 : 6);
    for (const [key, direction] of [['headlights',1], ['taillights',-1]]) {
      const lamps = car.getObjectByName('i77-traffic-' + key);
      const bounds = new THREE.Box3().setFromObject(lamps);
      assert.ok(direction * bounds.getCenter(new THREE.Vector3()).z > 2);
      assert.ok(lamps.material.emissiveIntensity > 0);
    }
  }
});
