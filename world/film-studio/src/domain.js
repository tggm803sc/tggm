export const PHASES = Object.freeze([
 { id:'development', label:'Development & financing', tasks:['Rights and chain of title','Story concept and screenplay','Script coverage and revisions','Audience and market positioning','Packaging and attachments','Budget top sheet and financing plan','Greenlight and completion strategy'] },
 { id:'preproduction', label:'Pre-production', tasks:['Script breakdown and stripboard','Casting and rehearsals','Department heads and crew plan','Locations, permits and releases','Production design and art department','Storyboards, shot lists and previs','Camera, lens, lighting and sound tests','Schedule, call sheets and safety plan'] },
 { id:'production', label:'Principal photography', tasks:['Daily production reports','Call sheets and AD schedule','Camera, lighting and sound reports','Script supervision and continuity','Stunts, intimacy and specialist safety','DIT, checksum and 3-2-1 media backups','Second-unit and pickup coordination','Daily cost report and schedule variance'] },
 { id:'post', label:'Post-production & finishing', tasks:['Editorial assembly and rough cut','Fine cut and picture lock','VFX turnovers and shot tracking','ADR, dialogue edit and Foley','Sound design, mix and stems','Original score and music clearances','Color grade and mastering','Captions, subtitles and accessibility QC'] },
 { id:'distribution', label:'Delivery, marketing & distribution', tasks:['DCP and theatrical master','ProRes and archival masters','M&E and international deliverables','Key art, trailer and EPK','Festival and sales strategy','Exhibitor and distributor outreach','Release windows and campaign calendar','Final legal, QC and delivery sign-off'] }
]);
export const DEPARTMENTS = Object.freeze([
 ['Executive & Development','Executive Producer','Producer','Development Executive','Story Editor','Entertainment Attorney'],
 ['Production Management','Line Producer','Production Manager','UPM','Production Coordinator','Production Accountant'],
 ['Direction','Director','1st Assistant Director','2nd Assistant Director','Script Supervisor','2nd Unit Director'],
 ['Writing & Story','Screenwriter','Story Consultant','Script Coordinator','Researcher'],
 ['Casting & Talent','Casting Director','Casting Associate','Talent Coordinator','Acting Coach'],
 ['Camera','Director of Photography','Camera Operator','1st AC / Focus Puller','2nd AC','DIT','Steadicam / Crane Operator'],
 ['Lighting & Grip','Gaffer','Best Boy Electric','Key Grip','Dolly Grip','Rigging Crew'],
 ['Production Sound','Production Sound Mixer','Boom Operator','Utility Sound'],
 ['Production Design','Production Designer','Art Director','Set Decorator','Prop Master','Construction Coordinator'],
 ['Costume & HMU','Costume Designer','Wardrobe Supervisor','Key Hair','Key Makeup','Special Makeup FX'],
 ['Locations & Logistics','Location Manager','Location Scout','Permit Coordinator','Transportation Captain','Catering / Craft Services'],
 ['Stunts & Safety','Stunt Coordinator','Intimacy Coordinator','Safety Officer','Medic','Specialist Consultants'],
 ['Animation & VFX','Animation Supervisor','VFX Supervisor','Previs Supervisor','Creature Supervisor','Compositor','VFX Producer'],
 ['Editorial','Picture Editor','Assistant Editor','VFX Editor','Post Producer'],
 ['Sound & Music','Supervising Sound Editor','Re-recording Mixer','Foley Artist','Composer','Music Supervisor'],
 ['Finishing & Delivery','Colorist','Online Editor','DCP / Mastering','QC Supervisor','Captioning / Localization'],
 ['Marketing & Distribution','Marketing Producer','Trailer Editor','Publicist','Sales Agent','Distribution Executive']
].map(([department,...roles])=>({department,roles})));
export const CONCEPT_TYPES = Object.freeze([
 'Story world','Environment / location','Character / costume','Creature / practical effect','Prop / hero object','Vehicle','Set / production design','Key art / poster','Storyboard sequence','Previsualization','Lighting / color script','VFX concept'
]);
export const CONCEPT_GATES = Object.freeze([
 {id:'brief',label:'Approved creative brief and story purpose'},
 {id:'continuity',label:'Canon, character and world continuity checked'},
 {id:'visual',label:'Composition, silhouette, scale and visual clarity reviewed'},
 {id:'production',label:'Practical build, location or VFX feasibility assessed'},
 {id:'budget',label:'Cost, schedule and resource impact estimated'},
 {id:'rights',label:'Reference, likeness, license and provenance checked'},
 {id:'technical',label:'Target format, dimensions and asset requirements recorded'},
 {id:'approval',label:'Director / production designer approval recorded'}
]);
export function createFilmProject(input,idFactory=()=> 'film-'+Date.now().toString(36)) {
 const title=String(input?.title||'').trim();
 if(!title) throw new TypeError('Film title is required.');
 const budget=Number(input.budget);
 if(!Number.isFinite(budget)||budget<0) throw new TypeError('Budget must be a non-negative number.');
 const tier=['micro','indie','mid','tentpole'].includes(input.tier)?input.tier:'indie';
 return {id:idFactory(),title:title.slice(0,120),format:input.format||'Feature film',tier,budget,contingencyRate:0.1,phase:'development',tasks:Object.fromEntries(PHASES.flatMap(p=>p.tasks.map(t=>[p.id+':'+t,false]))),createdAt:new Date().toISOString()};
}
export function allocateBudget(total, contingencyRate=0.1, postRate=0.25) {
 const amount=Number(total);
 if(!Number.isFinite(amount)||amount<0) throw new TypeError('Budget must be non-negative.');
 const contingency=Math.round(amount*contingencyRate);
 const post=Math.round(amount*postRate);
 const productionPool=Math.max(0,amount-contingency-post);
 const weights={development:0.07,preproduction:0.10,production:0.48,post:0.25,distribution:0.10};
 return {total:amount,contingency,postReserve:post,productionPool,phases:Object.fromEntries(Object.entries(weights).map(([key,weight])=>[key,Math.round(productionPool*weight)]))};
}
export function buildDepartmentPlan(tier='indie') {
 const lean=tier==='micro'||tier==='indie';
 return DEPARTMENTS.map(d=>({department:d.department,roles:lean?d.roles.slice(0,Math.max(1,Math.ceil(d.roles.length*0.55))):d.roles,staffingMode:lean?'combined / multi-hat':'dedicated department'}));
}
export function summarizeFilmProject(project) {
 const all=Object.entries(project?.tasks||{});
 const done=all.filter(([,v])=>v===true).length;
 const total=all.length;
 return {totalTasks:total,completed:done,remaining:total-done,readiness:total?Math.round(done/total*100):0,phase:project?.phase||'development'};
}
export function createConcept(input,idFactory=()=> 'concept-'+Date.now().toString(36)) {
 const title=String(input?.title||'').trim(), purpose=String(input?.purpose||'').trim();
 if(!title||!purpose) throw new TypeError('Concept title and story purpose are required.');
 return {id:idFactory(),title:title.slice(0,120),type:CONCEPT_TYPES.includes(input.type)?input.type:'Story world',purpose:purpose.slice(0,1200),sequence:String(input.sequence||'').slice(0,120),status:'Brief',references:[],deliverables:[],shots:[],gates:Object.fromEntries(CONCEPT_GATES.map(g=>[g.id,false])),createdAt:new Date().toISOString()};
}
export function validateConcept(concept) {
 const issues=[];
 if(!concept||typeof concept!=='object') return {ok:false,issues:['Concept record missing.']};
 if(!String(concept.title||'').trim()) issues.push('Concept title required.');
 if(!String(concept.purpose||'').trim()) issues.push('Story purpose required.');
 for(const gate of CONCEPT_GATES) if(concept.gates?.[gate.id]!==true) issues.push('Gate incomplete: '+gate.label);
 if(!Array.isArray(concept.deliverables)||concept.deliverables.length===0) issues.push('At least one design deliverable reference is required.');
 return {ok:issues.length===0,issues};
}
export function approveConcept(concept,approvedBy,now=new Date().toISOString()) {
 const result=validateConcept(concept);
 if(!String(approvedBy||'').trim()) result.issues.push('Approver identity is required.');
 return result.issues.length?{ok:false,issues:result.issues,concept}:{ok:true,concept:{...concept,status:'Approved',approvedBy:String(approvedBy).trim(),approvedAt:now}};
}

