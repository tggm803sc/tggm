import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILD_ZONE, FURNITURE_CATALOG } from '../src/world/life/furniture-room.js';
import { renderBuildCutaway } from '../src/world/ui/furniture-build.js';

function svgFixture(){
 const doc={createElementNS:(_ns,tag)=>node(tag)};
 function node(tag){
  return {tag,ownerDocument:doc,children:[],attrs:{},append(e){this.children.push(e);},
   replaceChildren(){this.children=[];},setAttribute(k,v){this.attrs[k]=v;}};
 }
 return node('svg');
}
const item = {id:'selected',catalogId:FURNITURE_CATALOG[0].id,x:BUILD_ZONE.minX+.25,z:BUILD_ZONE.minZ+.25,rotation:0};

test('placement diagram shows shared validity without changing the draft',()=>{
 const svg=svgFixture();
 const draft=[item];
 const frozen=JSON.stringify(draft);
 const ghost={...item,x:item.x+.25};
 for(const valid of [true,false]){
  renderBuildCutaway(svg,{items:draft,ghost,valid,selected:item.id});
  assert.match(svg.attrs['aria-label'],valid?/^Fits here · /:/^Blocked here · /);
  const parts=svg.children.map(x=>x.attrs['data-part']);
  assert.ok(parts.includes(valid?'valid-preview':'blocked-preview'));
  assert.ok(!parts.includes('staged-item'));
 }
 assert.equal(JSON.stringify(draft),frozen);
});

test('placement diagram shows a clipped obstacle and a staged item when idle',()=>{
 const svg=svgFixture(),{minX,minZ}=BUILD_ZONE;
 renderBuildCutaway(svg,{items:[item],colliders:[{minX:minX-.5,maxX:minX+.25,minZ:minZ-.5,maxZ:minZ+.25},{minX:0,maxX:1,minZ:0,maxZ:1}]});
 assert.equal(svg.attrs['aria-label'],'Apartment 2B furnishing zone cutaway');
 const parts=svg.children.map(x=>x.attrs['data-part']);
 assert.equal(parts.filter(p=>p==='obstacle').length,1);
 assert.ok(parts.includes('staged-item'));
});
