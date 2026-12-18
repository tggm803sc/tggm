import { app } from '../core/state.js';
import { activeFilm } from '../film/storyboard.js';

export function appContextSummary() {
  const chars = [...app.characters.values()];
  const film = activeFilm();
  const selected = app.selection[0];
  const kind = selected
    ? selected.userData?.characterInstance
      ? 'character'
      : selected.isPoints
        ? 'vfx'
        : selected.isLight
          ? 'light'
          : 'mesh'
    : 'nothing';
  return [
    `project="${app.project?.name || 'Untitled'}"`,
    `mode=${app.mode}`,
    `environment=${app.project?.env?.preset || 'studio'}`,
    `objects=${app.registry.size}`,
    `characters=${chars.length}${chars.length ? ` (${chars.map((c) => c.params.name).slice(0, 4).join(', ')})` : ''}`,
    `selection=${selected ? `${selected.name} (${kind})` : 'none'}`,
    `clips=${app.project?.clips?.length || 0}`,
    `film="${film?.title || 'none'}" shots=${film?.shots?.length || 0}`,
    `game=collectibles:${countPickups()}`,
  ].join(' ');
}

function countPickups() {
  let n = 0;
  app.registry.forEach((o) => {
    if (o.userData?.gameTag === 'pickup') n += 1;
  });
  return n;
}

export function sceneNameForPrompt() {
  return app.project?.env?.preset || 'studio';
}
