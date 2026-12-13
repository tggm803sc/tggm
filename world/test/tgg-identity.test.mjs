import test from 'node:test';
import assert from 'node:assert/strict';
import {createCharacterCandidate, changeCharacterWardrobe, validateCharacterPackage} from '../src/world/game/character-factory.js';
import {APPEARANCE} from '../src/world/avatar-config.js';

const make = seed => createCharacterCandidate({seed});
test('reject crossed identity records even when both IDs are well formed',()=>{
  const crossed={...make('A'),characterId:make('B').characterId};
  assert.equal(validateCharacterPackage(crossed).ok,false);
  assert.equal(changeCharacterWardrobe(crossed, crossed.wardrobe.outfitId).error,'invalid_character');
});
test('invalid save revisions cannot corrupt the next wardrobe revision',()=>{
  const a=make('A');
  for(const version of [0,-1,1.1,'1',null,Number.MAX_SAFE_INTEGER]){
    assert.equal(changeCharacterWardrobe({...a,version},a.wardrobe.outfitId).error,'invalid_character');
  }
});
test('identity survives outfit changes and JSON reload across 64 residents',()=>{
  for(let i=0;i<64;i++){
    const a=make('resident-'+i);
    const before=structuredClone(a);
    const outfit=APPEARANCE.outfits.find(o=>o.id!==a.wardrobe.outfitId);
    const result=changeCharacterWardrobe(a,outfit.id);
    assert.equal(result.ok,true);
    const b=JSON.parse(JSON.stringify(result.character));
    assert.equal(validateCharacterPackage(b).ok,true);
    assert.equal(b.characterId,make(a.seed).characterId);
    assert.deepEqual(b.identity.avatar,{...a.identity.avatar,outfit:outfit.id});
    assert.equal(b.version,a.version+1);
    assert.deepEqual(a,before);
    result.character.identity.avatar.faceRig.testChange=1;
    assert.deepEqual(a.identity.avatar.faceRig,before.identity.avatar.faceRig);
  }
});
