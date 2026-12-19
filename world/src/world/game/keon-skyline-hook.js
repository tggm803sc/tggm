// An original game rehearsal, not a recording or a transcription.
export const KEON_VAULT = Object.freeze({
  actor:'keon-vault', id:'tgg-cast-1086:keon-vault', scene:'scene-venue-the-vault', venue:'the-vault',
  anchor:'rehearsal-aisle', floor:'vault-rehearsal-floor',
  position:Object.freeze({x:2.9,z:4.45,heading:-Math.PI/2}),
  mark:Object.freeze({x:2.65,z:-1.55,label:'Skyline rehearsal mark'}),
  radius:.78, title:'Skyline Hook Session',
  checkpoints:Object.freeze(['reach-vault-mark','audition-skyline-pickup','return-skyline-cue']),
});
const lane=steps=>Object.freeze(Array.from({length:8},(_,i)=>steps.includes(i+1)));
export const SKYLINE_GUIDE=Object.freeze({
  title:'Skyline · guide loop',bpm:96,
  pattern:Object.freeze({kick:lane([1,5]),bass:lane([1,5,8]),chord:lane([2,4]),melody:lane([7,8])}),
});
export const SKYLINE_PICKUP=Object.freeze({track:'melody',step:5});
export function completedSkylineAudition(payload){
  return payload?.auditioned===true&&payload.bpm===SKYLINE_GUIDE.bpm&&
    Object.entries(SKYLINE_GUIDE.pattern).every(([name,pattern])=>{
      const actual=payload.pattern?.[name];
      return Array.isArray(actual)&&actual.length===pattern.length&&pattern.every((on,i)=>
        actual[i]===(name===SKYLINE_PICKUP.track&&i===SKYLINE_PICKUP.step?true:on));
    });
}
