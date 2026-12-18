import {test} from 'node:test';import assert from 'node:assert/strict';import {apartmentLayout,validateRoomRoutes} from './layout.mjs';
test('all four areas have clear routes',()=>assert.deepEqual(validateRoomRoutes(),{living:[],bedroom:[],kitchen:[],bathroom:[]}));
test('bedroom doorway obstruction is detected',()=>assert.ok(validateRoomRoutes({...apartmentLayout,items:[...apartmentLayout.items,{id:'door-block',x:6,z:1.4,w:.2,d:.8,h:2}]}).bedroom.includes('route-blocked:door-block')));
