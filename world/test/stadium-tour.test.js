import test from 'node:test';
import assert from 'node:assert/strict';
import { STADIUM_CUES, STADIUM_CUE_WINDOW_MS, readStadiumShow, scoreStadiumShow, stadiumVisualPolicy } from '../src/world/stadium-tour.js';
import { applyWorldTour, worldTourView, readWorldTour, TOUR_SPOTS, HUB_SCENE, CLT_SCENE } from '../src/world/world-tour.js';

const home={version:1,sceneId:'scene-family-home',mode:'foot',player:{x:0,y:0,z:0,heading:0},vehicle:null,seatId:null};
const context=(key='stage',scene=HUB_SCENE)=>({scene,mode:'foot',player:TOUR_SPOTS[key],position:home});
const tour=(stage='hub-checked')=>({profile:{id:'jordan',cash:400},progress:{xp:2},world:{tour:{
  version:1,hub:'tokyo',flight:'commercial',stage,home,soundcheck:'evening',completedCount:0,
}}});
const perfect=()=>STADIUM_CUES.map(cue=>({input:cue.input,elapsedMs:440}));

test('old tours receive a safe default, and the optional stage is gated by soundcheck, venue, and walking distance',()=>{
  const saved=tour();
  assert.deepEqual(readWorldTour(saved).stadium,{config:{light:'blue-hour',pyro:'off'},receipt:null});
  assert.equal(worldTourView(saved,context()).stadium.available,true);
  assert.equal(worldTourView(saved,context('hubGate')).stadium.available,false);
  assert.equal(worldTourView(tour('hub-scheduled'),context()).stadium.available,false);
  for(const ctx of [context('hubGate'),context('stage',CLT_SCENE),{...context(),busy:true},{...context(),mode:'vehicle'}]) {
    assert.equal(applyWorldTour(saved,'stadium-configure',{light:'orchid',pyro:'fountain'},ctx).ok,false);
  }
  assert.equal(applyWorldTour(saved,'stadium-configure',{light:'strobe',pyro:'anything'},context()).ok,false);
  assert.equal(applyWorldTour(tour('hub-scheduled'),'stadium-settle',{responses:perfect(),assisted:false},context()).ok,false);
  assert.equal(applyWorldTour(saved,'interact',{},context('hubGate')).save.world.tour.stage,'clt-arrivals','show not required to return');
});

test('only bounded actions and actual timing count, with an equivalent untimed mode',()=>{
  assert.deepEqual(scoreStadiumShow(perfect()),{hits:5,cues:5,hype:100,assisted:false});
  const attempts=perfect();
  attempts[0].elapsedMs=STADIUM_CUE_WINDOW_MS+1;
  attempts[1].input='finale';
  attempts[2]=null;
  assert.deepEqual(scoreStadiumShow(attempts),{hits:2,cues:5,hype:40,assisted:false});
  assert.deepEqual(scoreStadiumShow(attempts,true),{hits:3,cues:5,hype:60,assisted:true});
  for(const ms of [-1,Infinity,'300',NaN]) {
    attempts[1].elapsedMs=ms;
    assert.equal(scoreStadiumShow(attempts),null);
  }
  assert.equal(scoreStadiumShow(perfect().slice(1)),null);
  assert.equal(scoreStadiumShow(perfect(),null),null);
});

test('stage configuration and one receipt survive Continue and the return trip without other career mutations',()=>{
  const initial=tour();
  const configured=applyWorldTour(initial,'stadium-configure',{light:'amber-gold',pyro:'fountain'},context());
  assert.equal(configured.ok,true);
  const resume=JSON.parse(JSON.stringify(configured.save));
  assert.deepEqual(worldTourView(resume,context()).stadium.config,{light:'amber-gold',pyro:'fountain'});
  const result=applyWorldTour(resume,'stadium-settle',{responses:perfect(),assisted:false},context());
  assert.equal(result.ok,true);
  assert.equal(result.save.world.tour.stage,'hub-checked');
  const again=JSON.parse(JSON.stringify(result.save));
  assert.equal(worldTourView(again,context()).stadium.receipt.hype,100);
  assert.equal(applyWorldTour(again,'stadium-settle',{responses:perfect(),assisted:false},context()).ok,false);
  assert.equal(applyWorldTour(again,'stadium-configure',{light:'orchid',pyro:'comet'},context()).ok,false);
  let done=applyWorldTour(again,'interact',{},context('hubGate')).save;
  done=applyWorldTour(done,'interact',{},context('arrivals',CLT_SCENE)).save;
  done=applyWorldTour(done,'interact',{},context('pickup',CLT_SCENE)).save;
  assert.equal(readWorldTour(done).completedCount,1);
  assert.equal(worldTourView(done,context()).stadium.receipt.hype,100);
  const newTrip=applyWorldTour(done,'book',{hub:'london',flight:'charter'},{...context(),scene:home.sceneId});
  assert.equal(newTrip.ok,true);
  assert.equal(readWorldTour(newTrip.save).stadium.receipt,null);
  assert.deepEqual(readWorldTour(newTrip.save).stadium.config,readWorldTour(done).stadium.config);
  assert.equal(result.save.profile,resume.profile);
  assert.equal(result.save.progress,resume.progress);
  assert.equal(readWorldTour(initial).stadium.receipt,null);
});

test('visual effects fail closed outside opt-in desktop settings or on a reduced-motion budget',()=>{
  assert.deepEqual(stadiumVisualPolicy('mobile-low',{realisticLighting:true}),{reduced:false,audience:16,simulatedPyro:false,captionedPyro:true});
  assert.equal(stadiumVisualPolicy('pc-ultra').simulatedPyro,false);
  assert.equal(stadiumVisualPolicy('pc-ultra',{realisticLighting:true,reducedMotion:true}).simulatedPyro,false);
  assert.equal(stadiumVisualPolicy('pc-ultra',{realisticLighting:true},true).simulatedPyro,false);
  assert.equal(stadiumVisualPolicy('pc-ultra',{realisticLighting:true}).audience,40);
  assert.equal(stadiumVisualPolicy('pc-ultra',{realisticLighting:true}).simulatedPyro,true);
  assert.equal(readStadiumShow({receipt:{hits:6,assisted:false}}).receipt,null);
  assert.equal(readStadiumShow({receipt:{hits:1,assisted:false,hype:100}}).receipt.hype,20);
});
