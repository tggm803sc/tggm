import test from 'node:test';
import assert from 'node:assert/strict';
import {installController,isMenuSurfaceOpen,PAD} from '../src/world/game/controller.js';

function padFixture(type,label){
  let pending, clock=0, modal;
  const clicks=[];
  const buttons=Array.from({length:17},()=>({pressed:false}));
  const cls={add(){},remove(){}};
  const body={classList:cls};
  const doc={body,activeElement:body,querySelector:selector=>selector.includes(type)?modal:null,
    querySelectorAll:()=>[background,...modal.querySelectorAll()]};
  const button=name=>({name,classList:cls,getAttribute:()=>null,closest:()=>null,getClientRects:()=>[{}],
    click:()=>clicks.push(name),focus:()=>{doc.activeElement=modalButton[name]||background;}});
  const background=button('unrelated world control');
  const modalButton={};
  for(const name of ['Cancel','Confirm'])modalButton[name]=button(name);
  const freshModal=()=>{
    const attrs=new Set(type.includes('[data-pad-choice]')?['data-pad-choice']:[]);
    return {getAttribute:name=>name==='aria-label'?label:null,querySelectorAll:()=>Object.values(modalButton),
      hasAttribute:name=>attrs.has(name),setAttribute:name=>attrs.add(name)};
  };
  modal=freshModal();
  const win={navigator:{getGamepads:()=>[{connected:true,buttons,axes:[]}]},
    requestAnimationFrame:callback=>{pending=callback;return 1;},cancelAnimationFrame(){}};
  const controller=installController({doc,win});
  const frame=()=>pending(clock+=100);
  const set=(index,down)=>{buttons[index].pressed=down;frame();};
  const press=index=>{set(index,true);set(index,false);};
  return {doc,background,modalButton,controller,press,set,clicks,reopen:()=>{modal=freshModal();return modal;}};
}

for(const type of ['.act2-cypher-duel','.w-checkout']){
  test(type+' confines the standard Xbox focus and prevents background or implicit purchases',()=>{
    const {doc,background,modalButton,controller,press,clicks}=padFixture(type);
    assert.equal(isMenuSurfaceOpen(doc),true);
    background.focus();
    press(PAD.A);
    assert.equal(doc.activeElement,modalButton.Cancel);
    assert.deepEqual(clicks,[]);
    press(PAD.DOWN);
    assert.equal(doc.activeElement,modalButton.Confirm);
    press(PAD.A);
    assert.deepEqual(clicks,['Confirm']);
    press(PAD.DOWN);
    assert.equal(doc.activeElement,modalButton.Cancel);
    press(PAD.A);
    assert.deepEqual(clicks,['Confirm','Cancel']);
    controller.destroy();
  });
}


test('Courthouse modal consumes X instead of dispatching Enter into a focused choice',()=>{
  const {press,modalButton,doc,clicks,controller}=padFixture('.act2-cypher-duel','Courthouse Flash Cypher 1v1');
  const windowBefore=Object.getOwnPropertyDescriptor(globalThis,'window');
  const keyboardBefore=Object.getOwnPropertyDescriptor(globalThis,'KeyboardEvent');
  const keys=[];
  try{
    globalThis.window={dispatchEvent:event=>keys.push(event.key)};
    globalThis.KeyboardEvent=class {constructor(_,init){this.key=init.key}};
    modalButton.Confirm.focus();
    press(PAD.X);
    assert.equal(doc.activeElement,modalButton.Confirm);
    assert.deepEqual(keys,[]);
    assert.deepEqual(clicks,[]);
    press(PAD.A);
    assert.deepEqual(clicks,['Confirm']);
  }finally{
    controller.destroy();
    if(windowBefore)Object.defineProperty(globalThis,'window',windowBefore);else delete globalThis.window;
    if(keyboardBefore)Object.defineProperty(globalThis,'KeyboardEvent',keyboardBefore);else delete globalThis.KeyboardEvent;
  }
});

test('a cast dialogue ignores its held opening X, then acknowledges release and accepts the next edge',()=>{
  const {set,press,modalButton,clicks,controller,reopen}=padFixture('.w-dialogue[data-pad-choice]','Conversation');
  const modal=reopen();
  modalButton.Confirm.focus();
  set(PAD.X,true);
  set(PAD.X,true);
  assert.equal(modal.hasAttribute('data-pad-ready'),false);
  assert.deepEqual(clicks,[]);
  set(PAD.X,false);
  assert.equal(modal.hasAttribute('data-pad-ready'),true);
  press(PAD.X);
  assert.deepEqual(clicks,['Confirm']);

  const next=reopen();
  modalButton.Confirm.focus();
  set(PAD.A,true);
  assert.equal(next.hasAttribute('data-pad-ready'),false);
  assert.deepEqual(clicks,['Confirm']);
  set(PAD.A,false);
  assert.equal(next.hasAttribute('data-pad-ready'),true);
  press(PAD.A);
  assert.deepEqual(clicks,['Confirm','Confirm']);
  controller.destroy();
});

test('the sequencer keeps Xbox focus local and ignores the X that opened it',()=>{
  const {doc,background,set,press,modalButton,clicks,controller,reopen}=padFixture('.w-sequencer[data-pad-choice]','Second Spin Practice Desk session');
  const modal=reopen();
  background.focus();
  set(PAD.X,true);
  assert.equal(doc.activeElement,modalButton.Cancel);
  assert.deepEqual(clicks,[]);
  set(PAD.X,false);
  assert.equal(modal.hasAttribute('data-pad-ready'),true);
  press(PAD.DOWN);
  assert.equal(doc.activeElement,modalButton.Confirm);
  press(PAD.X);
  assert.deepEqual(clicks,['Confirm']);
  controller.destroy();
});
