import test from 'node:test';import assert from 'node:assert/strict';
import {GAME_PHASES,GAME_DEPARTMENTS,RELEASE_GATES,PRODUCTION_SCALES,calculateBudgetAllocation,createRisk,createTask,createConcept,createLevelBlueprint,buildConceptPrompt,buildLevelPrompt,validateProject,summarizeGameProduction,createInitialState,validateState} from '../src/domain.js';
test('game lifecycle covers concept through live operations with explicit deliverables',()=>{assert.equal(GAME_PHASES.length,8);assert.equal(GAME_PHASES[0].id,'vision');assert.equal(GAME_PHASES.at(-1).id,'liveops');assert.ok(GAME_PHASES.every(p=>p.deliverables.length>=4))});
test('game department map covers the complete multidisciplinary studio',()=>{assert.equal(GAME_DEPARTMENTS.length,24);assert.ok(GAME_DEPARTMENTS.every(d=>d.roles.length>=5));assert.ok(GAME_DEPARTMENTS.some(d=>d.roles.includes('Line Producer')));for(const name of ['Game design & systems','Level & mission design','Animation & motion capture','Gameplay engineering','QA & compatibility','Legal, rights & compliance','Marketing, community & publishing'])assert.ok(GAME_DEPARTMENTS.some(d=>d.name===name))});
test('scale profiles are planning baselines and include contingency/post-launch reserves',()=>{assert.equal(PRODUCTION_SCALES.aaa.reserve,10);assert.equal(PRODUCTION_SCALES.indie.postLaunch,10);assert.ok(PRODUCTION_SCALES.aaa.team.includes('Large'))});
test('task creation validates title and normalizes phase, status and priority',()=>{assert.throws(()=>createTask({}),/required/);const t=createTask({title:'Build Midtown streaming','department':'dept-16',phase:'production',priority:'Critical',status:'Blocked'},()=> 'task-test');assert.equal(t.id,'task-test');assert.equal(t.phase,'production');assert.equal(t.priority,'Critical');assert.equal(t.status,'Blocked')});
test('concept brief requires purpose and description and generates original design prompt',()=>{assert.throws(()=>createConcept({title:'Only title'}),/required/);const c=createConcept({title:'Harborline freight terminal',category:'World / district',purpose:'A living industrial district with believable cargo work',description:'Rail yards, cranes, docks and service roads.',interaction:'Freight missions and pedestrian shortcuts'},()=> 'concept-test');const p=buildConceptPrompt(c);assert.equal(p.conceptId,'concept-test');assert.match(p.prompt,/believable cargo work/);assert.match(p.prompt,/Do not imitate a named living artist/);assert.match(p.prompt,/gameplay function/)});
test('level blueprint turns beat lines into ordered playable beats',()=>{assert.throws(()=>createLevelBlueprint({title:'Missing data'}),/required/);const l=createLevelBlueprint({title:'Keys to the Coupe',goal:'Deliver the cargo van',location:'Salt Flats airport',beats:'Establish cargo pickup\nDrive to the city\nDeliver to Studio 808'},()=> 'level-test');assert.deepEqual(l.beats,['Establish cargo pickup','Drive to the city','Deliver to Studio 808'])});
test('project validation requires title, engine and platforms',()=>{assert.equal(validateProject({title:'TGG',engine:'Unreal',platforms:'PC'}).ok,true);assert.equal(validateProject({}).ok,false)});
test('release readiness is based on required gates rather than task count',()=>{const s=createInitialState();assert.equal(summarizeGameProduction(s).releaseReadiness,0);for(const g of RELEASE_GATES.slice(0,6))s.releaseGates[g.id]=true;assert.equal(summarizeGameProduction(s).releaseReadiness,50);assert.equal(summarizeGameProduction(s).totalTasks,0)});
test('state validation rejects malformed records and preserves versioned state',()=>{const s=createInitialState();assert.equal(validateState(s).ok,true);s.tasks=[{id:'bad',title:'Bad',phase:'unknown'}];assert.equal(validateState(s).ok,false)});

