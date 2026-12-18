/**
 * Appearance-only palette for the instanced player/crowd proxy.
 *
 * This lives outside `avatar-config.js` on purpose. `avatar-config.js` imports
 * the identity library, and the identity library imports `player-identity.js`,
 * so a proxy that read its colours from `avatar-config.js` closed an import
 * cycle (`identity-library → player-identity → avatar-config →
 * identity-library`). Every entry point that loaded the identity library first
 * crashed on `PLAYER_IDENTITY` before initialisation. `data/bible.js` imports
 * nothing, so this module is a leaf and the cycle cannot come back.
 *
 * The picks and their fallbacks mirror `resolveAvatarPalette`; only the colour
 * fields the proxy needs are resolved here.
 */
import { APPEARANCE_OPTIONS } from '../data/bible.js';

const pick = (list, id) => list.find((entry) => entry.id === id) || list[0];

export function resolveCrowdPalette(avatar = {}) {
  return {
    outfit: pick(APPEARANCE_OPTIONS.outfits, avatar.outfit),
    skin: pick(APPEARANCE_OPTIONS.skinTones, avatar.skin),
    hairColor: pick(APPEARANCE_OPTIONS.hairColors, avatar.hairColor),
  };
}
