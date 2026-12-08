/** Schedule one entry cinematic per scene transition.
 * The host verifies session/scene identity again at execution. An active
 * cinematic delays rather than drops the next beat. Stale callbacks are inert.
 */
export function createSceneCinematicScheduler({ schedule = setTimeout, cancel = clearTimeout, delay = 480, retry = 120, maxRetries = 250 } = {}) {
 let generation=0, timer=null;
 function clear(){
  generation++;
  if(timer!==null)cancel(timer);
  timer=null;
 }
 function enqueue({valid,busy,start}){
  clear();
  const token=generation;
  let remaining=maxRetries;
  function attempt(){
   if(token!==generation)return;
   timer=null;
   if(!valid())return;
   if(busy()){
    if(remaining-- > 0)timer=schedule(attempt,retry);
    return;
   }
   start();
  }
  timer=schedule(attempt,delay);
 }
 return {clear,enqueue};
}
