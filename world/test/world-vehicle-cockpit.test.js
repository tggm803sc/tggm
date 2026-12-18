import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { installDom } from './fixtures/headless-dom.js';
import { makeVan } from '../src/world/game/meshes.js';

const dom = installDom();
after(() => dom.restore());

test('the rebuilt cockpit has a sculpted dash, printed gauges and named assemblies', () => {
  const van = makeVan();
  assert.ok(van.getObjectByName('van-cockpit'), 'the cockpit module is mounted');
  assert.ok(van.getObjectByName('van-dashboard'), 'the dashboard group is kept');
  assert.ok(van.getObjectByName('van-vent-left') && van.getObjectByName('van-vent-right'), 'two dashboard vents');
  assert.ok(van.getObjectByName('van-door-card-left') && van.getObjectByName('van-door-card-right'), 'both door cards');
  assert.ok(van.getObjectByName('van-seat-left') && van.getObjectByName('van-seat-right'), 'both seats');
  assert.ok(van.getObjectByName('van-seatbelt-left') && van.getObjectByName('van-seatbelt-right'), 'both seatbelts');
  assert.ok(van.getObjectByName('van-dome-light'), 'the headliner has a dome light');
  assert.ok(van.getObjectByName('van-rearview-mirror'), 'the interior mirror is mounted');

  // The gauge faces are printed canvases, not empty circles.
  const speedFace = van.getObjectByName('van-gauge-speed')?.children[0];
  const fuelFace = van.getObjectByName('van-gauge-fuel')?.children[0];
  assert.ok(speedFace?.material?.map, 'the speed gauge has a printed face');
  assert.ok(fuelFace?.material?.map, 'the fuel gauge has a printed face');

  // The seat fabric and mirror glass are real material upgrades, not recolours.
  const seat = van.getObjectByName('van-seat-left');
  const fabric = [];
  seat.traverse((node) => {
    if (node.isMesh && node.material?.map) fabric.push(node);
  });
  assert.ok(fabric.length > 0, 'the seats use a fabric texture');

  let meshes = 0;
  van.traverse((node) => {
    if (node.isMesh) meshes += 1;
  });
  assert.ok(meshes > 100, `the cab is built from detailed geometry (${meshes} meshes)`);
});

test('each pedal exposes a contact anchor on the face nearest the driver', () => {
  const van = makeVan();
  van.updateMatrixWorld(true);
  const contacts = van.userData.pedalContacts;
  const controls = van.userData.controls;
  assert.ok(contacts?.brake && contacts?.accelerator, 'both pedal contacts exist');

  const world = (node) => node.getWorldPosition(new THREE.Vector3());
  const brakePad = world(controls.brakePedal);
  const brakeContact = world(contacts.brake);
  const acceleratorPad = world(controls.accelerator);
  const acceleratorContact = world(contacts.accelerator);

  assert.ok(brakeContact.z < brakePad.z, 'the brake contact faces the driver, not the engine bay');
  assert.ok(acceleratorContact.z < acceleratorPad.z, 'the accelerator contact faces the driver');
  assert.ok(Math.abs(brakeContact.z - brakePad.z) < 0.04, 'the brake contact sits on the pad face');
  assert.ok(Math.abs(acceleratorContact.z - acceleratorPad.z) < 0.04, 'the accelerator contact sits on the pad face');
  assert.ok(brakeContact.y >= brakePad.y, 'the contact is at or above the pad centre, where a toe presses');
  assert.equal(contacts.brake.parent, controls.brakePedal, 'the contact follows the moving brake pad');
  assert.equal(contacts.accelerator.parent, controls.accelerator, 'the contact follows the moving accelerator');
});
