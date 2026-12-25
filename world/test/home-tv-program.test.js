import test from 'node:test';
import assert from 'node:assert/strict';
import {HOME_TV_CHANNELS,normalizeTvClock,tvProgramAt,tvGuide} from '../src/world/game/home-tv-program.js';
test('six original stations and bounded game clock, not wall clock',()=>{
 assert.equal(HOME_TV_CHANNELS.length,6);assert.equal(new Set(HOME_TV_CHANNELS).size,6);
 assert.deepEqual(normalizeTvClock({day:-1,hour:Infinity}),{day:0,minute:0,clock:'00:00',rain:false});
 assert.equal(normalizeTvClock({day:2,hour:24.5}).clock,'00:30');assert.equal(normalizeTvClock({hour:-1}).clock,'23:00');
 assert.throws(()=>tvProgramAt(6,{}));assert.throws(()=>tvProgramAt(-1,{}));
});
test('original movie schedule and now/next guide advance at the expected in-game boundaries',()=>{
 const a=tvProgramAt(3,{day:0,hour:0}),b=tvProgramAt(3,{day:0,hour:.5}),c=tvProgramAt(3,{day:0,hour:1.5});
 assert.equal(a.program,b.program);assert.notEqual(a.detail,b.detail);assert.equal(a.next,c.program);
 assert.equal(a.source,'IN-GAME · FICTIONAL');
 const guide=tvGuide({day:0,hour:0});assert.deepEqual(guide.map(c=>c.title),HOME_TV_CHANNELS);assert.ok(guide.every(c=>c.program&&c.next));
});
test('news and weather are explicitly fictional, linked to the game-time issue',()=>{
 const a=tvProgramAt(4,{day:3,hour:8,rain:0}),b=tvProgramAt(4,{day:3,hour:8+5/60,rain:.4});
 assert.notEqual(a.program,b.program);assert.match(a.detail,/dry/);assert.match(b.detail,/rain/);assert.match(b.detail,/fictional/);assert.equal(b.clock,'08:05');
});
test('synthetic scoreboard deterministically advances each game minute, then resets for next fixture',()=>{
 const clock=minute=>({day:2,hour:minute/60});
 const a=tvProgramAt(5,clock(9)),b=tvProgramAt(5,clock(10)),c=tvProgramAt(5,clock(40));
 assert.deepEqual(a,tvProgramAt(5,clock(9)));assert.equal(a.score.quarter,1);assert.equal(b.score.quarter,2);assert.ok(b.score.homeScore>a.score.homeScore);assert.ok(b.score.awayScore>=a.score.awayScore);
 assert.equal(c.score.homeScore,0);assert.equal(c.score.awayScore,0);assert.equal(c.score.matchMinute,0);assert.notEqual(c.programId,a.programId);
});
