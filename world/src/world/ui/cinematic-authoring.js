/**
 * TGG World 2027 — cinematic authoring round-trip.
 *
 * The editor next door (`cinematic-timeline.js`) owns an authoring shape: one
 * hold in milliseconds and a title card. The story sequences in
 * `game/cinematic-sequences.js` are richer than that — they carry a `duration`
 * in seconds, absolute or player-relative camera coordinates, a `cameraEnd`
 * for a push, subtitles, stage directions, audio cues, gestures and
 * expressions. Losing any of it on the way into the editor, or on the way out,
 * would turn "open a real sequence" into "open a summary of one".
 *
 * So this module is the only translation layer:
 *
 *   sequenceToTimeline(sequence)  story data  → authoring data (lossless)
 *   timelineToSequence(timeline)  authoring   → story data (lossless)
 *   toSequenceSource(sequence)    story data  → the literal for
 *                                 cinematic-sequences.js
 *   findSequenceLiteral(source, id)  locate that literal inside the real file
 *
 * Data the editor cannot show travels in `shot.story`. It is preserved
 * verbatim, never interpreted, and the round-trip is asserted by test.
 */

import { CAMERA_MOVES, MAX_HOLD, MIN_HOLD, TIMELINE_VERSION, normalizeShot } from './cinematic-timeline.js';

export const STORY_FORMAT = 'cinematic-sequence';

/** A number for code output: integers plain, floats to three places. */
const num = (value) => {
  const n = Math.round(Number(value) * 1000) / 1000;
  return Number.isFinite(n) ? String(n) : '0';
};

const vec = (point) => `[${point.map(num).join(', ')}]`;

