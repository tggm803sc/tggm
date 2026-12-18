import assert from 'node:assert/strict';
import test from 'node:test';
import { PAD } from '../src/world/game/controller.js';
import { createStreetballXboxInput, rumbleStreetballShot } from '../src/world/ui/streetball-court.js';
import { createPhotoXboxInput } from '../src/world/ui/photo-mode.js';
import { createStreetballGame, stepStreetballGame } from '../src/world/streetball.js';

function pad({held=[],axes=[0,0,0,0],triggers={},index=0}={}){
 const buttons=Array.from({length:16},(_,i)=>({pressed:held.includes(i),value:held.includes(i)?1:0}));
 for(const [i,value] of Object.entries(triggers))buttons[i]={pressed:value>.5,value};
 return {index,connected:true,axes,buttons};
}
const actor=game=>game.actors.find(p=>p.id===game.playerId);
const fresh=()=>createStreetballGame({courtId:'chester',mode:'3v3',seed:65});

test('menu A does not shoot; the next actual Xbox hold and release advances the 3v3 shot engine',()=>{
 const read=createStreetballXboxInput();
 let game=fresh();
 const a=pad({held:[PAD.A]});
 game=stepStreetballGame(game,read(a,game.possession),.08);
 assert.equal(game.shot.meter,0);
 game=stepStreetballGame(game,read(pad(),game.possession),.08);
 assert.equal(game.stats.shots,0);
 for(let i=0;i<6;i++)game=stepStreetballGame(game,read(a,game.possession),.06);
 assert(game.shot.active&&game.shot.meter>.25);
 assert.equal(game.stats.shots,0,'Holding alone cannot launch.');
 game=stepStreetballGame(game,read(pad(),game.possession),.02);
 assert.equal(game.stats.shots,1);
 assert.equal(game.flight?.kind,'shot');
 const before=game.lastEvent;
 let resolved=false;
 for(let i=0;i<40;i++){
  game=stepStreetballGame(game,read(pad(),game.possession),.03);
  if(game.lastEvent!==before&&['basket','miss'].includes(game.lastEvent?.kind)){resolved=true;break;}
 }
 assert(resolved,'Rim feedback is emitted only on real made or missed shots.');
});

test('3v3 analog and D-pad bounds, actual dribble and pass, and separate defensive steal',()=>{
 const read=createStreetballXboxInput();
 let game=fresh();
 read(pad(),game.possession);
 const before=actor(game);
 let controls=read(pad({axes:[.70,-.57,0,0]}),game.possession);
 assert.ok(controls.moveX < -.48 && controls.moveX > -.57);
 assert.ok(controls.moveZ > .60 && controls.moveZ < .70);
 assert.ok(Math.abs(controls.moveX / controls.moveZ - (-.57/.70)) < 1e-9);
 game=stepStreetballGame(game,controls,.05);
 assert(actor(game).x<before.x&&actor(game).z>before.z);
 controls=read(pad({held:[PAD.DOWN,PAD.LEFT,PAD.X]}),game.possession);
 assert(controls.moveX===1&&controls.moveZ===-1&&controls.dribble);
 game=stepStreetballGame(game,controls,.04);
 assert(game.dribbleCooldown>0);
 game=stepStreetballGame(game,read(pad({held:[PAD.Y]}),game.possession),.04);
 assert.equal(game.stats.passes,1);
 assert.equal(game.flight?.kind,'pass');
 assert.equal(read(pad({held:[PAD.B]}),'home').steal,false);
 assert.equal(read(pad({held:[PAD.B]}),'away').steal,false,'No free steal when possession changes while B is held.');
 read(pad(),'away');
 game=fresh();game.possession='away';
 const rival=game.actors.find(p=>p.team==='away');
 rival.x=actor(game).x; rival.z=actor(game).z+.25;
 game.ball.ownerId=rival.id;
 controls=read(pad({held:[PAD.B]}),game.possession);
 assert(controls.steal&&controls.back);
 game=stepStreetballGame(game,controls,.01);
 assert(game.stealCooldown>0,'B invokes the actual possession/distance-tested steal path.');
 read(pad(),game.possession);
 assert(read(pad({held:[PAD.START]}),game.possession).pause);
 assert(read(pad({held:[PAD.A]}),game.possession).confirm);
});