export function analyzeProductionRisks(project) {
 const risks=[];
 if(!project) return [{level:'blocker',code:'NO_PROJECT',message:'Create a feature project before running production analysis.'}];
 const done=project.tasks||{};
 for(let i=0;i<PHASES.length;i++){
  const phase=PHASES[i],completed=phase.tasks.filter(t=>done[phase.id+':'+t]).length;
  if(i>0&&completed>0){const previous=PHASES[i-1],previousDone=previous.tasks.every(t=>done[previous.id+':'+t]);if(!previousDone)risks.push({level:'blocker',code:'PHASE_GATE_BYPASS',message:phase.label+' has started before '+previous.label+' is signed off.'});}
 }
 const total=Object.keys(done).length,completed=Object.values(done).filter(Boolean).length;
 if(total&&completed/total<0.15)risks.push({level:'medium',code:'EARLY_READINESS',message:'The slate is in early planning. Task completion is not a production greenlight.'});
 return risks.length?risks:[{level:'info',code:'NO_RULE_FLAGS',message:'No rule-based flags found. This is not legal, finance, safety or studio approval.'}];
}
export function suggestConceptCoverage(concept) {
 const purpose=String(concept?.purpose||'').toLowerCase();
 const suggestions=[
  {id:'story-beat',label:'Story beat and audience emotion',why:'Connect the visual to what the audience must understand or feel.'},
  {id:'scale-reference',label:'Scale and spatial reference',why:'Give production design, camera and VFX a shared sense of scale.'},
  {id:'camera-coverage',label:'Camera and sequence coverage',why:'Define framing, screen direction, transitions and continuity.'},
  {id:'practical-digital',label:'Practical versus digital approach',why:'Compare buildable, on-location and VFX solutions before budgeting.'},
  {id:'continuity-pack',label:'Continuity and asset handoff',why:'Record canon, dimensions, materials, versions and downstream owners.'}
 ];
 if(/creature|monster|animal|robot/.test(purpose))suggestions.push({id:'performance',label:'Creature performance and safety plan',why:'Specify movement, performer interface, rigging and safe operating zones.'});
 if(/city|world|environment|location|set/.test(purpose))suggestions.push({id:'world-rules',label:'World rules and environmental logic',why:'Keep geography, weather, lighting and continuity consistent.'});
 return suggestions;
}

