import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boxingPadEdges, createSparring, SPARRING_SPOTS } from '../src/world/game/street-sparring.js';
import { PAD } from '../src/world/game/controller.js';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';

const pad = (...pressed) => ({ connected:true, axes:[0,0,0,0],
  buttons:Array.from({length:16},(_,i)=>({pressed:pressed.includes(i),value:+pressed.includes(i)})) });
const step = (round,n,buttons=pad()) => { for(let i=0;i<n;i++)round.frame(1/60,buttons); };

test('standard Xbox buttons map to distinct rising edges, not to menu actions or repeats',()=>{
  assert.deepEqual(boxingPadEdges(pad(PAD.X,PAD.Y,PAD.B,PAD.A)).raised,['jab','hook','guard','counter']);
  const first=boxingPadEdges(pad(PAD.B,PAD.X,PAD.START));
  assert.deepEqual(first.raised,['jab','guard']);
  assert.deepEqual(boxingPadEdges(pad(PAD.B,PAD.X),first.mask).raised,[]);
  assert.deepEqual(boxingPadEdges(pad(PAD.B,PAD.Y),first.mask).raised,['hook']);
});

test('gym matches support jab / hook, guarded opening, and a timed counter',()=>{
  const round=createSparring(SPARRING_SPOTS[0]);
  round.prime(pad(PAD.A));
  step(round,1,pad(PAD.A));
  assert.equal(round.snapshot().opponent,100,'entry button cannot start a counter');
  step(round,1,pad(PAD.X));
  assert.equal(round.snapshot().opponent,95);
  step(round,12,pad(PAD.X));
  assert.equal(round.snapshot().opponent,95,'held X does not repeat');
  step(round,1,pad(PAD.Y));
  assert.equal(round.snapshot().opponent,84);
  step(round,64);
  assert.equal(round.snapshot().phase,'tell');
  step(round,1,pad(PAD.B));
  step(round,9);
  assert.equal(round.snapshot().phase,'open');
  step(round,1,pad(PAD.A));
  assert.equal(round.snapshot().player,100);
  assert.equal(round.snapshot().opponent,70);
  assert.match(round.snapshot().note,/Counter connects/);
});

test('rival bout diverges from the gym; each round ends without an unbounded timer or duplicate outcomes',()=>{
  const basic=createSparring(SPARRING_SPOTS[0]), rival=createSparring(SPARRING_SPOTS[1]);
  step(basic,79); step(rival,79);
  assert.equal(basic.snapshot().player,100);
  assert.equal(rival.snapshot().player,87);
  step(rival,3000);
  const ended=rival.snapshot();
  assert.equal(ended.result,'loss');
  assert.equal(rival.press('jab'),false);
  step(rival,600,pad(PAD.A));
  assert.deepEqual(rival.snapshot(),ended);
});

test('both district markers offer safe grounded exhibitions and leaving restores the world',()=>{
  const dom=installDom();
  const save=createCareerSave({profile:{id:'street-qa',name:'Jordan',cash:1000}}).save;
  const effects=[];
  const {session,engine,container,live,prompts}=createHeadlessSession({dom,save,displayProfile:'mobile-low',
    callbacks:{onSparringReaction:cue=>effects.push(cue)}});
  try {
    const original=JSON.stringify(live().world.entry);
    for (const spot of SPARRING_SPOTS) {
      assert.equal(session.enterScene('scene-district').ok,true);
      for(const dx of [-.6,0,.6]) {
        assert.equal(session.debugPointBlocked(spot.x+dx,spot.z),null);
        assert.ok(session.debugGroundAt(spot.x+dx,spot.z));
      }
      session.debugTeleport(spot.x,spot.z,0); session.debugTick();
      assert.ok(prompts.at(-1).includes(spot.title));
      session.tapInteract(); session.debugTick(); session.debugTick();
      assert.equal(session.sparringActive,true);
      assert.equal(session.debugSparring().id,spot.id);
      const visuals=engine.scene.getObjectByName(spot.id+'-exhibition');
      assert.ok(visuals?.getObjectByName('sparring-jordan')?.userData?.rig);
      assert.ok(visuals?.getObjectByName('sparring-rival')?.userData?.rig);
      assert.ok(container.querySelector('section'));
      session.enterScene('scene-district');
      assert.equal(session.sparringActive,false);
      assert.equal(engine.scene.getObjectByName(spot.id+'-exhibition'),undefined);
      assert.equal(JSON.stringify(live().world.entry),original);
      assert.equal(live().profile.cash,1000);
    }
    assert.deepEqual(effects,[]);
  } finally { session.destroy(); dom.restore(); }
});
