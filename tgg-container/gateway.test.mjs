import {test} from 'node:test';import assert from 'node:assert/strict';import {planRoutes} from './gateway.mjs';
test('loopback-only route plan',()=>assert.equal(planRoutes([{path:'/hosting/',port:8080}])[0].target,'http://127.0.0.1:8080'));
test('reject arbitrary target and duplicate paths',()=>{assert.throws(()=>planRoutes([{path:'/hosting/',port:8080,target:'http://external'}]));assert.throws(()=>planRoutes([{path:'/a/',port:8080},{path:'/a/',port:8081}]))});
