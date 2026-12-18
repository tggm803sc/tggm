/** Chester prologue: optional, fictional curb-side invitation. No stakes settle here. */
export const ACTION_OPENING_CHOICES=Object.freeze([
  Object.freeze({id:'cypher',label:'Answer Static Order · curb cypher',line:'One quick invite into the Chester rhythm battle. No entry fee.'}),
  Object.freeze({id:'pickup',label:'Pin the 1v1 pickup · Chester Park',line:'Walk over to the real court and pick an in-game cash stake there, or play for free.'}),
  Object.freeze({id:'trial',label:'Open the I-77 / Exit 78 closed-course trial',line:'Open the fictional Exit 78 course on the Phone; no wager or driving until you choose.'}),
]);
export const CHESTER_ACTION_POINT=Object.freeze({x:-3.3,z:10.1,radius:2.75,label:'Static Order · talk by the curb'});
export const CHESTER_ACTION_CROSSING=7.2;
const choices=new Set(ACTION_OPENING_CHOICES.map(row=>row.id));

export function freshActionOpening(stage) { return stage==='family-home'?{state:'armed'}:undefined; }
export function readActionOpening(save) {
  const row=save?.world?.actionOpening;
  if(row?.state==='armed'||row?.state==='pending') return {state:row.state};
  if(row?.state==='chosen'&&choices.has(row.choice)) return {state:'chosen',choice:row.choice};
  return null;
}
export function crossedActionOpening(from,to) {
  return [from?.x,from?.z,to?.x,to?.z].every(Number.isFinite)&&from.z<CHESTER_ACTION_CROSSING&&
    to.z>=CHESTER_ACTION_CROSSING&&Math.abs(to.x)<.85;
}
export function applyActionOpening(save,kind,{choice}={}) {
  const current=readActionOpening(save);
  const next=kind==='porch-exit'&&current?.state==='armed'?{state:'pending'}
    :kind==='choose'&&current?.state==='pending'&&choices.has(choice)?{state:'chosen',choice}:null;
  if(!next)return {ok:false,save};
  return {ok:true,save:{...save,world:{...save.world,actionOpening:next}}};
}
