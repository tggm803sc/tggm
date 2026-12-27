import assert from 'node:assert/strict';
import test from 'node:test';
import {createMissionRun,dispatchMissionEvent} from '../src/world/mission-state.js';
import {applyDecision} from '../src/world/day4-missions.js';
const id='m5-02-night-market';
for(const [choice,cash,rep,xp] of [['market-independent',600,8,120],['market-sponsored',2200,-8,90],['market-city-backed',300,14,140]])test('Night Market requires '+choice+' before closure and pays its choice once',()=>{
 let run=createMissionRun({missionId:id}).run;
 assert.equal(dispatchMissionEvent(run,{type:'choose',choiceId:choice}).ok,false);
 run=dispatchMissionEvent(run,{type:'enter-vehicle'}).run;
 assert.equal(dispatchMissionEvent(run,{type:'arrive-pickup'}).ok,false);
 assert.equal(dispatchMissionEvent(run,{type:'choose',choiceId:'invalid'}).ok,false);
 run=dispatchMissionEvent(run,{type:'choose',choiceId:choice}).run;
 run=dispatchMissionEvent(run,{type:'arrive-pickup'}).run;
 assert.equal(dispatchMissionEvent(run,{type:'choose',choiceId:choice}).ok,false);
 const result=dispatchMissionEvent(run,{type:'route-complete'});assert.equal(result.complete,true);assert.equal(result.rewards.cash,600);
 const start={profile:{cash:1000,reputation:20,xp:100},progress:{missionsCompleted:[]},world:{story:{flags:{},decisions:{}}}};
 const first=applyDecision(start,id,choice);assert.equal(first.profile.cash,1000+cash);assert.equal(first.profile.reputation,20+rep);assert.equal(first.profile.xp,100+xp);
 const replay=applyDecision(first,id,choice);assert.deepEqual(replay.profile,first.profile);
});
