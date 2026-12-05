import {PHASES,DEPARTMENTS,CONCEPT_TYPES,CONCEPT_GATES,createFilmProject,allocateBudget,buildDepartmentPlan,summarizeFilmProject,createConcept,approveConcept,analyzeProductionRisks,suggestConceptCoverage,parseScreenplay} from './domain.js';
const $=s=>document.querySelector(s);
const read=(key,fallback)=>{try{const v=JSON.parse(localStorage.getItem(key)||'null');return v??fallback}catch{return fallback}};
const write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}};
let projects=read('tgg-film-projects-v1',[]);
let concepts=read('tgg-film-concepts-v1',[]);
let selectedProject=projects[0]?.id||'';
let selectedConcept=concepts[0]?.id||'';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function notice(message){const el=$('#notice');if(el)el.textContent=message}
function renderProduction(){
 const project=projects.find(p=>p.id===selectedProject);
 $('#project-list').innerHTML=projects.map(p=>'<button class="project-chip '+(p.id===selectedProject?'selected':'')+'" data-project="'+esc(p.id)+'">'+esc(p.title)+' <small>'+esc(p.tier)+'</small></button>').join('')||'<p class="muted">Create a film project to start its production slate.</p>';
 if(!project){$('#phase-board').innerHTML='<p class="muted">Your first feature film project will appear here.</p>';$('#budget-breakdown').innerHTML='';$('#task-progress').textContent='0%';$('#production-intelligence').innerHTML='<p class="muted">Create a project to run production checks.</p>';return}
 const summary=summarizeFilmProject(project),budget=allocateBudget(project.budget);
 $('#task-progress').textContent=summary.readiness+'%';
 $('#task-count').textContent=summary.completed+' / '+summary.totalTasks+' tasks';
 $('#budget-total').textContent=money(project.budget);
 $('#budget-breakdown').innerHTML=Object.entries(budget.phases).map(([k,v])=>'<div class="budget-row"><span>'+esc(k)+'</span><strong>'+money(v)+'</strong></div>').join('')+'<div class="budget-row reserve"><span>Post reserve</span><strong>'+money(budget.postReserve)+'</strong></div><div class="budget-row reserve"><span>Contingency</span><strong>'+money(budget.contingency)+'</strong></div>';
 $('#phase-board').innerHTML=PHASES.map(phase=>'<section class="phase-card"><div class="phase-head"><h3>'+esc(phase.label)+'</h3><span>'+phase.tasks.filter(t=>project.tasks[phase.id+':'+t]).length+'/'+phase.tasks.length+'</span></div>'+phase.tasks.map(task=>'<label class="task-row"><input type="checkbox" data-task="'+esc(phase.id+':'+task)+'" '+(project.tasks[phase.id+':'+task]?'checked':'')+'><span>'+esc(task)+'</span></label>').join('')+'</section>').join('');
 $('#production-intelligence').innerHTML=analyzeProductionRisks(project).map(r=>'<div class="risk '+esc(r.level)+'"><strong>'+esc(r.level.toUpperCase())+'</strong><span>'+esc(r.message)+'</span></div>').join('');
 $('#department-plan').innerHTML=buildDepartmentPlan(project.tier).map(d=>'<div class="department-row"><strong>'+esc(d.department)+'</strong><small>'+esc(d.staffingMode)+'</small><p>'+d.roles.map(esc).join(' · ')+'</p></div>').join('');
}
function money(n){return new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(n)}
function renderConcepts(){
 const concept=concepts.find(c=>c.id===selectedConcept);
 $('#concept-list').innerHTML=concepts.map(c=>'<button class="project-chip '+(c.id===selectedConcept?'selected':'')+'" data-concept="'+esc(c.id)+'">'+esc(c.title)+' <small>'+esc(c.status)+'</small></button>').join('')||'<p class="muted">No concept briefs yet.</p>';
 if(!concept){$('#concept-review').innerHTML='<p class="muted">Create a concept brief to start visual development.</p>';$('#concept-ideas').innerHTML='';return}
 $('#concept-ideas').innerHTML=suggestConceptCoverage(concept).map(s=>'<div class="idea-row"><strong>'+esc(s.label)+'</strong><small>'+esc(s.why)+'</small></div>').join('');
 $('#concept-review').innerHTML='<div class="concept-summary"><span class="eyebrow">'+esc(concept.type)+'</span><h3>'+esc(concept.title)+'</h3><p>'+esc(concept.purpose)+'</p><p class="muted">Sequence / scene: '+esc(concept.sequence||'Not assigned')+'</p></div><div class="gate-list">'+CONCEPT_GATES.map(g=>'<label class="task-row"><input type="checkbox" data-gate="'+g.id+'" '+(concept.gates[g.id]?'checked':'')+'><span>'+esc(g.label)+'</span></label>').join('')+'</div><label class="field-label">Deliverable reference<input id="deliverable-ref" placeholder="concept-board/sequence-01.png" value="'+esc(concept.deliverables[0]||'')+'"></label><label class="field-label">Approver<input id="approver" placeholder="Director / Production Designer"></label><button id="approve-concept" class="button primary">Run approval gate</button>';
}
function initProduction(){
 renderProduction();
 $('#new-project').addEventListener('submit',e=>{e.preventDefault();const d=new FormData(e.currentTarget);try{const p=createFilmProject(Object.fromEntries(d.entries()));projects.unshift(p);selectedProject=p.id;write('tgg-film-projects-v1',projects);renderProduction();e.currentTarget.reset();notice('Feature project created. Production plan generated.')}catch(err){notice(err.message)}});
 $('#project-list').addEventListener('click',e=>{const id=e.target.closest('[data-project]')?.dataset.project;if(id){selectedProject=id;renderProduction()}});
 $('#phase-board').addEventListener('change',e=>{const key=e.target.dataset.task,p=projects.find(x=>x.id===selectedProject);if(!key||!p)return;p.tasks[key]=e.target.checked;write('tgg-film-projects-v1',projects);renderProduction()});
 $('#parse-screenplay').addEventListener('click',()=>{
  const text=$('#screenplay-text').value;
  const result=parseScreenplay(text);
  $('#script-breakdown-results').innerHTML='<div class="metrics"><div class="metric"><small>Scenes found</small><strong>'+result.sceneCount+'</strong></div><div class="metric"><small>Estimated pages</small><strong>'+result.estimatedPages+'</strong></div><div class="metric"><small>Locations</small><strong>'+result.uniqueLocations+'</strong></div></div><p class="muted">'+esc(result.notes)+'</p>'+result.scenes.map(s=>'<div class="department-row"><strong>'+s.number+'. '+esc(s.slugline)+'</strong><small>'+esc(s.sceneType)+' · '+esc(s.timeOfDay)+' · line '+s.sourceLine+'</small></div>').join('');
  const project=projects.find(x=>x.id===selectedProject);if(project){project.scriptBreakdown={sceneCount:result.sceneCount,estimatedPages:result.estimatedPages,uniqueLocations:result.uniqueLocations,locationGroups:result.locationGroups,scenes:result.scenes};write('tgg-film-projects-v1',projects)}
 });

}
function initConcept(){
 renderConcepts();
 $('#new-concept').addEventListener('submit',e=>{e.preventDefault();const d=new FormData(e.currentTarget);try{const c=createConcept(Object.fromEntries(d.entries()));concepts.unshift(c);selectedConcept=c.id;write('tgg-film-concepts-v1',concepts);renderConcepts();e.currentTarget.reset();notice('Concept brief created. Review gates initialized.')}catch(err){notice(err.message)}});
 $('#concept-list').addEventListener('click',e=>{const id=e.target.closest('[data-concept]')?.dataset.concept;if(id){selectedConcept=id;renderConcepts()}});
 $('#concept-review').addEventListener('change',e=>{const gate=e.target.dataset.gate,c=concepts.find(x=>x.id===selectedConcept);if(!gate||!c)return;c.gates[gate]=e.target.checked;write('tgg-film-concepts-v1',concepts)});
 $('#concept-review').addEventListener('click',e=>{if(e.target.id!=='approve-concept')return;const c=concepts.find(x=>x.id===selectedConcept);if(!c)return;const ref=$('#deliverable-ref').value.trim();c.deliverables=ref?[ref]:[];const result=approveConcept(c,$('#approver').value);if(!result.ok){notice('Approval blocked: '+result.issues[0]);write('tgg-film-concepts-v1',concepts);return}Object.assign(c,result.concept);write('tgg-film-concepts-v1',concepts);renderConcepts();notice('Concept approved and recorded locally.')});
}
if(document.body.dataset.page==='production')initProduction();else initConcept();
$('#export-json')?.addEventListener('click',()=>{const payload={product:'TGG Film Production Suite',version:'0.1.0',generatedAt:new Date().toISOString(),projects,concepts,phases:PHASES,departments:DEPARTMENTS};const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='tgg-film-production-package.json';a.click();URL.revokeObjectURL(url)});
