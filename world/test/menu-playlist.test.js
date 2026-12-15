import test from 'node:test';
import assert from 'node:assert/strict';
import { createMenuPlaylist } from '../src/world/ui/menu-score.js';

class Media extends EventTarget {
  src = '';
  plays = [];
  pauses = 0;
  play() { this.plays.push(this.src); return Promise.resolve(); }
  pause() { this.pauses++; }
  removeAttribute(name) { assert.equal(name, 'src'); this.src = ''; }
  load() {}
}

function fixture() {
  const audio = new Media();
  const made = [], revoked = [], events = [];
  const api = createMenuPlaylist({
    audio, urls: {
      createObjectURL(file) { made.push(file.name); return 'blob:local-' + made.length; },
      revokeObjectURL(url) { revoked.push(url); },
    }, score: {
      start() { events.push('built-in'); },
      stop() { events.push('local track'); },
      setVolume(n) { events.push(n); },
    },
  });
  const songs = ['First.mp3','Second.wav'].map(name => ({ name, type: 'audio/wav', size: 64 }));
  return { api, audio, made, revoked, songs, events };
}

test('local files switch while playing, end advances and volume does not change the track', () => {
  const {api,audio,songs,made,revoked,events} = fixture();
  api.mount(true); api.add(songs);
  assert.deepEqual(api.state().titles,['First','Second']);
  assert.deepEqual(audio.plays,['blob:local-1']);
  api.pick(1); api.setVolume(.22);
  assert.deepEqual(made,['First.mp3','Second.wav']);
  assert.equal(audio.src,'blob:local-2');
  assert.equal(audio.volume,.22);
  assert.equal(events.at(-1),.22);
  audio.dispatchEvent(new Event('ended'));
  assert.equal(api.state().index,0);
  assert.deepEqual(revoked,['blob:local-1','blob:local-2']);
});

test('leaving the title menu unloads local audio; returning never autoplays', () => {
  const {api,audio,songs,revoked,events} = fixture();
  api.mount(true); api.add(songs);
  api.leave();
  assert.equal(audio.src,'');
  assert.equal(api.state().requested,false);
  assert.deepEqual(revoked,['blob:local-1']);
  api.mount(true);
  assert.equal(audio.plays.length,1);
  assert.equal(api.state().titles.length,2);
  api.clear();
  assert.equal(events.at(-1),'built-in');
});

test('global Sound off and non-audio selection do not start playback', () => {
  const {api,audio,songs,made} = fixture();
  api.mount(false);
  api.add([{name:'document.html', type:'text/html',size:64}]);
  assert.equal(api.state().titles.length,0);
  api.add(songs); api.toggle();
  assert.equal(made.length,0);
  assert.deepEqual(audio.plays,[]);
  api.mount(true); api.toggle();
  assert.equal(audio.plays.length,1);
  api.toggle(); api.pick(1);
  assert.equal(audio.plays.length,1);
});
