import test from 'node:test';
import assert from 'node:assert/strict';
import {assessTarget,browserTargetHint} from '../src/graphics/target-advisor.js';

test('existing PC and Android limits differ for a measured asset',()=>{
 const stats={triangles:60000,drawCalls:22,bytes:1900000,textures:{count:1,maxSize:1024,list:[{width:1024,height:512}]}};
 assert.equal(assessTarget(stats,'pc').status,'within');
 const phone=assessTarget(stats,'mobile');
 assert.equal(phone.status,'over');
 assert.deepEqual(phone.rows.filter(r=>r.state==='over').map(r=>r.id),['triangles','drawCalls','texture','bytes']);
 assert.equal(phone.recommendations.length,4);
});

test('unknown and partially decoded measurements are not passes',()=>{
 const base={triangles:4,drawCalls:1,bytes:3400};
 assert.equal(assessTarget({...base,textures:{count:0,maxSize:0}},'mobile').status,'within');
 assert.equal(assessTarget({...base,textures:{count:2,maxSize:256,list:[{width:256,height:256},{width:0,height:0}]}},'mobile').status,'unknown');
 assert.equal(assessTarget(null,'pc').status,'unknown');
 assert.throws(()=>assessTarget(base,'__proto__'),/Unknown target/);
});

test('local browsing hints are suggestions with unknown-platform fallback',()=>{
 assert.equal(browserTargetHint({platform:'Android'}).profile,'mobile');
 assert.equal(browserTargetHint({compactTouch:true}).profile,'mobile');
 assert.equal(browserTargetHint({platform:'Windows'}).profile,'pc');
 assert.match(browserTargetHint().label,/unknown/);
});
