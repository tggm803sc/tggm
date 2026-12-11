// Label existing gameplay prompts without changing their text or control path.
export function promptKind(text, progress = null) {
  const copy = String(text ?? '').trim();
  if (progress != null || /^hold e\b/i.test(copy)) return 'hold';
  if (/^press e\b|(?:^|\s)e (?:to|for) (?!interact\b)/i.test(copy)) return 'action';
  if (/^WASD\b|\b\d+(?:\.\d+)?\s*(?:m|km)\b|\b(?:straight ahead|off route)\b|^(?:find|go to|park at|reach|stop|walk to)\b/i.test(copy)) return 'guide';
  return 'action';
}
