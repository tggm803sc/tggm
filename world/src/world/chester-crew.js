/** Authored, local Chester content. Coordinates are in the street frame. */
export const CHESTER_COURTHOUSE_CYPHER=Object.freeze({
  id:'chester',markerId:'chester-courthouse',sceneId:'scene-neighborhood',flash:true,
  x:-198.8,z:-171.9,radius:2.2,groundY:.04,azimuth:1.78+Math.PI,
  label:'Courthouse Square · Flash Cypher',signText:'COURTHOUSE SQUARE\nFLASH CYPHER',
});
export const CHESTER_HANGOUT_SITE='market-patio';
export const CHESTER_HANGOUT_SEAT='chester-crew-market-patio-player';
export const CHESTER_COUNTER_HANGOUT_SEAT='chester-crew-counter-booth-player';
const CHESTER_LOCAL_HANGOUTS=Object.freeze({
  chester:Object.freeze({site:CHESTER_HANGOUT_SITE,seatId:CHESTER_HANGOUT_SEAT,label:'Chester Market patio',seatLabel:'patio chair'}),
  'chester-counter':Object.freeze({site:'counter-booth',seatId:CHESTER_COUNTER_HANGOUT_SEAT,label:'The Chester Counter outdoor booth',seatLabel:'outdoor booth'}),
});
const COUNTER_CONTACTS=new Set(['tariq-vaughn','maya-osei','dante-story','ray-stackhouse']);
export function chesterCrewHangoutSpec(kind) { return Object.hasOwn(CHESTER_LOCAL_HANGOUTS,kind) ? CHESTER_LOCAL_HANGOUTS[kind] : null; }
export function chesterCrewHangoutAllowed(save,kind,contactId) {
  return !!chesterCrewHangoutSpec(kind) && (kind!=='chester-counter'||COUNTER_CONTACTS.has(contactId)) &&
    chesterCrewEligible(save,contactId);
}
export const CHESTER_HANGOUT_SCENES=Object.freeze(['scene-neighborhood','scene-family-home']);
export const CHESTER_CREW_LINES=Object.freeze({
  'denise-stackhouse':'Sit by me. Tell me what Charlotte sounds like when it’s quiet.',
  'ray-stackhouse':'Pull up a chair. The car running all right?',
  'tariq-vaughn':'I’m off the dock. Let’s sit while nobody’s looking for a manifest.',
  'maya-osei':'Save the new mix for later. Sit a minute.',
});
const family=new Set(['denise-stackhouse','ray-stackhouse']);
export function chesterCrewEligible(save,contactId){
  const progress=save?.progress?.missionsCompleted;
  const completed=new Set(Array.isArray(progress)?progress:[]);
  if(family.has(contactId)){
    const moved=save?.world?.entry?.movingDay?.done;
    const spoke=save?.world?.life?.family?.conversations?.[contactId];
    return (Array.isArray(moved)&&moved.includes('family')) || (Number.isInteger(spoke)&&spoke>=0);
  }
  if(contactId==='tariq-vaughn')return completed.has('m1-01-deadline-gate-9')||completed.has('m6-01-airport-freight');
  if(contactId==='maya-osei')return completed.has('m1-02-the-room')||completed.has('m7-01-the-room-answers');
  if(contactId==='dante-story')return save?.world?.chesterCrewKnownDante===true||save?.world?.lastCrewHangout?.contactId==='dante-story';
  return false;
}

export function chesterCourthouseCypher(sceneId,sceneInfo){
  if(!CHESTER_HANGOUT_SCENES.includes(sceneId)||!sceneInfo?.connectedChester)return null;
  const offset=sceneInfo.street?.root?.position?.z;
  return {...CHESTER_COURTHOUSE_CYPHER,sceneId,z:CHESTER_COURTHOUSE_CYPHER.z+(Number.isFinite(offset)?offset:0)};
}
