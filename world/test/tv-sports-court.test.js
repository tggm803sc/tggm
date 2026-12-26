import test from 'node:test';
import assert from 'node:assert/strict';
import {sportsCourtPose,paintSportsCourt,holdReducedSportsArtwork} from '../src/world/game/tv-sports-court.js';
import {tvProgramAt} from '../src/world/game/home-tv-program.js';
test('original six fictional athletes and ball animate deterministically, fixtures select three palettes',()=>{
 const indices=new Set();
 for(const minute of [0,40,80]){
  const p=tvProgramAt(5,{day:0,hour:minute/60}),a=sportsCourtPose(0,p),b=sportsCourtPose(8,p);
  indices.add(a.fixtureIndex);assert.equal(a.players.length,6);assert.equal(a.players.filter(x=>x.team===0).length,3);
  assert.deepEqual(a,sportsCourtPose(0,p));assert.notDeepEqual(a.players,b.players);assert.notDeepEqual(a.ball,b.ball);
  assert.ok(a.players.every(x=>x.x>.1&&x.x<.9&&x.y>.4&&x.y<.65));
 }
 assert.equal(indices.size,3);
});
test('one court texture pass has bounded drawing and restores transform stack',()=>{
 let stack=0,draws=0;const c=new Proxy({},{get(_,k){if(k==='save')return ()=>stack++;if(k==='restore')return ()=>stack--;return ()=>draws++;},set(){return true}});
 paintSportsCourt(c,160,90,8,tvProgramAt(5,{day:0,hour:0}));
 assert.equal(stack,0);assert.ok(draws>50&&draws<550);
});
test('only identical existing reduced fixture art is kept while score and clock refresh',()=>{
 const a={reduced:true,frame:0,previousFrame:0,shot:5,programId:'sports-3-12',paintedProgram:'sports-3-12'};
 assert.equal(holdReducedSportsArtwork(a),true);
 for(const change of [{reduced:false},{frame:1},{previousFrame:1},{shot:4},{programId:'sports-3-13'},{paintedProgram:null}])assert.equal(holdReducedSportsArtwork({...a,...change}),false);
});
