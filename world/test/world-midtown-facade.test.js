import test from 'node:test';
import assert from 'node:assert/strict';
import { planMidtownWindow, buildFacadeBatches } from '../src/world/game/midtown-art.js';
import '../scripts/lib/dom-shims.mjs';

const building=(style,x,z=-65)=>({id:style,name:style,style,x,z,w:34,d:46,height:21});
test('entrance building styles get varied windows and quieter night light',()=>{
 const brick=building('brick',-40), glass=building('glass',40);
 const layout=Array.from({length:32},(_,i)=>planMidtownWindow(brick,i>>3,i%8));
 assert.deepEqual(layout[5],planMidtownWindow(brick,0,5));
 assert.ok(new Set(layout.map(x=>x.width)).size>=2);
 assert.ok(layout.some(x=>x.lit) && layout.some(x=>!x.lit));
 assert.ok(layout.every(x=>x.offset>=0 && x.offset+x.width<=1 && x.top+x.height<1 && x.glow<.54));
 assert.notEqual(planMidtownWindow(brick,0,0).height,planMidtownWindow(glass,0,0).height);
 assert.equal(planMidtownWindow(building('brick',-40,50),0,1).width,.6);
});
test('facade refresh still uses one atlas and one merged mesh per material type',t=>{
 const prior=globalThis.document;
 const ctx=new Proxy({}, {get(o,k){return o[k] || (k==='createLinearGradient' ? ()=>({addColorStop(){}}) : ()=>{});}});
 globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx})};
 t.after(()=>{if(prior)globalThis.document=prior;else delete globalThis.document;});
 const models=[building('brick',-40),building('brick',-81),building('glass',40)];
 const result=buildFacadeBatches(models);
 assert.equal(result.atlases.length,1);
 assert.equal(result.meshes.length,2);
 assert.equal(result.meshes.reduce((n,m)=>n+m.geometry.index.count,0),models.length*36);
});
