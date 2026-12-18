import { newestReleased } from '../releases.js';
import { readStreetball } from '../streetball.js';

const record = (title, roots, motif) => Object.freeze({ title, roots:Object.freeze(roots), motif:Object.freeze(motif) });
const station = (id, label, format, host, bpm, color, records) =>
  Object.freeze({ id,label,format,host,bpm,color,records:Object.freeze(records) });

/** Original arrangement data; there are no external audio/voice dependencies. */
export const WORLD_RADIO_STATIONS = Object.freeze([
  station('charlotte-heat', '98.7 Charlotte Heat', 'Hip-hop', 'DJ Crownline', 91, '#ef9f59', [
    record('Exit Sign Anthem', [38,38,36,41], [65,62,60,65,69,67,65,62]),
    record('Brickside Gold', [41,44,39,43], [72,68,65,63,68,70,68,65]),
    record('Queen City Blocks', [35,38,42,40], [66,62,59,62,66,69,66,62]),
  ]),
  station('808-velvet', '808 Velvet', 'R&B', 'Maya After Hours', 73, '#d998e4', [
    record('After the Last Session', [45,43,40,38], [72,76,79,76,74,72,69,71]),
    record('Soft Focus', [48,45,41,43], [76,79,81,79,76,72,74,72]),
    record('Lanterns in the Rain', [46,41,44,43], [72,74,77,74,70,69,67,69]),
  ]),
  station('i77-bass', 'I-77 Bass', 'Drill / trap', 'DJ Redline', 145, '#75daca', [
    record('Lane Markers', [33,33,36,31], [64,61,57,64,72,69,64,61]),
    record('Night Gear', [37,34,42,40], [68,65,61,65,73,70,68,65]),
    record('Southbound Signal', [38,35,36,33], [69,65,62,65,74,70,69,65]),
  ]),
  station('cordell-talk', 'Cordell Talk Radio', 'Local talk', 'Cordell', 84, '#edd47e', []),
]);
const byId = new Map(WORLD_RADIO_STATIONS.map(item => [item.id,item]));

export const DEFAULT_WORLD_RADIO_STATION = WORLD_RADIO_STATIONS[0].id;
export const worldRadioStation = id => typeof id === 'string' ? byId.get(id) ?? null : null;
const bounded = (value, max) => typeof value === 'string' ? value.replace(/[\s\u0000-\u001f]+/g, ' ').trim().slice(0,max) : '';

/** No invented score, chart rank, opponent, date or win. The court ledger
 * contains wins and games, not individual winner receipts. */
export function worldRadioHeadlines(save) {
  const listen = [];
  const release = newestReleased(save);
  const title = bounded(release?.title, 70);
  if (title) listen.push({ id:'release:'+bounded(release.id, 60)+':'+title, title:'New music desk',
    line:`Jordan’s latest released track is “${title}.” That is on the local music desk today.` });
  const results = save?.world?.midnightRivals?.results;
  const win = (Array.isArray(results) ? results.slice(-96) : []).filter(result =>
    result?.outcome === 'won' && ['noir','relay'].includes(result.rivalId) &&
    typeof result.id === 'string' && Number.isFinite(result.at))
    .sort((a,b) => b.at-a.at)[0];
  if (win) listen.push({ id:'race:'+bounded(win.id,60), title:'Motorsport desk',
    line:`A verified Exit 78 Midnight Ladder win for Jordan against ${win.rivalId === 'noir' ? 'Noir' : 'Relay'} on the closed course.` });
  const court = readStreetball(save);
  if (court.wins > 0 && court.games >= court.wins) listen.push({ id:`court:${court.wins}:${court.games}`, title:'Pickup scoreboard',
    line:`The career pickup record now shows ${court.wins} ${court.wins === 1 ? 'win' : 'wins'} in ${court.games} ${court.games === 1 ? 'game' : 'games'}.` });
  return listen.length ? listen : [{ id:'community', title:'Community bulletin',
    line:'Nothing new on the career board yet. Check back after releasing a track, winning on the Exit 78 closed course, or notching a pickup win.' }];
}

