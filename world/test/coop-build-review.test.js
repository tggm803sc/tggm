import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {COOP_ROUTE,createCoopRooms} from '../server/lib/coop-rooms.mjs';
import {BUILD_REVIEW_FORMAT,BUILD_REVIEW_SCENE,createCoBuildReviewAuthority} from '../server/lib/coop-build-review.mjs';
import {FAMILY_BUILD_UNIT,validateRoom} from '../src/world/life/furniture-room.js';

const base=credential=>({room:credential.room,member:credential.member,format:BUILD_REVIEW_FORMAT});
const pose=(scene=BUILD_REVIEW_SCENE)=>({scene,x:-4.58,y:0,z:6.1,speed:0,heading:0,onFoot:true});
const lamp=(id='lamp-a',x=-2.25,z=6.25)=>({id,catalogId:'warm-floor-lamp',x,z,rotation:180,swatch:'amber-oak'});
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
function kit({optIn=true,kind='city'}={}){
 let t=1000;
 const use=createCoopRooms({now:()=>t,...(optIn?{reviewAuthority:createCoBuildReviewAuthority()}: {})});
 const host=use('create',{kind,capacity:4,profile:{alias:'Host'}}).body;
 const guest=use('join',{room:host.room,profile:{alias:'Guest'}}).body;
 const stranger=use('create',{profile:{alias:'Other room'}}).body;
 const pulse=(credential,scene=BUILD_REVIEW_SCENE)=>{t+=120;return use('pulse',{room:credential.room,member:credential.member,pose:pose(scene)});};
 const hp=pulse(host),gp=pulse(guest),roster=pulse(host);
 assert.equal(hp.status,200);assert.equal(gp.status,200);assert.equal(roster.status,200);
 const guestId=roster.body.roster.find(p=>p.profile.alias==='Guest').id,hostId=gp.body.roster.find(p=>p.profile.alias==='Host').id;
 const start=()=>use('review-start',{...base(host),unit:FAMILY_BUILD_UNIT});
 const req=(op,credential,board,extra={})=>use('review-'+op,{...base(credential),reviewId:board.reviewId,...extra});
 const view=(credential,board)=>req('view',credential,board);
 const grant=(credential,board,peer,role,sequence=board.nextSequence)=>req('grant',credential,board,{baseVersion:board.version,sequence,peer,role});
 const edit=(credential,board,change,sequence=board.nextSequence)=>req('edit',credential,board,{baseVersion:board.version,sequence,change});
 return {use,host,guest,stranger,guestId,hostId,pulse,start,req,view,grant,edit,advance(ms){t+=ms;},at(time){t=time;},now:()=>t};
}
function approved(k){const board=k.start().body;const ok=k.grant(k.host,board,k.guestId,'editor');assert.equal(ok.status,200);return ok.body;}
test('co-build not mounted in existing HTTP route or default rooms; only host can opt in',()=>{
 const k=kit({optIn:false});
 for(const op of ['start','view','grant','edit','export','close'])assert.equal(COOP_ROUTE.test('/__tgg/coop/review-'+op),false);
 assert.equal(COOP_ROUTE.test('/__tgg/coop/pulse'),true);
 assert.equal(k.start().status,404);
 const enabled=kit();assert.equal(enabled.use('review-start',{...base(enabled.guest),unit:FAMILY_BUILD_UNIT}).status,403);
 assert.equal(enabled.use('review-start',{...base(enabled.host),unit:'2b'}).status,400);
 const jam=kit({kind:'jam'});assert.equal(jam.start().status,403);
});
test('live visitor starts unauthorized, explicit owner grant enables view only, editor role enables valid canonical change',()=>{
 const k=kit(),s=k.start();assert.equal(s.status,200);const b=s.body;
 assert.equal(b.status,'disposable-review-only');assert.equal(b.blueprint.items.length,0);assert.equal(b.version,0);
 assert.equal(k.view(k.guest,b).status,403);assert.equal(k.view(k.stranger,b).status,404);
 const granted=k.grant(k.host,b,k.guestId,'viewer');assert.equal(granted.status,200);
 const viewer=k.view(k.guest,b).body;assert.equal(viewer.role,'viewer');assert.equal(viewer.visitors[0].id,k.hostId);
 assert.equal(k.edit(k.guest,viewer,{kind:'add',item:lamp()}).status,403);
 assert.equal(k.grant(k.guest,viewer,k.hostId,'editor').status,403);
 const editor=k.grant(k.host,granted.body,k.guestId,'editor');assert.equal(editor.status,200);
 const draft=k.view(k.guest,b).body;assert.equal(draft.role,'editor');
 const placed=k.edit(k.guest,draft,{kind:'add',item:lamp()});assert.equal(placed.status,200);assert.equal(placed.body.blueprint.items.length,1);
 assert.equal(validateRoom(placed.body.blueprint,{unit:FAMILY_BUILD_UNIT}).ok,true);
 const seen=k.view(k.host,b).body;assert.deepEqual(seen.blueprint,placed.body.blueprint);assert.equal(seen.version,placed.body.version);
 assert.equal(seen.blueprintSha256,digest(seen.blueprint));assert.equal(seen.careerWrite,false);assert.equal(seen.networkRoute,false);
 assert.ok(!JSON.stringify(seen).includes(k.host.member)&&!JSON.stringify(seen).includes(k.guest.member)&&!JSON.stringify(seen).includes(k.guest.resume));
});
test('concurrent writers: one wins, stale version and replay/skip denied, rejected commands consume no sequence',()=>{
 const k=kit(),b=approved(k),peer=k.view(k.guest,b).body;
 const a=k.edit(k.host,b,{kind:'add',item:lamp()});assert.equal(a.status,200);
 assert.equal(k.edit(k.guest,peer,{kind:'add',item:lamp('lamp-b',-6,5)}).status,409);
 const next=k.view(k.guest,b).body;assert.equal(next.nextSequence,peer.nextSequence);
 assert.equal(k.edit(k.guest,next,{kind:'add',item:lamp('lamp-b',-6,5)},next.nextSequence+1).status,409);
 const second=k.edit(k.guest,next,{kind:'add',item:lamp('lamp-b',-6,5)});assert.equal(second.status,200);
 assert.equal(k.edit(k.guest,k.view(k.guest,b).body,{kind:'remove',id:'lamp-b'},next.nextSequence).status,409);
 const final=k.view(k.host,b).body;assert.equal(final.blueprint.items.length,2);assert.equal(final.version,a.body.version+1);
});
test('canonical furnishing validation refuses duplicate IDs, overlap, unknown catalog, invalid room/coordinates and arbitrary payload',()=>{
 const k=kit(),b=approved(k),first=k.edit(k.host,b,{kind:'add',item:lamp()});assert.equal(first.status,200);
 const d=first.body;
 const malformed=[
 {kind:'execute',command:'system'}, {kind:'add',item:{...lamp('new'),catalogId:'../../asset'}}, {kind:'add',item:{...lamp('new'),x:NaN}},
 {kind:'add',item:{...lamp('new'),x:-2.21}}, {kind:'move',id:'lamp-a',x:-2,z:6,rotation:45}, {kind:'remove',id:'lamp-a',cash:1000},
 {kind:'add',item:{...lamp('new'),save:{cash:1}}}, {kind:'add',item:{...lamp('new'),id:'../../path'}},
 ];
 for(const change of malformed)assert.equal(k.edit(k.host,d,change).status,400);
 assert.equal(k.req('edit',k.host,d,{baseVersion:d.version,sequence:d.nextSequence,change:{kind:'remove',id:'lamp-a'},save:{cash:999}}).status,400);
 assert.equal(k.edit(k.host,d,{kind:'add',item:lamp()}).status,409);
 assert.equal(k.edit(k.host,d,{kind:'add',item:lamp('new')}).status,422);
 assert.equal(k.edit(k.host,d,{kind:'add',item:{...lamp('new'),catalogId:'unknown-no-asset'}}).status,422);
 assert.equal(k.edit(k.host,d,{kind:'move',id:'lamp-a',x:0,z:5.75,rotation:0}).status,422);
 const same=k.view(k.host,b).body;assert.equal(same.version,d.version);assert.equal(same.nextSequence,d.nextSequence);assert.deepEqual(same.blueprint,d.blueprint);
 const moved=k.edit(k.host,same,{kind:'move',id:'lamp-a',x:-6,z:5,rotation:90});assert.equal(moved.status,200);
 assert.equal(moved.body.blueprint.items[0].x,-6);
 const removed=k.edit(k.host,moved.body,{kind:'remove',id:'lamp-a'});assert.equal(removed.status,200);assert.equal(removed.body.blueprint.items.length,0);
});
test('only owner may export explicitly approved exact version, packet and future view unaffected by consumer mutations',()=>{
 const k=kit(),b=approved(k),placed=k.edit(k.host,b,{kind:'add',item:lamp()}).body;
 assert.equal(k.req('export',k.guest,b,{baseVersion:placed.version,approveReviewExport:true}).status,403);
 assert.equal(k.req('export',k.host,b,{baseVersion:placed.version,approveReviewExport:false}).status,400);
 assert.equal(k.req('export',k.host,b,{baseVersion:b.version,approveReviewExport:true}).status,409);
 const reply=k.req('export',k.host,b,{baseVersion:placed.version,approveReviewExport:true});assert.equal(reply.status,200);
 const p=reply.body,{packageSha256,...body}=p;assert.equal(packageSha256,digest(body));
 assert.equal(p.blueprintSha256,digest(p.blueprint));assert.equal(p.status,'owner-approved-review-package');assert.equal(p.careerWrite,false);assert.deepEqual(p.visitors,[]);
 for(const e of p.events){const {receiptSha256,...info}=e;assert.equal(receiptSha256,digest(info));}
 p.blueprint.items[0].x=999;assert.equal(k.view(k.host,b).body.blueprint.items[0].x,-2.25);
});
test('presence changes remove live visit capability; owner can revoke while visitor is away',()=>{
 const k=kit(),b=approved(k);assert.equal(k.view(k.host,b).body.visitors.length,1);
 assert.equal(k.pulse(k.guest,'scene-neighborhood').status,200);
 assert.equal(k.view(k.guest,b).status,403);assert.equal(k.view(k.host,b).body.visitors.length,0);
 const revoked=k.grant(k.host,k.view(k.host,b).body,k.guestId,'none');assert.equal(revoked.status,200);
 assert.equal(k.pulse(k.guest).status,200);assert.equal(k.view(k.guest,b).status,403);
});
test('block revokes existing access, unblock cannot silently restore, owner departure and host migration close review',()=>{
 const k=kit(),b=approved(k);
 assert.equal(k.use('moderate',{room:k.host.room,member:k.host.member,peer:k.guestId,mode:'block',enabled:true}).status,200);
 assert.equal(k.view(k.guest,b).status,403);assert.equal(k.view(k.host,b).body.visitors.length,0);
 assert.equal(k.use('moderate',{room:k.host.room,member:k.host.member,peer:k.guestId,mode:'block',enabled:false}).status,200);
 assert.equal(k.view(k.guest,b).status,403);
 assert.equal(k.grant(k.host,k.view(k.host,b).body,k.guestId,'editor').status,200);
 assert.equal(k.use('leave',{room:k.host.room,member:k.host.member}).status,200);
 assert.equal(k.view(k.guest,b).status,404);
 const fresh=k.use('review-start',{...base(k.guest),unit:FAMILY_BUILD_UNIT});assert.equal(fresh.status,200);
 assert.notEqual(fresh.body.reviewId,b.reviewId);assert.equal(fresh.body.blueprint.items.length,0);
});
test('resume rotates real credentials, requires fresh same-scene pulse, retains actor sequence; expiry cannot inherit review',()=>{
 const k=kit(),b=approved(k);const peer=k.view(k.guest,b).body;
 const placed=k.edit(k.guest,peer,{kind:'add',item:lamp()});assert.equal(placed.status,200);
 const resume=k.use('resume',{room:k.guest.room,resume:k.guest.resume});assert.equal(resume.status,200);
 const next=resume.body;assert.notEqual(next.member,k.guest.member);
 assert.equal(k.view(k.guest,b).status,404);assert.equal(k.view(next,b).status,403);
 assert.equal(k.pulse(next).status,200);assert.equal(k.view(next,b).body.nextSequence,placed.body.nextSequence);
 // Preserve guest, expire owner, and prove current host cannot inherit owner review.
 k.advance(14000);assert.equal(k.pulse(next).status,200);
 k.advance(1500);assert.equal(k.pulse(next).status,200);assert.equal(k.view(next,b).status,404);
 assert.equal(k.use('review-start',{...base(next),unit:FAMILY_BUILD_UNIT}).status,200);
});
test('close with latest owner sequence destroys review; stale old ID cannot address new board',()=>{
 const k=kit(),b=approved(k);
 assert.equal(k.req('close',k.guest,b,{baseVersion:b.version,sequence:1}).status,403);
 const closed=k.req('close',k.host,b,{baseVersion:b.version,sequence:b.nextSequence});assert.equal(closed.status,200);
 assert.equal(closed.body.status,'closed');assert.equal(k.view(k.host,b).status,404);
 const fresh=k.start();assert.equal(fresh.status,200);assert.notEqual(fresh.body.reviewId,b.reviewId);assert.equal(fresh.body.version,0);
 assert.equal(k.edit(k.host,b,{kind:'add',item:lamp()}).status,404);
});
