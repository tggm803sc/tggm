/**
 * Static batching has to cut draw calls without touching anything that moves,
 * is found by name, or must keep its own draw order. These tests pin the rules
 * on a synthetic scene so a future change cannot quietly merge a door leaf.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { batchStaticScene, materialSignature } from '../src/world/game/static-batch.js';

function batches(root) {
  const found = [];
  root.traverse((node) => { if (node.userData?.tggBatch) found.push(node); });
  return found;
}

function box(name, material, x = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
  mesh.name = name;
  mesh.position.x = x;
  return mesh;
}

test('unnamed static meshes with one appearance become one batch', () => {
  const root = new THREE.Group();
  const shared = new THREE.MeshStandardMaterial({ color: '#808080' });
  for (let i = 0; i < 5; i += 1) root.add(box('', shared, i));
  const result = batchStaticScene(root);
  assert.equal(result.before, 5);
  assert.equal(result.after, 1);
  assert.equal(result.batches, 1);
  assert.equal(result.merged, 5);
  const batch = batches(root)[0];
  assert.ok(batch);
  assert.equal(batch.geometry.getAttribute('position').count, 5 * 36);
});

test('named, transparent, dynamic and child-bearing meshes are never merged', () => {
  const root = new THREE.Group();
  const shared = new THREE.MeshStandardMaterial({ color: '#808080' });
  root.add(box('', shared, 0));
  root.add(box('', shared, 1));
  const named = box('apartment-bed-duvet', shared, 2);
  const glass = box('', new THREE.MeshStandardMaterial({ color: '#808080', transparent: true }), 3);
  const dynamic = box('', shared, 4);
  dynamic.userData.dynamic = true;
  const parent = box('', shared, 5);
  parent.add(box('', shared, 6));
  root.add(named, glass, dynamic, parent);

  batchStaticScene(root);
  assert.equal(named.parent, root, 'a named mesh keeps its place');
  assert.equal(glass.parent, root, 'a transparent mesh keeps its draw order');
  assert.equal(dynamic.parent, root, 'a dynamic mesh is not baked');
  assert.equal(parent.children.length, 1, 'a mesh with children keeps them');
});

test('a door group keeps every part that must swing with the leaf', () => {
  const root = new THREE.Group();
  const shared = new THREE.MeshStandardMaterial({ color: '#808080' });
  const door = new THREE.Group();
  door.name = 'door-front-entrance';
  door.userData = { id: 'front-entrance', open: 0 };
  door.add(box('', shared), box('', shared));
  root.add(door, box('', shared, 4), box('', shared, 5));

  batchStaticScene(root);
  assert.equal(door.children.length, 2, 'door parts stay in the door');
  assert.equal(batches(root).length, 1);
});

test('a protected material is left alone', () => {
  const root = new THREE.Group();
  const road = new THREE.MeshStandardMaterial({ color: '#202020' });
  const other = new THREE.MeshStandardMaterial({ color: '#808080' });
  root.add(box('', road, 0), box('', road, 1), box('', other, 2), box('', other, 3));
  const result = batchStaticScene(root, { protectMaterials: [road] });
  assert.equal(result.merged, 2, 'only the unprotected pair merges');
  assert.equal(root.children.filter((node) => node.material === road).length, 2);
});

test('named props merge when the scene asks, and each name keeps an anchor', () => {
  const root = new THREE.Group();
  const shared = new THREE.MeshStandardMaterial({ color: '#808080' });
  const duvet = box('apartment-bed-duvet', shared, 0);
  duvet.position.y = 0.6;
  const throwBlanket = box('apartment-bed-throw', shared, 1);
  root.add(duvet, throwBlanket);

  const result = batchStaticScene(root, { mergeNamed: true });
  assert.equal(result.batches, 1);
  assert.equal(result.named, 2, 'both named props are recorded as merged');
  assert.equal(result.after, 1, 'the two props are one mesh');
  assert.equal(result.anchors, 2);
  assert.equal(duvet.parent, null, 'the source mesh left the graph');

  const anchor = root.getObjectByName('apartment-bed-duvet');
  assert.ok(anchor, 'the merged prop is still found by name');
  assert.equal(anchor.userData.mergedInto, 'batch-surface-0');
  assert.equal(anchor.position.x, 0);
  assert.equal(anchor.position.y, 0.6, 'the anchor sits where the prop was');
  const bounds = anchor.userData.mergedBounds;
  assert.ok(bounds && bounds.maxX - bounds.minX > 0.9, 'the anchor records the prop geometry box');
});

test('keepNames holds a named prop back as a real mesh', () => {
  const root = new THREE.Group();
  const shared = new THREE.MeshStandardMaterial({ color: '#808080' });
  const ceiling = box('apartment-ceiling-lobby', shared, 0);
  root.add(ceiling, box('apartment-bed-duvet', shared, 1), box('apartment-bed-throw', shared, 2));

  batchStaticScene(root, { mergeNamed: true, keepNames: [/^apartment-ceiling-/] });
  assert.equal(ceiling.parent, root, 'a kept name stays a real mesh');
  assert.equal(ceiling.isMesh, true);
  assert.equal(root.getObjectByName('apartment-bed-duvet').userData.tggMerged, true);
});

test('the signature ignores material instance identity but not appearance', () => {
  const a = new THREE.MeshStandardMaterial({ color: '#808080', roughness: 0.5 });
  const b = new THREE.MeshStandardMaterial({ color: '#808080', roughness: 0.5 });
  const c = new THREE.MeshStandardMaterial({ color: '#808080', roughness: 0.6 });
  assert.equal(materialSignature(a), materialSignature(b));
  assert.notEqual(materialSignature(a), materialSignature(c));
});
