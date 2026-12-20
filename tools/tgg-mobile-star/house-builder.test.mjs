import test from 'node:test';
import assert from 'node:assert/strict';
import { deterministic, validateSelection, buildBlueprint } from './house-builder.mjs';
import { validateRoom, FAMILY_BUILD_UNIT } from '../../world/src/world/life/furniture-room.js';
import { eligible, client } from './worker.mjs';
test('literal design request selects allowed catalog IDs',()=>assert.deepEqual(deterministic('Chester sofa and lamp'),['two-seat-sofa','warm-floor-lamp']));
test('structured mobile house plan maps catalog',()=>assert.deepEqual(deterministic('Implement House plan','[{"type":"TV"},{"type":"Rug"}]'),['flat-screen-tv','woven-area-rug']));
test('rejects unknown objects, duplicates, negative constraints, oversized prompts',()=>{
 assert.throws(()=>deterministic('House','[{"type":"Road"}]'));assert.throws(()=>validateSelection(['warm-floor-lamp','warm-floor-lamp']));assert.throws(()=>deterministic('No sofa'));assert.throws(()=>deterministic('x'.repeat(241)));assert.throws(()=>validateSelection(['../../script']));
});
test('real World validator accepts manufactured blueprint; deterministic digest',()=>{
 const ids=['flat-screen-tv','warm-floor-lamp','side-table'];const a=buildBlueprint(ids),b=buildBlueprint(ids);
 assert.equal(a.items,3);assert.equal(a.sha256,b.sha256);assert.equal(a.blueprint.unit,FAMILY_BUILD_UNIT);assert.equal(validateRoom(a.blueprint,{unit:FAMILY_BUILD_UNIT}).ok,true);
});
test('rejects unapproved, foreign project and altered operation',()=>{
 const t={task_id:'12345678-1234-1234-1234-123456789abc',project_id:'tggm',target_adapter:'star-mobile',operation:'studio.draft.review',status:'queued',approval:{required:true,approved:true},inputs:{branch_policy:'isolated-draft-only'}};
 assert.equal(eligible(t),true);assert.equal(eligible({...t,approval:{required:true,approved:false}}),false);assert.equal(eligible({...t,project_id:'other'}),false);assert.equal(eligible({...t,operation:'git.push'}),false);assert.throws(()=>client('https://example.com','x'.repeat(32)));
});
