import { AUDITION_SECONDS, TONE_PROFILES, createToneAudition, describeTone } from './room-tone-library.js';
import './room-tone-library.css';

const root = document.querySelector('#room-tone-library');
const get = (selector) => root.querySelector(selector);
const room = get('#tgg-tone-profile');
const condition = get('#tgg-tone-weather');
const mute = get('#tgg-tone-mute');
const play = get('#tgg-tone-play');
const stop = get('#tgg-tone-stop');
const output = get('#tgg-tone-reference');
const details = get('#tgg-tone-details');
const status = get('#tgg-tone-status');
let current = null;

const say = (value) => { status.textContent = value; };
const audition = createToneAudition({ onStop(reason) {
  stop.disabled = true;
  if (reason === 'ended') say('Audition finished. Press play to hear it again.');
  if (reason === 'muted') say('Preview muted and stopped.');
  if (reason === 'hidden' || reason === 'stopped') say('Audition stopped.');
} });

for (const tone of TONE_PROFILES) room.add(new Option(tone.label, tone.id));
room.value = 'studio';
mute.checked = true;
function refreshReference() {
  audition.stop('changed');
  current = describeTone(room.value, condition.value);
  details.textContent = current.profileLabel
    + ' · bed filter ' + current.layers.bedFilterHz + ' Hz'
    + ' · hum ' + current.layers.humHz + ' Hz'
    + ' · effective rain ' + Math.round(current.effectiveRain * 100) + '%';
  say(audition.muted ? 'Preview is muted.' : 'Tone selected. Press play to audition.');
}
room.addEventListener('change', refreshReference);
condition.addEventListener('change', refreshReference);
mute.addEventListener('change', () => {
  audition.setMuted(mute.checked);
  play.disabled = mute.checked;
  say(mute.checked ? 'Preview is muted.' : 'Preview enabled. Press play to audition.');
});
play.addEventListener('click', () => {
  const result = audition.play(room.value, condition.value);
  if (!result.ok) {
    say(result.reason === 'muted' ? 'Preview is muted.' : 'Room tone is unavailable in this browser.');
    return;
  }
  stop.disabled = false;
  say('Playing ' + result.tone.profileLabel + ' for up to ' + AUDITION_SECONDS + ' seconds.');
});
stop.addEventListener('click', () => audition.stop());
document.addEventListener('visibilitychange', () => { if (document.hidden) audition.stop('hidden'); });
window.addEventListener('pagehide', () => audition.stop('hidden'));
output.addEventListener('click', () => {
  const file = new Blob([JSON.stringify(current, null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(file);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'tgg-room-tone-' + current.profileId + '-' + current.weatherPreset + '.json';
  root.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  say('Room-tone reference downloaded. No audio file was exported.');
});
refreshReference();
