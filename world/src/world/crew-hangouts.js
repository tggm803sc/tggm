import { CHESTER_HANGOUT_SCENES, chesterCrewHangoutSpec, chesterCrewHangoutAllowed } from './chester-crew.js';
import { ADULT_PEER_ID, applyCrewChemistry, crewChemistryView, recordCrewMeeting } from './crew-chemistry.js';
/** Career-local invitations. No real calls, payments, mission advancement or external service. */
export const CREW_HANGOUT_CONTACTS = Object.freeze({
  'tariq-vaughn': { name:'Tariq', castId:'tariq-vaughn' },
  'maya-osei': { name:'Maya', castId:'maya-osei' },
  'dante-story': { name:'Dante', castId:null, contact:{ name:'Dante', role:'Crew', number:'10' } },
  'ray-stackhouse': { name:'Ray', castId:null, contact:{ name:'Ray Stackhouse', role:'Family', number:'11' } },
  'denise-stackhouse': { name:'Mom', castId:null, contact:{ name:'Mom (Denise Stackhouse)', role:'Family', number:'12' } },
  [ADULT_PEER_ID]: {
    name:'Rowan',castId:null,
    contact:{name:'Rowan Park',role:'Charlotte sound collector · adult',number:'42',
      bio:'An adult neighbor from Charlotte who collects field sounds and edits radio IDs. A friend outside the label and family.'},
    character:{ id:ADULT_PEER_ID, name:'Rowan Park', lifeStage:'adult', pronouns:'they/them',
      look:{skin:'umber',hair:'twist-out',hairColor:'dark-brown',outfit:'studio'}, traits:['curious','independent'] },
  },
});
export const CREW_HANGOUTS = Object.freeze({
  diner: { title:'Meridian Diner', nav:'venue:meridian-diner', label:'Hang out at Meridian Diner' },
  chester: { title:'Chester Market patio', nav:'crew:chester', label:'Meet at Chester Market patio' },
  'chester-counter': { title:'The Chester Counter outdoor booth', nav:'crew:chester-counter', label:'Meet at The Chester Counter outdoor booth' },
  pickup: { title:'West End Pickup', nav:'crew:west-end', label:'Play free 3v3 at West End' },
  studio: { title:'Studio 808', nav:'venue:meridian-diner', label:'Ride together to Studio 808' },
});
const stages = { diner:['planned','met'],chester:['planned','met'],'chester-counter':['planned','met'],pickup:['planned'],studio:['planned','riding'] };
const end = result => ({ok:false,reason:result});
const pointIs=(ctx,scene,range)=>(ctx.scene === scene && Number.isFinite(ctx.gap) && ctx.gap >= 0 && ctx.gap <= range);

export function readCrewHangout(save) {
  const raw=save?.world?.crewHangout;
  if(!raw || !Object.hasOwn(CREW_HANGOUT_CONTACTS,raw.contactId) || !Object.hasOwn(stages,raw.kind) ||
     !stages[raw.kind].includes(raw.stage) || typeof raw.id!=='string') return null;
  return raw;
}
export function crewHangoutView(save, free=true, day) {
  const current=readCrewHangout(save);
  const last=save?.world?.phone?.calls?.at?.(-1);
  const connected=last && Object.hasOwn(CREW_HANGOUT_CONTACTS,last.contactId) ? last.contactId : null;
  const options=Object.fromEntries(Object.entries(CREW_HANGOUTS).filter(([id])=>!chesterCrewHangoutSpec(id)||current?.kind===id||chesterCrewHangoutAllowed(save,id,connected)));
  return { current, connected, free, options, chemistry:crewChemistryView(save,free,day) };
}

