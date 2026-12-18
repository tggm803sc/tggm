/**
 * The editor's authoring loop, driven through its real handlers.
 *
 * The unit tests cover the data round-trip; this covers the wiring an author
 * actually touches: pick a shipped sequence, edit a title, paste a sequence in,
 * and export it back as the literal for `cinematic-sequences.js` — including the
 * exact slice of the real file the export replaces.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { CINEMATIC_SEQUENCES } from '../src/world/game/cinematic-sequences.js';
import { sequenceToTimeline, findSequenceLiteral, replaceSequenceLiteral } from '../src/world/ui/cinematic-authoring.js';
import { openTimelineEditor, previewTimelineThrough } from '../src/world/ui/cinematic-timeline.js';
import { installDocument } from './fixtures/mini-dom.mjs';
import { previewStub } from './fixtures/preview-session.mjs';

const SOURCE = readFileSync(new URL('../src/world/game/cinematic-sequences.js', import.meta.url), 'utf8');

/** An editor wired the way `main.js` wires it, over a fake document. */
function openEditor({ pose = null } = {}) {
  const dom = installDocument();
  const { calls, session } = previewStub(pose ? { pose } : {});
  const editor = openTimelineEditor({
    sequences: Object.keys(CINEMATIC_SEQUENCES),
    loadSequence: (id) => ({
      sequence: CINEMATIC_SEQUENCES[id],
      source: { source: SOURCE, replace: (literal) => replaceSequenceLiteral(SOURCE, id, literal) },
    }),
    onPreview: (timeline, options) => previewTimelineThrough(session, timeline, options),
  });
  const root = dom.body.querySelector('.tgg-timeline');
  return { dom, editor, root, calls, session };
}

const picker = (root) => root.querySelector('.tgg-timeline-source')?.children.find((node) => node.tagName === 'SELECT');

test('the picker offers every authored sequence and nothing invented', () => {
  const { dom, editor, root } = openEditor();
  try {
    const select = picker(root);
    assert.ok(select, 'the editor shows a sequence picker');
    const values = select.options.map((option) => option.value).filter(Boolean);
    assert.deepEqual(values, Object.keys(CINEMATIC_SEQUENCES), 'the options are exactly the shipped sequences');
    assert.equal(select.options[0].textContent, 'New cinematic', 'a blank authoring session is still available');
  } finally {
    editor?.close();
    dom.teardown();
  }
});

test('picking a real sequence loads it, edits in place, and previews its own cameras', () => {
  const { dom, editor, root, calls } = openEditor();
  try {
    const select = picker(root);
    select.value = 'apartment-intro';
    select.dispatch('change');

    const shots = root.querySelectorAll(".tgg-timeline-shot");
    assert.equal(shots.length, CINEMATIC_SEQUENCES['apartment-intro'].shots.length, 'every shot is listed');
    assert.match(root.text, /Authored sequence/, 'the header says this is a shipped sequence, not a fresh timeline');
    assert.equal(root.querySelector('.tgg-timeline-title').textContent, CINEMATIC_SEQUENCES['apartment-intro'].title, 'the sequence title is shown');

    // Edit one visible field on the Maya beat; the hidden data must survive.
    const mayaIndex = CINEMATIC_SEQUENCES['apartment-intro'].shots.findIndex((shot) => shot.line?.speaker === 'Maya');
    const row = shots[mayaIndex];
    const title = row.querySelectorAll('input').find((input) => input.labelText === 'title');
    title.value = 'THE LIFT';
    title.dispatch('change');

    root.button('Preview').click();
    const { input } = calls[0];
    const mayaPreview = input.shots[mayaIndex];
    assert.equal(mayaPreview.title, 'THE LIFT', 'the edited title goes to the player');
    assert.deepEqual(mayaPreview.camera.pos, CINEMATIC_SEQUENCES['apartment-intro'].shots[mayaIndex].camera.pos, 'the authored camera is used, not the author’s viewpoint');
    assert.equal(mayaPreview.line.speaker, 'Maya', 'the speaker survives an edit to another field');
  } finally {
    editor?.close();
    dom.teardown();
  }
});

