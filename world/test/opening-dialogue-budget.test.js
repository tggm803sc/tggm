import test from 'node:test';
import assert from 'node:assert/strict';
import { CINEMATIC_SEQUENCES, identSequenceFor } from '../src/world/game/cinematic-sequences.js';

test('the spoken opening is short enough to read from the couch', () => {
  const beats = ['awakening','family-goodbye','departure','interstate','charlotte-arrival','apartment-intro'];
  let total=0;
  for (const id of beats) {
    const lines=CINEMATIC_SEQUENCES[id].shots.map(shot=>shot.line?.text).filter(Boolean);
    assert.ok(lines.length<=3,`${id} doesn't tell the entire story before the player can act`);
    for(const line of lines){
      assert.ok(line.length<=86,`${id}: no long subtitle card`);
      assert.ok(line.trim().split(/\n/).length<=2,`${id}: no paragraph`);
    }
    total+=lines.length;
  }
  assert.ok(total<=12,`The six opening scenes have ${total} spoken turns`);
});

test('the opening card places Chester in South Carolina', () => {
  assert.ok(CINEMATIC_SEQUENCES['tgg-ident'].shots.some(shot=>shot.title==='CHESTER, SOUTH CAROLINA'));
  assert.ok(identSequenceFor({profile:{name:'QA'}}).shots.some(shot=>/Chester, SC/i.test(shot.chapter||'')||/Chester, SC/i.test(shot.title||'')));
});
