import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyCareerRewards, readCareerBank, switchCareer } from '../src/world/careers.js';
import { applyCareerActivity, careerLoop } from '../src/world/career-loops.js';
import { skipMovingDay } from '../src/world/entry.js';
import { acceptOpportunity, settleOpportunityAfterVenueWork } from '../src/world/opportunities.js';
import { addRelease, createCareerSave, loadSave, writeSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { isVenueOpen, readVenueState, venueById, venueSceneId } from '../src/world/venues.js';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';

const roles = ['artist','producer','dj','actor','creator','entrepreneur','promoter'];
const expectedChoices = { 'vega-casting':'flat', 'the-current':'honest', 'the-vault':'door' };
const nextTurn = () => new Promise(resolve => setImmediate(resolve));

test('seven first gigs actually run through venue doors, activity rings and settlement on one switchable save', { timeout:60000 }, async () => {
  const dom=installDom();
  const profile=createPlayerProfile({avatar:defaultAvatarConfig({name:'Career Routes QA'}),
    backgroundId:'graft',careerId:'artist',now:10}).profile;
  let save=skipMovingDay(createCareerSave({profile,now:20}).save,21).save;
  const originalEntry=structuredClone(save.world.entry);
  const originalStory=structuredClone(save.world.story);
  const slot=save.slot;
  const records=new Map();
  const memory={getItem:key=>records.get(key)??null,setItem:(key,value)=>records.set(key,value)};
  const store=next=>{
    const result=writeSave(next,memory);
    assert.ok(result.ok,result.message);
    save=result.save;
    return save;
  };
  store(save);
  const answers=[],events=[],switches=[],releases=[];
  let session;
  const harness=createHeadlessSession({dom,save,answers,callbacks:{
    onDebugSave: store,
    onPhone(action,payload){
      if(action==='switchCareer'){
        const result=switchCareer(save,payload.careerId,session.careerSwitchContext());
        assert.ok(result.ok,result.reason);
        switches.push(payload.careerId);
        return store(result.save);
      }
      if(action==='acceptOpportunity'){
        const result=acceptOpportunity(save,payload);
        if(result.ok)return store(result.save);
      }
      return save;
    },
    onVenue({venueId,state,cash=0,reputation=0,xp=0}){
      return store(applyCareerRewards({...save,world:{...save.world,venues:{...save.world.venues,[venueId]:state}}},
        {cash,reputation,xp}));
    },
    onCareerActivity(event){
      const primary=save.profile.careerId;
      const result=applyCareerActivity(save,event);
      assert.ok(result?.ok,`${primary}/${event.venueId}/${event.action} produced no career settlement`);
      assert.equal(result.success,true);
      events.push({primary,venue:event.venueId,action:event.action,day:event.day,gig:result.gig.id});
      return {...result,save:store(result.save)};
    },
    onOpportunityWork(input){
      const result=settleOpportunityAfterVenueWork(save,input);
      if(result?.save)return {...result,save:store(result.save)};
      return result;
    },
    onRelease(payload){
      assert.equal(payload.approved,true);
      assert.equal(payload.reviewed,true,'use the real Play to the room button first');
      releases.push(payload.title);
      store(addRelease(save,payload).save);
    },
  }});
  ({session}=harness);
  const {prompts,dialogues,container}=harness;
  const tick=()=>session.debugTick(1/60);
  const interact=()=>{session.tapInteract();tick();};
  const stage=(x,z,heading=Math.PI)=>{session.debugTeleport(x,z,heading);tick();};
  const findButton=(name)=>container.querySelectorAll('button').find(button=>button.textContent===name);
  try{
    session.start('free-roam');
    session.skipCinematic();
    tick();
    for(const [index,role] of roles.entries()){
      if(role!==save.profile.careerId)session.phoneAction('switchCareer',{careerId:role});
      assert.equal(save.profile.careerId,role);
      const gig=careerLoop(role).activities[0], venue=venueById(gig.venueId), day=index+2;
      const hour=venue.schedule.open+.5;
      session.debugSetDay(day);
      session.debugSetHour(hour);
      assert.ok(isVenueOpen(venue,hour));
      assert.equal(session.sceneName,'district');

      // A fixture stages the exterior approach and then the interior ring.
      // Neither step completes dialogue or directly dispatches an activity.
      for(const [dx,dz] of [[0,2.8],[2.8,0],[-2.8,0],[0,-2.8],[0,0]]){
        stage(venue.entrance.x+dx,venue.entrance.z+dz);
        if(prompts.at(-1)?.includes(venue.name)&&/Press E to (enter|take the)/i.test(prompts.at(-1)))break;
      }
      assert.ok(prompts.at(-1)?.includes(venue.name)&&/Press E to (enter|take the)/i.test(prompts.at(-1)),
        `${role} had no ordinary road-side venue entrance prompt: ${prompts.at(-1)}`);
      interact();
      assert.equal(session.debugState.sceneId,venueSceneId(venue.id));

      const count=events.length, dialogueCount=dialogues.length;
      const before=readVenueState(save,venue.id);
      stage(venue.activity.x,venue.activity.z);
      assert.match(prompts.at(-1),new RegExp(venue.activity.prompt,'i'),`${role} real work ring prompt`);
      if(expectedChoices[venue.id])answers.push(expectedChoices[venue.id]);
      interact();
      if(venue.id==='neon-room'){
        const review=findButton('Play to the room'), close=findButton('Close the set');
        assert.ok(review&&close,`${role} has a live sequencer instead of a payout shortcut`);
        review.click();
        assert.match(container.querySelector('.w-seq-verdict').textContent,/Nia listens/);
        close.click();
      }else{
        await nextTurn();
        assert.equal(dialogues.length,dialogueCount+1);
        assert.ok(dialogues.at(-1).branch.options.find(option=>option.id===expectedChoices[venue.id]),
          `${role} chose a real authored answer`);
      }
      assert.equal(events.length,count+1,`${role} real ring emitted exactly one career callback`);
      assert.deepEqual(events.at(-1),{primary:role,venue:venue.id,action:gig.action,day,gig:gig.id});
      const after=readVenueState(save,venue.id);
      assert.equal(after.lastActivityDay,day);
      assert.equal(save.world.career.completedGigs[gig.id].day,day);
      assert.ok(save.world.career.xp>0);
      assert.equal(after.lastOutcome.action,gig.action);
      assert.notEqual(after.lastActivityDay,before.lastActivityDay);
      tick();
      interact();
      await nextTurn();
      assert.equal(events.length,count+1,`${role} cannot bank the same ring again that day`);
      stage(venue.exit.x,venue.exit.z-.62,0);
      assert.match(prompts.at(-1),/leave|exit/i,`${role} can use the ordinary exit`);
      interact();
      assert.equal(session.sceneName,'district',JSON.stringify(session.debugPose()));
    }
    assert.deepEqual(switches,roles.slice(1));
    assert.equal(releases.length,2,'Artist and Promoter closed separate real Neon Room sets');
    const restored=loadSave(slot,memory).save;
    assert.equal(restored.slot,slot);
    assert.equal(restored.profile.careerId,'promoter');
    assert.deepEqual(restored.world.entry,originalEntry);
    assert.deepEqual(restored.world.story,originalStory);
    assert.ok(restored.world.career.completedGigs['promoter-neon-night']);
    const bank=readCareerBank(restored);
    for(const {primary,gig,day} of events.slice(0,-1)){
      assert.equal(bank[primary].completedGigs[gig].day,day,`${primary} carries its own earned receipt through Continue`);
    }
    console.log(JSON.stringify({scope:'headless real World session; staged position & time; HUD answers and renderer stubbed',
      slot, completed:events, sameSlotContinue:true, productionSaveTouched:false}));
  }finally{session.destroy();dom.restore();}
});
