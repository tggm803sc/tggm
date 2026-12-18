/** Distinct, career-local social memory. Never modifies industry standing,
 * civilian schedules, story flags, or career stubs for unsupported life events. */
export const ADULT_PEER_ID = 'rowan-park';
export const SOCIAL_ROLES = Object.freeze({
  'tariq-vaughn':'crew', 'maya-osei':'crew', 'dante-story':'crew',
  'ray-stackhouse':'family', 'denise-stackhouse':'family', [ADULT_PEER_ID]:'adult-peer',
});
export const STUDIO_DUO_XP = 12;
export const SOCIAL_GIFT_COST = 25;
const SCORES = Object.freeze({ friendship:8, familyBond:8, loyalty:6, meetups:8 });
const validDay = day => Number.isSafeInteger(day) && day >= 1 && day <= 1_000_000;
const cap = (value, max) => Number.isSafeInteger(value) ? Math.max(0,Math.min(max,value)) : 0;
const dayOf = (day,save) => validDay(day) ? day : validDay(save?.world?.day) ? save.world.day : 1;
const fail = (save,reason) => ({ok:false,save,reason});

function person(save,id) {
  const role = SOCIAL_ROLES[id];
  const raw = save?.world?.crewChemistry?.people?.[id] || {};
  return {
    friendship: role === 'family' ? 0 : cap(raw.friendship,SCORES.friendship),
    familyBond: role === 'family' ? cap(raw.familyBond,SCORES.familyBond) : 0,
    loyalty: cap(raw.loyalty,SCORES.loyalty),
    meetups: cap(raw.meetups,SCORES.meetups),
    lastMeetDay: validDay(raw.lastMeetDay) ? raw.lastMeetDay : null,
    lastCheckDay: validDay(raw.lastCheckDay) ? raw.lastCheckDay : null,
    gift: raw.gift === true,
    keepsake: role==='family' && raw.keepsake===true,
    romance: role === 'adult-peer' && ['offered','partner','dismissed'].includes(raw.romance) ? raw.romance : 'friends',
  };
}
function state(save) {
  const raw = save?.world?.crewChemistry;
  const pending = raw?.duo;
  return {
    people:Object.fromEntries(Object.keys(SOCIAL_ROLES).map(id=>[id,person(save,id)])),
    lastReceipt: typeof raw?.lastReceipt==='string' && raw.lastReceipt.length <= 160 ? raw.lastReceipt : null,
    duo: pending && Object.hasOwn(SOCIAL_ROLES,pending.id) && SOCIAL_ROLES[pending.id]!=='family' &&
      validDay(pending.day) && Number.isFinite(pending.at) ? {id:pending.id,day:pending.day,at:pending.at} : null,
    duoPaidDay: validDay(raw?.duoPaidDay) ? raw.duoPaidDay : null,
    lastHomecomingYear: cap(raw?.lastHomecomingYear,2740),
  };
}
function write(save, block) {
  return { ...save,world:{ ...save.world,crewChemistry:block } };
}
function adultProfile(save) {
  // A player's character is never assigned an invented number. If an authored
  // age/stage establishes that they are not an adult, an affirmation can't override it.
  const age = Number(save?.profile?.age ?? NaN);
  const stages = [save?.profile?.startStage, save?.world?.entry?.stage, save?.world?.life?.education?.stageId];
  return Boolean(save?.profile) && !(Number.isFinite(age) && age<18) &&
    !stages.some(stage => ['school','child','teen','minor','elementary','middle','high'].includes(stage));
}
const readyDuo = p => p.friendship>=3 && p.loyalty>=2;
export function crewChemistryView(save, free = true, day = null) {
  const block = state(save);
  const today = dayOf(day,save);
  return Object.fromEntries(Object.entries(block.people).map(([id,p])=>[id,{
    ...p, role:SOCIAL_ROLES[id], free,
    checkin:free && p.meetups>0 && (p.lastCheckDay ?? 0)<today,
    canGift:free && p.meetups>0 && !p.gift && Number.isFinite(save?.profile?.cash) && save.profile.cash>=SOCIAL_GIFT_COST,
    canRemember:free && SOCIAL_ROLES[id]==='family' && p.meetups>0 && p.familyBond>=2 && !p.keepsake,
    adultPeer:isRomancePeer(save,id),
    canAsk:isRomancePeer(save,id) && free && p.romance==='friends' && p.meetups>=2 && p.friendship>=3,
    duoReady:readyDuo(p),
    duoPending:block.duo?.id===id && block.duo.day<=today && today<=block.duo.day+1,
  }]));
}

function isRomancePeer(save,id) {
  const family = Array.isArray(save?.profile?.familyIds) ? save.profile.familyIds : [];
  return id===ADULT_PEER_ID && adultProfile(save) && !family.includes(id);
}

/** Called only after the existing diner seat, completed 3v3 or Studio dropoff
 * has validated its own world evidence. No phone button can issue a receipt. */
