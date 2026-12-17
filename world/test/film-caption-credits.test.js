import test from 'node:test';
import assert from 'node:assert/strict';
import { addCaptionToFilm, exportFilmCredits, exportFilmWebVtt, normalizeCredits, resolveCaptionCues } from '../src/film/caption-credits.mjs';

const shotA = { id: 'shot-a', name: 'A', duration: 1.5 };
const shotB = { id: 'shot-b', name: 'B', duration: 2.75 };
const makeFilm = () => ({ title: 'Fixture', shots: [shotA, shotB] });

test('real film timeline anchors cues to their shots and exports safe WebVTT after reorder', () => {
  const film = makeFilm();
  film.captionCues = addCaptionToFilm(film, { shotId: 'shot-b', inSeconds: 0.25, outSeconds: 1.5, text: '[Instrumental]\nA < B & C --> D' });
  assert.equal(resolveCaptionCues(film)[0].startMs, 1750);
  assert.match(exportFilmWebVtt(film), /^WEBVTT\n\n00:00:01\.750 --> 00:00:03\.000\n\[Instrumental\]\nA &lt; B &amp; C --&gt; D\n$/);
  assert.equal(resolveCaptionCues({ ...film, shots: [shotB, shotA] })[0].startMs, 250);
});

test('rejects overlap, out-of-shot time, caption structure injection and removed-shot export', () => {
  const film = makeFilm();
  const cue = { shotId: 'shot-a', inSeconds: 0, outSeconds: 1, text: 'One' };
  film.captionCues = addCaptionToFilm(film, cue);
  assert.throws(() => addCaptionToFilm(film, { ...cue, inSeconds: 0.9, outSeconds: 1.2 }), /overlap/);
  assert.throws(() => addCaptionToFilm(film, { ...cue, outSeconds: 2 }), /within/);
  assert.throws(() => addCaptionToFilm(film, { ...cue, inSeconds: -0.0001 }), /start and end/);
  assert.throws(() => addCaptionToFilm(film, { ...cue, text: 'Hi\n\nNOTE forged' }), /nonempty caption/);
  assert.throws(() => exportFilmWebVtt({ ...film, shots: [shotB] }), /removed shot/);
});

test('exports only named credits entered by the author; duplicate and line-break injection are refused', () => {
  assert.equal(exportFilmCredits({ ...makeFilm(), creditRows: [{ role: ' Animation ', name: 'Fixture Team' }] }),
    'Fixture\n\nAnimation — Fixture Team\n');
  assert.equal(exportFilmCredits(makeFilm()), 'Fixture\n\n');
  assert.throws(() => normalizeCredits([{ role: 'Writer', name: 'A' }, { role: 'writer', name: 'a' }]), /already/);
  assert.throws(() => normalizeCredits([{ role: 'Writer', name: 'Name\nAnother row' }]), /one line/);
});
