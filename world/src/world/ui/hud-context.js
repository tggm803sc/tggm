// Label existing gameplay prompts without changing their text or control path.
export function promptKind(text, progress = null) {
  const copy = String(text ?? '').trim();
  if (progress != null || /^hold e\b/i.test(copy)) return 'hold';
  if (/^press e\b|(?:^|\s)e (?:to|for) (?!interact\b)/i.test(copy)) return 'action';
  if (/^WASD\b|\b\d+(?:\.\d+)?\s*(?:m|km)\b|\b(?:straight ahead|off route)\b|^(?:find|go to|park at|reach|stop|walk (?:to|through|along))\b/i.test(copy)) return 'guide';
  return 'action';
}

export const hudIsFreeRoam = (mission) => !mission || mission.id === 'free-roam';

export function tutorialForControls(text, touch) {
  if (!touch) return text;
  return text
    .replace(/\bWASD to walk\b/g, 'Use the stick to walk')
    .replace(/\bW\/S accelerate and reverse\b/g, 'Stick up/down to accelerate or reverse')
    .replace(/\bW\/S accelerate\b/g, 'Stick up to accelerate')
    .replace(/\bA\/D steer\b/g, 'Stick left/right to steer')
    .replace(/\bSpace brake\b/g, 'Tap Brake')
    .replace(/\bE to\b/g, 'Tap ACT to')
    .replace(/\bP for the phone\b/g, 'Tap the phone button');
}

/** Adapt the existing vehicle and family-door actions; do not rewrite story copy. */
export function promptForControls(text, touch) {
  if (!touch || typeof text !== 'string') return text;
  if (text === 'Press E for family door directions') return 'Tap ACT for family door directions';
  return text.replace(/(^|·\s*)(?:press\s+)?e\s+to\s+(get out|get (?:back )?in your car|go back into the house|open the front door)(?=\s*(?:·|$))/i,
    (_match, prefix, action) => prefix + 'Tap ACT to ' + action.toLowerCase());
}

/** Nearby direction on Chester's foot apron; never presents a remote ACT. */
export function nearbyFamilyDoorCue(player, marker) {
  if (marker?.id !== 'home-door') return null;
  const metres = Math.hypot(player?.x - marker.x, player?.z - marker.z);
  if (!Number.isFinite(metres) || metres <= marker.radius || metres > 32) return null;
  return `Walk to the Stackhouse family front door · ${Math.ceil(metres)} m · north side of Main Street`;
}