export function applyCrewHangout(save, action, payload={}, ctx={}) {
  if(!save?.world) return end('Start a career first.');
  if(action==='chemistry') return applyCrewChemistry(save,payload,ctx);
  const current=readCrewHangout(save);
  const withState=(state,line)=>{
    const world={...save.world,crewHangout:state};
    // Only one receipt: bounded storage, and consuming a meet never grants a second payout.
    if(!state && action!=='cancel')world.lastCrewHangout={id:current.id,contactId:current.contactId,kind:current.kind};
    if(save.world.lastCrewHangout?.contactId==='dante-story'||(!state&&action!=='cancel'&&current?.contactId==='dante-story'))world.chesterCrewKnownDante=true;
    const next={...save,world};
    return {ok:true,save:!state && action!=='cancel' ? recordCrewMeeting(next,world.lastCrewHangout,ctx) : next,line};
  };
  if(action==='cancel'){
    if(!current) return end('No meetup is booked.');
    return withState(null,'Meetup cancelled.');
  }
  if(ctx.free!==true) return end('Finish the current mission before hanging out.');
  if(action==='plan'){
    const {contactId,kind}=payload;
    if(current) return end('Finish or cancel the current meetup first.');
    if(!Object.hasOwn(CREW_HANGOUT_CONTACTS,contactId)||!Object.hasOwn(CREW_HANGOUTS,kind))
      return end('That meetup is not available.');
    if(chesterCrewHangoutSpec(kind)&&!chesterCrewHangoutAllowed(save,kind,contactId))return end('This Chester invitation opens after you have met the contact in the story.');
    const last=save.world.phone?.calls?.at?.(-1);
    if(last?.contactId!==contactId || !Number.isFinite(last.at)) return end('Call this contact first.');
    const id=contactId+'/'+kind+'/'+last.at;
    if(save.world.lastCrewHangout?.id===id)return end('Call again to book another meetup.');
    const name=CREW_HANGOUT_CONTACTS[contactId].name;
    return withState({id,contactId,kind,stage:'planned'},
      kind==='studio' ? name+' will meet you outside Meridian Diner. Bring a vehicle with a free passenger seat.'
        : name+' will meet you at '+CREW_HANGOUTS[kind].title+'.');
  }
  if(!current||payload.id!==current.id)return end('That meetup is no longer active.');
  const name=CREW_HANGOUT_CONTACTS[current.contactId].name;
  const local=chesterCrewHangoutSpec(current.kind);
  if(local && CHESTER_HANGOUT_SCENES.includes(ctx.scene)){
    if(action==='meet' && current.stage==='planned' && pointIs(ctx,ctx.scene,2.3) && ctx.onFoot===true && ctx.arrived===true)
      return withState({...current,stage:'met'},name+' is here. Take the '+local.seatLabel+' to catch up.');
    if(action==='chesterDone' && current.stage==='met' && pointIs(ctx,ctx.scene,3.6) &&
        ctx.onFoot===true && ctx.diningSeat===true && ctx.seatId===local.seatId)
      return withState(null,'Caught up with '+name+' at '+local.label+'.');
  }
  if(current.kind==='diner' && action==='meet' && current.stage==='planned' &&
     pointIs(ctx,'scene-venue-meridian-diner',2.4) && ctx.onFoot===true) {
    return withState({...current,stage:'met'},name+' joined you. Sit at the dining table to finish the hangout.');
  }
  if(current.kind==='diner' && action==='dinerDone' && current.stage==='met' &&
     pointIs(ctx,'scene-venue-meridian-diner',5) && ctx.diningSeat===true) {
    return withState(null,'Caught up with '+name+' at Meridian Diner.');
  }
  if(current.kind==='pickup' && action==='pickupDone' && payload.game?.crewGuest?.id===current.id &&
     payload.game?.crewGuest?.contactId===current.contactId && payload.game?.phase==='finished' &&
     payload.game?.mode==='3v3' && payload.game?.courtId==='west-end' && payload.game?.result &&
     payload.game?.teams?.home?.includes(current.contactId) &&
     ['shots','passes','steals','breakers'].some(key=>Number.isFinite(payload.game.result.stats?.[key]) && payload.game.result.stats[key]>0)) {
    return withState(null,'Finished 3v3 with '+name+'.');
  }
  if(current.kind==='studio' && action==='board' && current.stage==='planned' &&
     pointIs(ctx,'scene-district',15) && ctx.driver===true && ctx.stopped===true &&
     typeof ctx.vehicleId==='string' && ctx.vehicleId && typeof ctx.seatId==='string' && ctx.seatId && ctx.seatId!=='driver') {
    return withState({...current,stage:'riding',vehicleId:ctx.vehicleId,seatId:ctx.seatId},name+' is riding with you. Drive to Studio 808.');
  }
  if(current.kind==='studio' && action==='dropoff' && current.stage==='riding' &&
     pointIs(ctx,'scene-district',15) && ctx.driver===true && ctx.stopped===true && ctx.vehicleId===current.vehicleId) {
    return withState(null,'You and '+name+' arrived at Studio 808.');
  }
  return end('Reach the meetup in free roam to continue.');
}