test('budget allocation baselines total exactly 100 percent and reconcile rounding',()=>{for(const scale of ['indie','aa','aaa']){const rows=calculateBudgetAllocation(1234567,scale);assert.equal(rows.reduce((sum,r)=>sum+r.percent,0),100);assert.equal(rows.reduce((sum,r)=>sum+r.amountUsd,0),1234567)}assert.throws(()=>calculateBudgetAllocation(-1),/non-negative/)});
test('risk register requires a mitigation plan and computes bounded score',()=>{assert.throws(()=>createRisk({title:'Risk only'}),/mitigation/);const r=createRisk({title:'Mobile GPU over budget',category:'Performance',probability:5,impact:4,mitigation:'Profile on target Android devices and reduce draw calls.'},()=> 'risk-test');assert.equal(r.id,'risk-test');assert.equal(r.score,20);assert.equal(r.status,'Open')});
test('initial production state includes versioned risk and budget-compatible project data',()=>{const s=createInitialState();assert.deepEqual(s.risks,[]);assert.equal(s.project.budgetUsd,0);assert.equal(validateState(s).ok,true)});

test('level prompt package carries ordered gameplay beats and TGG platform constraints',()=>{
 const level=createLevelBlueprint({title:'Airport cargo run',goal:'Return the van to the terminal',location:'Salt Flats airport',beats:'Collect the cargo\\nNavigate the service road\\nDeliver to the terminal',validation:'Pass if cargo arrives; fail if timer expires'},()=> 'level-prompt');
 const prompt=buildLevelPrompt(level,{title:'TGG World',genre:'Open-world career simulator'});
 assert.equal(prompt.levelId,'level-prompt');
 assert.match(prompt.prompt,/Collect the cargo/);
 assert.match(prompt.prompt,/Salt Flats airport/);
 assert.match(prompt.prompt,/platform performance budgets/);
});


import {buildGameFlowImportPlan} from '../src/domain.js';
test('game production exports a safe TGG FLOW import plan without completing work',()=>{
 const state=createInitialState();
 state.project.title='TGG World';
 state.tasks=[
  createTask({title:'Build Midtown mission',phase:'production',department:'dept-4',owner:'Level Design',priority:'High',status:'Ready'},()=> 'mission-task'),
  createTask({title:'Already reviewed',phase:'preproduction',status:'Done'},()=> 'done-task')
 ];
 state.concepts=[createConcept({title:'Airport cargo terminal',purpose:'Mission environment',description:'A cargo terminal concept'},()=> 'concept-1')];
 state.levels=[createLevelBlueprint({title:'Salt Flats return',goal:'Deliver cargo',location:'Airport',beats:'Load\\nDrive\\nDeliver'},()=> 'level-1')];
 const plan=buildGameFlowImportPlan(state,'2026-12-05T12:00:00.000Z');
 assert.equal(plan.schema,'tgg.flow-import-plan.v1');
 assert.equal(plan.definition.id,'tgg-game-tgg-world-production-v1');
 assert.equal(plan.execution.id,'tgg-game-tgg-world-run-20261205120000');
 assert.equal(plan.tasks.length,3);
 assert.ok(plan.tasks.every(task=>task.task_type==='human'&&task.project_id===null&&task.max_attempts===1));
 assert.equal(plan.completedSourceTasks.length,1);
 assert.ok(plan.safeguards.some(item=>item.includes('never marks work complete')));
});

test('production pack restores editable records and allowlisted review gates', async () => {
  const { createInitialState, readGameProductionPack, createTask, GAME_PHASES } = await import('../src/domain.js');
  const initial = createInitialState();
  const task = createTask({ title: 'Test the playable chapter' });
  const pack = {
    ...initial,
    schema: 'tgg.game-production-pack.v1',
    tasks: [task],
    phaseGates: { [GAME_PHASES[0].id]: true, unknown: true },
    flowImportPlan: { instructions: 'Imported only as studio data' },
  };
  const restored = readGameProductionPack(pack);
  assert.equal(restored.tasks[0].title, task.title);
  assert.deepEqual(restored.phaseGates, { [GAME_PHASES[0].id]: true });
  assert.equal(Object.hasOwn(restored, 'flowImportPlan'), false);
  assert.throws(() => readGameProductionPack({ ...pack, tasks: [null] }), /malformed tasks/);
  assert.throws(() => readGameProductionPack({ ...pack, schema: 'other' }), /production pack/);
});
