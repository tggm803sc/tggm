import test from 'node:test';
import assert from 'node:assert/strict';
import { airportTyreSurfaceAt } from '../src/world/game/airport.js';
test('preview sampler respects airport asphalt, opaque concrete overlays, and unknown edges',()=>{
  assert.equal(airportTyreSurfaceAt(7,1),'asphalt');
  assert.equal(airportTyreSurfaceAt(11,1),'concrete');
  assert.equal(airportTyreSurfaceAt(-64,48),'concrete','concrete overlays a service road at this spot');
  assert.equal(airportTyreSurfaceAt(-35,48),'asphalt');
  assert.equal(airportTyreSurfaceAt(500,500),null);
  assert.equal(airportTyreSurfaceAt(NaN,0),null);
});