const quote = (text) => {
  const body = JSON.stringify(String(text ?? ''))
    .slice(1, -1)
    .replace(/\\"/g, '"')
    .replace(/'/g, "\\'");
  return `'${body}'`;
};

const isVec = (value) => Array.isArray(value) && value.length === 3 && value.every((n) => Number.isFinite(Number(n)));
const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** Emit a plain object as JavaScript literal source, sorted for stable diffs. */
export function literal(value, indent = 0) {
  const pad = '  '.repeat(indent);
  const inner = '  '.repeat(indent + 1);
  if (value == null) return 'null';
  if (typeof value === 'string') return quote(value);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) {
    if (!value.length) return '[]';
    if (value.every((entry) => typeof entry === 'number')) return `[${value.map(num).join(', ')}]`;
    return `[\n${value.map((entry) => `${inner}${literal(entry, indent + 1)}`).join(',\n')},\n${pad}]`;
  }
  const keys = Object.keys(value).filter((key) => value[key] !== undefined);
  if (!keys.length) return '{}';
  const lines = keys.map((key) => {
    const name = /^[A-Za-z_$][\w$]*$/.test(key) ? key : quote(key);
    return `${inner}${name}: ${literal(value[key], indent + 1)}`;
  });
  return `{\n${lines.join(',\n')},\n${pad}}`;
}

/**
 * The same value on one line, for the camera and the shot's extras.
 *
 * A file entry reads like the hand-written shots around it — a camera as a
 * single `{ pos: [...], target: [...] }` — so a pasted export is reviewable in
 * a diff instead of adding a screen of line breaks per shot.
 */
export function inlineLiteral(value) {
  if (value == null) return 'null';
  if (typeof value === 'string') return quote(value);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return `[${value.map((entry) => inlineLiteral(entry)).join(', ')}]`;
  const keys = Object.keys(value).filter((key) => value[key] !== undefined);
  if (!keys.length) return '{}';
  const body = keys
    .map((key) => `${/^[A-Za-z_$][\w$]*$/.test(key) ? key : quote(key)}: ${inlineLiteral(value[key])}`)
    .join(', ');
  return `{ ${body} }`;
}

/* ------------------------------------------------- story → authoring data */

/**
 * Which camera word a shot's base camera uses. Sequences do not store one, so
 * it is derived from what the shot does and then read back by the editor.
 */
const cameraMoveFor = (entry) => {
  const move = entry?.cameraMove || entry?.camera?.move;
  if (CAMERA_MOVES.includes(move)) return move;
  if (entry?.cameraEnd) return 'push';
  return 'static';
};

const storyOf = (entry) => {
  const story = {};
  for (const [key, value] of Object.entries(entry || {})) {
    // Copied out of the shot so the camera stays a flat `pos`/`target` pair and
    // the frame the previous shot faded out on is explicit. `fade`, `logo` and
    // similar flags are ordinary passthrough data and need no special case.
    if (['duration', 'camera', 'cameraEnd', 'title', 'chapter', 'fade', 'cameraMove'].includes(key)) continue;
    story[key] = value;
  }
  if (entry?.fade) story.fade = true;
  return story;
};

/** One story shot in the editor's shape, keeping every field it cannot show. */
export function shotToTimeline(entry = {}, index = 0) {
  // Three shapes are authored in the file: a flat `{ pos, target, fov }`, a
  // top-level `relative: { pos, target }`, and `camera: { relative: {...}, fov }`
  // — the shape the player reads as `entry.camera.relative`. The editor stores
  // all three flat, flagged by `story.relative`.
  const nested = entry.camera?.relative || null;
  const camera = entry.relative || nested || entry.camera || null;
  const fov = camera?.fov ?? entry.camera?.fov ?? entry.fov;
  // Which relative shape this shot used, so the export puts it back the same way.
  const relativeShape = entry.relative ? 'top' : nested ? 'nested' : '';
  const timelineShot = {
    id: String(entry.id || `shot-${index + 1}`),
    kicker: String(entry.chapter || ''),
    title: String(entry.title || ''),
    sub: String(entry.line?.text || ''),
    hold: Math.min(MAX_HOLD, Math.max(MIN_HOLD, Math.round((Number(entry.duration) || 0) * 1000) || MIN_HOLD)),
    transition: 'cut',
    camera: camera
      ? {
          from: cameraMoveFor(entry),
          to: entry.cameraEnd ? 'push' : 'close',
          move: cameraMoveFor(entry),
        }
      : null,
    story: {
      ...storyOf(entry),
      ...(camera?.pos ? { pos: camera.pos.map(Number) } : {}),
      ...(camera?.target ? { target: camera.target.map(Number) } : {}),
      ...(Number.isFinite(Number(fov)) ? { fov: Number(fov) } : {}),
      ...(relativeShape ? { relative: relativeShape } : {}),
      ...(entry.cameraEnd
        ? {
            cameraEnd: {
              ...(entry.cameraEnd.pos ? { pos: entry.cameraEnd.pos.map(Number) } : {}),
              ...(entry.cameraEnd.target ? { target: entry.cameraEnd.target.map(Number) } : {}),
              ...(Number.isFinite(Number(entry.cameraEnd.fov)) ? { fov: Number(entry.cameraEnd.fov) } : {}),
            },
          }
        : {}),
      ...(entry.line && isObject(entry.line) ? { line: entry.line } : {}),
    },
  };
  return timelineShot;
}

/** A whole sequence in the editor's shape, with the sequence header kept. */
export function sequenceToTimeline(sequence) {
  if (!isObject(sequence)) return null;
  const { shots = [], ...meta } = sequence;
  // The authoring shape is built shot by shot: createTimeline's normaliser
  // only knows the editor's own keys and would drop the `story` passthrough.
  const timeline = {
    version: TIMELINE_VERSION,
    id: String(meta.id || 'sequence'),
    title: String(meta.title || meta.id || 'Sequence'),
    kind: String(meta.kind || 'story'),
    shots: shots.map((entry, index) => shotToTimeline(entry, index)),
    meta: { ...meta, id: meta.id },
  };
  return timeline;
}

/* ------------------------------------------------- authoring → story data */

/** Which camera word a timeline shot carries; the old editor stored `from`. */
const moveOf = (shot) => {
  const move = shot?.camera?.move || shot?.camera?.from;
  return CAMERA_MOVES.includes(move) ? move : 'static';
};

/** One editor shot back as a story shot, with the passthrough restored. */
export function timelineShotToStory(shot = {}) {
  const story = { ...(shot.story || {}) };
  const hold = Math.min(MAX_HOLD, Math.max(MIN_HOLD, Math.round(Number(shot.hold) || MIN_HOLD)));
  // The hold is the authority in the editor; whole seconds survive it exactly.
  const duration = Math.round((hold / 1000) * 1000) / 1000;

  const entry = { duration };
  const pos = story.pos;
  const target = story.target;
  const fov = story.fov;
  const camera = isVec(pos) && isVec(target)
    ? { pos: pos.map(Number), target: target.map(Number), ...(Number.isFinite(fov) ? { fov: Number(fov) } : {}) }
    : null;
  if (camera) {
    if (story.relative === 'nested') {
      const inner = { pos: camera.pos, target: camera.target };
      entry.camera = { relative: inner, ...(Number.isFinite(fov) ? { fov: Number(fov) } : {}) };
    } else if (story.relative) entry.relative = camera;
    else entry.camera = camera;
  }
  if (isObject(story.cameraEnd)) {
    const end = {};
    if (isVec(story.cameraEnd.pos)) end.pos = story.cameraEnd.pos.map(Number);
    if (isVec(story.cameraEnd.target)) end.target = story.cameraEnd.target.map(Number);
    if (Number.isFinite(story.cameraEnd.fov)) end.fov = Number(story.cameraEnd.fov);
    if (Object.keys(end).length) entry.cameraEnd = end;
  }

  // Text comes from the editor so a title can be edited without JSON.
  const chapter = String(shot.kicker || '');
  if (chapter) entry.chapter = chapter;
  if (shot.title) entry.title = String(shot.title);
  const line = isObject(story.line) ? { ...story.line } : null;
  if (line) {
    line.text = String(shot.sub ?? line.text ?? '');
    if (line.text) entry.line = line;
  } else if (shot.sub) {
    entry.line = { speaker: '', text: String(shot.sub) };
  }

  for (const [key, value] of Object.entries(story)) {
    if (['pos', 'target', 'fov', 'relative', 'cameraEnd', 'line'].includes(key)) continue;
    entry[key] = value;
  }
  return entry;
}

/** A whole editor timeline back as a playable sequence. */
export function timelineToSequence(timeline) {
  if (!timeline) return null;
  const meta = { ...(timeline.meta || {}) };
  const { id: _ignored, version, shots = [], meta: _meta, ...editorMeta } = timeline || {};
  const sequence = {
    id: String(timeline.id || meta.id || 'sequence'),
    ...meta,
    ...editorMeta,
    title: String(timeline.title || meta.title || timeline.id || 'Sequence'),
    kind: String(timeline.kind || meta.kind || 'story'),
    shots: shots.map((shot) => timelineShotToStory(shot)),
  };
  delete sequence.version;
  return sequence;
}

/* ------------------------------------------------------ code generation */

/**
 * The literal for `cinematic-sequences.js`.
 *
 * Shots are written as source, not as JSON, so a paste into the file runs no
 * sandbox and needs no JSON→literal conversion in the file itself. A shot with
 * a camera end is the file's own `push(...)` helper; every other shot is
 * `shot(...)`.
 */
export function toSequenceSource(sequence) {
  const seq = timelineToSequence(sequence);
  if (!seq) return '';
  const { shots = [], ...header } = seq;
  const lines = [];
  for (const [key, value] of Object.entries(header)) {
    if (key === 'shots' || value === undefined) continue;
    const name = /^[A-Za-z_$][\w$]*$/.test(key) ? key : quote(key);
    lines.push(`    ${name}: ${literal(value, 2)},`);
  }
  lines.push('    shots: [');
  shots.forEach((entry) => {
    const { duration, camera, relative, cameraEnd, ...rest } = entry;
    const base = relative || camera;
    const cameraSource = relative === 'nested'
      ? `{ relative: ${inlineLiteral({ pos: base?.pos, target: base?.target })}, fov: ${num(base?.fov)} }`
      : inlineLiteral(base);
    const extras = Object.keys(rest).length ? `, ${inlineLiteral(rest)}` : '';
    if (cameraEnd) {
      lines.push(`      push(${num(duration)}, ${cameraSource}, ${inlineLiteral(cameraEnd)}${extras}),`);
    } else {
      lines.push(`      shot(${num(duration)}, ${cameraSource}${extras}),`);
    }
  });
  lines.push('    ],');
  return [`  ${quote(seq.id)}: {`, ...lines, '  },'].join('\n');
}

/* ----------------------------------------------- locating the real file */

const findClosingBrace = (source, open) => {
  let depth = 0;
  let quoteChar = null;
  let escaped = false;
  for (let index = open; index < source.length; index += 1) {
    const char = source[index];
    if (quoteChar) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quoteChar) quoteChar = null;
      continue;
    }
    if (char === "'" || char === '"' || char === '`') {
      quoteChar = char;
      continue;
    }
    if (char === '/' && source[index + 1] === '/') {
      const newline = source.indexOf('\n', index);
      if (newline === -1) break;
      index = newline;
      continue;
    }
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
};

