import test from 'node:test';
import assert from 'node:assert/strict';
import { createCareerSave, loadSave, writeSave } from '../src/world/save.js';
import { recordStarterGarageDeparture } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { VALET_SITES, readValet } from '../src/world/garage-valet.js';
import { valetStation } from '../src/world/game/valet-bay.js';
import { raceStarts } from '../src/world/game/chester-road-races.js';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';

const id='family-sedan';
function setup(){
  const dom=installDom(),events=new Map();
  const initial=recordStarterGarageDeparture(createCareerSave({
    profile:{id:'chester-racing-qa',name:'Jordan',careerId:'producer',cash:2600},now:100,
  }).save,110).save;
  dom.window.addEventListener=(name,callback)=>events.set(name,callback);
  dom.window.removeEventListener=(name,callback)=>{if(events.get(name)===callback)events.delete(name);};
  return {dom,initial,key:(name,value)=>events.get(name)?.({key:value,preventDefault(){}})};
}
const tick=(session,steps=2)=>{for(let i=0;i<steps;i++)session.debugTick(.05);};

test('keyboard ACT opens an actual 3D race at both Chester start lines, with no race in menu until opt-in',()=>{
  const {dom,initial,key}=setup();
  const {session,engine,prompts}=createHeadlessSession({dom:dom.document,save:initial});
  try {
    for(const start of raceStarts()){
      const {x,z,heading}=start;
      const restore=session.restoreWorldPosition({version:1,sceneId:'scene-neighborhood',mode:'vehicle',seatId:'driver',
        player:{x,z,heading,y:0},vehicle:{id,x,z,heading}});
      assert.equal(restore.restored,true,start.id);
      tick(session);
      assert.equal(session.debugState.chesterRace,null);
      assert.match(prompts.at(-1),/Start /);
      key('keydown','e');
      tick(session);
      key('keyup','e');
      assert.equal(session.debugState.chesterRace.id,start.id);
      assert.equal(session.debugState.chesterRace.status,'countdown');
      assert.ok(engine.scene.getObjectByName('chester-race-rival').isGroup);
      tick(session,64);
      assert.equal(session.debugState.chesterRace.status,'live');
      assert.ok(engine.scene.getObjectByName('chester-current-race-gate').visible);
    }
  } finally {session.destroy();dom.restore();}
});

test('in-game Chester and Motors Yard valet use ACT, commit a durable record, and restore the vehicle once',()=>{
  const {dom,initial,key}=setup();
  const data=new Map(),storage={getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)};
  let writable=false,writes=0;
  const {session,live,prompts,toasts}=createHeadlessSession({dom:dom.document,save:initial,callbacks:{
    onGarageValet(next,position){
      if(!writable)return null;
      const saved=withWorldPosition(next,position);
      const result=writeSave(saved,storage);
      assert.equal(result.ok,true);
      writes++;
      return result.save;
    },
  }});
  function press(){key('keydown','e');tick(session);key('keyup','e');}
  function stage(site,vehicle=null){
    const station=valetStation(site);
    const position={version:1,sceneId:site.sceneId,mode:'foot',seatId:null,
      player:{...station,heading:Math.PI,y:site.id==='motors-yard'?.25:.065},
      vehicle:vehicle?{...site.bay,id:vehicle}:null};
    assert.equal(session.restoreWorldPosition(position).restored,true,site.id);
    tick(session);
  }
  try {
    const [home,,,yard]=VALET_SITES;
    stage(home,id);
    assert.match(prompts.at(-1),/Valet park/);
    press();
    assert.match(toasts.at(-1),/could not be saved/);
    assert.equal(session.worldPosition().vehicle.id,id);
    writable=true;
    press();
    assert.equal(session.worldPosition().vehicle,null);
    assert.equal(readValet(live()).stored[id],home.id);
    assert.equal(readValet(loadSave(initial.slot,storage).save).stored[id],home.id);
    stage(yard);
    assert.match(prompts.at(-1),/Valet collect/);
    press();
    assert.equal(session.worldPosition().vehicle.id,id,toasts.at(-1));
    assert.equal(readValet(live()).checkedOut,id);
    assert.equal(readValet(live()).lastReceipt.siteId,yard.id);
    assert.equal(writes,2);
  } finally {session.destroy();dom.restore();}
});
