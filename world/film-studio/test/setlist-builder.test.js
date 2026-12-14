import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSetlistReceipt, makeSetlistBlock, restoreSetlist, setMetadata, shiftSetlistBlock } from '../src/setlist-builder.js';

const show = (changes = {}) => setMetadata({ title: 'Midnight proof', venue: 'neon-room', start: '23:59', slot: '4', ...changes });
const song = makeSetlistBlock({ title: 'Original opener', type: 'track', duration: '3:00', cue: 'White spot on beat one' });
const transition = makeSetlistBlock({ title: 'Check mic 2', type: 'changeover', duration: '1:30' });

test('actual venue, midnight crossover, running time and slot overrun are calculated', () => {
  const result = buildSetlistReceipt({ show: show(), blocks: [song, transition] });
  assert.equal(result.show.venueName, 'The Neon Room');
  assert.equal(result.fitsVenueHours, true);
  assert.equal(result.blocks[1].clock, '00:02:00 (+1 day)');
  assert.equal(result.finish, '00:03:30 (+1 day)');
  assert.equal(result.slotRemainingSeconds, -30);
  assert.equal(result.blocks[0].cue, 'White spot on beat one');
  assert.deepEqual(restoreSetlist(JSON.stringify(result)), { show: show(), blocks: [song, transition] });
});
test('moving a block recomputes timings without mutating inputs', () => {
  const blocks = [song, transition];
  const moved = shiftSetlistBlock(blocks, 1, -1);
  assert.deepEqual(blocks, [song, transition]);
  assert.deepEqual(shiftSetlistBlock(blocks, 0, -1), blocks);
  assert.deepEqual(shiftSetlistBlock(blocks, -2, 1), blocks);
  assert.equal(buildSetlistReceipt({ show:show(), blocks:moved }).blocks[1].startOffsetSeconds, 90);
});
test('venue hours outside the show are flagged; malformed data cannot restore', () => {
  assert.equal(buildSetlistReceipt({ show:show({start:'10:00'}), blocks:[song] }).fitsVenueHours, false);
  assert.throws(() => show({ venue:'unlisted-room' }), /TGG rehearsal room or stage/);
  assert.throws(() => show({ start:'25:00' }), /24-hour/);
  assert.throws(() => makeSetlistBlock({title:'Too long',type:'track',duration:'30:00'}), /Duration/);
  assert.throws(() => makeSetlistBlock({title:'Invalid',type:'track',duration:'1:99'}), /M:SS/);
  assert.equal(restoreSetlist(JSON.stringify({ format:'tgg.production-setlist.v1', show:show(), blocks:[{}] })), null);
});
