import test from 'node:test';
import assert from 'node:assert/strict';
import {GRID,CELLS,MAX_CM,MIN_CM,newTerrainDraft,validateTerrainDraft,applyTerrainBrush,draftTerrainPrompt,setTerrainEffects,terrainSummary,createTerrainHistory,exportTerrainDraft,importTerrainDraft} from '../src/terrain-lab-domain.js';
import {createTerrainGeometry,updateTerrainGeometry} from '../src/terrain-lab-renderer.js';
test('one prompt deterministic, bounded original templates with actual material/weather choices',()=>{
 const a=draftTerrainPrompt('rolling hills grass sunset');assert.equal(a.ok,true,a.reason);
 assert.equal(a.method,'Deterministic local template');assert.deepEqual(a.draft,draftTerrainPrompt('rolling hills grass sunset').draft);
 assert.equal(a.draft.lighting,'sunset');assert.ok(terrainSummary(a.draft).maxCm>terrainSummary(a.draft).minCm);
 const b=draftTerrainPrompt('valley granite fog');assert.ok(b.ok);assert.equal(b.draft.weather,'fog');assert.ok(b.draft.swatches.every(v=>v==='granite'));
 assert.equal(draftTerrainPrompt('hills or valley grass').ok,false);
 assert.equal(draftTerrainPrompt('make anything with external asset').ok,false);
});
test('brush edits only bounded footprint, supports clamped heights and material painting',()=>{
 const base=newTerrainDraft(),a=applyTerrainBrush(base,{mode:'raise',x:16,z:16,radius:3,strength:80});
 assert.equal(a.ok,true);assert.equal(a.draft.heightsCm[16*GRID+16],80);
 assert.equal(a.draft.heightsCm[0],0);assert.equal(base.heightsCm[16*GRID+16],0);
 const cap={...base,heightsCm:Array(GRID*GRID).fill(MAX_CM)};assert.equal(applyTerrainBrush(cap,{mode:'raise',x:0,z:0,radius:3,strength:100}).draft.heightsCm[0],MAX_CM);
 const low={...base,heightsCm:Array(GRID*GRID).fill(MIN_CM)};assert.equal(applyTerrainBrush(low,{mode:'lower',x:0,z:0,radius:3,strength:100}).draft.heightsCm[0],MIN_CM);
 const paint=applyTerrainBrush(a.draft,{mode:'paint',x:16,z:16,radius:3,strength:50,swatch:'concrete'});
 assert.equal(paint.ok,true);assert.ok(paint.changed>0&&paint.changed<CELLS*CELLS);assert.deepEqual(paint.draft.heightsCm,a.draft.heightsCm);
 assert.equal(applyTerrainBrush(base,{mode:'paint',x:999,z:16,radius:3,strength:50,swatch:'fake'}).ok,false);
 const smooth=applyTerrainBrush(a.draft,{mode:'smooth',x:16,z:16,radius:3,strength:100});assert.ok(smooth.draft.heightsCm[16*GRID+16]<80);
 const flatten=applyTerrainBrush(a.draft,{mode:'flatten',x:16,z:16,radius:3,strength:100});assert.ok(flatten.changed>0);
});
test('in-memory undo/redo; strict scoped metadata and malformed import rejection',()=>{
 const h=createTerrainHistory(),a=draftTerrainPrompt('terrace dirt rain').draft;
 h.stage(a);assert.deepEqual(h.current,a);assert.deepEqual(h.undo(),newTerrainDraft());assert.deepEqual(h.redo(),a);
 const effects=setTerrainEffects(a,'night','clear');assert.ok(effects.ok);assert.equal(a.weather,'rain');h.stage(effects.draft);h.undo();
 assert.deepEqual(h.redo(),effects.draft);
 const out=exportTerrainDraft(a);assert.deepEqual(importTerrainDraft(out.text).draft,a);
 assert.equal(validateTerrainDraft({...a,scope:'Chester'}).ok,false);assert.equal(validateTerrainDraft({...a,heightsCm:[1]}).ok,false);assert.equal(importTerrainDraft('x'.repeat(50001)).ok,false);
 assert.equal(importTerrainDraft(JSON.stringify({...a,swatches:Array(CELLS*CELLS).fill('external-url')})).ok,false);
});
test('actual Three indexed geometry updates persistent buffer, material groups and valid normals',()=>{
 const g=createTerrainGeometry(),positions=g.getAttribute('position').array,a=newTerrainDraft();
 updateTerrainGeometry(g,a);assert.equal(g.getIndex().count/3,2048);assert.equal(g.groups.length,1);assert.equal(g.getAttribute('position').count,1089);
 assert.ok(g.getAttribute('normal').getY(0)>.99);
 const edit=applyTerrainBrush(a,{mode:'raise',x:16,z:16,radius:3,strength:80}).draft;
 const paint=applyTerrainBrush(edit,{mode:'paint',x:16,z:16,radius:3,strength:50,swatch:'granite'}).draft;
 updateTerrainGeometry(g,paint);assert.equal(g.getAttribute('position').array,positions);assert.equal(g.groups.length,2);
 assert.equal(g.getIndex().count,6144);assert.ok(Math.abs(g.boundingBox.max.y-.8)<.001);assert.ok(g.getAttribute('normal').array.every(Number.isFinite));
 g.dispose();
});
