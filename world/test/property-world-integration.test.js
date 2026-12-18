import assert from 'node:assert/strict';
import test from 'node:test';
import { HARBOR_LOFT_SCENE,HARBOR_LOFT_DOOR } from '../src/world/game/harbor-loft-scene.js';
import { applyPropertyEmpireAction,propertyEmpireView,PROPERTY_OFFERS } from '../src/world/property-empire.js';
import { changeRoom,emptyRoom,readRoom } from '../src/world/life/furniture-room.js';
import { createCareerSave } from '../src/world/save.js';
import { normalizeWorldPosition } from '../src/world/world-position.js';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';

const tick=(session,n=8)=>{for(let i=0;i<n;i++)session.debugTick(1/60);};
const loft='harbor-row-loft';
const price=PROPERTY_OFFERS.find(offer=>offer.id===loft).price;

test('Rock Hill door, Harbor room and furnished checkpoint are live; leased doors stay closed',()=>{
  const dom=installDom();
  let save=createCareerSave({profile:{id:'loft-qa',name:'Jordan QA',cash:11000,careerId:'producer'}}).save;
  const a=createHeadlessSession({dom,save,displayProfile:'mobile-low',callbacks:{
    onPropertyEmpireAction(kind,request,context){
      const result=applyPropertyEmpireAction(save,kind,request,{...context,now:15});
      if(result.ok){
        save=result.save;
        if(kind==='purchase'){
          const room={...emptyRoom(loft),items:[{id:'check',catalogId:'studio-monitor-stand',x:3,z:-1,rotation:0,swatch:'amber-oak'}]};
          const placed=changeRoom(save,room,{unit:loft});assert.equal(placed.ok,true);save=placed.save;
        }
        return {...result,save};
      }
      return result;
    },
    onDebugSave(next){save=next;return next;},
  }});
  const {session,engine,prompts}=a;
  const phone=(kind,extra={})=>session.phoneAction('propertyEmpire',{id:loft,kind,...extra});
  try{
    assert.ok(session.enterScene('scene-corridor',{spawn:HARBOR_LOFT_DOOR}).ok);
    tick(session);
    assert.ok(engine.scene.getObjectByName('harbor-row-loft-frontage'));
    assert.equal(session.debugPointBlocked(HARBOR_LOFT_DOOR.x,HARBOR_LOFT_DOOR.z),null);
    assert.match(prompts.at(-1),/View property in Storefronts/);
    assert.equal(phone('purchase',{total:price,confirm:true}).ok,true);
    assert.equal(phone('occupy').ok,true);
    tick(session);
    assert.match(prompts.at(-1),/enter Harbor Row Loft/);
    session.tapInteract();tick(session);
    assert.equal(session.sceneName,'property-harbor-row-loft');
    assert.equal(session.debugPropertyEmpire().inside,loft);
    assert.ok(engine.scene.getObjectByName('harbor-row-loft-river-view'));
    const point=session.worldPosition();
    assert.equal(point.sceneId,HARBOR_LOFT_SCENE);
    assert.deepEqual(point,normalizeWorldPosition(point));
    assert.ok(session.debugPlacedFurniture().some(prop=>prop.name==='bought:check'));
    assert.equal(phone('lease').ok,false,'leave before leasing');
    assert.equal(session.restoreWorldPosition(point).ok,true);
    assert.equal(session.debugPropertyEmpire().inside,loft);
    assert.equal(readRoom(save,loft).items.length,1);
    session.debugTeleport(0,5.0,0);tick(session);
    session.tapInteract();tick(session);
    assert.equal(session.sceneName,'corridor');
    assert.equal(phone('lease').ok,true);
    const before=save.profile.cash;
    const {day}=session.debugAdvanceDay({days:7});
    assert.equal(save.profile.cash,before+210);
    assert.equal(phone('collect').ok,false,'no duplicate collection');
    assert.equal(propertyEmpireView(save,day).properties.find(x=>x.id===loft).pending,0);
    assert.equal(phone('visit').ok,false);
    session.restoreWorldPosition(point);
    assert.equal(session.sceneName,'corridor','old checkpoint may not restore a rented interior');
    assert.ok(!engine.scene.getObjectByName('harbor-row-loft-river-view'));
    assert.equal(readRoom(save,loft).items.length,1);
  }finally{session.destroy();dom.restore();}
});

test('routines are mounted on exact game scene and follow the clock',()=>{
  const dom=installDom();
  const {session,engine}=createHeadlessSession({dom,save:createCareerSave({profile:{id:'daily-qa',cash:900}}).save,displayProfile:'mobile-low'});
  engine.settings.mobile=true;
  try{
    session.enterScene('scene-neighborhood',{spawn:{x:52,z:21.3,heading:0}});
    session.debugSetHour(15);tick(session,10);
    const afternoon=session.debugDailyRoutines();
    assert.ok(afternoon && JSON.stringify(afternoon).includes('chester'));
    assert.ok(engine.scene.getObjectByName('daily-world-routines'));
    session.debugSetHour(3);tick(session,16);
    assert.notDeepEqual(session.debugDailyRoutines(),afternoon);
  }finally{session.destroy();dom.restore();}
});