test('Photo right stick and analog triggers give frame-independent orbit/zoom and ignore held open buttons',()=>{
 const read=createPhotoXboxInput();
 assert.equal(read(pad({held:[PAD.A,PAD.Y]}),1/60).activate,false);
 assert.equal(read(pad({held:[PAD.A,PAD.Y]}),1/60).grid,false);
 read(pad(),1/60);
 assert.equal(read(pad({held:[PAD.A]}),1/60).activate,true);
 assert.equal(read(pad({held:[PAD.A,PAD.X]}),1/60).activate,false);
 const move=pad({axes:[.7,.6,-.5,.25],triggers:{[PAD.LT]:.78,[PAD.RT]:.28}});
 const a=read(move,.016),b=read(move,.032);
 for(const axis of ['yaw','pitch','distance'])assert(Math.abs(2*a[axis]-b[axis])<1e-9);
 assert(a.yaw>0&&a.pitch<0&&a.distance>0,'RT closes in, LT zooms out while right stick orbits.');
 const centered=read(pad({axes:[.8,.9,.03,-.03]}),1/60);
 assert.deepEqual([centered.yaw,centered.pitch,centered.distance],[0,0,0]);
 assert.equal(read(pad({held:[PAD.START]}),1/60).exit,true);
 read(pad(),1/60);
 assert.equal(read(pad({held:[PAD.B]}),1/60).exit,true);
 read(null,1/60);
 assert.equal(read(pad({index:2,held:[PAD.B]}),1/60).exit,false,'Reconnect is not a synthetic button edge.');
});

test('a missed shot leaves a live rebound for Xbox A, and holding through possession never charges a shot',()=>{
 const read=createStreetballXboxInput(), a=pad({held:[PAD.A]});
 let game=fresh();
 const jordan=actor(game);
 jordan.x=0; jordan.z=11.8;
 game.possession='away';
 game.flight={kind:'shot',shooterId:'away-0',team:'away',from:{x:0,z:8},
   to:{x:0,z:12.7},duration:.65,remaining:.01,made:false,points:1};
 game.ball={ownerId:null,x:0,z:12.7,height:3.05};
 const oldGame=game;
 read(pad(),game);
 game=stepStreetballGame(game,read(pad({held:[PAD.X]}),game),.02);
 assert.equal(game.ball.ownerId,null);
 assert.equal(game.rebound.shotTeam,'away');
 assert.equal(game.lastShotResult.made,false);
 assert.equal(oldGame.rebound,null,'new loose ball never mutates the prior snapshot');
 const mapped=read(a,game);
 assert.ok(mapped.rebound&&!mapped.shoot);
 game=stepStreetballGame(game,mapped,.03);
 for(let i=0;i<10&&game.rebound;i++)game=stepStreetballGame(game,read(a,game),.03);
 assert.equal(game.ball.ownerId,'jordan');
 assert.equal(game.stats.rebounds,1);
 assert.equal(game.stats.defensiveStops,1);
 assert.equal(game.playerGesture?.kind,'rebound');
 assert.equal(read(a,game).shoot,false);
 game=stepStreetballGame(game,read(a,game),.05);
 assert.equal(game.shot.active,false);
 game=stepStreetballGame(game,read(pad(),game),.02);
 assert.equal(game.stats.shots,0);
 assert.equal(read(a,game).shoot,true,'next deliberate A press is a normal shot');
});

test('a distant A cannot claim the ball; keyboard/touch misses retain the automatic possession check',()=>{
 const core=fresh();
 core.flight={kind:'shot',shooterId:'away-0',team:'away',from:{x:0,z:8},
   to:{x:0,z:12.7},duration:.65,remaining:.01,made:false,points:1};
 core.ball={ownerId:null,x:0,z:12.7,height:3.05};
 const fallback=stepStreetballGame(core,{},.02);
 assert.equal(fallback.rebound,null);
 assert.equal(fallback.ball.ownerId,'jordan');
 let manual=stepStreetballGame(core,{manualRebound:true},.02);
 manual=stepStreetballGame(manual,{manualRebound:true,rebound:true},.10);
 assert.equal(manual.ball.ownerId,null);
 assert.equal(manual.stats.rebounds,0);
 for(let i=0;i<14&&manual.rebound;i++)manual=stepStreetballGame(manual,{manualRebound:true,rebound:true},.10);
 assert.equal(manual.rebound,null,'the CPU recovers when the user does not reach the ball');
 assert.notEqual(manual.ball.ownerId,'jordan');
});

