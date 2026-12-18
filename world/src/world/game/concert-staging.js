/** Offline, local-only concert and control-room presentation. */
const clamp = (value,min,max) => Math.min(max,Math.max(min,Number.isFinite(value)?value:0));

export function roomMixState(chain = {}) {
  return {
    gainDb:clamp(chain?.gainDb,-24,24),
    lowDb:clamp(chain?.lowDb,-18,18),
    highDb:clamp(chain?.highDb,-18,18),
  };
}

export function concertLook({ energy=0, phase, singalong=false, reducedMotion=false }={}) {
  const audience=phase==='playing'||phase==='afterglow';
  const level=clamp(energy,0,100)/100;
  return {
    audience, chorus:audience&&singalong&&level>=.6,
    wash:audience ? .4+level*.38 : .20, screen:audience ? .7+level*.23 : .48,
    crowd:audience ? .08+level*.15 : .08,
    // No repeated light pulses, flash rate, or extra dynamic lights.
    lifted:audience&&singalong&&level>=.6&&!reducedMotion,
  };
}
