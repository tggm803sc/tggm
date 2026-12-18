import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorldRadio } from '../src/world/game/world-radio.js';
import { createCustomMusicPlayback, linkCatalogToWorldRadio } from '../src/world/game/custom-music-playback.js';
import { WORLD_RADIO_STATIONS, worldRadioHeadlines, worldRadioProgram, worldRadioNotes } from '../src/world/game/world-radio-program.js';

test('four original styles advance deterministically and only emit bounded note events', () => {
  const signatures = [];
  for (const station of WORLD_RADIO_STATIONS) {
    const prev = worldRadioProgram(station.id, 0);
    const next = worldRadioProgram(station.id, prev.duration + 1);
    assert.equal(next.index,1);
    assert.ok(Math.abs(next.elapsed-1)<1e-8);
    assert.notEqual(prev.segment,next.segment);
    const notes = Array.from({length:64},(_,i)=>worldRadioNotes(prev,i));
    assert.ok(notes.some(row=>row.length));
    assert.ok(notes.every(row=>row.length<=7 && row.every(note=>note.frequency>0 && note.end>0 && note.seconds>0)));
    signatures.push(JSON.stringify(notes));
  }
  assert.equal(new Set(signatures).size,4);
  assert.equal(worldRadioProgram('not-a-station',-100).station.id,'charlotte-heat');
});

test('Cordell reports only real released records, closed-course wins and earned pickup totals', () => {
  assert.match(worldRadioHeadlines({})[0].line,/Nothing new/);
  const save = { world:{
    music:{tracks:[
      {id:'old',status:'released',title:'Old Record',release:{day:1,hour:3}},
      {id:'fresh',status:'released',title:'Night Signal',release:{day:3,hour:3}},
      {id:'unreleased',status:'unreleased',title:'Secret unreleased material',release:{day:12,hour:3}},
    ]},
    midnightRivals:{results:[
      {id:'verified',rivalId:'relay',outcome:'won',at:40},
      {id:'lost',rivalId:'noir',outcome:'lost',at:45},
      {id:'fake',rivalId:'unknown',outcome:'won',at:55},
    ]},
    streetball:{wins:3,games:5},
  }};
  const stories = worldRadioHeadlines(save);
  assert.deepEqual(stories.map(story=>story.title),['New music desk','Motorsport desk','Pickup scoreboard']);
  assert.match(stories[0].line,/Night Signal/);
  assert.doesNotMatch(stories[0].line,/Secret|Old Record/);
  assert.match(stories[1].line,/against Relay on the closed course/);
  assert.match(stories[2].line,/3 wins in 5 games/);
  assert.match(worldRadioProgram('cordell-talk',39,stories).commentary,/3 wins/);
  assert.match(worldRadioHeadlines({world:{streetball:{wins:9,games:3}}})[0].line,/Nothing new/);
});

function mockAudio() {
  const gainSamples = [], created = [];
  const knob = () => ({value:0,setValueAtTime(v){this.value=v},exponentialRampToValueAtTime(v){this.value=v},
    setTargetAtTime(v){this.value=v;gainSamples.push(v)}});
  const ctx = { state:'suspended',currentTime:0,destination:{}, resume(){this.state='running';return Promise.resolve()},
    close(){this.state='closed';return Promise.resolve()},
    createGain(){return {gain:knob(),connect(){},disconnect(){}}},
    createBiquadFilter(){return {frequency:knob(),connect(){},disconnect(){}}},
    createOscillator(){
      const node={frequency:knob(),starts:0,stops:0,connect(){},disconnect(){},
        start(){this.starts++},stop(){this.stops++}};
      created.push(node);
      return node;
    },
  };
  return {ctx, created, gainSamples};
}

test('one transport persists across car/home/court, stays silent by default, and never floods audio on resume', async () => {
  const {ctx,created,gainSamples} = mockAudio();
  let init=0, at=0, callback=null, active=0;
  const saves = [];
  const radio = createWorldRadio({
    station:'808-velvet', now:()=>at, onStation:id=>saves.push(id),
    createContext:()=>{init++;return ctx;},
    startInterval:fn=>{callback=fn;active++;return 71},
    stopInterval:id=>{assert.equal(id,71);active--;callback=null},
  });
  radio.setMix({zone:'car'});
  radio.tune('i77-bass');
  assert.equal(init,0); assert.equal(radio.snapshot().audible,false);
  assert.deepEqual(saves,['i77-bass']);
  at=1000; ctx.currentTime=1;
  radio.toggle(true);
  await Promise.resolve();
  const inCar=radio.snapshot();
  assert.equal(inCar.audioState,'running');
  assert.equal(inCar.audible,true);
  assert.equal(init,1);assert.equal(active,1);
  assert.ok(created.length>0);
  for (const zone of ['house','court']) {
    at+=70; ctx.currentTime+=.07;
    radio.setMix({zone});
    callback();
    const state=radio.snapshot();
    assert.equal(state.segment,inCar.segment);
    assert.ok(state.elapsed>inCar.elapsed);
    assert.equal(state.audible,true);
  }
  assert.ok(gainSamples.includes(.22)&&gainSamples.includes(.15)&&gainSamples.includes(.13));
  radio.setMix({zone:'outside'});
  at+=300_000; ctx.currentTime+=300;
  const before=created.length;
  callback();
  assert.equal(created.length,before); assert.equal(radio.snapshot().listening,true);
  radio.setMix({zone:'court',muted:true}); callback();
  assert.equal(created.length,before);
  radio.setMix({muted:false,paused:true}); callback();
  assert.equal(created.length,before);
  radio.setMix({paused:false}); callback();
  assert.equal(init,1);
  assert.ok(created.length-before<=30);
  assert.ok(radio.snapshot().liveVoices<=30);
  radio.destroy();
  assert.equal(ctx.state,'closed');
  assert.equal(active,0);
});