test('offensive B steps away from the hoop before a single jumper without stealing or releasing A',()=>{
 const read=createStreetballXboxInput(), b=pad({held:[PAD.B]});
 let game=fresh();
 actor(game).x=1;actor(game).z=-4.6;
 const initial=actor(game).z;
 read(pad(),game);
 const control=read(b,game);
 assert.equal(control.stepBack,true);
 assert.equal(control.steal,false);
 game=stepStreetballGame(game,control,.05);
 assert.ok(game.stepBack);
 assert.equal(game.stats.shots,0,'movement precedes release');
 for(let i=0;i<6;i++)game=stepStreetballGame(game,read(b,game),.05);
 assert.ok(actor(game).z>initial+.9);
 assert.equal(game.flight?.style,'step-back');
 assert.equal(game.stats.shots,1);
 assert.equal(game.playerGesture?.kind,'step-back');
 assert.ok(game.stamina<.98);
 assert.equal(read(b,game).stepBack,false);
 const holdA=pad({held:[PAD.A]});
 let next=fresh();
 read(pad(),next);
 next=stepStreetballGame(next,read(holdA,next),.10);
 assert.equal(next.shot.active,true);
 assert.equal(read(pad({held:[PAD.A,PAD.B]}),next).stepBack,false,'B never releases a held shot');
 next=stepStreetballGame(next,read(null,next),.02);
 assert.equal(next.stats.shots,0,'unplugging does not release the shot like a real A lift');
 assert.equal(next.shot.active,false);
});

test('swish actuator pulse follows a real player basket including the winning basket, not release or repeated snapshots',()=>{
 const calls=[];
 const device={vibrationActuator:{playEffect:(kind,options)=>{calls.push({kind,...options});return Promise.resolve('complete');}}};
 const read=createStreetballXboxInput(), a=pad({held:[PAD.A]});
 let game=fresh();
 game.score.home=6;actor(game).x=0;actor(game).z=-9;
 for(const rival of game.actors.filter(p=>p.team==='away')){rival.x=7;rival.z=8;rival.stun=2;}
 read(pad(),game);
 for(let i=0;i<10;i++)game=stepStreetballGame(game,read(a,game),.0627);
 assert.ok(game.shot.meter>.64&&game.shot.meter<.68);
 const charge=game;
 game=stepStreetballGame(game,read(pad(),game),.01);
 assert.equal(rumbleStreetballShot(charge,game,device,100),false,'aim and release are not a make');
 const air=game;
 while(game.flight)game=stepStreetballGame(game,read(pad(),game),.15);
 assert.equal(game.phase,'finished');
 assert.equal(game.lastEvent.kind,'final');
 assert.equal(game.lastShotResult.made,true);
 assert.ok(rumbleStreetballShot(air,game,device,200));
 assert.deepEqual(calls,[{kind:'dual-rumble',duration:138,strongMagnitude:.27,weakMagnitude:.54}]);
 assert.equal(rumbleStreetballShot(game,game,device,500),false);
 assert.equal(rumbleStreetballShot(air,{...game,lastShotResult:{...game.lastShotResult,shooterId:'away-0'}},device,700),false);
});

test('only the last active device opts into manual rebound; an idle plugged-in pad does not',()=>{
 const read=createStreetballXboxInput(), game=fresh(), off=pad(), a=pad({held:[PAD.A]});
 assert.equal(read(off,game).manualRebound,false);
 assert.equal(read(a,game).manualRebound,true);
 assert.equal(read(a,game).shoot,true);
 read.useKeyboardTouch();
 const blocked=read(a,game);
 assert.equal(blocked.manualRebound,false);
 assert.equal(blocked.cancelShoot,true);
 assert.equal(blocked.shoot,false);
 assert.equal(read(a,game).manualRebound,false,'a stale held pad button cannot reclaim the active device');
 assert.equal(read(off,game).manualRebound,false);
 const moved=pad({axes:[.56,0,0,0]});
 assert.equal(read(moved,game).manualRebound,true);
 assert.equal(read(off,game).manualRebound,true,'pad can wait neutrally while the ball is in flight');
 read.useKeyboardTouch();
 assert.equal(read(off,game).manualRebound,false);
 assert.equal(read(null,game).manualRebound,false);
 // A plugged in but idle now behaves as regular keyboard/touch when a shot misses.
 const shot=createStreetballGame({mode:'3v3',seed:5});
 shot.flight={kind:'shot',shooterId:'away-0',team:'away',from:{x:0,z:8},to:{x:0,z:12.7},duration:.65,remaining:.01,made:false};
 assert.equal(stepStreetballGame(shot,read(off,shot),.05).rebound,null);
});
