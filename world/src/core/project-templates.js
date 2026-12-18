/**
 * Project template registry (W1-01).
 *
 * A small, explicit list of starting points for a new project. A template only
 * describes the project it creates — name, environment preset and whether the
 * demo scene is built — so the registry stays data and the project code owns
 * creation. W1-02 adds the preview/UI on top of this.
 */

export const PROJECT_TEMPLATE_VERSION = 1;

export const PROJECT_TEMPLATES = Object.freeze([
  Object.freeze({
    id: 'blank',
    label: 'Blank Universe',
    description: 'An empty stage with studio lighting and no objects.',
    environment: 'studio',
    demo: false,
    tags: Object.freeze(['empty', 'studio']),
  }),
  Object.freeze({
    id: 'film',
    label: 'Film Scene',
    description: 'A dusk stage for storyboards, shots and cue sheets.',
    environment: 'desertDusk',
    demo: false,
    tags: Object.freeze(['film', 'cinematic']),
  }),
  Object.freeze({
    id: 'game',
    label: 'Game World',
    description: 'A studio-lit world ready for collectibles and a playable export.',
    environment: 'studio',
    demo: false,
    tags: Object.freeze(['game', 'third-person']),
  }),
  Object.freeze({
    id: 'stage',
    label: 'Night Stage',
    description: 'City-night lighting for performance and music scenes.',
    environment: 'cityNight',
    demo: true,
    tags: Object.freeze(['stage', 'music']),
  }),
]);

export function listProjectTemplates() {
  return PROJECT_TEMPLATES.map((template) => ({
    ...template,
    tags: [...template.tags],
  }));
}

export function getProjectTemplate(id) {
  const template = PROJECT_TEMPLATES.find((entry) => entry.id === id);
  if (!template) return null;
  return { ...template, tags: [...template.tags] };
}

/**
 * Options for `newProject`, guarded so an unknown id yields null instead of a
 * half-built project.
 */
export function projectTemplateOptions(id) {
  const template = getProjectTemplate(id);
  if (!template) return null;
  return {
    name: template.label,
    environment: template.environment,
    demo: template.demo,
  };
}