test('caption updates when new verified data lands; local voice is optional and never remote', async () => {
  const {ctx} = mockAudio();
  let save={}, at=0, heartbeat;
  const lines=[];
  class Utterance { constructor(text) { this.text=text; } }
  const online={lang:'en-US',localService:false};
  const local={lang:'en-US',localService:true};
  const speechSynthesis = { getVoices:()=>[online,local], speak:utterance=>lines.push(utterance), cancel() {} };
  const radio = createWorldRadio({ station:'cordell-talk', getSave:()=>save, now:()=>at, createContext:()=>ctx,
    media:{speechSynthesis,SpeechSynthesisUtterance:Utterance}, startInterval:fn=>{heartbeat=fn;return 1;},stopInterval(){}});
  radio.setMix({zone:'car'});radio.toggle(true);await Promise.resolve();
  assert.match(radio.snapshot().commentary,/Nothing new/);
  save={world:{streetball:{wins:1,games:2}}};
  at=3000;ctx.currentTime=3;heartbeat();
  assert.match(radio.snapshot().commentary,/1 win in 2 games/);
  assert.equal(lines.length,0);
  radio.setVoiceWanted(true);heartbeat();heartbeat();
  assert.equal(lines.length,1);
  assert.equal(lines[0].voice,local);
  radio.destroy();
});

test('invalid/unpersisted stations leave the receiver unchanged', () => {
  const radio = createWorldRadio({onStation:()=>{throw new Error('write failed')}});
  assert.equal(radio.tune('inexistent').id,'charlotte-heat');
  const response = radio.tune('808-velvet');
  assert.equal(response.id,'charlotte-heat');
  assert.match(response.error,/Could not save/);
  radio.destroy();
});

test('catalog audio exclusively holds the shared receiver without retuning or resetting its clock', async () => {
  const {ctx,created} = mockAudio();
  const receiverGain = ctx.createGain();
  const makeGain = ctx.createGain;
  let first = true;
  ctx.createGain = () => { if (first) { first = false; return receiverGain; } return makeGain(); };
  let at=0, heartbeat=() => {};
  const radio = createWorldRadio({ station:'charlotte-heat', now:()=>at, createContext:()=>ctx,
    startInterval:fn=>(heartbeat=fn,1), stopInterval(){} });
  const playback = [];
  const player = createCustomMusicPlayback({baseURL:'https://example.invalid/world/world.html',createMedia(){
    const media = Object.assign(new EventTarget(), {
      play(){ playback.push(this); assert.equal(radio.snapshot().audible,false);
        assert.equal(receiverGain.gain.value,0,'mutes before file playback can begin');
        return Promise.resolve(); },
      pause(){ this.paused=true; }, removeAttribute(key){ delete this[key]; }, load(){},
    });
    return media;
  }});
  const unlink = linkCatalogToWorldRadio(player,radio);
  const track = { title:'QA tone', audioPath:'Disposable-tone.wav' };
  radio.setMix({zone:'car'});
  radio.toggle(true); await Promise.resolve();
  const before = radio.snapshot();
  assert.equal(before.audible,true);
  for (const source of ['car','studio','boombox','station']) {
    assert.equal(player.play(track,source),true);
    assert.equal(radio.snapshot().catalogActive,true);
    await Promise.resolve();
    assert.equal(player.state.state,'playing');
    at+=50;ctx.currentTime=at/1000;
    const scheduled = created.length;
    heartbeat();
    assert.equal(created.length,scheduled,'suppressed after audio unlock and throughout playback');
    const state = radio.snapshot();
    assert.equal(state.id,before.id);
    assert.equal(state.segment,before.segment);
    assert.ok(state.elapsed>before.elapsed);
    assert.equal(state.listening,true,'the already-armed receiver stays tuned');
    if (source==='station') playback.at(-1).dispatchEvent(new Event('error'));
    else player.stop(source);
    assert.equal(playback.at(-1).paused,true);
    assert.equal(radio.snapshot().catalogActive,false);
    assert.equal(radio.snapshot().audible,true);
    assert.equal(receiverGain.gain.value,.22);
  }
  radio.toggle(false);
  player.play(track,'boombox'); player.stop();
  assert.equal(radio.snapshot().audible,false,'catalog never arms a previously silent receiver');
  unlink(); radio.destroy();
});
