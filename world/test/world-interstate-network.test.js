import test from 'node:test';
import assert from 'node:assert/strict';
import {nodes,links,planInterstateRoute} from '../src/world/game/interstate-network.js';
test('Chester to Charlotte connects through I-77',()=>{const r=planInterstateRoute('chester','charlotte');assert.equal(r.segments[0].road,'SC-9');assert.ok(r.segments.some(e=>e.road==='I-77'));assert.equal(r.distance,r.segments.reduce((s,e)=>s+e.distance,0));});
test('all destinations reachable in both directions',()=>{for(const a of nodes)for(const b of nodes){const r=planInterstateRoute(a,b);assert.ok(r);assert.equal(r.distance,planInterstateRoute(b,a).distance);}});
test('valid edges and invalid destination rejection',()=>{for(const e of links){assert.ok(nodes.includes(e.a)&&nodes.includes(e.b)&&e.distance>0);}assert.throws(()=>planInterstateRoute('missing','chester'),RangeError);assert.equal(planInterstateRoute('chester','chester').distance,0);});
