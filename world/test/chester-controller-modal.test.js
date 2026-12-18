import test from 'node:test';
import assert from 'node:assert/strict';
import {installController,isMenuSurfaceOpen,PAD} from '../src/world/game/controller.js';

function padFixture(type){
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
  modal={querySelectorAll:()=>Object.values(modalButton)};
  const win={navigator:{getGamepads:()=>[{connected:true,buttons,axes:[]}]},
    requestAnimationFrame:callback=>{pending=callback;return 1;},cancelAnimationFrame(){}};
  const controller=installController({doc,win});
  const frame=()=>pending(clock+=100);
  const press=index=>{buttons[index].pressed=true;frame();buttons[index].pressed=false;frame();};
  return {doc,background,modalButton,controller,press,clicks};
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
