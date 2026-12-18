// Label existing gameplay prompts without changing their text or control path.
export function promptKind(text, progress = null) {
  const copy = String(text ?? '').trim();
  if (progress != null || /^hold e\b/i.test(copy)) return 'hold';
  if (/^press e\b|(?:^|\s)e (?:to|for) (?!interact\b)/i.test(copy)) return 'action';
  if (/^(?:Closed|Service closed|Walk through)\b|^WASD\b|\b\d+(?:\.\d+)?\s*(?:m|km)\b|\b(?:straight ahead|off route)\b|^(?:find|go to|park at|reach|stop|walk to)\b/i.test(copy)) return 'guide';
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
