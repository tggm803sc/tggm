import test from 'node:test';
import assert from 'node:assert/strict';
import { SOUTH_CORRIDOR, SOUTH_CORRIDOR_GATES, SOUTH_CORRIDOR_REFERENCES } from '../src/world/life/south-corridor.js';
import { SC_LINKS, scPlace, scVisitAction } from '../src/world/life/south-carolina-region.js';
import { CORRIDOR } from '../src/world/life/travel.js';
test('southbound sequence, separate route identity, and honest closed travel gates',()=>{
 assert.equal(SOUTH_CORRIDOR.from,'chester');assert.equal(SOUTH_CORRIDOR.to,'columbia');
 assert.equal(SOUTH_CORRIDOR.status,'under-construction');
 assert.notEqual(SOUTH_CORRIDOR.id,CORRIDOR.id);
 const exits=SOUTH_CORRIDOR_GATES.filter(g=>g.exit!==null).map(g=>g.exit);
 assert.deepEqual(exits,[65,62,55,32,24,16]);
 assert.equal(new Set(SOUTH_CORRIDOR_GATES.map(g=>g.id)).size,SOUTH_CORRIDOR_GATES.length);
 assert.equal(scPlace('columbia').status,'planned');
 assert.equal(scVisitAction('columbia').kind,'blocked');
 assert.equal(SC_LINKS.find(x=>x.a==='chester'&&x.b==='columbia').status,'planned');
 assert.ok(SOUTH_CORRIDOR_REFERENCES.every(x=>new URL(x).hostname.endsWith('scdot.org')));
 assert.equal(SOUTH_CORRIDOR_GATES.at(-1).kind,'arrival');
});
