/**
 * Project provenance metadata (W4-37). Unlike asset provenance, this travels
 * at the top level of a project document so an imported project can state
 * where it came from without inspecting its scene.
 */

export const PROJECT_PROVENANCE_VERSION = 1;

export function createProjectProvenance({
  source = 'studio',
  studioVersion = '',
  projectName = '',
  createdAt = Date.now(),
} = {}) {
  return {
    version: PROJECT_PROVENANCE_VERSION,
    source: String(source || 'studio').slice(0, 40),
    studioVersion: String(studioVersion || '').slice(0, 40),
    projectName: String(projectName || '').slice(0, 120),
    createdAt: Number(createdAt) || Date.now(),
  };
}

export function normaliseProjectProvenance(value) {
  if (!value || value.version !== PROJECT_PROVENANCE_VERSION) return null;
  return createProjectProvenance(value);
}
