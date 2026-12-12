// Mission destinations are world locations, not levels. These are the
// currently authored road/door connections; a missing link is not invented.
const CITY_APPROACH = new Set(['scene-family-home','scene-neighborhood','scene-corridor','scene-apartments','scene-district','scene-studio','scene-airport']);
export function worldMissionRoute(from, target) {
  if (!from || !target) return {kind:'unconnected'};
  if (from === target) return {kind:'local'};
  const venue = target.startsWith('scene-venue-') ? target.slice('scene-venue-'.length) : target === 'scene-studio' ? 'studio-808' : null;
  if (target !== 'scene-district' && target !== 'scene-airport' && !venue) return {kind:'unconnected'};
  if (!CITY_APPROACH.has(from) && !from.startsWith('scene-venue-')) return {kind:'unconnected'};
  if (from === 'scene-district' && target === 'scene-airport') return {kind:'road',destination:'meridian',link:'meridian-airport'};
  if (from === 'scene-airport') return {kind:'road',destination:'meridian',link:'airport-meridian'};
  if (from === 'scene-district' && venue) return {kind:'entrance', venue};
  if (from === 'scene-family-home' || from === 'scene-studio' || from.startsWith('scene-venue-')) return {kind:'exit'};
  return {kind:'road', destination:'meridian',
    link: from === 'scene-neighborhood' ? 'chester-i77' : from === 'scene-apartments' ? 'apartments-meridian' : null};
}
