import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGameplayRenderer } from '../src/world/game/engine.js';
test('mobile WebGL retries once without MSAA on a rejected requested context',()=>{
 const xs=[]; const renderer={};
 assert.equal(createGameplayRenderer(x=>{xs.push(x);if(xs.length===1)throw new Error('Error creating WebGL context.');return renderer;},{antialias:true,mobile:true}),renderer);
 assert.deepEqual(xs,[{antialias:true,powerPreference:'high-performance',alpha:false},{antialias:false,powerPreference:'low-power',alpha:false}]);
});
test('desktop context failures and unrelated mobile errors are not retried',()=>{
 for(const [mobile,msg] of [[false,'Error creating WebGL context.'],[true,'unrelated renderer error']]){
  let calls=0; assert.throws(()=>createGameplayRenderer(()=>{calls++;throw new Error(msg);},{antialias:false,mobile}),new RegExp(msg));assert.equal(calls,1);
 }
});