export function parseScreenplay(text) {
 const source=String(text||'');
 const lines=source.split(/\r?\n/);
 const scenes=[];
 const heading=/^\s*(?:\d+\s+)?(INT\.?\s*\/\s*EXT\.?|EXT\.?\s*\/\s*INT\.?|INT\.?|EXT\.?|I\/E\.?)\s+(.+?)\s*$/i;
 for(let i=0;i<lines.length;i++){
  const match=lines[i].match(heading);
  if(!match)continue;
  const slugline=lines[i].trim();
  const parts=match[2].split(/\s+-\s+/);
  const location=(parts[0]||'').trim();
  const timeOfDay=(parts[1]||'UNSPECIFIED').trim();
  scenes.push({number:scenes.length+1,slugline,sceneType:/^(?:INT.*\/.*EXT|EXT.*\/.*INT|I\/E)/i.test(match[1])?'INT/EXT':/^EXT/i.test(match[1])?'EXT':'INT',location,timeOfDay,sourceLine:i+1,estimatedEighths:1});
 }
 const locationGroups={};
 for(const scene of scenes){const key=scene.location||'UNSPECIFIED';locationGroups[key]=(locationGroups[key]||0)+1;}
 const uniqueLocations=Object.keys(locationGroups).length;
 const estimatedPages=Math.round((lines.length/55)*10)/10;
 return {sceneCount:scenes.length,estimatedPages,uniqueLocations,locationGroups,scenes,notes:scenes.length?'Preliminary slugline scan only. Confirm scene numbers, cast, props, wardrobe, stunts, vehicles, VFX, sound and company moves with the script supervisor and 1st AD.':'No standard INT/EXT scene headings detected. Check screenplay formatting or paste a properly formatted draft.'};
}

export function createStoryboardShot(input,idFactory=()=> 'board-'+Date.now().toString(36)) {
 const beat=String(input?.beat||'').trim();
 const visualDescription=String(input?.visualDescription||'').trim();
 if(!beat||!visualDescription)throw new TypeError('Storyboard beat and visual direction are required.');
 const shotSize=['Extreme wide','Wide','Full','Medium','Close-up','Extreme close-up','Insert','Over-the-shoulder','POV'].includes(input.shotSize)?input.shotSize:'Medium';
 const cameraMove=['Locked','Pan','Tilt','Dolly','Track','Crane','Steadicam','Handheld','Orbit','Zoom'].includes(input.cameraMove)?input.cameraMove:'Locked';
 const execution=['Practical','Digital','Hybrid'].includes(input.execution)?input.execution:'Hybrid';
 const durationSeconds=Math.max(1,Math.min(120,Number(input.durationSeconds)||4));
 return {id:idFactory(),number:Number(input.number)||1,beat:beat.slice(0,180),shotSize,cameraMove,lens:String(input.lens||'35mm').slice(0,40),durationSeconds,blocking:String(input.blocking||'').slice(0,1000),visualDescription:visualDescription.slice(0,1600),execution,vfxNeeds:String(input.vfxNeeds||'').slice(0,1000),status:'Draft'};
}
export function buildConceptPrompt(concept,shot) {
 return {
  conceptId:concept?.id||null,shotId:shot?.id||null,
  title:concept?.title||'Untitled concept',sequence:concept?.sequence||'Unassigned sequence',
  prompt:[
   'Create an original cinematic storyboard development frame for the following story beat.',
   'Story purpose: '+String(concept?.purpose||'Not supplied'),
   'Visual direction: '+String(shot?.visualDescription||'Not supplied'),
   'Shot design: '+String(shot?.shotSize||'Medium')+' framing, '+String(shot?.cameraMove||'Locked')+' camera, '+String(shot?.lens||'35mm')+' lens, '+String(shot?.durationSeconds||4)+' seconds.',
   'Actor / subject blocking: '+String(shot?.blocking||'Not specified'),
   'Execution strategy: '+String(shot?.execution||'Hybrid')+'. VFX needs: '+String(shot?.vfxNeeds||'None specified'),
   'Preserve original TGG character identity, approved world canon, screen direction, geography and sequence continuity.',
   'Do not imitate a named filmmaker or reproduce copyrighted characters, logos, or unlicensed reference artwork.'
  ].join('\n')
 };
}


