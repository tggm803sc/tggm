import assert from 'node:assert/strict';
import { test } from 'node:test';
import { selectDuelCards } from '../src/act2-cypher-battle.js';
import { CYPHER_BAR_CARDS } from '../src/act2-cypher-battle-state.js';

test('early topic rebuttal has a real button and repeat remains a deliberate option',()=>{
  const used=new Set(['count-in']);
  const choices=selectDuelCards(CYPHER_BAR_CARDS,{topic:'roots',round:1,bar:2,used});
  assert.equal(choices.length,6);
  assert.equal(choices[0].id,'answer-roots');
  assert.equal(new Set(choices.map(c=>c.id)).size,6);
  assert.ok(choices.some(c=>used.has(c.id)));
  assert.notEqual(selectDuelCards(CYPHER_BAR_CARDS,{topic:'roots',round:1,bar:5,used})[0].id,'answer-roots');
});
