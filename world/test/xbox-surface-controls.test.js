import assert from 'node:assert/strict';
import test from 'node:test';
import { PAD } from '../src/world/game/controller.js';
import { createStreetballXboxInput } from '../src/world/ui/streetball-court.js';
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
