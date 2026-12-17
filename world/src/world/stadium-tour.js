/** Original offline stadium-show rules. This layer never changes the wallet, story, or tour route. */
export const STADIUM_LIGHTS = Object.freeze([
  Object.freeze({ id:'blue-hour', label:'Blue Hour', color:'#70ccff' }),
  Object.freeze({ id:'amber-gold', label:'Amber Gold', color:'#ffbd6e' }),
  Object.freeze({ id:'orchid', label:'Orchid Night', color:'#d6a0ff' }),
]);
export const STADIUM_PYRO = Object.freeze([
  Object.freeze({ id:'off', label:'Off' }),
  Object.freeze({ id:'fountain', label:'Gold fountain' }),
  Object.freeze({ id:'comet', label:'Violet comets' }),
]);
export const STADIUM_INPUTS = Object.freeze([
  Object.freeze({ id:'lights', key:'1', label:'Wash' }),
  Object.freeze({ id:'crowd', key:'2', label:'Crowd call' }),
  Object.freeze({ id:'finale', key:'3', label:'Finale' }),
]);
export const STADIUM_CUES = Object.freeze([
  Object.freeze({ input:'lights', text:'Bring up the stage wash' }),
  Object.freeze({ input:'crowd', text:'Call to the lower bowl' }),
  Object.freeze({ input:'lights', text:'Bring up the second verse wash' }),
  Object.freeze({ input:'crowd', text:'Call to the upper bowl' }),
  Object.freeze({ input:'finale', text:'Close with the finale' }),
]);
export const STADIUM_CUE_WINDOW_MS = 2100;
const owned = (choices, id) => choices.some(choice => choice.id===id);
const defaults = Object.freeze({ light:'blue-hour', pyro:'off' });

export function stadiumConfig(value) {
  if (!value || !owned(STADIUM_LIGHTS,value.light) || !owned(STADIUM_PYRO,value.pyro)) return null;
  return { light:value.light, pyro:value.pyro };
}

export function readStadiumShow(value, { allowReceipt = true } = {}) {
  const config = stadiumConfig(value?.config) || { ...defaults };
  const stored = allowReceipt ? value?.receipt : null;
  const count = STADIUM_CUES.length;
  const receipt = stored &&
    Number.isInteger(stored.hits) && stored.hits>=0 && stored.hits<=count &&
    typeof stored.assisted==='boolean'
    ? { hits:stored.hits, cues:count, hype:Math.round(stored.hits/count*100), assisted:stored.assisted }
    : null;
  return { config, receipt };
}

/**
 * Every cue gets exactly one outcome. Null means never hit within the window.
 * Wrong but timely input is a miss; untimed mode retains the same cue choices.
 */
export function scoreStadiumShow(responses, assisted=false) {
  if (typeof assisted!=='boolean' || !Array.isArray(responses) || responses.length!==STADIUM_CUES.length) return null;
  let hits=0;
  for (let index=0;index<STADIUM_CUES.length;index++) {
    const entry=responses[index];
    if (entry===null) continue;
    if (!entry || !owned(STADIUM_INPUTS,entry.input) ||
      !Number.isFinite(entry.elapsedMs) || entry.elapsedMs<0 || entry.elapsedMs>Number.MAX_SAFE_INTEGER) return null;
    if ((assisted || entry.elapsedMs<=STADIUM_CUE_WINDOW_MS) && entry.input===STADIUM_CUES[index].input) hits++;
  }
  return readStadiumShow({receipt:{hits,assisted}}).receipt;
}

/** Never raise graphics quality, enable postprocessing, spawn dynamic lights, or flash. */
export function stadiumVisualPolicy(profile, settings={}, prefersReducedMotion=false) {
  const reduced=Boolean(settings?.reducedMotion || prefersReducedMotion);
  const desktop=['pc-high','pc-ultra','pc','tv'].includes(profile);
  const enhanced=desktop && settings?.realisticLighting===true && !reduced;
  return {
    reduced,
    audience: enhanced ? 40 : 16,
    simulatedPyro:enhanced,
    captionedPyro:true,
  };
}