/**
 * Where a sequence's literal sits inside the real source of
 * `cinematic-sequences.js`, or null when the id is not authored there.
 *
 * The editor shows `start`/`end` so the author can replace exactly that
 * literal and nothing else. Ids that are computed at play time
 * (`intro-<mission>`, `outro-<mission>`) legitimately have no literal.
 */
export function findSequenceLiteral(source, id) {
  const text = String(source || '');
  if (!text || !id) return null;
  const patterns = [`  '${id}': {`, `  "${id}": {`, `  ${id}: {`];
  for (const pattern of patterns) {
    let from = 0;
    for (;;) {
      const at = text.indexOf(pattern, from);
      if (at === -1) break;
      const open = at + pattern.length - 1;
      const close = findClosingBrace(text, open);
      if (close !== -1) {
        const end = sumEnding(text, close);
        return { start: at, end, open, close, text: text.slice(at, end) };
      }
      from = at + pattern.length;
    }
  }
  return null;
}

/** Include the trailing comma when the literal is followed by one. */
const sumEnding = (text, close) => {
  let end = close + 1;
  let index = end;
  while (index < text.length && (text[index] === ' ' || text[index] === '\t')) index += 1;
  if (text[index] === ',') end = index + 1;
  return end;
};

/** The source with one sequence replaced; the file around it is untouched. */
export function replaceSequenceLiteral(source, id, literalSource) {
  const found = findSequenceLiteral(source, id);
  if (!found) return { ok: false, reason: 'not-authored', id };
  // A checkout may carry CRLF (Windows) or LF. The patched file is written with
  // one line ending so a save never leaves a half-converted diff: the file's
  // own ending when it has one consistently, LF otherwise.
  const merged = source.slice(0, found.start) + String(literalSource) + source.slice(found.end);
  const eol = (source.match(/\r\n/g) || []).length > (source.match(/\n/g) || []).length / 2 ? '\r\n' : '\n';
  return {
    ok: true,
    source: merged.replace(/\r\n/g, '\n').replace(/\n/g, eol),
  };
}

