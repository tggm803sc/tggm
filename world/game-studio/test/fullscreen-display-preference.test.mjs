import test from 'node:test';
import assert from 'node:assert/strict';
import {FULLSCREEN_PREFERENCE_KEY,prefersFullscreen,rememberFullscreen,fullscreenButtonLabel,toggleFullscreen,isFullscreen} from '../../src/world/fullscreen.js';
test('display intent is separate, corrupt storage is ignored, no persistence on reads',()=>{
 const m=new Map([['ordinary-career','protected']]);const s={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
 assert.equal(prefersFullscreen(s),false);assert.equal(m.size,1);
 assert.equal(rememberFullscreen(true,s),true);assert.equal(prefersFullscreen(s),true);assert.equal(m.get(FULLSCREEN_PREFERENCE_KEY),'on');
 assert.equal(fullscreenButtonLabel(false,true),'RESTORE FULL SCREEN');assert.equal(fullscreenButtonLabel(true,true),'EXIT FULL SCREEN');
 assert.equal(rememberFullscreen(false,s),true);assert.equal(prefersFullscreen(s),false);assert.equal(m.get('ordinary-career'),'protected');
 m.set(FULLSCREEN_PREFERENCE_KEY,'{"untrusted":true}');assert.equal(prefersFullscreen(s),false);
 assert.equal(prefersFullscreen({getItem(){throw Error('blocked');}}),false);
 assert.equal(rememberFullscreen(true,{setItem(){throw Error('blocked');}}),false);
});
test('Node/unsupported does not throw or pretend fullscreen',async()=>{
 assert.equal(isFullscreen(),false);assert.deepEqual(await toggleFullscreen(),{ok:false,reason:'unsupported'});
});
