import { applyCareerRewards } from './careers.js';

// Both authored sites sit on the actual court slabs, away from the existing
// pickup/options ring and street traffic. This director is for optional player
// challenges, not the existing booking marquee/queue dresser.
const sites = Object.freeze({
  'scene-neighborhood':Object.freeze({ x:54,z:31,label:'Chester Park',id:'chester' }),
  'scene-district':Object.freeze({ x:-69.5,z:23,label:'West End',id:'west-end' }),
});
const spot = (x,z,radius=1.4) => Object.freeze({x,z,radius});
const start = spot(-1.2,-1.8);
const beats = Object.freeze([1.10,1.90,2.70,3.50]);
const beatWindow = 0.20;
export const LIVE_CITY_COOLDOWN = 60;
const OFFER_DURATION = 28;
const EVENT_START_RANGE = 34;
export const LIVE_CITY_EVENTS = Object.freeze([
  { id:'park-cypher', label:'Courtside Cypher', help:'Tap E or the beat button on three of four cues.', color:0xe6a7ff,time:4.15,
    start, points:[], cash:18, rep:2 },
  { id:'rival-relay', label:'Rival Footwork Relay', help:'Beat the clock through three marked court checkpoints in order.', color:0xffad67,time:19,
    start, points:[spot(-3.5,2.4),spot(2.8,2.9),spot(3.75,-2.2)], cash:26, rep:3 },
  { id:'camera-pop', label:'Pop-Up Video · Jump Take', help:'Use the take action to jump from the mark, stay in frame, and land inside the ring.', color:0x79dffa,time:14,
    start, points:[], cash:22, rep:3 },
  { id:'vip-kit', label:'VIP Kit Assist', help:'Collect the missing stage kit and walk it to the crew handoff before doors. No chase.', color:0xb7f896,time:23,
    start, points:[spot(3.3,-.8),spot(-2.4,4.2)], cash:25, rep:2 },
].map(event=>Object.freeze({...event,points:Object.freeze(event.points)})));
const byId = new Map(LIVE_CITY_EVENTS.map(row=>[row.id,row]));
const dist = (a,b)=>a&&b ? Math.hypot(a.x-b.x,a.z-b.z) : Infinity;
const coord = (site,point)=>({x:site.x+point.x,z:site.z+point.z,radius:point.radius});
const near = (ctx, target)=>ctx.onFoot!==false && dist(ctx.position,target)<=target.radius && ctx.grounded === true;
const bool = value => value === true;
const hasReceipt=(save,id)=>Boolean(save?.world?.liveCityEvents?.receipts?.[id]?.id===id);
const proofCount = event => ({'park-cypher':3,'rival-relay':3,'camera-pop':1,'vip-kit':2})[event.id];

export function liveCityEventSite(sceneId) { return sites[sceneId] ?? null; }

export function liveCityEventLayout(sceneId,eventId) {
  const site=liveCityEventSite(sceneId), event=byId.get(eventId);
  if(!site||!event)return null;
  return {site,start:coord(site,event.start),points:event.points.map(point=>coord(site,point))};
}

export function settleLiveCityEvent(save,proof,at=Date.now()) {
  const event=byId.get(proof?.id);
  if(!save?.profile?.id||!event||proof?.profileId!==save.profile.id||
    proof?.success!==true||!liveCityEventSite(proof.sceneId)||
    !Number.isFinite(proof.seconds)||proof.seconds<=0||proof.seconds>event.time||
    !Number.isInteger(proof.count)||proof.count<proofCount(event)||
    proof.count>(event.id==='park-cypher'?beats.length:proofCount(event))) {
    return {ok:false,reason:'This pop-up has no verified completion.'};
  }
  if(hasReceipt(save,event.id))return {ok:true,already:true,save,line:'Practice run complete. Reward already earned.'};
  const receipt={id:event.id,sceneId:proof.sceneId,count:proof.count,seconds:Math.round(proof.seconds*100)/100,cash:event.cash,rep:event.rep,at};
  const cleared={
    ...save,world:{...save.world,liveCityEvents:{receipts:{...save.world?.liveCityEvents?.receipts,[event.id]:receipt}}},
  };
  return {ok:true,receipt,save:applyCareerRewards(cleared,{cash:event.cash,reputation:event.rep,at}),
    line:`${event.label} complete · +$${event.cash} · +${event.rep} REP`};
}

