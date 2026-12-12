import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createStudiosBlockout} from '../src/world/game/studios-blockout.js';
test('studio blockout creates actual meshes and collision bounds',()=>{const asset=createStudiosBlockout();assert.equal(asset.group.children.length,16);assert.equal(asset.colliders.length,15);assert.ok(asset.group.children.every(m=>m.isMesh));assert.ok(asset.colliders.some(c=>c.id==='bed'));asset.dispose();assert.equal(asset.group.children.length,0)});
