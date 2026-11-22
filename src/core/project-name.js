/**
 * Project rename validation (W1-04).
 *
 * Names are trimmed and whitespace-collapsed, capped at 64 characters and kept
 * free of control characters. A name already used by a recent project is a
 * warning, not an error: two projects may legitimately share a name.
 */
export const PROJECT_NAME_MAX = 64;

export function validateProjectName(value, { existingNames = [] } = {}) {
  const name = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!name) return { ok: false, name: '', error: 'A project needs a name.' };
  if (name.length > PROJECT_NAME_MAX) {
    return { ok: false, name, error: `Keep the project name to ${PROJECT_NAME_MAX} characters.` };
  }
  if (/[\u0000-\u001f\u007f]/.test(name)) {
    return { ok: false, name, error: 'The project name contains an unsupported character.' };
  }
  const duplicate = existingNames.some(
    (existing) => String(existing || '').trim().toLocaleLowerCase() === name.toLocaleLowerCase(),
  );
  return { ok: true, name, error: null, duplicate };
}
