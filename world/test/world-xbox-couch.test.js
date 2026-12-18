import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installController, PAD, actButtons, worldActButtons } from '../src/world/game/controller.js';
import { stepCursor, changeFocusedValue, controllerHit, visibleControls } from '../src/world/game/controller-ui.js';
import { driveTrial, startTrial } from '../src/world/game/exit78-drive.js';

function fixture() {
  const requests=new Map();
  const listeners=new Map();
  let next=0,time=0,ready,visible=true,clicked=0,hit=null;
  const commands=[];
  const nav={getGamepads:()=>[pad]};
  const pad={index:0,connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  const win={navigator:nav,innerWidth:960,innerHeight:600,performance:{now:()=>time},
    getComputedStyle:()=>({display:'block',visibility:'visible'}), MouseEvent:Event,CustomEvent,
    requestAnimationFrame:cb=>{requests.set(++next,cb);return next;},
    cancelAnimationFrame:id=>requests.delete(id),queueMicrotask:cb=>{ready=cb;},
    addEventListener:(name,fn)=>{listeners.set(name,fn);},removeEventListener:name=>listeners.delete(name)};
  const classList=()=>({add(){},remove(){},toggle(){},*[Symbol.iterator](){yield 'w-menu';}});
  const body={classList:classList()};
  const doc={body,activeElement:body,defaultView:win,
    getElementById:()=>root,querySelectorAll:()=>visible?[surface]:[],
    elementFromPoint:()=>hit,
    createElement:()=>({classList:classList(),style:{},setAttribute(){},remove(){}})};
  const root={contains:el=>el===surface||el===target,dispatchEvent:e=>{commands.push(e.detail.action);return false;}};
  const surface={ownerDocument:doc,parentElement:body,isConnected:true,classList:classList(),dataset:{},
    contains:el=>el===target,querySelectorAll:()=>[target],getClientRects:()=>[{}],closest:()=>null,
    matches:()=>false,append(){}};
  const target={ownerDocument:doc,isConnected:true,tagName:'BUTTON',tabIndex:0, classList:classList(),
    closest:s=>s.startsWith('button,input')?target:null, getClientRects:()=>[{}], getAttribute:()=>null,
    getBoundingClientRect:()=>({left:20,top:20,width:80,height:36}),
    matches:s=>s.startsWith('.tgg-nav-item'),hasAttribute:()=>false,scrollIntoView(){},
    focus(){doc.activeElement=target;},click(){clicked++;visible=false;}};
  function frame(dt=17){
    time+=dt;
    const current=[...requests.entries()];requests.clear();
    current.forEach(([,cb])=>cb(time));
  }
  return {doc,win,pad,target,surface,frame,toggleHit:value=>{hit=value;},ready:()=>ready(),clicked:()=>clicked,
    show:()=>{visible=true;},hide:()=>{visible=false;},commands,listeners};
}

test('UI cursor dead-zone, elapsed time and viewport limits are bounded',()=>{
  const p={x:80,y:90};
  assert.deepEqual(stepCursor(p,[0,0,.18,-.18],.07,960,600),p);
  const n=stepCursor(p,[0,0,1,-1],.016,960,600);
  assert(n.x>p.x&&n.y<p.y);
  assert.deepEqual(stepCursor({x:959,y:.1},[0,0,1,-1],3,960,600),{x:958,y:1});
});

test('hit testing rejects anything not in the active game scope',()=>{
  const f=fixture();
  f.toggleHit(f.target);
  assert.equal(controllerHit(f.surface,43,30),f.target);
  f.toggleHit({closest:()=>({...f.target})});
  assert.equal(controllerHit(f.surface,43,30),null);
  f.target.matches=s=>s.includes(':disabled');
  f.toggleHit(f.target);
  assert.equal(controllerHit(f.surface,43,30),null);
  assert.deepEqual(visibleControls(f.surface),[]);
});

test('an already-connected pad wakes immediately, selects once, and suppresses the same A in live gameplay',()=>{
  const f=fixture();
  const ctrl=installController({doc:f.doc,win:f.win});
  f.pad.buttons[PAD.A].pressed=true;
  f.ready();
  assert.equal(ctrl.connected,true);
  assert.equal(f.clicked(),1);
  assert.equal(actButtons(f.pad),1);
  assert.equal(worldActButtons(f.pad,f.doc),0);
  f.frame();f.frame();
  assert.equal(f.clicked(),1);
  f.pad.buttons[PAD.A].pressed=false;
  assert.equal(worldActButtons(f.pad,f.doc),0);
  f.pad.buttons[PAD.A].pressed=true;
  assert.equal(worldActButtons(f.pad,f.doc),1);
  f.pad.buttons[PAD.X].pressed=true;
  assert.equal(worldActButtons(f.pad,f.doc),3);
  ctrl.destroy();
  assert.equal(f.listeners.size,0);
});

test('cycling a select fallback skips unavailable choices and emits native-form events once',()=>{
  const events=[];
  const select={ownerDocument:{defaultView:{Event}},tagName:'SELECT',selectedIndex:0,
    options:[{}, { disabled:true }, { hidden:true }, {}], dispatchEvent:e=>events.push(e.type)};
  assert.equal(changeFocusedValue(select,1),true);
  assert.equal(select.selectedIndex,3);
  assert.deepEqual(events,['input','change']);
});

test('race analog pedals retain proportional gas and brake while boolean keyboard input remains full-travel',()=>{
  let starting=startTrial();
  starting=driveTrial(starting,{flash:true},.016);
  const half=driveTrial(starting,{accelerate:.5},.05), full=driveTrial(starting,{accelerate:true},.05);
  assert(half.car.speed>0&&full.car.speed>half.car.speed);
  assert(driveTrial(full,{brake:1},.01).car.speed<driveTrial(full,{brake:.1},.01).car.speed);
});

test('LB tap and drift do not bleed station actions into an intervening UI',()=>{
  const f=fixture();f.hide();
  const ctrl=installController({doc:f.doc,win:f.win});f.ready();
  f.pad.buttons[PAD.LB].pressed=true;f.frame();
  f.pad.buttons[PAD.LB].pressed=false;f.frame();
  assert.deepEqual(f.commands,['previous-station']);

  f.pad.buttons[PAD.LB].pressed=true;f.frame();
  f.frame(300);
  f.pad.buttons[PAD.LB].pressed=false;f.frame();
  assert.deepEqual(f.commands,['previous-station']); // holding is drift, not tuning

  f.pad.buttons[PAD.LB].pressed=true;f.frame();
  f.show();f.frame(100);
  f.pad.buttons[PAD.LB].pressed=false;f.frame();
  f.hide();f.frame(100);
  assert.deepEqual(f.commands,['previous-station']);
  ctrl.destroy();
});
