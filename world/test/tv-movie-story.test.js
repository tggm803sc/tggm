import test from 'node:test';
import assert from 'node:assert/strict';
import {movieStoryPose,paintMovieStory,holdReducedMovieArtwork} from '../src/world/game/tv-movie-story.js';
import {tvProgramAt} from '../src/world/game/home-tv-program.js';
test('four original film scene IDs select bounded deterministic silent actors and road poses',()=>{
 for(const minute of [0,23,46,69]){
  const p=tvProgramAt(3,{day:0,hour:minute/60});
  assert.equal(movieStoryPose(0,p).scene,Math.floor(minute/23));
  const poses=Array.from({length:100},(_,f)=>movieStoryPose(f,p));
  assert.deepEqual(poses,Array.from({length:100},(_,f)=>movieStoryPose(f,p)));
  assert.ok(poses.some(x=>x.actors.some(a=>a.blink)));
  assert.ok(poses.some(x=>x.actors.some(a=>a.mouth>0)));
  assert.ok(poses.every(x=>x.roadPhase>=0&&x.roadPhase<1&&x.actors.every(a=>Math.abs(a.dx)<=.009&&Math.abs(a.dy)<=.012)));
 }
});
test('single texture pass retains bounded draw operations and restores transform',()=>{
 let stack=0,draws=0;
 const c=new Proxy({}, {get(_,k){if(k==='save')return ()=>stack++;if(k==='restore')return ()=>stack--;if(k==='createLinearGradient')return ()=>({addColorStop(){}});return ()=>draws++;},set(){return true}});
 paintMovieStory(c,160,90,42,tvProgramAt(3,{day:0,hour:1}));
 assert.equal(stack,0);assert.ok(draws>50&&draws<300);
});

test('same scene reduced frame retains art only; channel, scene, power and normal motion repaint',()=>{
 const a={reduced:true,frame:0,previousFrame:0,shot:3,programId:'movie-1-scene-0',paintedProgram:'movie-1-scene-0'};
 assert.equal(holdReducedMovieArtwork(a),true);
 for(const change of [{reduced:false},{frame:1},{previousFrame:1},{shot:4},{programId:'movie-1-scene-1'},{paintedProgram:null}])assert.equal(holdReducedMovieArtwork({...a,...change}),false);
});
