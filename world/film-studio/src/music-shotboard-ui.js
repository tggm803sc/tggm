import './music-shotboard.css';
import { CAMERA_REFERENCES, MAX_SHOTS, compileApprovedCut, footageFits, makeShot, makeTrack } from './music-shotboard.js';

const root = document.querySelector('#music-shotboard');
const el = (selector) => root.querySelector(selector);
const trackForm = el('#music-track-form');
const shotForm = el('#music-shot-form');
const shotsList = el('#music-shot-list');
const status = el('#music-shot-status');
const audio = el('#music-track-audio');
const audioInput = el('#music-track-file');
const exportButton = el('#music-cut-export');
const rows = [];
let track = null;
let audioUrl = null;
let audioName = null;
const maxSize = 120 * 1024 * 1024;
const camera = el('#music-shot-camera');
const say = (text) => { status.textContent = text; };
const fmtTime = (ms) => (ms / 1000).toFixed(2) + ' s';
for (const preset of CAMERA_REFERENCES) camera.append(new Option(preset.label, preset.id));

function downloadEdit(edit) {
  const json = JSON.stringify(edit, null, 2) + '\n';
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'tgg-approved-music-video-cut.json';
  root.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function sync() {
  exportButton.disabled = !rows.some((row) => row.approved && footageFits(row.shot, row.media));
  el('#music-shot-add').disabled = !track || rows.length >= MAX_SHOTS;
}
function remove(row) {
  row.preview.removeAttribute('src');
  row.preview.load();
  if (row.url) URL.revokeObjectURL(row.url);
  row.card.remove();
  rows.splice(rows.indexOf(row), 1);
}

audioInput.addEventListener('change', () => {
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  audioUrl = null;
  audioName = null;
  audio.removeAttribute('src');
  audio.hidden = true;
  audio.load();
  const file = audioInput.files[0];
  if (!file) return;
  if (file.size > maxSize || !file.type.startsWith('audio/')) {
    audioInput.value = '';
    say('Choose an audio file under 120 MiB.');
    return;
  }
  audioName = file.name;
  audioUrl = URL.createObjectURL(file);
  audio.src = audioUrl;
  audio.hidden = false;
});
el('#music-clear-audio').addEventListener('click', () => {
  audioInput.value = '';
  audioInput.dispatchEvent(new Event('change'));
  say('Local audio cleared. The beat-based plan still works.');
});
audio.addEventListener('error', () => say('That audio could not be decoded. Choose another track or use tempo only.'));

trackForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (track) return;
  try {
    track = makeTrack(Object.fromEntries(new FormData(trackForm)));
    el('#music-track-title').readOnly = true;
    el('#music-track-bpm').readOnly = true;
    el('#music-start-track').disabled = true;
    say(track.title + ' · ' + track.bpm + ' BPM. Beat 1 starts at 0.00 s.');
    sync();
  } catch (error) { say(error.message); }
});

shotForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!track || rows.length >= MAX_SHOTS) return;
  let shot;
  try { shot = makeShot(Object.fromEntries(new FormData(shotForm)), track); }
  catch (error) { say(error.message); return; }
  const view = el('#music-shot-card').content.cloneNode(true);
  const card = view.querySelector('article');
  const get = (selector) => card.querySelector(selector);
  const preview = get('video');
  const input = get('input[type=file]');
  const approve = get('[data-approve]');
  const trim = get('[data-preview-trim]');
  const cue = get('[data-clip-status]');
  const row = { shot, card, preview, media: null, url: null, approved: false };
  get('h3').textContent = shot.label;
  get('[data-cut-time]').textContent = 'Beat ' + shot.beat + ' · edit at ' + fmtTime(shot.timelineStartMs)
    + ' · source ' + fmtTime(shot.clipStartMs) + ' to ' + fmtTime(shot.clipStartMs + shot.durationMs);
  get('[data-camera-ref]').textContent = shot.camera ? shot.camera.label + ' (authored camera reference, not verified capture)' : 'New framing; no authored camera reference.';
  let reviewingTrim = false;
  function reviewState(message) {
    cue.textContent = message;
    const usable = footageFits(shot, row.media);
    approve.disabled = !usable;
    trim.disabled = !usable;
    approve.textContent = row.approved ? 'Undo approval' : 'Approve this take';
    approve.setAttribute('aria-pressed', String(row.approved));
    sync();
  }
  preview.addEventListener('canplay', () => {
    if (!row.media || preview.getAttribute('src') !== row.url) return;
    row.media = { ...row.media, playable: true, duration: preview.duration };
    reviewState(footageFits(shot, row.media)
      ? (row.approved ? 'Approved for the edit plan.' : 'Take is playable. Check the planned trim, then approve it.')
      : 'The selected source range is not present in this video.');
  });
  preview.addEventListener('error', () => {
    if (!row.media) return;
    row.media.playable = false;
    row.approved = false;
    reviewState('Could not play the selected take. Select a supported local video.');
  });
  input.addEventListener('change', () => {
    row.approved = false;
    row.media = null;
    reviewingTrim = false;
    if (row.url) URL.revokeObjectURL(row.url);
    row.url = null;
    preview.removeAttribute('src');
    preview.hidden = true;
    preview.load();
    const file = input.files[0];
    if (!file || file.size > maxSize || !file.type.startsWith('video/')) {
      input.value = '';
      reviewState('Choose a local video under 120 MiB.');
      return;
    }
    reviewState('Checking playback…');
    row.media = { filename: file.name, playable: false, duration: null };
    row.url = URL.createObjectURL(file);
    preview.hidden = false;
    preview.src = row.url;
  });
  trim.addEventListener('click', async () => {
    if (!footageFits(shot, row.media)) return;
    reviewingTrim = true;
    preview.currentTime = shot.clipStartMs / 1000;
    try { await preview.play(); }
    catch { reviewingTrim = false; say('Playback needs another tap on the video.'); }
  });
  preview.addEventListener('timeupdate', () => {
    if (!reviewingTrim || preview.currentTime * 1000 < shot.clipStartMs + shot.durationMs) return;
    reviewingTrim = false;
    preview.pause();
  });
  approve.addEventListener('click', () => {
    if (!footageFits(shot, row.media)) return;
    row.approved = !row.approved;
    reviewState(row.approved ? 'Approved for the edit plan.' : 'Approval removed.');
  });
  get('[data-remove]').addEventListener('click', () => { remove(row); sync(); });
  rows.push(row);
  const after = rows.filter((other) => other.shot.timelineStartMs > shot.timelineStartMs && other !== row)
    .sort((a, b) => a.shot.timelineStartMs - b.shot.timelineStartMs)[0];
  shotsList.insertBefore(card, after?.card || null);
  say('Shot planned. Attach its local draft take when ready.');
  sync();
});

exportButton.addEventListener('click', () => {
  try {
    if (audioName && (!Number.isFinite(audio.duration) || audio.error)) {
      throw new Error('Wait for the soundtrack to load or remove the unsupported file.');
    }
    const soundtrack = audioName ? { filename: audioName, duration: audio.duration } : null;
    const result = compileApprovedCut({ track, shots: rows, soundtrack });
    downloadEdit(result);
    say('Exported ' + result.cuts.length + ' approved take(s). ' + result.excludedCount + ' left out.');
  } catch (error) { say(error.message); }
});
