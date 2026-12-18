import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createConcept,addVersion,approve,handoff} from './concept.mjs';
const base=()=>createConcept({id:'first-apartment',title:'First apartment',kind:'environment',brief:'Original furnished apartment'});
const asset={asset:'concept/apartment.svg',provenance:'TGG original design',rights:'original'};
test('approval required and version retained',()=>{const c=addVersion(base(),asset);assert.throws(()=>handoff(c));assert.equal(handoff(approve(c,1,'art-director')).version,1)});
test('new revision invalidates approval',()=>{const c=approve(addVersion(base(),asset),1,'director');assert.throws(()=>handoff(addVersion(c,asset)));assert.equal(c.versions.length,1)});
test('reject unknown rights and missing reviewer',()=>{assert.throws(()=>addVersion(base(),{...asset,rights:'unknown'}));assert.throws(()=>approve(addVersion(base(),asset),1,''))});