export function recordCrewMeeting(save, receipt, { day, at=Date.now() }={}) {
  if (!save?.world || !receipt || !Object.hasOwn(SOCIAL_ROLES,receipt.contactId) ||
      !['diner','pickup','studio'].includes(receipt.kind) || typeof receipt.id!=='string' || receipt.id.length>160) return save;
  const block = state(save);
  const { contactId:id,kind } = receipt;
  const today = dayOf(day,save);
  const p = block.people[id];
  if (block.lastReceipt===receipt.id || (p.lastMeetDay ?? 0)>=today) return save;
  const axis = SOCIAL_ROLES[id]==='family' ? 'familyBond' : 'friendship';
  const next = { ...p,[axis]:cap(p[axis]+1,SCORES[axis]),meetups:cap(p.meetups+1,SCORES.meetups),lastMeetDay:today,
    loyalty:cap(p.loyalty+(kind==='diner'?0:1),SCORES.loyalty) };
  const duo = kind==='studio' && readyDuo(next) && Number.isFinite(at) && (block.duoPaidDay ?? 0)<today
    ? {id,day:today,at} : block.duo?.day>=today-1 ? block.duo : null;
  return write(save,{ ...block,people:{ ...block.people,[id]:next },lastReceipt:receipt.id,duo });
}

export function applyCrewChemistry(save,{ contactId:id, kind, confirm, playingAdult }={},ctx={}) {
  if (!save?.profile || !Object.hasOwn(SOCIAL_ROLES,id)) return fail(save,'That contact is not in the local crew ledger.');
  // A player can decline or end romance at any time, without a relationship
  // penalty. All progression and paid actions remain free-roam only.
  if (ctx.free!==true && !['decline','dismiss','end'].includes(kind)) return fail(save,'Finish the active mission first.');
  const block = state(save);
  const p = block.people[id];
  const today = dayOf(ctx.day,save);
  const axis = SOCIAL_ROLES[id]==='family'?'familyBond':'friendship';
  const done = (values,line,current=save) => ({ok:true,line,save:write(current,{ ...block,people:{ ...block.people,[id]:{...p,...values} } })});
  if (kind==='checkin') {
    if (!p.meetups || (p.lastCheckDay ?? 0)>=today) return fail(save,'Meet up in person first. One check-in per city day.');
    return done({lastCheckDay:today,[axis]:cap(p[axis]+1,SCORES[axis])},'You caught up. The conversation stays in TGG World.');
  }
  if (kind==='remember' && SOCIAL_ROLES[id]==='family' && p.meetups>0 && p.familyBond>=2 && !p.keepsake)
    return done({keepsake:true},'You kept a family recipe note. No money or rewards changed.');
  if (kind==='gift') {
    if (!p.meetups || p.gift || confirm!==true) return fail(save,'Meet first and confirm this one-time notebook gift.');
    if (!Number.isFinite(save.profile.cash) || save.profile.cash<SOCIAL_GIFT_COST) return fail(save,'Not enough in-game credits.');
    return done({gift:true,[axis]:cap(p[axis]+1,SCORES[axis])},'Notebook delivered once. No obligation, no payout.',
      { ...save,profile:{ ...save.profile,cash:save.profile.cash-SOCIAL_GIFT_COST } });
  }
  if (id!==ADULT_PEER_ID || Array.isArray(save.profile.familyIds) && save.profile.familyIds.includes(id)) return fail(save,'This relationship stays platonic.');
  if (['decline','dismiss','end'].includes(kind)) {
    return done({romance:'dismissed'},'Romance is off. Friendship, loyalty, access, and rewards are unchanged.');
  }
  if (!isRomancePeer(save,id)) return fail(save,'Romance is only available to adult characters who aren’t related.');
  if (kind==='ask') {
    if (p.romance!=='friends'||p.meetups<2||p.friendship<3||playingAdult!==true) return fail(save,'Two real meetups, a friendship, and an explicit adult-character confirmation are required.');
    return done({romance:'offered'},'Rowan: “I’d like to go on a date too, if you still want to.” Nothing starts until you agree.');
  }
  if (kind==='accept' && p.romance==='offered' && playingAdult===true && confirm===true)
    return done({romance:'partner'},'You both agreed to date. Either of you can leave it there without any penalty.');
  // Dismissed stays off across reloads; no automatic reminders or repeat asks.
  return fail(save,'No mutually agreed romantic choice is available.');
}

/** Consume one earned voucher on a real saved and non-repeated desk recording. */
export function consumeCrewDuo(save,session, { day, previous = [] }={}) {
  const block = state(save), duo = block.duo, today = dayOf(day,save);
  if (!duo || today<duo.day || today>duo.day+1 || (block.duoPaidDay ?? 0)>=today ||
      !session?.recorded || !Number.isFinite(session.durationSeconds) || session.durationSeconds<1 ||
      !Number.isFinite(session.createdAt) || !Number.isFinite(session.takeCapturedAt) || session.takeCapturedAt<duo.at || session.takeCapturedAt>session.createdAt || previous.some(row=>row.id===session.id)) return {save,xp:0};
  return { save:write(save,{ ...block,duo:null,duoPaidDay:today }),xp:STUDIO_DUO_XP, contactId:duo.id };
}

/** Called only once the real home visit's meal and conversations settle. The
 * fictional Homecoming is on the last simulation day of each 365-day year. */
export function recordFamilyHomecoming(save, day) {
  if (!validDay(day) || day % 365 !== 0) return save;
  const year = day / 365;
  const block = state(save);
  if (year<=block.lastHomecomingYear) return save;
  const people={...block.people};
  for (const id of ['ray-stackhouse','denise-stackhouse']) {
    const p=people[id];
    people[id]={...p,familyBond:cap(p.familyBond+1,SCORES.familyBond)};
  }
  return write(save,{...block,people,lastHomecomingYear:year});
}
