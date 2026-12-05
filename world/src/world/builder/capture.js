/**
 * TGG 3D World Builder — Capture board.
 *
 * The data model behind "TGG Capture": the reference photos a player imports
 * from their own device for a build. This module is deliberately pure — no
 * renderer, no DOM, no storage, and no network code of any kind. A source photo
 * is never uploaded by default: the page hands this module metadata that the
 * browser already read locally, and the bytes never leave the device.
 *
 * Everything here is deterministic so the panel can be tested without a
 * browser, and so a saved project reopens to the same guidance it was created
 * with.
 */

export const BUILDER_CAPTURE_VERSION = 1;

/** The board is local-only by contract, not by configuration. */
export const CAPTURE_PRIVACY = 'local-only';

export const ACCEPTED_IMAGE_TYPES = Object.freeze(['image/jpeg', 'image/png', 'image/webp']);

/** 12 MB: a modern phone photo is 3–8 MB, so this rarely bites a real capture. */
export const MAX_CAPTURE_BYTES = 12 * 1024 * 1024;

/** Below this short edge a face or an object cannot be traced usefully. */
export const MIN_CAPTURE_EDGE = 480;

export const CAPTURE_VIEWS = Object.freeze([
  {
    id: 'front',
    label: 'Front',
    hint: 'Face the camera straight on, arms slightly away from the body.',
  },
  {
    id: 'side',
    label: 'Side',
    hint: 'Turn 90 degrees. Depth and the nose profile come from this one.',
  },
  {
    id: 'rear',
    label: 'Rear',
    hint: 'Optional. Back of the head, hair and the back of the outfit.',
  },
  {
    id: 'detail',
    label: 'Detail',
    hint: 'Optional close-up of the face, hands or the part that must read.',
  },
]);

export const VIEW_IDS = Object.freeze(CAPTURE_VIEWS.map((view) => view.id));

const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const isViewId = (id) => VIEW_IDS.includes(id);
const megabytes = (bytes) => Math.round((bytes / (1024 * 1024)) * 10) / 10;
const round = (value, places = 1) => {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
};

/** A blank board: four named views, all empty. */
export function emptyBoard() {
  const views = {};
  VIEW_IDS.forEach((id) => {
    views[id] = null;
  });
  return { version: BUILDER_CAPTURE_VERSION, views };
}

/**
 * Read metadata the browser already extracted from a local file and decide
 * whether it is usable as a reference. The reason strings quote the values that
 * failed so the panel can say what is actually wrong instead of "invalid file".
 */
export function describeCapture({ name, type, size, width, height } = {}) {
  const trimmedName = typeof name === 'string' ? name.trim().slice(0, 80) : '';
  if (!ACCEPTED_IMAGE_TYPES.includes(type)) {
    return { ok: false, reason: `${type || 'That file'} is not a JPEG, PNG or WebP image.` };
  }
  const bytes = Number(size);
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return { ok: false, reason: 'The file reports no size, so it cannot be read.' };
  }
  if (bytes > MAX_CAPTURE_BYTES) {
    return {
      ok: false,
      reason: `${megabytes(bytes)} MB is over the ${megabytes(MAX_CAPTURE_BYTES)} MB limit.`,
    };
  }
  const w = Number(width);
  const h = Number(height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return { ok: false, reason: 'The image dimensions could not be read.' };
  }
  const edge = Math.min(w, h);
  if (edge < MIN_CAPTURE_EDGE) {
    return {
      ok: false,
      reason: `Short edge is ${Math.round(edge)}px; ${MIN_CAPTURE_EDGE}px is the minimum.`,
    };
  }
  const portrait = h > w;
  const note = portrait
    ? 'Portrait frame — the usual shape for a standing figure.'
    : h === w
      ? 'Square frame — fine for a face or an object.'
      : 'Landscape frame — fine for an object or an environment, tight for a full body.';
  return {
    ok: true,
    record: {
      name: trimmedName || 'Untitled capture',
      type,
      size: bytes,
      width: Math.round(w),
      height: Math.round(h),
      megapixels: round((w * h) / 1_000_000, 1),
      edge: Math.round(edge),
      note,
    },
  };
}

