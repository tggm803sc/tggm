import test from 'node:test';
import assert from 'node:assert/strict';
import authored from '../src/world/story/next-albums-playable.json' with { type: 'json' };
import { selectNextAlbumsCopy } from '../scripts/next-albums-source.mjs';

const raw=()=>authored.chapters.flatMap(ch=>ch.missions.map(m=>({
 id:m.id,title:m.title,verseSetup:'Keep the entrance simple',audioPath:'https://example.invalid/no.wav',
 hookChoice:{prompt:'Choose a direction',optionA:{id:m.hook.options[0][0],label:'First option'},
             optionB:{id:m.hook.options[1][0],label:'Second option'}},
})));

test('optional next-albums manifest projects bounded exact-roster text only',()=>{
 const selected=selectNextAlbumsCopy(raw());
 assert.equal(Object.keys(selected).length,6);
 assert.deepEqual(Object.keys(selected['dark-spirits']),['verse','hook','buttons']);
 assert.equal(selected['dark-spirits'].buttons['keep-raw'],'First option');
 assert.deepEqual(selectNextAlbumsCopy(null),{});
 assert.deepEqual(selectNextAlbumsCopy(raw().slice(1)),{});
 assert.deepEqual(selectNextAlbumsCopy([...raw(),raw()[0]]),{});
 const foreign=raw();foreign[0].hookChoice.optionA.id='unearned-override';
 assert.deepEqual(selectNextAlbumsCopy(foreign),{});
 const unsafe=raw();unsafe[0].verseSetup='x'.repeat(501);
 assert.deepEqual(selectNextAlbumsCopy(unsafe),{});
});
