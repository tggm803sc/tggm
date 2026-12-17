import {test} from 'node:test';
import assert from 'node:assert/strict';
import {apartmentLayout,validateLayout} from './layout.mjs';
test('proposed furniture and route clear',()=>assert.deepEqual(validateLayout(apartmentLayout),[]));
test('blocked route rejected',()=>assert.ok(validateLayout({...apartmentLayout,items:[...apartmentLayout.items,{id:'block',x:4.7,z:4,w:0.6,d:0.6,h:1}]}).includes('route-blocked:block')));
test('overlap and bounds rejected',()=>{const errors=validateLayout({...apartmentLayout,items:[...apartmentLayout.items,{id:'bad',x:-1,z:0,w:3,d:1,h:1}]});assert.ok(errors.includes('bounds:bad'));assert.ok(errors.includes('overlap:sofa:bad'))});
