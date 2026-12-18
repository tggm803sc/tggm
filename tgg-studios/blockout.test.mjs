import {test} from 'node:test';import assert from 'node:assert/strict';import {exportBlockout} from './blockout.mjs';import {apartmentLayout} from './layout.mjs';
test('exports sixteen metric meshes with valid indices',()=>{const s=exportBlockout();assert.equal(s.match(/^o /gm).length,16);assert.equal(s.match(/^v /gm).length,128);assert.equal(s.match(/^f /gm).length,96);for(const l of s.split('\n').filter(l=>l.startsWith('f ')))for(const i of l.slice(2).split(' ').map(Number))assert.ok(i>=1&&i<=128)});
test('invalid blockout cannot export',()=>assert.throws(()=>exportBlockout({...apartmentLayout,route:[[5,6],[5,0]] ,items:[...apartmentLayout.items,{id:'obstacle',x:4.8,z:4,w:.4,d:.4,h:1}]})));

test('entry opening remains between south wall segments',()=>{const s=exportBlockout();assert.match(s,/o wall-south-left\nusemtl wall\nv 0 0 7\nv 4.4 0 7/);assert.match(s,/o wall-south-right\nusemtl wall\nv 5.6000000000000005 0 7|o wall-south-right\nusemtl wall\nv 5.6 0 7/)});