export function createLiveCityDirector({onSettle,onNotice,onCue,onJump}={}) {
  let cooldown = 0, selection = 0, activity = null, lastContext = {};
  const notify = (kind,text)=>onNotice?.({kind,text});
  const beep = (kind,index)=>onCue?.(kind,index);
  const allowed = ctx => ctx.eligible===true && typeof ctx.profileId==='string' && typeof ctx.canPlace==='function';
  const targetFor = () => !activity ? null :
    activity.phase==='offer' || !activity.layout.points.length ? activity.layout.start :
    activity.layout.points[activity.count] ?? activity.layout.start;

  function reset() {
    activity=null; cooldown=0;
  }

  function end(success,reason) {
    if(!activity)return false;
    const {event,sceneId,profileId,elapsed,count}=activity;
    reset();
    if (!success) {
      notify('closed',reason);
      return true;
    }
    const result = onSettle?.({id:event.id,sceneId,profileId,success:true,seconds:Math.min(event.time,elapsed),count});
    if(result?.ok)beep('finish');
    notify(result?.ok?'complete':'closed',result?.line ?? result?.reason ?? 'Could not save the pop-up result.');
    return true;
  }

  function tick(delta,ctx={}) {
    lastContext=ctx;
    const site=liveCityEventSite(ctx.sceneId);
    if(activity&&(activity.sceneId!==ctx.sceneId||activity.profileId!==ctx.profileId)) {
      reset();
      return;
    }
    if(!allowed(ctx)||!site)return; // pause through other interactions
    const dt=Math.min(0.30,Math.max(0,Number.isFinite(delta)?delta:0));
    if(dt<=0)return;
    if(!activity){
      if((!bool(ctx.grounded)&&ctx.driving!==true)||dist(ctx.position,site)>EVENT_START_RANGE)return;
      cooldown=Math.min(LIVE_CITY_COOLDOWN,cooldown+dt);
      if(cooldown<LIVE_CITY_COOLDOWN)return;
      const candidates=LIVE_CITY_EVENTS.map((_,i)=>(selection+i)%LIVE_CITY_EVENTS.length);
      const options=[...candidates.filter(i=>!ctx.earned?.includes(LIVE_CITY_EVENTS[i].id)),
        ...candidates.filter(i=>ctx.earned?.includes(LIVE_CITY_EVENTS[i].id))];
      for(const index of options) {
        const event=LIVE_CITY_EVENTS[index],layout=liveCityEventLayout(ctx.sceneId,event.id);
        if(![layout.start,...layout.points].every(ctx.canPlace))continue;
        activity={phase:'offer',event,layout,sceneId:ctx.sceneId,profileId:ctx.profileId,
          elapsed:0,count:0,heard:0,tapped:new Set(),airborne:false,launchAllowed:false,goodFrame:true};
        selection=(index+1)%LIVE_CITY_EVENTS.length;
        beep('offer');
        notify('offer',`${site.label} pop-up · ${event.label}. Go to the glowing marker on foot to opt in.`);
        break;
      }
      return;
    }
    const job=activity;
    job.elapsed+=dt;
    if(job.phase==='offer') {
      if(job.elapsed>=OFFER_DURATION)end(false,'Pop-up passed. No payment or reward.');
      return;
    }
    if(ctx.onFoot===false)return end(false,'The pop-up is on foot. No charge.');
    const {event,layout}=job;
    if(job.elapsed>=event.time) {
      return end(event.id==='park-cypher'&&job.count>=proofCount(event),
        'Time is up. You can take another pop-up later.');
    }
    if(dist(ctx.position,site)>EVENT_START_RANGE+8)return end(false,'Left the activity area. No charge.');
    const target=targetFor();
    if(event.id==='park-cypher') {
      while(job.heard<beats.length&&job.elapsed>=beats[job.heard]) {
        if(dist(ctx.position,target)<=target.radius)beep('beat',job.heard);
        job.heard++;
      }
      return;
    }
    if(event.id==='rival-relay'&&near(ctx,target)&&ctx.walked===true) {
      job.count++; beep('gate');
      if(job.count>=event.points.length)end(true);
      return;
    }
    if(event.id==='camera-pop') {
      const distance=dist(ctx.position,layout.start);
      if(bool(ctx.grounded)) {
        if(job.airborne) {
          job.airborne=false;
          if(job.launchAllowed&&job.goodFrame&&distance<=2.05&&job.airHeld>=0.16) { job.count=1;return end(true); }
          notify('try','Keep the next take inside the ring from lift-off to landing.');
        }
        job.launchAllowed=distance<=layout.start.radius && ctx.inFrame===true;
        job.goodFrame=true;
      } else if(job.airborne||(ctx.jumping===true&&job.launchAllowed)) {
        if(!job.airborne) { job.airHeld=0;job.airborne=true; }
        job.airHeld+=dt;
        job.goodFrame&&=ctx.inFrame===true&&distance<=2.25;
      }
    }
  }

  function act(action,ctx=lastContext) {
    if(!activity||!allowed(ctx)||ctx.onFoot===false||ctx.sceneId!==activity.sceneId||ctx.profileId!==activity.profileId)return false;
    if(action==='decline'||action==='cancel') {
      const offering=activity.phase==='offer';
      if(action==='decline'&&!offering||action==='cancel'&&offering)return false;
      return end(false,offering?'Declined. No charge.':'Activity stopped. No charge.');
    }
    if(action==='accept') {
      if(activity.phase!=='offer'||!near(ctx,targetFor()))return false;
      activity.phase='playing';activity.elapsed=0;
      beep('ready');
      return true;
    }
    if(action!=='interact'||activity.phase!=='playing'||!near(ctx,targetFor()))return false;
    if(activity.event.id==='camera-pop') {
      if(!ctx.inFrame||!ctx.canPlace(ctx.position)||onJump?.()!==true)return false;
      activity.launchAllowed=true;
      beep('ready');
      return true;
    }
    if(activity.event.id==='park-cypher') {
      const id=beats.findIndex(second=>Math.abs(activity.elapsed-second)<=beatWindow);
      if(id<0||activity.tapped.has(id))return false;
      activity.tapped.add(id);activity.count++;
      beep('gate');
      return true;
    }
    if(activity.event.id==='vip-kit') {
      activity.count++;beep('gate');
      if(activity.count===2)end(true);
      return true;
    }
    return false;
  }

  function view(ctx=lastContext) {
    if(!activity||!allowed(ctx)||ctx.sceneId!==activity.sceneId)return null;
    const {phase,event,layout,elapsed,count}=activity, target=targetFor();
    const running=phase==='playing';
    const local=ctx.onFoot!==false&&dist(ctx.position,target)<=(running?12:5);
    const primary=!running?'accept':['park-cypher','vip-kit','camera-pop'].includes(event.id)?'interact':null;
    const cue=running&&event.id==='park-cypher'&&beats.some((sec,i)=>Math.abs(sec-elapsed)<=beatWindow&&!activity.tapped.has(i));
    const info=!running?event.help:
      event.id==='park-cypher'?`${cue?'HIT':'Wait for the cue'} · ${count}/3 on beat`:
      event.id==='rival-relay'?`Run to gate ${count+1} of ${event.points.length}.`:
      event.id==='camera-pop'?'Jump and land inside the camera mark.':
      count===0?'Collect the stage kit.':'Carry the kit to the crew marker.';
    return {phase,id:event.id,label:event.label,color:event.color,target,local,primary,cue,
      ready:near(ctx,target),info,site:layout.site.label,
      progress:count, remaining:Math.max(0,Math.ceil((running?event.time:OFFER_DURATION)-elapsed))};
  }

  return {tick,act,view,reset};
}