test('a pasted sequence loads and its shots appear', () => {
  const { dom, editor, root } = openEditor();
  try {
    root.button('Paste…').click();
    const area = root.querySelector('.tgg-timeline-import');
    assert.ok(area, 'the paste panel opens');
    area.value = JSON.stringify(CINEMATIC_SEQUENCES['family-goodbye']);
    root.button('Load').click();

    const shots = root.querySelectorAll(".tgg-timeline-shot");
    assert.equal(shots.length, CINEMATIC_SEQUENCES['family-goodbye'].shots.length);
    assert.match(root.text, /family-goodbye/, 'the loaded id is reported');
  } finally {
    editor?.close();
    dom.teardown();
  }
});

test('an unreadable paste is refused without wiping the open timeline', () => {
  const { dom, editor, root } = openEditor();
  try {
    const select = picker(root);
    select.value = 'awakening';
    select.dispatch('change');
    const before = root.querySelectorAll(".tgg-timeline-shot").length;

    root.button('Paste…').click();
    root.querySelector('.tgg-timeline-import').value = 'not json at all';
    root.button('Load').click();

    assert.equal(root.querySelectorAll(".tgg-timeline-shot").length, before, 'the working timeline is untouched');
    assert.match(root.text, /Could not load/, 'the author is told why');
  } finally {
    editor?.close();
    dom.teardown();
  }
});

test('the export gives back the literal for the edited sequence', () => {
  const { dom, editor, root } = openEditor();
  try {
    const select = picker(root);
    select.value = 'awakening';
    select.dispatch('change');
    const rows = root.querySelectorAll(".tgg-timeline-shot");
    const title = rows[0].querySelectorAll('input').find((input) => input.labelText === 'title');
    assert.ok(title, 'the first shot has a title field');
    title.value = 'SIX TWELVE';
    title.dispatch('change');

    root.button('To sequence code').click();
    const exported = root.querySelector('.tgg-timeline-export').value;

    // This editor was opened with the shipped file, so the export is the whole
    // patched file: exactly what an author saves back into the repository.
    assert.match(exported, /^\/\*\*/m, 'the file header is returned');
    assert.match(exported, /const shot = \(duration, camera, extra = \{\}\) =>/, 'the file helpers are returned');
    assert.match(exported, /SIX TWELVE/, 'the edit is in it');
    assert.ok(!/shot\([\d.]+, null/.test(exported), 'no shot lost its camera to the edit');
    assert.ok(!/push\([\d.]+, null/.test(exported), 'no push lost its camera to the edit');
    assert.match(exported, /export function identSequenceFor/, 'the code after the entry is intact');
    assert.match(exported, /export function missionOutroSequence/, 'the rest of the code is intact');
    assert.match(exported, /'charlotte-arrival': \{/, 'the entries before the edit are intact');
    assert.equal(findSequenceLiteral(exported, 'awakening').text.startsWith("  'awakening': {"), true, 'the entry is keyed the way the file keys it');
    assert.equal(findSequenceLiteral(exported, 'family-goodbye').text, findSequenceLiteral(SOURCE, 'family-goodbye').text, 'other sequences are byte-identical');
  } finally {
    editor?.close();
    dom.teardown();
  }
});

test('exporting a sequence that is built at play time says so and offers the literal only', () => {
  const { dom, editor, root } = openEditor();
  try {
    // A timeline loaded from paste has no file source, so the export cannot
    // claim to have patched the file; it must offer the literal to add.
    root.button('Paste…').click();
    root.querySelector('.tgg-timeline-import').value = JSON.stringify({
      id: 'intro-courier',
      kind: 'mission',
      title: 'Courier',
      shots: [{ duration: 2, camera: { pos: [0, 2, 4], target: [0, 1, 0] }, title: 'GO' }],
    });
    root.button('Load').click();
    root.button('To sequence code').click();

    const text = root.querySelector('.tgg-timeline-export').value;
    assert.match(text, /^ {2}'intro-courier': \{$/m, 'the literal is still produced');
    assert.match(root.text, /add or replace/, 'the panel says this is an addition, not a patch');
  } finally {
    editor?.close();
    dom.teardown();
  }
});

test('a sequence timeline is the same data the chained helpers produce', () => {
  const timeline = sequenceToTimeline(CINEMATIC_SEQUENCES.departure);
  assert.equal(timeline.shots.length, CINEMATIC_SEQUENCES.departure.shots.length);
  assert.equal(timeline.meta.id, 'departure', 'the sequence header rides along for the export');
});
