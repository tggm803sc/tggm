import assert from 'node:assert/strict';
import test from 'node:test';
import {installDom} from './fixtures/headless-dom.js';
import {createHeadlessSession} from './fixtures/world-session.js';
import {createCareerSave} from '../src/world/save.js';

test('Motors uses shared radio at the open parked trunk and real nitrous telemetry for throttle-lift foley',()=>{
  const dom=installDom();
  const save=createCareerSave({
    profile:{id:'motors-audio-test',name:'Audio test',careerId:'music-producer',cash:500,reputation:12},
    stage:'chester',vehicleId:'family-sedan',
  }).save;
  save.world.entry.starterGaragePending=false;
  save.settings.worldRadioStation='i77-bass';
  const {session,hud,audio}=createHeadlessSession({dom,save});
  const transients=[];
  audio.cue=kind=>transients.push(kind);
  const advance=n=>{for(let i=0;i<n;i++)session.debugTick(1/60);};
  try{
    session.start('free-roam');
    session.enterScene('scene-district');
    session.debugSetVan(125,164,Math.PI);
    session.debugTeleport(122,164,Math.PI);
    advance(15);
    assert.equal(session.worldRadio().id,'i77-bass');
    assert.equal(session.worldRadio().zone,'outside');
    assert.equal(session.streetControlAction('trunk'),true);
    advance(50);
    assert.ok(session.streetBundleState().panels.trunk.open>.9);
    assert.equal(session.worldRadio().zone,'car','the actual parked trunk uses the car mix');
    session.debugTeleport(118,164,Math.PI);
    advance(15);
    assert.equal(session.worldRadio().zone,'outside','departing the parked car removes the audible mix');

    session.enterScene('scene-corridor');
    session.debugEnterVehicle('driver');
    session.debugDrive({x:9.8,z:198,heading:0,speed:3.6});
    advance(35);
    assert.equal(session.debugDriveState().canDrive,true);
    hud.touchState.y=-1;
    advance(10);
    hud.touchState.y=0;
    advance(3);
    assert.equal(transients.filter(kind=>kind==='turbo-blowoff').length,0,'stock throttle must not imitate turbo');
    hud.touchState.boost=true;
    advance(14);
    assert.equal(session.streetBundleState().control.boost,true);
    assert.ok(session.streetBundleState().control.charge<2.4);
    hud.touchState.boost=false;
    advance(4);
    assert.equal(transients.filter(kind=>kind==='turbo-blowoff').length,1,'real charged lift emits once');
  }finally{
    session.destroy();
    dom.restore();
  }
});
