/**
 * TGG Avatar Studio — wardrobe slots.
 *
 * A "look" is a saved appearance: the same fields `profile.avatar` carries, with
 * nothing from progression. Three slots live at `save.profile.wardrobe`, so an
 * outfit change never touches cash, xp, missions or relationships.
 *
 * Pure by design: no three.js, no DOM, no storage. The studio decides when to
 * persist; this module only builds and validates the value it persists.
 */

import { normalizeDrip } from './drip.js';

export const WARDROBE_SLOTS = 3;
export const WARDROBE_FORMAT = 'tgg.world.wardrobe.v1';

const SLOT_IDS = Object.freeze(['look-1', 'look-2', 'look-3']);
const LABEL_LIMIT = 24;

/**
 * Every field a look may carry. Anything else on a saved avatar — cash, level,
 * inventory, timestamps — is deliberately dropped so a look is appearance only.
 */
export const APPEARANCE_FIELDS = Object.freeze([
  'name',
  'identityId',
  'bodySource',
  'castOutfit',
  'bodyType',
  'skin',
  'hair',
  'hairColor',
  'hairVolume',
  'hairLength',
  'hairline',
  'outfit',
  'accessory',
  'face',
  'eyes',
  'brow',
  'facialHair',
  'skinFinish',
  'faceExpression',
  'faceRig',
  'heightScale',
  'buildScale',
  'accent',
  'drip',
]);

const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

function slotIdFor(index) {
  return SLOT_IDS[index] || `look-${index + 1}`;
}

function clampText(value, fallback = '') {
  const text = typeof value === 'string' ? value.trim() : '';
  return text ? text.slice(0, LABEL_LIMIT) : fallback;
}

function finiteOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

/** One slot, exactly as the studio and the save expect it. */
function emptySlot(index) {
  return {
    id: slotIdFor(index),
    label: `Look ${index + 1}`,
    empty: true,
    appearance: null,
    updatedAt: null,
  };
}

/**
 * Copy only the appearance fields off an avatar. Garbage yields `{}` rather than
 * throwing, and nested `faceRig` is cloned so a caller cannot mutate the save
 * through the returned look.
 */
export function captureAppearance(avatar) {
  if (!isObject(avatar)) return {};
  const captured = {};
  APPEARANCE_FIELDS.forEach((key) => {
    const value = avatar[key];
    if (value == null) return;
    if (key === 'drip') {
      if (isObject(value)) captured.drip = normalizeDrip(value);
      return;
    }
    if (key === 'faceRig') {
      if (!isObject(value)) return;
      const rig = {};
      Object.entries(value).forEach(([control, raw]) => {
        const number = Number(raw);
        if (Number.isFinite(number)) rig[control] = number;
      });
      captured.faceRig = rig;
      return;
    }
    if (typeof value === 'number') {
      if (Number.isFinite(value)) captured[key] = value;
      return;
    }
    if (typeof value === 'boolean') {
      captured[key] = value;
      return;
    }
    if (typeof value === 'string') {
      captured[key] = value;
      return;
    }
  });
  return captured;
}

function normaliseSlot(raw, index) {
  const base = emptySlot(index);
  if (!isObject(raw)) return base;
  const appearance = captureAppearance(raw.appearance);
  const hasAppearance = Object.keys(appearance).length > 0;
  return {
    id: base.id,
    label: clampText(raw.label, base.label),
    empty: !hasAppearance,
    appearance: hasAppearance ? appearance : null,
    updatedAt: hasAppearance ? finiteOrNull(raw.updatedAt) : null,
  };
}

/** Tolerate any shape ever written, and always answer exactly three slots. */
export function normaliseWardrobe(raw) {
  let source = raw;
  if (typeof source === 'string') {
    try {
      source = JSON.parse(source);
    } catch {
      source = null;
    }
  }
  let rawSlots = [];
  if (Array.isArray(source)) rawSlots = source;
  else if (isObject(source) && Array.isArray(source.slots)) rawSlots = source.slots;

  const slots = [];
  for (let index = 0; index < WARDROBE_SLOTS; index += 1) {
    slots.push(normaliseSlot(rawSlots[index], index));
  }

  const wantedActive = isObject(source) ? source.active : null;
  const active =
    slots.find((slot) => slot.id === wantedActive)?.id ||
    slots.find((slot) => !slot.empty)?.id ||
    slots[0].id;

  return { format: WARDROBE_FORMAT, active, slots };
}

export function defaultWardrobe() {
  return {
    format: WARDROBE_FORMAT,
    active: SLOT_IDS[0],
    slots: Array.from({ length: WARDROBE_SLOTS }, (_, index) => emptySlot(index)),
  };
}

function slotIndex(wardrobe, slotId) {
  return normaliseWardrobe(wardrobe).slots.findIndex((slot) => slot.id === slotId);
}

/** Write a look into a slot. Returns a new wardrobe; the input is untouched. */
export function saveLook(wardrobe, slotId, appearance, { label, now } = {}) {
  const current = normaliseWardrobe(wardrobe);
  const index = current.slots.findIndex((slot) => slot.id === slotId);
  if (index < 0) return current;
  const captured = captureAppearance(appearance);
  if (Object.keys(captured).length === 0) return current;
  const slots = current.slots.map((slot, slotIndex_) =>
    slotIndex_ === index
      ? {
          ...slot,
          label: clampText(label, slot.label || `Look ${index + 1}`),
          empty: false,
          appearance: captured,
          updatedAt: finiteOrNull(now) ?? Date.now(),
        }
      : slot,
  );
  return { ...current, active: current.slots[index].id, slots };
}

/** The saved look in a slot, or null when the slot is empty. */
export function loadLook(wardrobe, slotId) {
  const current = normaliseWardrobe(wardrobe);
  const slot = current.slots.find((entry) => entry.id === slotId);
  if (!slot || slot.empty || !slot.appearance) return null;
  return { appearance: captureAppearance(slot.appearance), label: slot.label };
}

/** Empty one slot, keeping the other two and the active selection valid. */
export function clearLook(wardrobe, slotId) {
  const current = normaliseWardrobe(wardrobe);
  const index = current.slots.findIndex((slot) => slot.id === slotId);
  if (index < 0) return current;
  const slots = current.slots.map((slot, slotIndex_) => (slotIndex_ === index ? emptySlot(index) : slot));
  const active =
    current.active === current.slots[index].id
      ? slots.find((slot) => !slot.empty)?.id || slots[0].id
      : current.active;
  return { ...current, active, slots };
}

export function activeSlot(wardrobe) {
  const current = normaliseWardrobe(wardrobe);
  return current.slots.find((slot) => slot.id === current.active) || current.slots[0];
}

export function setActiveSlot(wardrobe, slotId) {
  const current = normaliseWardrobe(wardrobe);
  if (!current.slots.some((slot) => slot.id === slotId)) return current;
  return { ...current, active: slotId };
}

/** Read the wardrobe out of a save without ever writing to it. */
export function wardrobeFromSave(save) {
  return normaliseWardrobe(save?.profile?.wardrobe);
}

/**
 * Put a wardrobe back on a save. Every other key — including `version` and
 * `modified` — is carried through by reference so a look edit cannot look like
 * a progression edit to the save guard.
 */
export function wardrobeToSave(save, wardrobe) {
  if (!isObject(save) || !isObject(save.profile)) return save;
  return {
    ...save,
    profile: { ...save.profile, wardrobe: normaliseWardrobe(wardrobe) },
  };
}

export { SLOT_IDS as WARDROBE_SLOT_IDS, slotIndex };