/* ------------------------------------------------------------- parsing */

/**
 * Read a pasted sequence entry without running it.
 *
 * An exported entry is JavaScript source — it calls the file's `shot`/`push`
 * helpers and uses single quotes and bare keys — so it cannot be read with
 * `JSON.parse`. It is also untrusted text: an author can paste anything, and a
 * paste arrives over the clipboard from wherever. This parser therefore accepts
 * only the value grammar the cinematic file is written in — objects, arrays,
 * strings, finite numbers, `true`/`false`/`null`, the `shot(…)`/`push(…)`
 * helpers, and arithmetic on numbers (one authored heading is `Math.PI / 2`).
 * Every other token is refused: identifiers other than the `Math` constants,
 * template literals, comments and any other function call.
 * Nothing is evaluated — no `Function`, no `eval`, no property access on a
 * value — so a paste can only ever produce cinematic data.
 */
const HELPER_NAMES = ['shot', 'push'];

/** The only named constants a cinematic entry may use, as plain numbers. */
const MATH_CONSTANTS = Object.freeze({ PI: Math.PI, E: Math.E, LN2: Math.LN2, LN10: Math.LN10, SQRT2: Math.SQRT2 });

export class PasteSyntaxError extends Error {
  constructor(message, at) {
    super(`${message} (at character ${at + 1})`);
    this.name = 'PasteSyntaxError';
    this.at = at;
  }
}

