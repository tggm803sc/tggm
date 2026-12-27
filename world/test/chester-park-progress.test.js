import assert from 'node:assert/strict';
import {test} from 'node:test';
import {makeChesterRoutePanel} from '../src/world/game/chester-career-route-visual.js';
function fixture(){
 let count=0;
 const make=tag=>({tag,className:'',hidden:false,disabled:false,textContent:'',dataset:{},children:[],attrs:{},listeners:{},setAttribute(k,v){this.attrs[k]=v;},append(...nodes){this.children.push(...nodes)},addEventListener(k,f){this.listeners[k]=f;},remove(){this.removed=true;}});
 const host=make('host');host.ownerDocument={createElement:make};const panel=makeChesterRoutePanel(host,()=>count++);
 const shell=host.children[0],[title,line,button]=shell.children;
 return {panel,shell,title,line,button,click(){button.listeners.click()},count:()=>count};
}
const v=(over={})=>({id:'state-park-trail',active:true,nearby:false,title:'State Park lookout walk',info:'Checkpoint 2/4',action:null,ready:false,cue:false,...over});
test('initial shell hidden',()=>{const f=fixture();assert.equal(f.shell.hidden,true);});
test('active distant trail progress remains visible, button inaccessible',()=>{const f=fixture();f.panel.render(v());assert.equal(f.shell.hidden,false);assert.equal(f.shell.dataset.active,'yes');assert.equal(f.title.textContent,'State Park lookout walk');assert.equal(f.line.textContent,'Checkpoint 2/4');assert.equal(f.button.hidden,true);assert.equal(f.button.disabled,true);f.click();assert.equal(f.count(),0);});
test('active near trail stays identical',()=>{const f=fixture();f.panel.render(v({nearby:true}));assert.equal(f.shell.hidden,false);assert.equal(f.line.textContent,'Checkpoint 2/4');assert.equal(f.button.hidden,true);});
test('distant inactive trail remains hidden',()=>{const f=fixture();f.panel.render(v({active:false,action:'Start State Park lookout walk'}));assert.equal(f.shell.hidden,true);});
test('near inactive trail action still works',()=>{const f=fixture();f.panel.render(v({nearby:true,active:false,action:'Start State Park lookout walk',ready:true}));assert.equal(f.button.hidden,false);assert.equal(f.button.disabled,false);f.click();assert.equal(f.count(),1);});
test('near inactive not ready blocks',()=>{const f=fixture();f.panel.render(v({nearby:true,active:false,action:'Start State Park lookout walk'}));assert.equal(f.button.disabled,true);f.click();assert.equal(f.count(),0);});
test('other distant active cue stays hidden',()=>{const f=fixture();f.panel.render(v({id:'square-show',action:'Hit cue',ready:true,cue:true}));assert.equal(f.shell.hidden,true);});
test('near other cue gated normally',()=>{const f=fixture();f.panel.render(v({id:'square-show',nearby:true,action:'Hit cue',ready:true,cue:false}));assert.equal(f.button.disabled,true);f.click();assert.equal(f.count(),0);f.panel.render(v({id:'square-show',nearby:true,action:'Hit cue',ready:true,cue:true}));assert.equal(f.button.disabled,false);f.click();assert.equal(f.count(),1);});
test('even adversarial distant trail action is hidden and disabled',()=>{const f=fixture();f.panel.render(v({action:'unexpected',ready:true}));assert.equal(f.button.hidden,true);assert.equal(f.button.disabled,true);f.click();assert.equal(f.count(),0);});
test('completion/reload or ineligible clears card via null',()=>{const f=fixture();f.panel.render(v());f.panel.render(null);assert.equal(f.shell.hidden,true);});
test('distant after completion inactive hides card',()=>{const f=fixture();f.panel.render(v());f.panel.render(v({active:false}));assert.equal(f.shell.hidden,true);});
test('dispose removes shell',()=>{const f=fixture();f.panel.render(v());f.panel.dispose();assert.equal(f.shell.removed,true);});

