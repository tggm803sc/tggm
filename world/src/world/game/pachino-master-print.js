// Original in-game desk reference, not a master recording or an audio export.
const lane=steps=>Object.freeze(Array.from({length:8},(_,i)=>steps.includes(i+1)));
const pattern=Object.freeze({kick:lane([1,5]),bass:lane([1,3,5,7]),chord:lane([2,6]),melody:lane([4,8])});
const preset=(id,title,label,bass,checkpoint)=>Object.freeze({
  title,bpm:94,pattern,checkpoint,
  mix:Object.freeze({id,label,gain:Object.freeze({kick:.66,bass,chord:.68,melody:.72})}),
});
export const PACHINO_REFERENCES=Object.freeze([
  preset('pachino-full-bass','Reference A · Full bass','A · Bass 100%',1,'audition-master-a'),
  preset('pachino-bass-trim','Reference B · Bass trim','B · Bass 55%',.55,'audition-master-b'),
]);
export function completedPachinoAudition(step,payload){
  const reference=PACHINO_REFERENCES[step];
  return !!reference&&payload?.auditioned===true&&payload.mixId===reference.mix.id&&payload.bpm===reference.bpm&&
    Object.entries(reference.pattern).every(([key,row])=>{
      const actual=payload.pattern?.[key];
      return Array.isArray(actual)&&actual.length===row.length&&row.every((on,i)=>actual[i]===on);
    });
}
