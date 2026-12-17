import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {apartmentConcept} from './apartment-concept.mjs';
import {approve,handoff} from './concept.mjs';
test('registered artwork exists and is not preapproved',()=>{
 const v=apartmentConcept.versions[0];
 assert.equal(v.rights,'original');
 assert.match(readFileSync(new URL('./apartment-concept.svg',import.meta.url),'utf8'),/<svg/);
 assert.equal(v.asset,'tgg-studios/apartment-concept.svg');
 assert.throws(()=>handoff(apartmentConcept));
 assert.equal(handoff(approve(apartmentConcept,1,'test reviewer')).target,'world/');
});
