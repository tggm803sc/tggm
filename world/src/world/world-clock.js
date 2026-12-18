import { wrapHour } from './lighting.js';

export const SKY_PREVIEWS = Object.freeze([
  { id: 'live', label: 'Live', hour: null },
  { id: 'dawn', label: 'Dawn', hour: 6.25 },
  { id: 'noon', label: 'Noon', hour: 12 },
  { id: 'sunset', label: 'Sunset', hour: 18.5 },
  { id: 'night', label: 'Night', hour: 22 },
].map(Object.freeze));

export function skyPreview(value) {
  return SKY_PREVIEWS.find(({ id }) => id === value) ?? SKY_PREVIEWS[0];
}

/** Presentation only: callers must never use this hour for the career clock. */
export function skyHour(hour, preview) {
  return skyPreview(preview).hour ?? wrapHour(hour);
}

const ICONS = { dawn: '◒', day: '☀', dusk: '◓', night: '☾' };

export function worldClock(hour) {
  // Quantize the whole hour first; e.g. 18 + 45/60 cannot split into 18:44.
  const minuteOfDay = Math.floor(wrapHour(hour) * 60 + 1e-9) % 1440;
  const hh = Math.floor(minuteOfDay / 60);
  const mm = String(minuteOfDay % 60).padStart(2, '0');
  const phase = minuteOfDay < 300 ? 'night' : minuteOfDay < 450 ? 'dawn'
    : minuteOfDay < 1050 ? 'day' : minuteOfDay < 1230 ? 'dusk' : 'night';
  const time = `${hh % 12 || 12}:${mm} ${hh < 12 ? 'AM' : 'PM'}`;
  return { phase, icon: ICONS[phase], stamp: `${String(hh).padStart(2, '0')}:${mm}`, time,
    label: `${time} · ${phase.toUpperCase()}` };
}
