/**
 * Asset provenance metadata (W4-36).
 *
 * Every saved asset records where it came from and which studio/project made
 * it, so a shared library can distinguish authored, imported and generated
 * assets without trusting the asset name.
 */
export const PROVENANCE_VERSION = 1;

export function createProvenance({ source = 'studio', studioVersion = '', projectName = '', createdAt = Date.now() } = {}) {
  return {
    version: PROVENANCE_VERSION,
    source: String(source || 'studio').slice(0, 40),
    studioVersion: String(studioVersion || '').slice(0, 40),
    projectName: String(projectName || '').slice(0, 120),
    createdAt: Number(createdAt) || Date.now(),
  };
}

export function normaliseProvenance(value) {
  if (!value || value.version !== PROVENANCE_VERSION) return null;
  return createProvenance(value);
}