export function worldRadioProgram(stationId, elapsed, headlines = worldRadioHeadlines()) {
  const spec = worldRadioStation(stationId) || WORLD_RADIO_STATIONS[0];
  const position = Number.isFinite(elapsed) ? Math.max(0,elapsed) : 0;
  if (spec.id === 'cordell-talk') {
    const cards = Array.isArray(headlines) && headlines.length ? headlines : worldRadioHeadlines();
    const seconds = 19, index = Math.floor(position/seconds);
    const story = cards[index % cards.length];
    return { station:spec, segment:`${spec.id}:${index}:${story.id}`, duration:seconds, elapsed:position%seconds,
      title:story.title, commentary:story.line, story, index };
  }
  const seconds = 16*4*60/spec.bpm, index = Math.floor(position/seconds);
  const music = spec.records[index%spec.records.length];
  return { station:spec, segment:`${spec.id}:${index}`, duration:seconds, elapsed:position%seconds,
    title:music.title, commentary:`An original TGG instrumental. ${spec.host} is on the ${spec.format} desk.`, music, index };
}

const tone = (frequency, seconds, gain, shape='sine', end=frequency) => ({frequency,seconds,gain,shape,end});
const midi = note => 440 * 2**((note-69)/12);

/** Notes for one sixteenth in an original station arrangement. Fixed voices
 * per step keep burst work bounded even on a busy Android streetscape. */
export function worldRadioNotes(program, step) {
  const beats = 60/program.station.bpm;
  const beat = step & 15, bar = step >>> 4;
  const voices = [];
  const theme = program.station.id;
  if (theme === 'cordell-talk') {
    if (step < 24 && beat%4 === 0) {
      const tag = [67,71,74,76,74,71];
      voices.push(tone(midi(tag[(step>>>2)%6]), .24, .19, 'triangle'));
    }
    return voices;
  }
  const root = program.music.roots[(bar>>>1)%program.music.roots.length];
  const melody = program.music.motif[(bar * 2 + (beat>>>2))%program.music.motif.length];
  const bass = () => tone(midi(root), beats*.73,.26,theme==='i77-bass'?'triangle':'sine',
    midi(root-(theme==='i77-bass' && beat===10 ? 9 : 0)));
  const kick = () => tone(theme==='i77-bass'?152:127, .16, theme==='808-velvet'?.31:.46, 'sine',41);
  const snare = () => tone(189,.083,.13,'triangle',92);
  const hat = (gain=.024) => tone(6360+(step%5)*180,.027,gain,'square',3490);
  if (theme === '808-velvet') {
    if ([0,10].includes(beat)) voices.push(kick());
    if ([4,12].includes(beat)) voices.push(tone(226,.075,.10,'triangle',124));
    if (beat%4===2) voices.push(hat(.013));
    if ([0,8].includes(beat)) voices.push(bass());
    if (beat===0) for (const add of [12,15,19,22]) voices.push(tone(midi(root+add), beats*3.6,.071,'sine'));
    if (beat===7||beat===14) voices.push(tone(midi(melody),beats*.93,.11,'triangle'));
  } else if (theme === 'i77-bass') {
    if ([0,3,6,10,13].includes(beat)) voices.push(kick());
    if (beat===8||beat===14) voices.push(snare());
    if (beat%2===0||[11,13,15].includes(beat)) voices.push(hat(beat>10?.043:.032));
    if ([0,6,10,13].includes(beat)) voices.push(bass());
    if ([1,5,9,12].includes(beat)) voices.push(tone(midi(melody),beats*.48,.14,'triangle'));
  } else {
    if ([0,6,10,15].includes(beat)) voices.push(kick());
    if ([4,12].includes(beat)) voices.push(snare(),tone(1470,.034,.042,'square',910));
    if (beat%2===0||beat===11) voices.push(hat());
    if ([0,5,10].includes(beat)) voices.push(bass());
    if ([2,7,11].includes(beat)) voices.push(tone(midi(melody),beats*.49,.13,'triangle'));
  }
  return voices;
}
