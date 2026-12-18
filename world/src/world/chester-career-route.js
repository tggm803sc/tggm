import { applyCareerRewards } from './careers.js';
import { readEntry } from './entry.js';
import { CHESTER_HOUSE_SETBACK } from './life/chester-property-layout.js';

const p = (x,z,radius=1.35) => Object.freeze({x,z,radius});
const place = (frame, label, point) => Object.freeze({frame,label,point});
const stage = (id,title,type,site,description,{gates=[],beats=[],seconds=null}={}) =>
  Object.freeze({id,title,type,site,description,gates:Object.freeze(gates),beats:Object.freeze(beats),seconds});
export const CHESTER_CAREER_STAGES = Object.freeze([
  stage('collect-kit','Pick up the local set kit','pickup',place('family','Stackhouse porch apron',p(2.85,8.95)),
    'Denise set the community-show kit outside. Take it with you; this is a Chester job, not a trip to Charlotte.'),
  stage('second-spin','Cut the Second Spin cue','beat',place('street','Second Spin Records · front sidewalk',p(40.3,18.5)),
    'Audition four original count-in cues at the record shop frontage. Hit at least three in time.',{beats:[1.05,2.00,2.95,3.9],seconds:4.38}),
  stage('court-relay','Park court footwork run','walk',place('street','Chester Park Court',p(49.6,33)),
    'On foot, pass the marked corners in order. Finish the short run without driving or cutting past a gate.',{
      gates:[p(53.3,35.5),p(55.6,35.7),p(56.8,31.5)],seconds:17,
    }),
  stage('saluda-board','Set up the Saluda street notice','setup',place('street','Saluda Street · walk-up board',p(-135.66,-209.62)),
    'Hang the hall notice from the sidewalk; then walk to the cable mark and secure the last clip.',{
      gates:[p(-132.75,-212.13)],seconds:30,
    }),
  stage('square-show','Run the courthouse square soundcheck','beat',place('street','Historic courthouse square',p(-199.5,-175.9)),
    'Finish the downtown show with three of four clean cues. The payout settles here only after every stop is done.',{
      beats:[1.0,1.76,2.52,3.28],seconds:3.8,
    }),
]);
const TRAIL_ID='state-park-trail';
const TRAIL = Object.freeze({id:TRAIL_ID,title:'State Park lookout walk',type:'walk',
  description:'Leave the set kit with the square crew. Take the Chester State Park trail on foot and sign off at the lookout.',
  seconds:null});
const oneReceipt = (receipts,id)=>receipts&&Object.hasOwn(receipts,id)?receipts[id]:null;
const records = (save)=>save?.world?.chesterCareerRoute?.receipts ?? {};
const chesterScenes = Object.freeze(['scene-family-home','scene-neighborhood']);
const dist = (a,b)=>a&&b?Math.hypot(a.x-b.x,a.z-b.z):Infinity;
const band = 0.18;
const expected = row => row.type==='beat'?3:row.type==='walk'?row.gates?.length:row.type==='setup'?2:1;

export function chesterCareerOpened(save) {
  const entry=readEntry(save);
  return Boolean(save?.profile?.id&&(!['family-home','bus-arrival'].includes(entry.stage)||entry.chapterOneKit));
}
function settledCount(save) {
  const receipts=records(save);
  let count=0;
  for(const row of CHESTER_CAREER_STAGES) {
    const receipt=oneReceipt(receipts,row.id);
    if(receipt?.id!==row.id||receipt?.type!==row.type||receipt?.count!==expected(row))break;
    count++;
  }
  return count;
}

/** Raw Chester points convert once to the currently mounted save coordinate
 * frame; State Park waypoints already come from the mounted world. */