/** True for something that looks like a record this module produced or reloaded. */
export function isCaptureRecord(record) {
  if (!isObject(record)) return false;
  if (typeof record.name !== 'string' || !record.name.trim()) return false;
  if (!ACCEPTED_IMAGE_TYPES.includes(record.type)) return false;
  if (!Number.isFinite(Number(record.size)) || Number(record.size) <= 0) return false;
  if (!Number.isFinite(Number(record.width)) || Number(record.width) <= 0) return false;
  if (!Number.isFinite(Number(record.height)) || Number(record.height) <= 0) return false;
  return true;
}

function boardViews(board) {
  const base = emptyBoard();
  if (!isObject(board) || !isObject(board.views)) return base.views;
  VIEW_IDS.forEach((id) => {
    const record = board.views[id];
    base.views[id] = isCaptureRecord(record) ? { ...record } : null;
  });
  return base.views;
}

/** Put an accepted record into a named view. Returns a new board. */
export function attachCapture(board, viewId, record) {
  if (!isViewId(viewId)) return board;
  if (!isCaptureRecord(record)) return board;
  const views = boardViews(board);
  views[viewId] = { ...record };
  return { version: BUILDER_CAPTURE_VERSION, views };
}

/** Remove one view's reference. Returns a new board. */
export function clearCapture(board, viewId) {
  if (!isViewId(viewId)) return board;
  const views = boardViews(board);
  views[viewId] = null;
  return { version: BUILDER_CAPTURE_VERSION, views };
}

/** Drop every reference at once — the "delete source photos" control. */
export function clearBoard() {
  return emptyBoard();
}

/**
 * What the panel tells the player about the set. `guidance` is derived only
 * from what the records actually carry: counts, dimensions and aspect. This
 * module has no pixels, so it never claims to judge lighting, focus or
 * background.
 */
export function captureSummary(board) {
  const views = boardViews(board);
  const present = CAPTURE_VIEWS.filter((view) => views[view.id]);
  const missing = CAPTURE_VIEWS.filter((view) => !views[view.id]).map((view) => view.label);
  const filled = present.length;
  const ready = Boolean(views.front && views.side);
  const guidance = [];

  if (!views.front) guidance.push('Add the front view: it is the one the builder traces first.');
  if (!views.side) guidance.push('Add a side view: depth and the profile come from it.');
  if (ready && !views.rear) guidance.push('A rear view is optional, but it keeps hair and the back honest.');
  if (filled && !views.detail) guidance.push('A close detail shot helps faces, hands and props.');

  present.forEach((view) => {
    const record = views[view.id];
    if (record.edge < 900) {
      guidance.push(`${view.label} is ${record.edge}px on its short edge; 1200px or more keeps fine detail.`);
    }
    if (record.type === 'image/png' && record.size > 6 * 1024 * 1024) {
      guidance.push(`${view.label} is a ${megabytes(record.size)} MB PNG; a JPEG of the same shot loads faster.`);
    }
  });

  if (!views.front && !views.side && filled) {
    guidance.push('Detail and rear shots cannot stand in for the front and side views.');
  }
  if (ready && filled === CAPTURE_VIEWS.length) {
    guidance.push('Reference set complete: front, side, rear and detail are all present.');
  }

  return { filled, total: CAPTURE_VIEWS.length, missing, ready, guidance };
}

/** Serialise the board for a saved project. Only known views are written. */
export function captureToJSON(board) {
  return JSON.stringify({ version: BUILDER_CAPTURE_VERSION, views: boardViews(board) });
}

/** Read a saved board back. Garbage yields an empty board rather than throwing. */
export function captureFromJSON(text) {
  if (typeof text !== 'string' || !text.trim()) return emptyBoard();
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    return emptyBoard();
  }
  if (!isObject(parsed) || !isObject(parsed.views)) return emptyBoard();
  const board = emptyBoard();
  VIEW_IDS.forEach((id) => {
    const record = parsed.views[id];
    if (isCaptureRecord(record)) board.views[id] = { ...record };
  });
  return board;
}
