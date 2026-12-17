/** Bounded in-memory draft history; no cash or saves change until Apply. */
export function buildBuyHistory(initial, limit = 40) {
 let current=initial;
 const past=[],future=[];
 return {
  get canUndo(){return past.length>0;},
  get canRedo(){return future.length>0;},
  stage(next){
   if(JSON.stringify(current)===JSON.stringify(next))return current;
   past.push(current);
   if(past.length>limit)past.shift();
   future.length=0;
   current=next;
   return current;
  },
  undo(){if(past.length){future.push(current);current=past.pop();}return current;},
  redo(){if(future.length){past.push(current);current=future.pop();}return current;},
 };
}
