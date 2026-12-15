// A read-only guide over the game's own objectives. No provider, storage or side effects.
import { movingDayState, readEntry } from '../entry.js';
import { MOVE_IN, readApartment } from '../life/apartments.js';

const text = (value) => typeof value === 'string' ? value.trim() : '';

function hint(title, detail, source, app = null) {
  return { title, detail, source, app };
}

export function assistantHint({ save, sceneId, active, nextStory, map } = {}) {
  if (!save) return hint('Start or continue a career', 'The guide needs a loaded career to read your next step.', 'Local guide');
  const task = active?.steps?.[active.stepIndex];
  if (text(task?.label) || text(active?.title)) {
    return hint(text(task?.label) || text(active.title),
      text(active.title) || 'See the active objective in Missions.', 'Active mission', 'missions');
  }

  const entry = readEntry(save);
  const newLife = entry.mode === 'new-life';
  const moving = newLife ? movingDayState(save) : null;
  if (moving && sceneId === 'scene-family-home' && entry.stage === 'family-home' && !moving.done.includes('leave')) {
    const step = moving.rows.find((row) => !row.done);
    if (step) return hint(step.label, step.hint, 'Moving Day', step.id === 'ride' ? 'garage' : null);
  }

  if (sceneId === 'scene-apartments') {
    const apartment = readApartment(save);
    if (newLife && !apartment.lease) return hint('Sign your 2B lease', 'Visit the leasing office in the lobby at 721 East.', 'Move-in');
    if (apartment.lease && !apartment.keys) return hint('Collect your apartment keys', MOVE_IN.find((row) => row.id === 'keys').hint, 'Move-in');
    if (apartment.lease && apartment.keys && !apartment.studio) {
      const boxes = Array.isArray(apartment.movedIn) && apartment.movedIn.includes('boxes');
      const step = MOVE_IN.find((row) => row.id === (boxes ? 'studio' : 'boxes'));
      return hint(step.label, step.hint, 'Move-in');
    }
  }

  const route = map?.journey;
  const pinned = text(map?.nav?.label);
  const routeLabel = text(route?.label);
  const instruction = text(route?.instruction);
  if (pinned) return hint(pinned, 'Follow your pinned destination on the map.', 'Pinned route', 'map');
  if (routeLabel && instruction && !route.arrived) {
    return hint(routeLabel, [instruction, text(route.remaining)].filter(Boolean).join(' · '), 'Live road guide', 'map');
  }
  if (text(nextStory?.title)) {
    return hint(nextStory.title, 'Open Missions to read the brief when you are ready.', 'Available story', 'missions');
  }

  return hint('Find something to do', 'Open Jobs for current work, or use the map to choose a destination.', 'Free roam', 'jobs');
}