export function chesterCareerPoint(site,frame='scene-neighborhood') {
  if(!site||!chesterScenes.includes(frame))return null;
  const shift=site.frame==='family'?(frame==='scene-neighborhood'?-CHESTER_HOUSE_SETBACK:0):
    frame==='scene-family-home'?CHESTER_HOUSE_SETBACK:0;
  return {...site.point,z:site.point.z+shift,label:site.label};
}
const validPoint = row=>row&&Number.isFinite(row.x)&&Number.isFinite(row.z)&&Number.isFinite(row.radius)&&row.radius>0;
const trailFor = (points)=>Array.isArray(points)&&points.length>=3&&points.length<=10&&points.every(validPoint)?points:null;

export function chesterCareerView(save,{sceneId,stateParkTrail}={}) {
  const unlocked=chesterCareerOpened(save), completed=settledCount(save), total=CHESTER_CAREER_STAGES.length;
  const next=completed<total?CHESTER_CAREER_STAGES[completed]:null;
  const trail=trailFor(stateParkTrail);
  const current=unlocked&&next?{
    ...next, point:chesterCareerPoint(next.site,sceneId),
    targets:next.gates.map(point=>chesterCareerPoint({...next.site,point},sceneId)).filter(Boolean),
  }:unlocked&&trail&&!oneReceipt(records(save),TRAIL_ID)?{
    ...TRAIL, point:trail[0], targets:trail.slice(1), site:{label:'Chester State Park · native trail'}, trailLength:trail.length-1,
  }:null;
  return {unlocked,completed,total,current,isChester:chesterScenes.includes(sceneId),
    carrying:completed>0&&completed<total, trailAvailable:Boolean(trail),
    trailComplete:oneReceipt(records(save),TRAIL_ID)?.id===TRAIL_ID,
    rows:CHESTER_CAREER_STAGES.map((row,i)=>({id:row.id,title:row.title,label:row.site.label,
      state:i<completed?'complete':i===completed&&unlocked?'next':'locked'})),
  };
}

export function commitChesterCareerStep(save,proof,context,at=Date.now()) {
  if(!chesterCareerOpened(save)||proof?.profileId!==save?.profile?.id||
    !chesterScenes.includes(context?.sceneId)||proof?.sceneId!==context.sceneId||proof.verified!==true) {
    return {ok:false,reason:'Use the native Chester route marker on foot.'};
  }
  const existing=oneReceipt(records(save),proof.id);
  if(existing?.id===proof.id)return {ok:true,already:true,save,line:'Already saved in this career.'};
  const view=chesterCareerView(save,context), row=view.current;
  const count=row?.id===TRAIL_ID?row.trailLength:row?expected(row):null;
  if (!row||row.id!==proof.id||row.type!==proof.type||!Number.isInteger(count)||proof.count!==count||
    !Number.isFinite(proof.seconds)||proof.seconds<0||row.type!=='pickup'&&proof.seconds===0||
    row.seconds!=null&&proof.seconds>row.seconds) {
    return {ok:false,reason:'Finish the current physical challenge; nothing was paid.'};
  }
  const isShow=row.id==='square-show', cash=isShow?86:0, rep=isShow?7:0;
  const receipt={id:row.id,type:row.type,count,seconds:Math.round(proof.seconds*100)/100,cash,rep,at};
  const next={...save,modified:at,world:{...save.world,chesterCareerRoute:{receipts:{...records(save),[row.id]:receipt}}}};
  return {
    ok:true,receipt,save:isShow?applyCareerRewards(next,{cash,reputation:rep,at}):next,
    line:isShow?'Chester set is in the books · +$86 · +7 REP':row.id===TRAIL_ID?'The Chester State Park walk is on the route card.':`${row.title} · saved`,
  };
}

/** Short supervised stage controller. Only checkpoints survive Continue:
 * interrupted active timing/footwork is deliberately restarted at its marker. */
