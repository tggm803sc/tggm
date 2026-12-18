import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMusicAwards, awardsView, AWARDS_VENUE, musicCharts, musicPlaques, recordEarnedPlaques } from '../src/world/music-awards.js';
import { settleReleaseDay } from '../src/world/releases.js';

const fixture = () => ({
  profile:{name:'Jordan QA',cash:100,reputation:20,xp:20},
  progress:{xp:20},
  world:{day:27,music:{tracks:[
    {id:'master-1',title:'Queen City Nights',status:'released',release:{day:1,rate:100,channel:'independent'},
      percent:100,quality:2,revenue:{gross:200,streams:10_004_000,streamDays:[{day:26,streams:8_000}]}},
    {id:'master-vault',title:'Private take',status:'unreleased',revenue:{streams:100_000_000}},
  ],ledger:[{id:'master-1:d26',trackId:'master-1',day:26,streams:8_000}]}},
});
const atTheCrown={day:27,sceneId:AWARDS_VENUE,mode:'foot',at:1};
const act=(save,kind,payload={},context=atTheCrown)=>applyMusicAwards(save,kind,payload,context);

test('Top 40 is deterministic and prefers saved per-track streams without doubling ledger rows',()=>{
  const save=fixture();
  const a=musicCharts(save),b=musicCharts(save);
  assert.deepEqual(a,b);
  assert.equal(a.rows.length,40);
  assert.equal(a.player[0].streams,8000);
  assert.equal(a.player[0].artist,'Jordan QA');
  assert.equal(a.player.length,1);
  assert.ok(a.rows.some(track=>track.id==='master-1'));
  assert.ok(a.rows.every((row,i)=>i===0||row.streams<=a.rows[i-1].streams));
  assert.notDeepEqual(musicCharts(save,{day:28}).rows,a.rows);
  assert.equal(musicCharts(save,{day:34}).player[0].streams,0);
});

test('plaque display tiers settle independently once per career without a second wallet payout',()=>{
  const save=fixture(), next=recordEarnedPlaques(save,1);
  assert.deepEqual(musicPlaques(next).map(row=>row.id),['gold','platinum','diamond']);
  assert.equal(next.profile.cash,100);
  assert.equal(save.world.musicAwards,undefined);
  const reload=JSON.parse(JSON.stringify(next));
  assert.equal(recordEarnedPlaques(reload),reload);
  reload.world.music.tracks=[];
  assert.equal(musicPlaques(reload).length,3);
});

test('venue, game time, earned chart place, and correct ceremony step all gate settlement',()=>{
  let save=fixture();
  assert.equal(act(save,'start',{}, {...atTheCrown,day:25}).ok,false);
  assert.equal(act(save,'start',{}, {...atTheCrown,sceneId:'scene-district'}).ok,false);
  assert.equal(act(save,'start',{}, {...atTheCrown,mode:'vehicle'}).ok,false);
  assert.equal(act({ ...save,world:{day:27} },'start').ok,false);
  save=act(save,'start').save;
  assert.equal(awardsView(save,atTheCrown).active.step,0);
  assert.equal(act(save,'cue',{step:2,choice:0}).ok,false);
  save=act(save,'cue',{step:0,choice:0}).save;
  assert.equal(act(save,'cue',{step:0,choice:0}).ok,false);
  save=JSON.parse(JSON.stringify(save));
  save=act(save,'cue',{step:1,choice:1}).save;
  const result=act(save,'cue',{step:2,choice:0});
  assert.equal(result.ok,true);
  assert.equal(result.save.profile.cash,400);
  assert.equal(awardsView(result.save,atTheCrown).receipt.score,3);
  const repeat=act(result.save,'cue',{step:2,choice:0});
  assert.equal(repeat.ok,false);
  assert.equal(repeat.save.profile.cash,400);
  assert.equal(awardsView(result.save,{...atTheCrown,day:29}).year,2);
});

test('legacy releases retain estimated lifetime and newer settlements use live release receipts',()=>{
  const save=fixture();
  delete save.world.music.tracks[0].revenue.streams;
  const result=settleReleaseDay(save,{day:27,at:2});
  assert.ok(result.entries[0].streams>0);
  const track=result.save.world.music.tracks[0];
  assert.equal(track.revenue.streams,2000+result.entries[0].streams);
  const chart=musicCharts(result.save);
  assert.equal(chart.player[0].streams,8000+result.entries[0].streams);
  const stripped={...result.save,world:{...result.save.world,music:{...result.save.world.music,ledger:[]}}};
  assert.equal(settleReleaseDay(stripped,{day:27,at:3}).entries.length,0);
});
