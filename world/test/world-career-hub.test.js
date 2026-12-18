import assert from 'node:assert/strict';
import test from 'node:test';
import { createCareerSave, loadSave, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { careerHubView } from '../src/world/career-hub.js';
import { careerWork, applyCareerWork, readCareerBank, switchCareer } from '../src/world/careers.js';
import { applyCareerActivity } from '../src/world/career-loops.js';
import { renderCareerHub } from '../src/world/game/career-hub-panel.js';
import { installDom } from './fixtures/headless-dom.js';

const seven=['artist','producer','dj','actor','creator','entrepreneur','promoter'];
const fresh=()=>{
 const {profile}=createPlayerProfile({avatar:defaultAvatarConfig({name:'Career Hub QA'}),
   backgroundId:'graft',careerId:'artist',now:20});
 return createCareerSave({profile,now:21}).save;
};
const store=()=>{
 const data=new Map();
 return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
};

test('seven truthful career previews resolve to the 21 matching real venue activity rings',()=>{
 const save=fresh(),before=structuredClone(save);
 const view=careerHubView(save);
 assert.deepEqual(view.rows.map(item=>item.id),seven);
 assert.equal(view.primaryCareerId,'artist');
 for(const row of view.rows){
   assert.equal(row.availableGigs,3,row.id);
   assert.ok(row.nextGig.route?.startsWith('venue:'),row.id);
   assert.equal(row.gigs.filter(gig=>gig.route).length,1,'only the current step routes');
   assert.ok(row.gigs.every(gig=>gig.isPlayable&&gig.work));
 }
 assert.deepEqual(save,before,'opening the hub cannot switch tracks or advance a mission');
});

test('same-slot switches and on-disk Continue preserve two earned roles, opening, and lifetime progress',()=>{
 let save=fresh();
 const first=applyCareerActivity(save,{venueId:'neon-room',action:'set',day:1});
 assert.ok(first?.ok);
 save=first.save;
 save.world.career.futureArchitecture={workspace:'keeper'};
 const flags=save.world.story;
 const started=save.world.entry;
 const actor=switchCareer(save,'actor').save;
 const second=applyCareerActivity(actor,{venueId:'vega-casting',action:'audition',day:2});
 assert.ok(second?.ok);
 save=second.save;
 assert.equal(careerHubView(save).rows[0].completedGigs,1,'banked Artist A record remains visible to Actor');
 assert.equal(careerHubView(save).rows[0].nextGig.route,'venue:the-current');
 for(const id of seven.filter(id=>!['actor','artist'].includes(id))) {
   const sw=switchCareer(save,id);
   assert.equal(sw.ok,true,id);
   save=sw.save;
 }
 const local=store();
 assert.equal(writeSave(save,local).ok,true);
 const continued=loadSave(save.slot,local).save;
 assert.equal(continued.slot,save.slot);
 assert.equal(continued.profile.careerId,'promoter');
 assert.equal(readCareerBank(continued).artist.xp,first.careerXp);
 assert.equal(readCareerBank(continued).actor.xp,second.careerXp);
 assert.deepEqual(readCareerBank(continued).artist.futureArchitecture,{workspace:'keeper'});
 assert.deepEqual(continued.world.story,flags);
 assert.deepEqual(continued.world.entry,started);
 assert.equal(continued.profile.cash,save.profile.cash);
 assert.equal(continued.profile.reputation,save.profile.reputation);
 assert.deepEqual(continued.progress,save.progress);
 assert.equal(switchCareer(continued,'artist').save.world.career.completedGigs['artist-neon-set'].day,1);
});

test('active missions block switching and shared daily work does not stamp a fictitious shift on the next career',()=>{
 const save=fresh();
 assert.match(careerHubView(save,{missionActive:true}).switchReason,/finish the active mission/i);
 assert.equal(switchCareer(save,'dj',{missionActive:true}).ok,false);
 assert.equal(switchCareer(save,'dj',{venueActivity:true}).ok,false);
 const oneOff=applyCareerActivity(save,{day:3,venueId:'neon-room',action:'set'}).save;
 const result=applyCareerWork(oneOff,{day:4,hour:23,venueId:'neon-room'});
 assert.ok(result?.save);
 assert.deepEqual(result.save.world.career.completedGigs,oneOff.world.career.completedGigs);
 assert.deepEqual(result.save.world.career.milestones,oneOff.world.career.milestones);
 const changed=switchCareer(result.save,'dj').save;
 assert.equal(changed.world.career.lastWorkDay,null);
 assert.equal(careerWork(changed,{day:4,hour:23}).workedToday,true);
 assert.equal(careerWork(changed,{day:5,hour:23}).workedToday,false);
 assert.equal(readCareerBank(changed).artist.lastWorkDay,4);
});

test('rendered phone panel dispatches an exact primary choice and ordinary map pin, never a fabricated completion',()=>{
 const d=installDom();
 try{
   const changes=[],routes=[];
   const root=renderCareerHub({hub:careerHubView(fresh()),act:(...args)=>changes.push(args),nav:route=>routes.push(route)});
   assert.equal(root.querySelectorAll('summary').length,7);
   const buttons=root.querySelectorAll('button');
   buttons.find(x=>x.textContent.includes('Set Music Producer')).click();
   buttons.find(x=>x.textContent==='Route to Vega Casting').click();
   assert.deepEqual(changes,[['switchCareer',{careerId:'producer'}]]);
   assert.deepEqual(routes,['venue:vega-casting']);
   const locked=renderCareerHub({hub:careerHubView(fresh(),{missionActive:true}),act:()=>{},nav:()=>{}});
   assert.ok(locked.querySelectorAll('button').every(x=>x.disabled),'all switch and route actions remain gated while busy');
 }finally{d.restore();}
});
