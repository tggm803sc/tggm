// Two deliberately matched original Studio 808 audition loops. No source
// track, sample, microphone, published release, or career recording.
const lane = steps => Object.freeze(Array.from({length:8},(_,index)=>steps.includes(index+1)));
const makeTake = (title, chords) => Object.freeze({
  title,
  bpm:92,
  pattern:Object.freeze({kick:lane([1,3,7]),bass:lane([1,4,7]),chord:lane(chords),melody:lane([2,6,8])}),
});
export const TREY_TAKES=Object.freeze([
  makeTake('Take A · chord under the pickup',[2,5]),
  makeTake('Take B · clear pickup',[2]),
]);
const checkpoints=Object.freeze(['audition-first-take','audition-space-take','choose-hook-arrangement']);
export const treyCheckpoint=step=>checkpoints[step]||null;
export function completedTreyAudition(takeIndex,payload){
  const take=TREY_TAKES[takeIndex];
  return !!take&&payload?.auditioned===true&&payload.bpm===take.bpm&&Object.entries(take.pattern).every(([name,lane])=>{
    const actual=payload.pattern?.[name];
    return Array.isArray(actual)&&actual.length===lane.length&&lane.every((on,i)=>actual[i]===on);
  });
}
