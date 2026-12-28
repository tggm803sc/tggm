/**
 * Disposable Studio 808 group-take authority. No career writes, provider,
 * account credentials, live audio stream or automatic microphone permission.
 * The only stored audio is an explicitly published, bounded member-owned take.
 */
export const STUDIO_SCENE='scene-venue-studio-808';
export const STUDIO_MAX_TAKE_BYTES=1024*1024;
export const STUDIO_CHUNK_BYTES=12*1024;
const MIMES=new Set(['audio/webm','audio/webm;codecs=opus','audio/ogg','audio/ogg;codecs=opus','audio/mp4','audio/mp4;codecs=mp4a.40.2']);
const DURATIONS=new Set([10000,20000,30000]);
const present=p=>p.state?.scene===STUDIO_SCENE&&p.state.onFoot===true;
const blocked=(a,b)=>a.block.has(b.id)||b.block.has(a.id);
const visible=(viewer,owner)=>viewer===owner||(!blocked(viewer,owner)&&!viewer.mute.has(owner.id));
const fail=(status,error)=>({status,body:{error}});
const ok=body=>({status:200,body});
const people=room=>[...room.members.values()];
const member=(room,id)=>people(room).find(p=>p.id===id);
const safeInt=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const title=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9 _-]{0,39}$/.test(value.trim())?value.trim():null;
export function studioState(){return {armed:new Set(),take:null,clips:new Map()};}
function phase(take,t){return !take?'lobby':t<take.startsAt?'count-in':t<take.endsAt?'recording':'review';}
function cleanup(room,t){
  const s=room.studio;
  if(!s)return;
  for(const id of s.armed)if(!present(member(room,id)||{}))s.armed.delete(id);
}
export function studioMemberLeft(room,id){
  const s=room.studio;
  if(!s)return;
  s.armed.delete(id);s.clips.delete(id);
  if(s.take){
    s.take.participants.delete(id);s.take.recorders.delete(id);
    // A departing engineer cannot leave a running remote microphone cue.
    if(room.host===id){s.take=null;s.clips.clear();s.armed.clear();}
  }
}
export function studioPresenceChanged(room,player,t){
  if(!room.studio||present(player))return;
  room.studio.armed.delete(player.id);
  const take=room.studio.take;
  if(take&&phase(take,t)!=='review'){
    take.recorders.delete(player.id);take.participants.delete(player.id);
    if(room.host===player.id){room.studio.take=null;room.studio.clips.clear();room.studio.armed.clear();}
  }
  // Departing the studio revokes incomplete uploads; published takes remain
  // only while the owner is a member, and only accessible inside the room.
  if(!room.studio.clips.get(player.id)?.published)room.studio.clips.delete(player.id);
}
export function studioView(room,player,t){
  if(!room.studio)return null;
  cleanup(room,t);
  const s=room.studio,r=s.take,p=phase(r,t);
  const here=present(player);
  const participants=people(room).filter(q=>present(q)&&!blocked(player,q));
  const clips=here&&r?.participants.has(player.id)?[...s.clips.values()].filter(c=>{
    const owner=member(room,c.owner);
    return c.published&&owner&&visible(player,owner);
  }).map(c=>({id:c.id,alias:member(room,c.owner).profile.alias,mime:c.mime,bytes:c.bytes,durationMs:c.durationMs,
    offsetMs:c.offsetMs,owned:c.owner===player.id})): [];
  return {phase:p,here,host:room.host===player.id,armed:s.armed.has(player.id),
    presentCount:participants.length,readyCount:participants.filter(q=>s.armed.has(q.id)).length,
    take:r?{id:r.id,title:r.title,bpm:r.bpm,untilStartMs:Math.max(0,r.startsAt-t),
      elapsedMs:Math.max(0,Math.min(r.endsAt-r.startsAt,t-r.startsAt)),remainingMs:Math.max(0,r.endsAt-Math.max(t,r.startsAt)),
      recordingForYou:here&&r.recorders.has(player.id),participant:here&&r.participants.has(player.id)}:null,
    clips};
}
function currentClip(s,id){return [...s.clips.values()].find(c=>c.id===id);}
function chunkFrom(value){
  if(typeof value!=='string'||!value.length||value.length>Math.ceil(STUDIO_CHUNK_BYTES/3)*4||
      value.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(value))return null;
  const buf=Buffer.from(value,'base64');
  return buf.length&&buf.length<=STUDIO_CHUNK_BYTES&&buf.toString('base64')===value?buf:null;
}
export function dispatchStudioRecording(room,player,operation,body,{t,token}){
  const s=room.studio;
  if(room.kind!=='recording'||!s)return fail(409,'Choose a Studio 808 recording room.');
  cleanup(room,t);
  if(!present(player))return fail(409,'Enter Studio 808 on foot to use the recording session.');
  const action=body.action;
  const r=s.take,p=phase(r,t),host=room.host===player.id;
  const result=()=>ok({studio:studioView(room,player,t)});
  if(operation==='studio'){
    if(action==='arm'){
      if(typeof body.enabled!=='boolean')return fail(400,'Choose arm or disarm.');
      if(body.enabled&&p!=='lobby'&&p!=='review')return fail(409,'Wait for the next take.');
      if(body.enabled)s.armed.add(player.id);
      else {s.armed.delete(player.id);r?.recorders.delete(player.id);}
      return result();
    }
    if(action==='start'){
      if(!host)return fail(403,'Only the engineer can start a group take.');
      if(p==='count-in'||p==='recording')return fail(409,'A take is already in progress.');
      const name=title(body.title);
      if(!name||!safeInt(body.bpm,40,220)||!DURATIONS.has(body.durationMs))return fail(400,'Choose a session title, 40–220 BPM and listed take length.');
      const inRoom=people(room).filter(q=>present(q)&&!blocked(player,q));
      if(inRoom.length<2)return fail(409,'Invite another player into Studio 808.');
      if(inRoom.some(a=>inRoom.some(b=>a!==b&&blocked(a,b))))return fail(409,'Blocked participants must leave before a group take.');
      const recorders=inRoom.filter(q=>s.armed.has(q.id));
      if(!recorders.length)return fail(409,'At least one performer must arm their own microphone.');
      const startsAt=t+Math.max(2000,Math.round(240000/body.bpm));
      s.clips.clear();s.armed.clear();
      s.take={id:token(),title:name,bpm:body.bpm,startsAt,endsAt:startsAt+body.durationMs,
        participants:new Set(inRoom.map(q=>q.id)),recorders:new Set(recorders.map(q=>q.id))};
      return result();
    }
    if(action==='finish'){
      if(!host)return fail(403,'Only the engineer can end the group take.');
      if(p!=='recording')return fail(409,'There is no active take to end.');
      r.endsAt=t; s.armed.clear();return result();
    }
    if(action==='cancel'){
      if(!host)return fail(403,'Only the engineer can cancel the take.');
      s.take=null;s.armed.clear();s.clips.clear();return result();
    }
    return fail(400,'Choose a recording action.');
  }
  if(operation!=='studio-audio')return fail(404,'Unknown recording operation.');
  if(!r||p!=='review'||body.take!==r.id||!r.participants.has(player.id))return fail(409,'Only current take participants may review audio.');
  if(action==='begin'){
    if(!r.recorders.has(player.id))return fail(403,'Only a performer who opted into this take may publish audio.');
    if(!MIMES.has(body.mime)||!safeInt(body.bytes,1,STUDIO_MAX_TAKE_BYTES)||
       !safeInt(body.durationMs,1,32000)||!safeInt(body.offsetMs,0,30000))return fail(400,'Invalid recording metadata.');
    // One bounded clip per member. Replacing it is the owner's explicit action.
    const clip={id:token(),owner:player.id,mime:body.mime,bytes:body.bytes,durationMs:body.durationMs,
      offsetMs:body.offsetMs,chunks:[],received:0,published:false};
    s.clips.set(player.id,clip);return ok({id:clip.id});
  }
  if(action==='delete'){
    const own=s.clips.get(player.id);
    if(!own||own.id!==body.id)return fail(404,'Shared take not found.');
    s.clips.delete(player.id);return result();
  }
  const clip=currentClip(s,body.id);
  if(!clip)return fail(404,'Shared take not found.');
  if(action==='chunk'){
    const b=chunkFrom(body.data);
    if(clip.owner!==player.id||clip.published||!safeInt(body.index,0,Math.ceil(STUDIO_MAX_TAKE_BYTES/STUDIO_CHUNK_BYTES))||
       body.index!==clip.chunks.length||!b||clip.received+b.length>clip.bytes||
       b.length!==Math.min(STUDIO_CHUNK_BYTES,clip.bytes-clip.received))return fail(400,'Invalid or out-of-order audio chunk.');
    clip.chunks.push(b);clip.received+=b.length;return ok({received:clip.received});
  }
  if(action==='publish'){
    if(clip.owner!==player.id||clip.published||clip.received!==clip.bytes)return fail(409,'The complete take must be uploaded by its owner.');
    clip.published=true;return result();
  }
  if(action==='download'){
    const owner=member(room,clip.owner);
    if(!clip.published||!owner||!visible(player,owner)||!safeInt(body.index,0,clip.chunks.length-1))return fail(404,'Shared take not available.');
    return ok({data:clip.chunks[body.index].toString('base64'),index:body.index,total:clip.chunks.length});
  }
  return fail(400,'Choose a take-sharing action.');
}