/** Split one-line source into the only tokens a cinematic literal may use. */
function tokenize(text) {
  const tokens = [];
  let index = 0;
  while (index < text.length) {
    const char = text[index];
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }
    if (text.startsWith('//', index) || text.startsWith('/*', index)) {
      throw new PasteSyntaxError('Comments are not part of a cinematic entry', index);
    }
    if (char === '"' || char === "'") {
      const quoteChar = char;
      let value = '';
      index += 1;
      while (index < text.length && text[index] !== quoteChar) {
        if (text[index] === '\\') {
          const next = text[index + 1];
          const escapes = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0' };
          if (next === 'u') {
            const hex = text.slice(index + 2, index + 6);
            if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new PasteSyntaxError('Bad \\u escape', index);
            value += String.fromCharCode(parseInt(hex, 16));
            index += 6;
            continue;
          }
          value += escapes[next] ?? next;
          index += 2;
          continue;
        }
        if (text[index] === '\n' && quoteChar === "'") throw new PasteSyntaxError('Unterminated string', index);
        value += text[index];
        index += 1;
      }
      if (index >= text.length) throw new PasteSyntaxError('Unterminated string', index);
      index += 1;
      tokens.push({ type: 'string', value });
      continue;
    }
    if (/[0-9]/.test(char) || (char === '-' && /[0-9]/.test(text[index + 1] || ''))) {
      const match = /^-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(text.slice(index));
      if (!match) throw new PasteSyntaxError('Bad number', index);
      const number = Number(match[0]);
      if (!Number.isFinite(number)) throw new PasteSyntaxError('Number is not finite', index);
      tokens.push({ type: 'number', value: number });
      index += match[0].length;
      continue;
    }
    if (/[A-Za-z_$]/.test(char)) {
      const match = /^[A-Za-z_$][\w$]*/.exec(text.slice(index));
      tokens.push({ type: 'word', value: match[0] });
      index += match[0].length;
      continue;
    }
    if ('{}[](),:.+-*/'.includes(char)) {
      tokens.push({ type: 'punct', value: char });
      index += 1;
      continue;
    }
    throw new PasteSyntaxError(`Unsupported character \`${char}\``, index);
  }
  return tokens;
}