function filmFlowSlug(value) {
 return String(value||'project').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,36)||'project';
}
export function buildFilmFlowImportPlan(project,concepts=[],generatedAt=new Date().toISOString()) {
 if(!project||!project.id||!project.title||!project.tasks) throw new TypeError('A valid film project is required.');
 const slug=filmFlowSlug(project.title);
 const stamp=new Date(generatedAt).toISOString().replace(/[^0-9]/g,'').slice(0,14);
 const definitionId='tgg-film-'+slug+'-production-v1';
 const executionId='tgg-film-'+slug+'-run-'+stamp;
 const sourceTasks=PHASES.flatMap(phase=>phase.tasks.map(task=>({
  sourceType:'production-task',sourceId:phase.id+':'+task,phaseId:phase.id,phaseLabel:phase.label,taskTitle:task,completed:project.tasks[phase.id+':'+task]===true
 })));
 const candidates=[
  ...sourceTasks.filter(task=>!task.completed).map(task=>({sourceType:task.sourceType,sourceId:task.sourceId,taskName:task.phaseLabel+': '+task.taskTitle,input:{phaseId:task.phaseId,phaseLabel:task.phaseLabel,taskTitle:task.taskTitle}})),
  ...concepts.filter(concept=>concept.status!=='Approved').map(concept=>({sourceType:'concept-review',sourceId:concept.id,taskName:'Concept review: '+concept.title,input:{conceptType:concept.type,purpose:concept.purpose,sequence:concept.sequence,status:concept.status,gates:concept.gates,deliverables:concept.deliverables}}))
 ];
 const tasks=candidates.map(item=>({
  idempotency_key:executionId+'-'+filmFlowSlug(item.sourceId),
  execution_id:executionId,
  definition_id:definitionId,
  task_name:String(item.taskName||'Untitled film task').slice(0,180),
  task_type:'human',
  task_reference:'film-production-supervisor',
  input:{sourceType:item.sourceType,sourceId:item.sourceId,projectTitle:project.title,budget:project.budget,tier:project.tier,...item.input},
  max_attempts:1,
  project_id:null,
  metadata:{source:'tgg.film-production-package.v1',supervisor:'film-production-supervisor',sourceStatusIsAdvisory:true}
 }));
 const completedSourceTasks=sourceTasks.filter(task=>task.completed).map(task=>({id:task.sourceId,title:task.taskTitle,phase:task.phaseLabel,status:'source-marked-complete'}));
 return {
  schema:'tgg.flow-import-plan.v1',
  generatedAt,
  source:{product:'TGG Digital Production Supervisor',schema:'tgg.film-production-package.v1',projectTitle:project.title,projectRef:project.id},
  definition:{id:definitionId,name:project.title+' — Film Production',description:'Human-reviewed production and concept-review tasks exported from the TGG Digital Production Supervisor.',version:1,tasks:tasks.map(task=>({id:task.idempotency_key,name:task.task_name,task_type:task.task_type,task_reference:task.task_reference})),input_schema:{},output_schema:{},status:'active'},
  execution:{id:executionId,definition_id:definitionId,definition_version:1,input:{projectTitle:project.title,budget:project.budget,tier:project.tier,sourceTaskCount:sourceTasks.length,completedSourceTasks:completedSourceTasks.length},created_by:'film-production-supervisor',project_id:null,metadata:{source:'tgg.film-production-package.v1',completedSourceTasks}},
  tasks,
  completedSourceTasks,
  safeguards:['Import creates pending human tasks only; it never marks work complete.','No project_id is assigned until a real TGG FLOW project mapping exists.','Task status from the source pack is advisory and must be reviewed.','This is an offline import plan; no network request or credential is included.']
 };
}
