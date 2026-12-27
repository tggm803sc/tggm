import test from 'node:test';
import assert from 'node:assert/strict';
import {installController,PAD,scopedControllerModal} from '../src/world/game/controller.js';
function fixture(){
 let callback,now=0,connected=true;const events=[],clicks=[];
 const cls={add(){},remove(){}},body={classList:cls};
 const pad={index:0,connected:true,axes:[],buttons:Array.from({length:17},()=>({pressed:false}))};
 const doc={body,activeElement:body,hidden:false};
 const key=name=>({name,tagName:'BUTTON',classList:cls,getAttribute:()=>null,getClientRects:()=>[{}],
   matches:s=>s==='[data-tgg-keys-note]'&&name.startsWith('note'),
   closest:s=>s==='[data-tgg-keys-rack]'?rack:null,focus(){doc.activeElement=this;},scrollIntoView(){},
   click(){clicks.push(name);if(name==='summary')rack.open=true;if(name==='enable')rack.dataset.keysEnabled='true';},
   dispatchEvent:e=>events.push(name+':'+e.type)});
 const [summary,enable,c,d]=['summary','enable','noteC','noteD'].map(key);
 summary.tagName='SUMMARY';
 const controls=[summary,enable,c,d];
 const rack={open:false,tagName:'DETAILS',children:controls,dataset:{keysEnabled:'false'},contains:x=>controls.includes(x),querySelectorAll:()=>controls,
   dispatchEvent(e){events.push('rack:'+e.type);this.dataset.keysEnabled='false';}};
 summary.contains=x=>x===summary;
 const attrs=new Set(),scope={matches:s=>s.includes('.w-console'),contains:x=>x===rack||controls.includes(x),
   querySelector:s=>s.includes('summary')?summary:rack,querySelectorAll:()=>controls,hasAttribute:k=>attrs.has(k),setAttribute:k=>attrs.add(k),removeAttribute:k=>attrs.delete(k)};
 for(const k of controls)k.parentElement=rack;
 doc.querySelector=s=>s.includes('.w-console')||s.includes('.w-overlay')?scope:null;
 doc.querySelectorAll=()=>controls;
 const win={navigator:{getGamepads:()=>connected?[pad]:[]},requestAnimationFrame:f=>{callback=f;return 1;},cancelAnimationFrame(){},CustomEvent:class{constructor(type){this.type=type;}}};
 const controller=installController({doc,win});
 const frame=()=>callback(now+=100);
 const set=(i,v)=>{pad.buttons[i].pressed=v;frame();};
 const tap=i=>{set(i,true);set(i,false);};
 return {doc,rack,scope,summary,enable,c,d,controller,events,clicks,set,tap,frame,disconnect(){connected=false;frame();}};
}
test('Studio owns focus, waits for neutral opener, then holds, releases and never clicks notes',()=>{
 const f=fixture();assert.equal(scopedControllerModal(f.doc),f.scope);
 f.set(PAD.X,true);assert.equal(f.doc.activeElement,f.summary);assert.deepEqual(f.clicks,[]);
 f.set(PAD.A,true);assert.deepEqual(f.clicks,[]);f.set(PAD.X,false);f.set(PAD.A,false);
 assert.equal(f.scope.hasAttribute('data-studio-pad-ready'),true);
 f.tap(PAD.A);assert.deepEqual(f.clicks,['summary']);f.tap(PAD.DOWN);assert.equal(f.doc.activeElement,f.enable);
 f.tap(PAD.A);assert.equal(f.rack.dataset.keysEnabled,'true');f.tap(PAD.DOWN);assert.equal(f.doc.activeElement,f.c);
 f.set(PAD.A,true);f.frame();assert.deepEqual(f.events,['noteC:tgg-studio-key-hold']);
 f.set(PAD.A,false);assert.deepEqual(f.events,['noteC:tgg-studio-key-hold','noteC:tgg-studio-key-release']);
 f.set(PAD.A,true);f.tap(PAD.RIGHT);assert.equal(f.doc.activeElement,f.d);
 assert.deepEqual(f.events.slice(-2),['noteC:tgg-studio-key-hold','noteC:tgg-studio-key-release']);
 f.frame();assert.ok(!f.events.includes('noteD:tgg-studio-key-hold'));
 f.set(PAD.A,false);f.set(PAD.A,true);assert.equal(f.events.at(-1),'noteD:tgg-studio-key-hold');
 f.disconnect();assert.deepEqual(f.events.slice(-2),['noteD:tgg-studio-key-release','rack:tgg-studio-keys-disarm']);
 assert.deepEqual(f.clicks,['summary','enable']);f.controller.destroy();
});