/** Parse a token stream into cinematic data; throws `PasteSyntaxError`. */
function parseValue(tokens) {
  let at = 0;
  const peek = () => tokens[at];
  const fail = (message) => {
    throw new PasteSyntaxError(message, at);
  };
  const expect = (value) => {
    const token = peek();
    if (!token || token.type !== 'punct' || token.value !== value) fail(`Expected \`${value}\``);
    at += 1;
  };
  const value = () => {
    const token = peek();
    if (!token) fail('Unexpected end of paste');
    // A unary sign is a number, not a separate expression: `-Math.PI / 4`.
    if (token.type === 'punct' && (token.value === '-' || token.value === '+')) {
      at += 1;
      const next = peek();
      if (!next || (next.type !== 'number' && !(next.type === 'word' && next.value === 'Math'))) {
        fail('A sign may only precede a number');
      }
      const magnitude = arithmetic(number());
      return arithmetic(token.value === '-' ? -magnitude : magnitude);
    }
    if (token.type === 'number') {
      at += 1;
      return arithmetic(token.value);
    }
    if (token.type === 'word' && token.value === 'Math') return arithmetic(number());
    if (token.type === 'punct' && token.value === '{') return object();
    if (token.type === 'punct' && token.value === '[') return array();
    return atom();
  };
  /** A number or `Math.CONSTANT` — the only things arithmetic may use. */
  const number = () => {
    const token = peek();
    if (token?.type === 'number') {
      at += 1;
      return token.value;
    }
    if (!token || token.type !== 'word' || token.value !== 'Math') fail('Expected a number');
    at += 1;
    expect('.');
    const name = peek();
    if (!name || name.type !== 'word' || !Object.hasOwn(MATH_CONSTANTS, name.value)) {
      fail(`${name?.value ? `Math.${name.value}` : 'That Math member'} is not allowed`);
    }
    at += 1;
    return MATH_CONSTANTS[name.value];
  };
  /** `+ - * /` on numbers only: there is no value here that could be code. */
  const arithmetic = (first) => {
    let result = first;
    for (;;) {
      const token = peek();
      if (!token || token.type !== 'punct' || !'+-*/'.includes(token.value)) return result;
      if (typeof result !== 'number') fail('Only numbers can be combined');
      at += 1;
      const right = number();
      if (token.value === '+') result += right;
      else if (token.value === '-') result -= right;
      else if (token.value === '*') result *= right;
      else if (right === 0) fail('Division by zero');
      else result /= right;
      if (!Number.isFinite(result)) fail('Number is not finite');
    }
  };
  /** Everything that is not arithmetic: a literal, a container or a helper. */
  const atom = () => {
    const token = peek();
    if (!token) fail('Unexpected end of paste');
    if (token.type === 'string') {
      at += 1;
      return token.value;
    }
    if (token.type === 'word' && HELPER_NAMES.includes(token.value)) return helperCall(token.value);
    if (token.type === 'word') {
      at += 1;
      if (token.value === 'true') return true;
      if (token.value === 'false') return false;
      if (token.value === 'null') return null;
      fail(`\`${token.value}\` is not a cinematic value`);
    }
    return fail('Not a cinematic value');
  };
  const object = () => {
    expect('{');
    const out = {};
    while (peek() && !(peek().type === 'punct' && peek().value === '}')) {
      const token = peek();
      if (token.type === 'punct' && token.value === ',') {
        at += 1;
        continue;
      }
      let key;
      if (token.type === 'word' || token.type === 'string') {
        key = token.value;
        at += 1;
      } else if (token.type === 'number') {
        key = String(token.value);
        at += 1;
      } else {
        fail('Expected a property name');
      }
      expect(':');
      if (key === '__proto__') fail('`__proto__` is not a property');
      out[key] = value();
    }
    expect('}');
    return out;
  };
  const array = () => {
    expect('[');
    const out = [];
    while (peek() && !(peek().type === 'punct' && peek().value === ']')) {
      if (peek().type === 'punct' && peek().value === ',') {
        at += 1;
        continue;
      }
      out.push(value());
    }
    expect(']');
    return out;
  };
  const helperCall = (name) => {
    at += 1;
    expect('(');
    const args = [];
    while (peek() && !(peek().type === 'punct' && peek().value === ')')) {
      if (peek().type === 'punct' && peek().value === ',') {
        at += 1;
        continue;
      }
      args.push(value());
    }
    expect(')');
    if (name === 'shot') {
      const [duration, camera = null, extra = {}] = args;
      return { duration, camera, ...extra };
    }
    const [duration, camera = null, cameraEnd = null, extra = {}] = args;
    return { duration, camera, cameraEnd, ...extra };
  };
  const result = value();
  if (at < tokens.length) fail('Unexpected trailing content');
  return result;
}

/** Parse pasted JavaScript entry source into data, or return null. */
function parseEntrySource(body) {
  try {
    const tokens = tokenize(body.replace(/,\s*$/, ''));
    if (!tokens.length) return null;
    return parseValue(tokens);
  } catch (error) {
    if (error instanceof PasteSyntaxError) return null;
    throw error;
  }
}

/**
 * Read whatever an author pasted: either an editor timeline (from `Copy JSON`)
 * or a story sequence, bare or wrapped in its file literal.
 */
