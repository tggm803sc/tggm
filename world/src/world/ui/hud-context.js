// Label existing gameplay prompts without changing their text or control path.
export function promptKind(text, progress = null) {
  const copy = String(text ?? '').trim();
  if (progress != null || /^hold e\b/i.test(copy)) return 'hold';
  if (/^press e\b|(?:^|\s)e (?:to|for) (?!interact\b)/i.test(copy)) return 'action';
  if (/^(?:Closed|Service closed|Walk through)\b|^WASD\b|\b\d+(?:\.\d+)?\s*(?:m|km)\b|\b(?:straight ahead|off route)\b|^(?:find|go to|park at|reach|stop|walk to)\b/i.test(copy)) return 'guide';
  return 'action';
}

/** Preserve guide/hold classification from the underlying E/ACT objective.
 * Xbox exit text already names its buttons; do not stamp an E chip on it.
 */
export function promptInputPresentation(text, progress, { controller = null, touch = false } = {}) {
  const kind = promptKind(text, progress);
  const raw = String(text ?? '');
  const keyboardHint = kind === 'hold' ? (touch ? 'HOLD' : 'HOLD E') : (touch ? 'ACT' : 'E');
  if (!controller) return { kind, label: raw, hint: keyboardHint };
  const button = controller === 'vehicle' ? 'A' : 'X';
  const label = raw.replace(/\b(Press|Hold) E\b|\bE(?=\s+(?:to|for)\b|\s*·)|\[E\]/gi, match =>
    match.replace(/\bE\b/i, `[${button}]`));
  // Driving exit/RS are already named in the cue. A is only the HUD chip
  // when the current objective still supports the old seated ACT path.
  const actualAction = label !== raw;
  const hint = kind === 'guide' || (controller === 'vehicle' && !actualAction) ? ''
    : kind === 'hold' ? `HOLD ${button}` : button;
  return { kind, label, hint };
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
