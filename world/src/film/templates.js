/**
 * Cinematic sequence templates (W3-50). Each template supplies pacing,
 * transitions and camera intent on top of the existing storyboard generator.
 */
export const CINEMATIC_TEMPLATES = Object.freeze([
  {
    id: 'hero-reveal',
    label: 'Hero reveal',
    logline: 'A lone hero steps into the light as the world holds its breath.',
    shots: 4,
    transitions: ['fade', 'cut', 'cut', 'fade'],
    opening: 'Slow push in from a wide establishing frame.',
  },
  {
    id: 'chase',
    label: 'Chase',
    logline: 'A breathless chase cuts through the neon district at full speed.',
    shots: 6,
    transitions: ['cut', 'whip', 'cut', 'whip', 'cut', 'fade'],
    opening: 'Hard cut into motion, camera snapping with the action.',
  },
  {
    id: 'product-orbit',
    label: 'Product orbit',
    logline: 'A hero object turns in clean light, every angle deliberate.',
    shots: 5,
    transitions: ['fade', 'cut', 'cut', 'cut', 'fade'],
    opening: 'Locked orbit around the subject with shallow depth.',
  },
  {
    id: 'quiet-portrait',
    label: 'Quiet portrait',
    logline: 'A quiet portrait of an artist between takes, city light behind.',
    shots: 4,
    transitions: ['fade', 'fade', 'cut', 'fade'],
    opening: 'Static wide, then a slow drift toward the face.',
  },
]);

export function cinematicTemplate(id) {
  return CINEMATIC_TEMPLATES.find((template) => template.id === id) || null;
}

export function applyTemplateTransitions(film, templateId) {
  const template = cinematicTemplate(templateId);
  if (!template) return { ok: false, message: 'Choose a cinematic template.' };
  film.shots = (film.shots || []).map((shot, index) => ({
    ...shot,
    transition: template.transitions[index] || shot.transition || 'cut',
  }));
  film.template = template.id;
  return { ok: true, template, message: `${template.label}: ${film.shots.length} shots paced.` };
}