export function parsePasted(text) {
  // The sequences file is checked out with CRLF on Windows; a pasted entry
  // would otherwise carry a stray carriage return before its closing brace.
  const raw = String(text || '').replace(/\r\n?/g, '\n').trim();
  if (!raw) return { ok: false, reason: 'empty' };
  // A pasted file literal is not JSON; take the object literal out of it.
  const body = raw.slice(raw.indexOf('{'));
  let data = null;
  try {
    data = JSON.parse(raw);
  } catch {
    // Not JSON: it may be an exported file entry. That is parsed as data by a
    // restricted parser — never evaluated — so a paste carries no code.
    data = parseEntrySource(body);
    if (data == null) return { ok: false, reason: 'unreadable' };
  }
  if (!isObject(data)) return { ok: false, reason: 'not-an-object' };
  if (!Array.isArray(data.shots) || !data.shots.length) {
    return { ok: false, reason: 'no-shots' };
  }
  // A story shot is identified by its `duration` in seconds; the editor writes
  // a `hold` in milliseconds. Either shape is accepted and converted.
  if ('duration' in data.shots[0] && !('hold' in data.shots[0])) {
    return { ok: true, kind: 'sequence', sequence: data, timeline: sequenceToTimeline(data) };
  }
  // `story` is the passthrough the normaliser would drop; put it back as is.
  return {
    ok: true,
    kind: 'timeline',
    timeline: {
      ...data,
      version: TIMELINE_VERSION,
      id: String(data.id || 'cinematic'),
      title: String(data.title || 'Cinematic'),
      kind: String(data.kind || 'scene'),
      shots: data.shots.map((shot, index) => ({
        ...normalizeShot(shot, index),
        story: isObject(shot.story) ? shot.story : undefined,
      })),
      meta: isObject(data.meta) ? data.meta : undefined,
    },
  };
}

/* ------------------------------------------------------- preview bridge */

/**
 * One editor shot as the player's shot: the real camera, in the real units.
 *
 * Absolute shots keep their authored frame. Relative shots are measured from
 * the author's live camera, which is the only origin available mid-edit.
 */
export function previewShotFrom(entry, pose) {
  const story = entry?.story || {};
  const origin = pose?.pos || [0, 3, 8];
  const shift = (point) => (isVec(point) ? point.map((value, axis) => Number(value) + Number(origin[axis] || 0)) : null);
  let camera = null;
  if (isVec(story.pos) && isVec(story.target)) {
    camera = story.relative
      ? { pos: shift(story.pos), target: shift(story.target) }
      : { pos: story.pos.map(Number), target: story.target.map(Number) };
  } else {
    camera = { pos: origin, target: pose?.target || [0, 1.2, 0] };
  }
  const fov = Number.isFinite(story.fov) ? story.fov : pose?.fov || 46;
  const shot = {
    duration: Math.max(MIN_HOLD, Number(entry.hold) || 2400) / 1000,
    camera: { ...camera, fov },
  };
  if (isObject(story.cameraEnd) && story.cameraEnd.pos) {
    shot.cameraEnd = {
      pos: story.relative ? shift(story.cameraEnd.pos) : story.cameraEnd.pos,
      ...(story.cameraEnd.target
        ? { target: story.relative ? shift(story.cameraEnd.target) : story.cameraEnd.target }
        : {}),
      ...(Number.isFinite(story.cameraEnd.fov) ? { fov: story.cameraEnd.fov } : {}),
    };
  }
  if (entry.title) shot.title = String(entry.title);
  if (entry.kicker) shot.chapter = String(entry.kicker);
  if (isObject(story.line)) {
    shot.line = { ...story.line, text: String(entry.sub ?? story.line.text ?? '') };
  } else if (entry.sub) {
    shot.line = { speaker: '', text: String(entry.sub) };
  }
  for (const key of ['stage', 'gesture', 'expression', 'logo', 'fade', 'shake', 'motion', 'cue']) {
    if (story[key] !== undefined) shot[key] = story[key];
  }
  return shot;
}

/** The sequence the preview asks the session player to play. */
export function previewSequenceFrom(timeline, pose) {
  if (!timeline) return null;
  return {
    ...(timeline.meta || {}),
    id: `editor-${timeline.id || 'preview'}`,
    kind: 'editor',
    title: timeline.title || 'Cinematic preview',
    subtitle: 'Timeline preview',
    score: 'explore',
    skippable: true,
    shots: (timeline.shots || []).map((entry) => previewShotFrom(entry, pose)),
  };
}
