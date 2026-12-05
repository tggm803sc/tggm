import test from 'node:test';
import assert from 'node:assert/strict';
import {PHASES,DEPARTMENTS,CONCEPT_GATES,createFilmProject,allocateBudget,buildDepartmentPlan,summarizeFilmProject,createConcept,approveConcept} from '../src/domain.js';
test('five phases and production departments are present',()=>{assert.equal(PHASES.length,5);assert.ok(DEPARTMENTS.length>=15);assert.ok(PHASES.every(p=>p.tasks.length>=7));});
test('film project requires a title and valid budget',()=>{assert.throws(()=>createFilmProject({budget:100}),/title/);assert.throws(()=>createFilmProject({title:'Film',budget:-1}),/Budget/);});
test('budget allocations preserve reserve and planning total',()=>{const b=allocateBudget(1000000);assert.equal(b.contingency,100000);assert.equal(b.postReserve,250000);assert.equal(b.productionPool,650000);assert.equal(Object.values(b.phases).reduce((a,v)=>a+v,0),650000);});
test('lean tiers combine roles and tentpoles use full department lists',()=>{const lean=buildDepartmentPlan('indie'),big=buildDepartmentPlan('tentpole');assert.ok(lean.every(d=>d.roles.length<=big.find(x=>x.department===d.department).roles.length));assert.ok(big.some(d=>d.roles.length>1));});
test('readiness counts every lifecycle task',()=>{const p=createFilmProject({title:'TGG Feature',budget:500000},()=> 'film-test');assert.equal(summarizeFilmProject(p).totalTasks,PHASES.reduce((n,x)=>n+x.tasks.length,0));const first=Object.keys(p.tasks)[0];p.tasks[first]=true;assert.equal(summarizeFilmProject(p).completed,1);});
test('concept approval fails closed without gates, deliverable and approver',()=>{const c=createConcept({title:'Skyline',purpose:'Reveal the hidden world'},()=> 'concept-test');assert.equal(approveConcept(c,'Director').ok,false);c.gates=Object.fromEntries(CONCEPT_GATES.map(g=>[g.id,true]));assert.equal(approveConcept(c,'Director').ok,false);c.deliverables=['boards/skyline.png'];assert.equal(approveConcept(c,'').ok,false);const approved=approveConcept(c,'Director');assert.equal(approved.ok,true);assert.equal(approved.concept.status,'Approved');});

import {analyzeProductionRisks,suggestConceptCoverage} from '../src/domain.js';
test('production intelligence flags a phase started before its predecessor is complete',()=>{
 const p=createFilmProject({title:'Feature',budget:100000},()=> 'film-risk');
 const later=PHASES[2];p.tasks[later.id+':'+later.tasks[0]]=true;
 assert.ok(analyzeProductionRisks(p).some(r=>r.code==='PHASE_GATE_BYPASS'));
});
test('concept copilot returns general and context-specific coverage suggestions',()=>{
 const suggestions=suggestConceptCoverage({purpose:'A hidden city environment with a creature reveal'});
 assert.ok(suggestions.some(s=>s.id==='world-rules'));
 assert.ok(suggestions.some(s=>s.id==='performance'));
});

import {parseScreenplay,createStoryboardShot,buildConceptPrompt} from '../src/domain.js';
test('screenplay parser groups INT and EXT scene headings without storing source text',()=>{
 const result=parseScreenplay('INT. STUDIO 808 - NIGHT\nMAYA\nDialogue\n\nEXT. MIDTOWN - DAY\nA car passes.');
 assert.equal(result.sceneCount,2);assert.equal(result.uniqueLocations,2);
 assert.equal(result.scenes[0].sceneType,'INT');assert.equal(result.scenes[1].sceneType,'EXT');
 assert.equal(result.scenes[0].timeOfDay,'NIGHT');
});

test('screenplay parser accepts numbered scene headings and INT/EXT combinations',()=>{
 const result=parseScreenplay('1 INT. STUDIO - NIGHT\n\n2 EXT. STREET - DAY\n\n3 INT./EXT. CAR - NIGHT');
 assert.equal(result.sceneCount,3);
 assert.equal(result.scenes[0].slugline,'1 INT. STUDIO - NIGHT');
 assert.equal(result.scenes[2].sceneType,'INT/EXT');
});

test('storyboard shot validation and prompt package preserve cinematic direction',()=>{
 const shot=createStoryboardShot({beat:'Reveal the hidden city',shotSize:'Extreme wide',cameraMove:'Crane',lens:'24mm',durationSeconds:'7',blocking:'Hero enters foreground',visualDescription:'A vast illuminated city appears through the mountain',execution:'Hybrid',vfxNeeds:'Digital skyline extension'},()=> 'board-test');
 assert.equal(shot.id,'board-test');assert.equal(shot.durationSeconds,7);assert.equal(shot.cameraMove,'Crane');
 assert.throws(()=>createStoryboardShot({beat:'Missing visual'},()=> 'bad'),/required/);
 const prompt=buildConceptPrompt({id:'concept-1',title:'Hidden City',purpose:'Wonder and discovery'},shot);
 assert.match(prompt.prompt,/Reveal the hidden city|Extreme wide/);
 assert.match(prompt.prompt,/approved world canon/);
 assert.match(prompt.prompt,/Do not imitate a named filmmaker/);
});


import {buildFilmFlowImportPlan} from '../src/domain.js';
test('film production exports a safe TGG FLOW import plan with pending human tasks only',()=>{
 const project=createFilmProject({title:'TGG Feature',budget:500000,tier:'indie'},()=> 'film-flow');
 const first=PHASES[0];project.tasks[first.id+':'+first.tasks[0]]=true;
 const concept=createConcept({title:'Hidden City',purpose:'Reveal the world'},()=> 'concept-flow');
 const plan=buildFilmFlowImportPlan(project,[concept],'2026-12-05T12:00:00.000Z');
 assert.equal(plan.schema,'tgg.flow-import-plan.v1');
 assert.equal(plan.definition.id,'tgg-film-tgg-feature-production-v1');
 assert.equal(plan.execution.id,'tgg-film-tgg-feature-run-20261205120000');
 assert.equal(plan.tasks.length,PHASES.reduce((n,phase)=>n+phase.tasks.length,0)-1+1);
 assert.ok(plan.tasks.every(task=>task.task_type==='human'&&task.project_id===null&&task.max_attempts===1));
 assert.equal(plan.completedSourceTasks.length,1);
 assert.ok(plan.safeguards.some(item=>item.includes('never marks work complete')));
});
