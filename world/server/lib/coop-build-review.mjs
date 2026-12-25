/**
 * Private co-building review authority. In-process only, disabled by default.
 * Never mounted on COOP_ROUTE; never reads or writes career state or a file.
 * Existing room dispatcher authenticates membership and supplies the private
 * room object; caller-provided user ids, state, permissions and tokens are not trusted.
 */
import { createHash } from 'node:crypto';
import { emptyRoom, validateRoom, FAMILY_BUILD_UNIT } from '../../src/world/life/furniture-room.js';

export const BUILD_REVIEW_FORMAT='tgg.coop-build-review.v1';
export const BUILD_REVIEW_SCENE='scene-family-home';
const MAX_ITEMS=16,MAX_VERSION=1000000,MAX_EVENTS=32;
const roles=new Set(['viewer','editor','none']);
const id=v=>typeof v==='string'&&/^[a-z0-9-]{1,40}$/.test(v);
const peerId=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
const integer=v=>Number.isSafeInteger(v)&&v>=0&&v<=MAX_VERSION;
const grid=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=32&&Number.isInteger(v*4);
const rotation=v=>[0,90,180,270].includes(v);
const plain=v=>v&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v));
const exact=(v,keys,optional=[])=>plain(v)&&keys.every(k=>Object.hasOwn(v,k))&&Object.keys(v).every(k=>keys.includes(k)||optional.includes(k))&&Object.getOwnPropertyNames(v).length===Object.keys(v).length&&Object.getOwnPropertySymbols(v).length===0&&Object.values(Object.getOwnPropertyDescriptors(v)).every(d=>Object.hasOwn(d,'value'));
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const copy=v=>JSON.parse(JSON.stringify(v));
const fail=(status,error)=>({status,body:{error}});
const ok=body=>({status:200,body});
const members=room=>[...room.members.values()];
const active=p=>p?.state?.scene===BUILD_REVIEW_SCENE&&p.state.onFoot===true;
const block=(a,b)=>a.block.has(b.id)||b.block.has(a.id);
const identity=['room','member','format'];
const boardKeys=[...identity,'reviewId'];
const mutationKeys=[...boardKeys,'baseVersion','sequence'];
function validEnvelope(body,keys,optional=[]){return exact(body,keys,optional)&&body.format===BUILD_REVIEW_FORMAT;}
function itemShape(item){
 return exact(item,['id','catalogId','x','z','rotation'],['swatch'])&&id(item.id)&&id(item.catalogId)&&grid(item.x)&&grid(item.z)&&rotation(item.rotation)&&(!Object.hasOwn(item,'swatch')||id(item.swatch));
}
function changeShape(change){
 if(!plain(change)||typeof change.kind!=='string')return false;
 if(change.kind==='add')return exact(change,['kind','item'])&&itemShape(change.item);
 if(change.kind==='move')return exact(change,['kind','id','x','z','rotation'],['swatch'])&&id(change.id)&&grid(change.x)&&grid(change.z)&&rotation(change.rotation)&&(!Object.hasOwn(change,'swatch')||id(change.swatch));
 if(change.kind==='remove')return exact(change,['kind','id'])&&id(change.id);
 return false;
}
function amended(layout,change){
 let items=layout.items;
 if(change.kind==='add'){
  if(items.length>=MAX_ITEMS||items.some(i=>i.id===change.item.id))return null;
  items=[...items,copy(change.item)];
 }else{
  if(!items.some(i=>i.id===change.id))return null;
  if(change.kind==='remove')items=items.filter(i=>i.id!==change.id);
  else items=items.map(i=>i.id===change.id?{...i,x:change.x,z:change.z,rotation:change.rotation,...(Object.hasOwn(change,'swatch')?{swatch:change.swatch}:{})}:i);
 }
 return {...layout,items};
}
function authorized(board,room,player){
 const owner=members(room).find(p=>p.id===board.owner);
 if(!owner||room.host!==board.owner||!active(owner)||!active(player)||block(player,owner))return null;
 if(player.id===board.owner)return 'owner';
 const role=board.grants.get(player.id);
 return role==='viewer'||role==='editor'?role:null;
}
function record(board,action,extra={}){
 const info={version:board.version,action,blueprintSha256:hash(board.layout),...extra};
 const receipt={...info,receiptSha256:hash(info)};
 board.events.push(receipt);if(board.events.length>MAX_EVENTS)board.events.shift();
 return receipt;
}
function view(board,room,player,role){
 const visitors=members(room).filter(p=>p.id!==player.id&&active(p)&&!block(p,player)&&authorized(board,room,p)).
   map(p=>({id:p.id,role:authorized(board,room,p),profile:copy(p.profile)}));
 return {format:BUILD_REVIEW_FORMAT,reviewId:board.id,scene:BUILD_REVIEW_SCENE,unit:FAMILY_BUILD_UNIT,
  status:'disposable-review-only',role,version:board.version,nextSequence:(board.sequences.get(player.id)||0)+1,
  blueprint:copy(board.layout),blueprintSha256:hash(board.layout),visitors,
  reviewOnly:true,careerWrite:false,networkRoute:false,collisionReview:'Canonical furnishing zones and draft objects only; final authored scene collision and player clearance are not certified.'};
}
export function createCoBuildReviewAuthority(){
 const states=new WeakMap();
 function slot(room){let s=states.get(room);if(!s){s={serial:0,board:null};states.set(room,s);}return s;}
 function onRemove(room,leaving){
  const s=states.get(room),b=s?.board;if(!b)return;
  if(b.owner===leaving){s.board=null;return;}
  b.sequences.delete(leaving);
  if(b.grants.delete(leaving)){if(b.version>=MAX_VERSION){s.board=null;return;}b.version++;record(b,'visitor-left');}
 }
 function onBlock(room,actor,peer){
  const s=states.get(room),b=s?.board;if(!b)return;
  const guest=actor===b.owner?peer:peer===b.owner?actor:null;
  if(guest&&b.grants.delete(guest)){if(b.version>=MAX_VERSION){s.board=null;return;}b.version++;record(b,'visitor-blocked');}
 }
 function dispatch(operation,body,{room,player}){
  if(room.kind!=='city')return fail(403,'Co-build review is only available in a private city room.');
  const s=slot(room);
  if(operation==='review-start'){
   if(!validEnvelope(body,[...identity,'unit'])||body.unit!==FAMILY_BUILD_UNIT)return fail(400,'Choose the supported Family House review unit.');
   if(room.host!==player.id||!active(player))return fail(403,'Only the live room host in the Family House may open a review.');
   if(s.board)return fail(409,'A co-build review already exists.');
   const checked=validateRoom(emptyRoom(FAMILY_BUILD_UNIT),{unit:FAMILY_BUILD_UNIT});
   if(!checked.ok)return fail(500,'The canonical empty review layout is unavailable.');
   const board={id:'review-'+(++s.serial),owner:player.id,layout:checked.room,version:0,grants:new Map(),sequences:new Map(),events:[]};
   s.board=board;record(board,'review-opened');return ok(view(board,room,player,'owner'));
  }
  const board=s.board;
  if(!board||body?.reviewId!==board.id)return fail(404,'Review not found or closed.');
  const role=authorized(board,room,player);
  if(!role)return fail(403,'A live same-scene owner approval is required.');
  if(operation==='review-view'){
   if(!validEnvelope(body,boardKeys))return fail(400,'Invalid review view request.');
   return ok(view(board,room,player,role));
  }
  if(operation==='review-export'){
   if(role!=='owner')return fail(403,'Only the review owner may export.');
   if(!validEnvelope(body,[...boardKeys,'baseVersion','approveReviewExport'])||body.approveReviewExport!==true||!integer(body.baseVersion))return fail(400,'Explicit approval of the current review version is required.');
   if(body.baseVersion!==board.version)return fail(409,'Review changed; fetch the current version first.');
   const data={...view(board,room,player,role),visitors:[],status:'owner-approved-review-package',eventWindow:{limit:MAX_EVENTS,firstVersion:board.events[0]?.version??0,lastVersion:board.version},events:copy(board.events),approval:'review export only; no apply or save'};
   return ok({...data,packageSha256:hash(data)});
  }
  const additional=operation==='review-grant'?['peer','role']:operation==='review-edit'?['change']:operation==='review-close'?[]:null;
  if(!additional)return fail(404,'Unknown review operation.');
  if(!validEnvelope(body,[...mutationKeys,...additional])||!integer(body.baseVersion)||!integer(body.sequence)||body.sequence===0)return fail(400,'Invalid command envelope.');
  if(operation==='review-edit'&&role!=='owner'&&role!=='editor')return fail(403,'This visit is view-only.');
  if(operation!=='review-edit'&&role!=='owner')return fail(403,'Only the review owner may grant or close.');
  if(body.baseVersion!==board.version)return fail(409,'Review changed; fetch the current version first.');
  if(body.sequence!==(board.sequences.get(player.id)||0)+1)return fail(409,'Command sequence is duplicate, skipped or reordered.');
  if(board.version>=MAX_VERSION&&operation!=='review-close')return fail(409,'Review version limit reached; close and start a new review.');
  if(operation==='review-grant'){
   if(!peerId(body.peer)||!roles.has(body.role)||body.peer===board.owner)return fail(400,'Choose a different live participant and a listed role.');
   const target=members(room).find(p=>p.id===body.peer);
   if(!target||(body.role!=='none'&&(!active(target)||block(target,player))))return fail(403,'Choose an available live Family House visitor.');
   if(body.role==='none')board.grants.delete(target.id);else board.grants.set(target.id,body.role);
  }else if(operation==='review-edit'){
   if(!changeShape(body.change))return fail(400,'Choose add, move or remove on the quarter-metre review grid.');
   const proposed=amended(board.layout,body.change);
   if(!proposed)return fail(409,'The item already exists, is absent, or the review is full.');
   const checked=validateRoom(proposed,{unit:FAMILY_BUILD_UNIT});
   if(!checked.ok)return fail(422,'Layout refused: '+checked.reason);
   board.layout=checked.room;
  }
  board.sequences.set(player.id,body.sequence);
  board.version=Math.min(MAX_VERSION,board.version+1);
  const receipt=record(board,operation,{actorRole:role,sequence:body.sequence,baseVersion:body.baseVersion,...(operation==='review-edit'?{change:body.change.kind}:operation==='review-grant'?{role:body.role}:{})});
  if(operation==='review-close'){s.board=null;return ok({format:BUILD_REVIEW_FORMAT,reviewId:board.id,status:'closed',receipt,careerWrite:false});}
  return ok({...view(board,room,player,role),receipt});
 }
 return Object.freeze({dispatch,onRemove,onBlock});
}
