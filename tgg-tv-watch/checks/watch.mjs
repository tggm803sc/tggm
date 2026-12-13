import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync('dist/index.html','utf8');
assert.doesNotMatch(html, /<iframe|localStorage|RTCPeerConnection|\/world\.html/);
const events = new Map(), originals = [];
function video() {
  const own = new Map();
  return {
    videoWidth:1280, canPlayType(){return 'probably';}, played:false, removed:false, paused:false,
    play(){ this.played=true; return Promise.resolve(); },
    pause(){ this.paused=true; },
    addEventListener(n,fn){own.set(n,fn);},
    removeEventListener(n){own.delete(n);},
    setAttribute(){},
    removeAttribute(){},
    remove(){this.removed=true;},
    dispatch(n){own.get(n)?.();},
  };
}
const active=video(), status={}, play={hidden:true,addEventListener(){}}, screen={appendChild(v){originals.push(v);}};
let marker={id:'e482dd2',ready:true,clip:'clips/e482dd2.mp4',sha256:'0'.repeat(64),alternate:'clips/e482dd2.webm',alternateSha256:'0'.repeat(64),updatedAt:'2026-12-13T20:00:00Z'};
let poll, pendingTimer;
runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],{
  Date,Promise,Error,
  document:{getElementById:n=>({current:active,screen,status,play})[n],createElement:n=>{assert.equal(n,'video');return video();}},
  fetch:async()=>({ok:true,json:async()=>marker}),
  setTimeout(fn){pendingTimer=fn;return 42;},clearTimeout(){},
  setInterval(fn){poll=fn;return 1;},
});
const flush=()=>new Promise(resolve=>setImmediate(resolve));
await flush();
assert.equal(active.played,true);
assert.match(status.textContent,/e482dd2/);
marker={...marker,id:'abcdef0',clip:'clips/abcdef0.mp4',alternate:'clips/abcdef0.webm',ready:false};
poll();await flush();
assert.equal(originals.length,0);
assert.equal(active.paused,false);
marker={...marker,ready:true};
poll();await flush();assert.equal(originals.length,1);
assert.equal(active.paused,false);
originals[0].dispatch('error');await flush();
assert.equal(originals[0].removed,true);
assert.equal(active.paused,false);
assert.match(status.textContent,/keeping this clip/);
poll();await flush();
pendingTimer();await flush();
assert.equal(active.paused,false);
assert.equal(originals[1].removed,true);
poll();await flush();
assert.equal(active.paused,false);
originals[2].dispatch('playing');await flush();
assert.equal(active.removed,true);
assert.match(status.textContent,/abcdef0/);
console.log('Clip fallback passed: not-ready, load error, and timeout kept the old clip; replacement switched only after playing.');