export function createChesterCareerRoutePlayer({onCommit,onCue,onNotice}={}) {
  let run=null;
  const eligible=(ctx)=>Boolean(ctx?.eligible&&ctx?.row?.point&&ctx?.profileId&&chesterScenes.includes(ctx.sceneId));
  const near=(ctx,point)=>ctx.grounded===true&&dist(ctx.position,point)<=point.radius;
  function clear(){run=null;}
  const stamp=(ctx)=>[ctx.row.id,ctx.profileId,ctx.sceneId].join(':');
  const target=(ctx)=>run&&ctx.row.type!=='beat'?ctx.row.targets[ctx.row.type==='setup'?0:run.count]??ctx.row.point:ctx.row.point;
  const beatIndex=()=>run?.row.beats?.findIndex((time,i)=>Math.abs(run.seconds-time)<=band&&!run.hits.has(i))??-1;
  function commit(ctx,count){
    const {row,profileId,sceneId}=ctx;
    const seconds=run?Math.min(run.seconds,row.seconds??run.seconds):0;
    clear();
    const result=onCommit?.({id:row.id,type:row.type,profileId,sceneId,verified:true,count,seconds});
    onNotice?.(result?.line??result?.reason??'Could not save this Chester step.');
    if(result?.ok)onCue?.('done');
    return Boolean(result?.ok);
  }
  function step(delta,ctx){
    if(!eligible(ctx))return;
    if(run&&run.stamp!==stamp(ctx))clear();
    if(!run)return;
    const dt=Math.min(.25,Math.max(0,Number.isFinite(delta)?delta:0));
    if(!dt)return;
    const {row}=ctx;
    run.seconds+=dt;
    if(dist(ctx.position,target(ctx))>28) {
      clear();onNotice?.('Left this station. Restart at its marker; earlier stops are saved.');return;
    }
    if(row.type==='beat'){
      while(run.heard<row.beats.length&&run.seconds>=row.beats[run.heard]){
        if(near(ctx,row.point))onCue?.('beat',run.heard);
        run.heard++;
      }
      if(run.seconds>=row.seconds){
        if(run.hits.size>=expected(row)&&near(ctx,row.point))commit(ctx,expected(row));
        else {clear();onNotice?.('Cue check missed. Step back to the mark to try again.');}
      }
      return;
    }
    if(row.seconds!=null&&run.seconds>=row.seconds) {
      clear();onNotice?.('Time is up. Restart this station; nothing was deducted.');return;
    }
    if(row.type==='walk'&&ctx.moved===true&&near(ctx,target(ctx))){
      run.count++;
      onCue?.('gate');
      if(run.count>=row.targets.length)commit(ctx,row.targets.length);
    }
  }
  function use(ctx){
    if(!eligible(ctx)||!near(ctx,target(ctx)))return false;
    const {row}=ctx;
    if(run&&run.stamp!==stamp(ctx))return false;
    if(!run){
      if(row.type==='pickup')return commit(ctx,1);
      run={row,stamp:stamp(ctx),seconds:0,count:0,hits:new Set(),heard:0};
      onCue?.('ready');
      return true;
    }
    if(row.type==='beat'){
      const index=beatIndex();
      if(index<0)return false;
      run.hits.add(index);
      onCue?.('gate');
      return true;
    }
    if(row.type==='setup'&&run.seconds>0)return commit(ctx,2);
    return false;
  }
  function view(ctx){
    if(!eligible(ctx))return null;
    const {row}=ctx, point=target(ctx);
    const ready=near(ctx,point);
    const action=!run?(row.type==='pickup'?'Pick up local set kit':'Start '+row.title):
      row.type==='setup'?'Secure last cable clip':row.type==='beat'?'Hit cue':null;
    const cue=run&&row.type==='beat'&&beatIndex()>=0;
    const progress=!run?row.description:
      row.type==='beat'?`${cue?'NOW':'Listen'} · ${run.hits.size}/3 cues · ${Math.max(0,Math.ceil(row.seconds-run.seconds))}s`:
      row.type==='walk'?`Checkpoint ${run.count+1}/${row.targets.length}${row.seconds?' · '+Math.ceil(row.seconds-run.seconds)+'s':''}`:
        'Walk to the second cable mark and secure it.';
    return {id:row.id,title:row.title,point,action,ready,cue:Boolean(cue),
      active:Boolean(run),info:progress,nearby:dist(ctx.position,point)<10,carrying:Boolean(ctx.carrying)};
  }
  return {step,use,view,clear};
}
