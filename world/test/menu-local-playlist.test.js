import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalMenuPlaylist} from '../src/world/ui/menu-score.js';

test('local title songs can be selected live and keep the same independent volume', async () => {
 const opened=[], revoked=[];let gate=false, active;
 const playlist=createLocalMenuPlaylist({
  makeAudio:url=>active={url,paused:true,volume:0,play(){this.paused=false;opened.push([this.url,this.volume]);return Promise.resolve();},pause(){this.paused=true;},removeAttribute(){}},
  makeUrl:file=>file.name,revokeUrl:url=>revoked.push(url),canPlay:()=>gate,
 });
 const tracks=['one.mp3','two.mp3','three.mp3'].map(name=>({name,type:'audio/mpeg',size:10}));
 assert.equal(playlist.load([...tracks,{name:'notes.txt',type:'text/plain',size:10}]),3);
 assert.equal(await playlist.play(),false);
 assert.equal(playlist.select(2),true);
 assert.equal(playlist.snapshot().playing,false);
 assert.equal(playlist.select(-1),false);
 gate=true;
 playlist.setVolume(.32);
 assert.equal(await playlist.play(),true);
 playlist.setVolume(.22);
 assert.equal(active.volume,.22);
 assert.equal(await playlist.select(1),true);
 assert.equal(await playlist.next(),true);
 assert.deepEqual(opened,[['three.mp3',.32],['two.mp3',.22],['three.mp3',.22]]);
 assert.equal(playlist.setVolume(5),1);
 playlist.stop();
 assert.deepEqual(revoked,['three.mp3','two.mp3','three.mp3']);
 assert.equal(playlist.snapshot().playing,false);
 playlist.clear();
 assert.equal(playlist.snapshot().count,0);
});
