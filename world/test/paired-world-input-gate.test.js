import test from 'node:test';
import assert from 'node:assert/strict';
import { PAD,attachPairedWorldController,createPairedWorldInputGate,gameplayPad } from '../src/world/game/controller.js';
import { createControllerHostClient } from '../src/world/game/private-controller-client.mjs';

test('paired phone ACT cannot cross a locked tick into the first interactive frame',async()=>{
  let clock=100000, queued;
  const client=createControllerHostClient({now:()=>clock,fetchImpl: async url=>Response.json(url.endsWith('/start')?
    {ok:true,pairId:'a'.repeat(32),code:'1'.repeat(20),expiresAt:160000}:queued)});
  await client.start();
  const detach=attachPairedWorldController(()=>client.sample());
  const gate=createPairedWorldInputGate();
  const physical={buttons:{[PAD.A]:{pressed:true}}};
  const receive=async(direction='neutral')=>{
    queued={ok:true,paired:true,direction,interact:true};
    await client.poll();
  };
  try{
    // The intentionally interactive bed prompt remains eligible for one ACT.
    await receive();
    gate(false);
    assert.equal(gameplayPad(null).interact,true);
    assert.equal(gameplayPad(null).interact,false);
    // The rise cinematic/photo/blocked phase does not turn phone ACT into Skip.
    await receive();
    gate(true);
    assert.equal(gameplayPad(null).interact,false);
    assert.equal(gameplayPad(physical).interact,true,'physical A is not drained');
    // A second pulse arrives after the final locked frame but before resuming.
    await receive('north');
    clock+=100;
    gate(false);
    assert.equal(gameplayPad(null).interact,false);
    assert.equal(gameplayPad(null).y,1,'typed held movement can resume normally');
    gate(false);
    await receive();
    assert.equal(gameplayPad(null).interact,true,'new intentional ACT is not suppressed');
    assert.equal(gameplayPad(null).interact,false);
  }finally{detach();}
});
