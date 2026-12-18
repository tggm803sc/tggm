export const GAME_PHASES=Object.freeze([
{id:'vision',name:'1 · Vision & feasibility',goal:'Define the player promise, audience, market position and feasible product scope.',deliverables:['Creative vision and pillars','Target audience and comparable products','Platform / technical feasibility','Original IP and rights inventory','Greenlight brief and decision log']},
{id:'preproduction',name:'2 · Pre-production',goal:'Prove the core loop and production plan before scaling the team.',deliverables:['Game design document and core loop prototype','Narrative / world bible and level greybox','Art bible, style frames and asset list','Technical architecture and vertical-slice plan','Staffing, schedule, risk and budget baseline']},
{id:'vertical-slice',name:'3 · Vertical slice',goal:'Deliver one representative, polished section that proves the full pipeline.',deliverables:['Playable representative level / mission','Final-quality character, environment and UI samples','Animation, VFX, audio and lighting integration','Performance capture on target hardware','Milestone review and go / no-go evidence']},
{id:'production',name:'4 · Full production',goal:'Build the complete game with integrated content and continuous validation.',deliverables:['Feature-complete systems and content','World / levels / missions and progression','Character, animation, vehicle and prop pipelines','Audio, cinematics, UI and localization source','Automated builds, source control and content validation']},
{id:'alpha',name:'5 · Alpha & content complete',goal:'Reach feature/content complete and stabilize the full experience.',deliverables:['All planned features integrated','All critical content playable end-to-end','Save / load, progression and economy tests','Accessibility and localization coverage','Critical-path bug burn-down']},
{id:'beta',name:'6 · Beta & release candidate',goal:'Stabilize, optimize and prepare the submission candidate.',deliverables:['No known blocker / critical defects','PC and Android performance targets verified','Security, privacy and online abuse review','Full regression and compatibility matrix','Release candidate and rollback plan']},
{id:'certification',name:'7 · Certification & launch',goal:'Complete platform submissions, launch readiness and player support.',deliverables:['Platform compliance and age-rating submissions','Store pages, product metadata and accessibility declarations','Launch builds, patch / rollback and incident runbooks','Localization, support and community readiness','Launch sign-off and distribution agreements']},
{id:'liveops',name:'8 · Live operations & growth',goal:'Operate safely, listen to players and evolve the game.',deliverables:['Telemetry and privacy-approved analytics','Content cadence and seasonal roadmap','Community moderation and player support','Economy / balance monitoring and rollback','Post-launch review and long-term support plan']}
]);
export const GAME_DEPARTMENT_ROLES=Object.freeze([
['Executive Producer','Development Executive','Production Director','Line Producer','Production Coordinator'],
['Game Director','Creative Director','Design Director','Art Director','Technical Director'],
['Lead Game Designer','Systems Designer','Economy Designer','Interaction Designer','UX Designer'],
['Level Design Director','Lead Level Designer','Mission Designer','Encounter Designer','Technical Level Designer'],
['Narrative Director','Lead Writer','Quest Designer','Dialogue Writer','Narrative Designer'],
['Environment Art Director','World Builder','Environment Artist','Lighting Artist','Set Dressing Artist'],
['Character Art Director','Character Concept Artist','Character Modeler','Sculptor','Texture Artist'],
['Vehicle Designer','Vehicle Artist','Prop Artist','Hard-Surface Modeler','Technical Artist'],
['UX Director','UI Designer','UI Engineer','Accessibility Specialist','User Researcher'],
['Concept Art Director','Senior Concept Artist','Visual Development Artist','Storyboard Artist','Reference Librarian'],
['Technical Art Director','Technical Artist','Shader Artist','Pipeline Technical Director','Optimization Artist'],
['Animation Director','Gameplay Animator','Cinematic Animator','Technical Animator','Mocap Supervisor','Facial Animator'],
['VFX Director','Real-Time VFX Artist','Technical VFX Artist','Simulation Artist','Destruction Artist'],
['Audio Director','Sound Designer','Composer','Dialogue Editor','Audio Programmer','Re-recording Mixer'],
['Lead Gameplay Engineer','Systems Engineer','AI Engineer','Physics Engineer','Tools Engineer'],
['Engine Programmer','Rendering Engineer','Graphics Programmer','Performance Engineer','Platform Engineer'],
['AI Director','NPC Behavior Designer','AI Programmer','Crowd Simulation Engineer','World Simulation Engineer'],
['Backend Engineer','Network Engineer','Security Engineer','Site Reliability Engineer','Data Engineer'],
['Build Engineer','Release Manager','DevOps Engineer','CI/CD Engineer','Configuration Manager'],
['QA Director','QA Lead','Test Engineer','Automation Engineer','Compatibility Tester','Playtest Coordinator'],
['Localization Producer','Localization Engineer','Translator','Linguistic QA','Culturalization Consultant'],
['IP Counsel','Licensing Manager','Music Clearance Specialist','Privacy Counsel','Compliance Manager'],
['Publishing Director','Product Marketing Manager','Trailer Editor','Public Relations Manager','Community Manager','Storefront Manager'],
['Live Ops Director','Player Support Lead','Community Moderator','Incident Manager','Economy Analyst','Content Producer']
]);
export const GAME_DEPARTMENTS=Object.freeze([
['Executive production','Greenlight, funding decisions, scope, executive reporting and escalation.'],
['Game direction & creative leadership','Creative pillars, product identity, quality bar and cross-discipline direction.'],
['Game design & systems','Core loops, progression, economy, controls, balance and player motivation.'],
['Level & mission design','World layout, encounter flow, objectives, pacing, navigation and rewards.'],
['Narrative & writing','Story bible, characters, dialogue, branching, lore and narrative continuity.'],
['World building & environment art','Districts, biomes, architecture, set dressing, lighting and environmental storytelling.'],
['Character & creature art','Silhouette, anatomy, costume, facial identity, sculpt, materials and LODs.'],
['Vehicles, props & weapons design','Vehicle handling briefs, interactive props, equipment, damage and usability.'],
['UI / UX & accessibility','HUD, menus, input, readability, assistive settings, usability and accessibility.'],
['Concept art & visual development','Style frames, key art, mood boards, visual research and approved design language.'],
['Technical art & pipeline','Shaders, materials, rig standards, import/export, optimization and content tools.'],
['Animation & motion capture','Gameplay locomotion, acting, mocap, facial performance, retargeting and state machines.'],
['VFX & destruction','Particles, simulation, weather, destruction, hit feedback and performance tiers.'],
['Audio & music','Dialogue, sound effects, ambience, adaptive music, mixing and platform audio.'],
['Gameplay engineering','Player systems, physics, interaction, AI, saves, progression and gameplay architecture.'],
['Engine / rendering engineering','Rendering, streaming, memory, GPU budgets, tools and platform-specific performance.'],
['AI / NPC & simulation','NPC behavior, crowds, schedules, traffic, world simulation and safe deterministic fallback.'],
['Online / backend / security','Identity, multiplayer, services, data protection, anti-abuse and operational reliability.'],
['Build, release & DevOps','CI, source control, build automation, crash reporting, packaging and rollback.'],
['QA & compatibility','Test strategy, regression, exploratory testing, device matrix and defect triage.'],
['Localization & culturalization','Translation, linguistic QA, regional adaptation and text expansion.'],
['Legal, rights & compliance','IP chain of title, asset licenses, music, privacy, ratings and platform agreements.'],
['Marketing, community & publishing','Positioning, trailers, store assets, creator relations, launch and community operations.'],
['Player support & live operations','Player care, moderation, incident response, updates, retention and post-launch care.']
].map(([name,focus],i)=>({id:'dept-'+(i+1),name,focus,roles:GAME_DEPARTMENT_ROLES[i]})));
export const RELEASE_GATES=Object.freeze([
{id:'playable',label:'Full critical path is playable on target builds'},
{id:'saves',label:'Save / load, progression and recovery verified'},
{id:'performance-pc',label:'PC performance and hardware matrix signed off'},
{id:'performance-mobile',label:'Android performance, memory and thermal profile signed off'},
{id:'qa',label:'Regression, compatibility and blocker triage complete'},
{id:'security',label:'Security, privacy, online abuse and data retention reviewed'},
{id:'accessibility',label:'Accessibility and input options reviewed'},
{id:'localization',label:'Localization and regional content QA complete'},
{id:'rights',label:'All shipped code, assets, music and IP rights cleared'},
{id:'platform',label:'Platform certification and store requirements completed'},
{id:'operations',label:'Support, telemetry, incident and rollback plans tested'},
{id:'approval',label:'Creative, production, QA and release owners sign off'}
]);
export const PRODUCTION_SCALES=Object.freeze({
indie:{label:'Indie',reserve:12,postLaunch:10,team:'Small multi-role team; scope tightly controlled.'},
aa:{label:'AA',reserve:10,postLaunch:12,team:'Dedicated discipline leads and shared specialist teams.'},
aaa:{label:'AAA / tentpole',reserve:10,postLaunch:15,team:'Large cross-discipline organization with external partners and formal milestone governance.'}
});

export const GAME_BUDGET_ALLOCATIONS=Object.freeze({
indie:[['Design & narrative',12],['Engineering',22],['Art & world content',18],['Animation & mocap',6],['Audio',3],['QA & compatibility',8],['Production',8],['Marketing & publishing',4],['Legal / localization / accessibility',4],['Contingency',10],['Post-launch support',5]],
aa:[['Design & narrative',10],['Engineering',22],['Art & world content',20],['Animation & mocap',7],['Audio',4],['QA & compatibility',9],['Production',8],['Marketing & publishing',5],['Legal / localization / accessibility',4],['Contingency',6],['Post-launch support',5]],
aaa:[['Design & narrative',9],['Engineering',22],['Art & world content',20],['Animation & mocap',8],['Audio',4],['QA & compatibility',9],['Production',7],['Marketing & publishing',7],['Legal / localization / accessibility',4],['Contingency',5],['Post-launch support',5]]
});
export function calculateBudgetAllocation(totalUsd,scale='aaa'){
const total=Number(totalUsd);if(!Number.isFinite(total)||total<0)throw new TypeError('Budget must be a non-negative number.');
const rows=GAME_BUDGET_ALLOCATIONS[scale]||GAME_BUDGET_ALLOCATIONS.aaa;let allocated=0;
return rows.map(([category,percent],index)=>{const amountUsd=index===rows.length-1?total-allocated:Math.round(total*percent/100);allocated+=amountUsd;return{category,percent,amountUsd}});
}
export const GAME_RISK_CATEGORIES=Object.freeze(['Scope','Schedule','Technical','Content / rights','Performance','Security / privacy','Platform / certification','Live operations']);
export function createRisk(input,idFactory=()=> 'risk-'+Date.now().toString(36)){
const title=String(input?.title||'').trim(),mitigation=String(input?.mitigation||'').trim();
if(!title||!mitigation)throw new TypeError('Risk title and mitigation plan are required.');
const probability=Math.max(1,Math.min(5,Math.round(Number(input.probability)||1))),impact=Math.max(1,Math.min(5,Math.round(Number(input.impact)||1)));
const category=GAME_RISK_CATEGORIES.includes(input.category)?input.category:'Technical';
return{id:idFactory(),title:title.slice(0,120),category,probability,impact,score:probability*impact,owner:String(input.owner||'Unassigned').slice(0,80),mitigation:mitigation.slice(0,700),status:['Open','Mitigating','Accepted','Closed'].includes(input.status)?input.status:'Open',createdAt:new Date().toISOString()};
}
export function createTask(input,idFactory=()=> 'task-'+Date.now().toString(36)){
const title=String(input?.title||'').trim();if(!title)throw new TypeError('Task title is required.');
const phase=GAME_PHASES.some(x=>x.id===input.phase)?input.phase:'preproduction';
const department=GAME_DEPARTMENTS.find(x=>x.id===input.department)?.id||GAME_DEPARTMENTS[0].id;
const status=['Backlog','Ready','In progress','Blocked','In review','Done'].includes(input.status)?input.status:'Backlog';
const priority=['Normal','High','Critical'].includes(input.priority)?input.priority:'Normal';
return{id:idFactory(),title:title.slice(0,120),department,phase,owner:String(input.owner||'Unassigned').trim().slice(0,80)||'Unassigned',priority,status,definition:String(input.definition||'').trim().slice(0,500),createdAt:new Date().toISOString()};
}
export function createConcept(input,idFactory=()=> 'concept-'+Date.now().toString(36)){
const title=String(input?.title||'').trim(),purpose=String(input?.purpose||'').trim(),description=String(input?.description||'').trim();
if(!title||!purpose||!description)throw new TypeError('Concept title, purpose and description are required.');
const categories=['World / district','Level / mission','Character','Vehicle','Prop / equipment','Creature','Gameplay system','UI / UX','Environment / biome','VFX / lighting','Audio identity'];
const category=categories.includes(input.category)?input.category:'Gameplay system';
return{id:idFactory(),title:title.slice(0,100),category,platform:String(input.platform||'PC + Android').slice(0,80),artDirection:String(input.artDirection||'Original TGG visual language').slice(0,120),purpose:purpose.slice(0,600),description:description.slice(0,1400),interaction:String(input.interaction||'').slice(0,700),status:'Draft',createdAt:new Date().toISOString()};
}
export function createLevelBlueprint(input,idFactory=()=> 'level-'+Date.now().toString(36)){
const title=String(input?.title||'').trim(),goal=String(input?.goal||'').trim(),location=String(input?.location||'').trim(),beats=String(input?.beats||'').trim();
if(!title||!goal||!location||!beats)throw new TypeError('Sequence title, player goal, location and beat flow are required.');
return{id:idFactory(),title:title.slice(0,100),type:String(input.type||'Story mission').slice(0,60),goal:goal.slice(0,180),location:location.slice(0,120),beats:beats.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).slice(0,20),validation:String(input.validation||'').slice(0,600),status:'Draft'};
}
export function buildConceptPrompt(concept){
return{conceptId:concept.id,title:concept.title,category:concept.category,prompt:[
'Create an original, production-ready game concept exploration for TGG.',
'Design purpose / player fantasy: '+concept.purpose,
'Category: '+concept.category+'. Project description: '+concept.description,
'Gameplay / interaction: '+(concept.interaction||'Not specified'),
'Art direction: '+concept.artDirection+'. Target platform: '+concept.platform+'.',
'Respect approved TGG World canon, character identity, district geography, silhouette readability and gameplay function.',
'Show clear scale references, material intent, silhouette variations, lighting context and production feasibility.',
'Do not imitate a named living artist or filmmaker; do not reproduce copyrighted characters, logos or unlicensed reference artwork.',
'Concept art is design exploration, not a runtime-ready or licensed asset.'
].join('\n')};
}
export function buildLevelPrompt(level,project={}){
return{levelId:level.id,title:level.title,prompt:[
'Create an original playable level / mission design exploration for TGG.',
'Project: '+String(project.title||'TGG game')+'. Genre: '+String(project.genre||'Not supplied')+'.',
'Experience type: '+String(level.type||'Story mission')+'. Location: '+String(level.location||'Not supplied')+'.',
'Player goal: '+String(level.goal||'Not supplied')+'.',
'Ordered gameplay beats: '+(Array.isArray(level.beats)?level.beats.join(' | '):String(level.beats||'Not supplied'))+'.',
'Success / failure validation: '+String(level.validation||'Not supplied')+'.',
'Design readable navigation, player affordances, encounter pacing, traversal options, fail recovery and reward feedback.',
'Preserve approved TGG world canon, district geography, character continuity, screen direction and platform performance budgets.',
'Design for the declared target platforms without assuming unverified engine features or runtime integrations.',
'Do not imitate a named living artist or filmmaker or reproduce copyrighted characters, logos or unlicensed reference artwork.'
].join('\n')};
}
export function validateProject(project){
const issues=[];if(!String(project?.title||'').trim())issues.push('Project title is required.');if(!String(project?.engine||'').trim())issues.push('Primary engine is required.');if(!String(project?.platforms||'').trim())issues.push('Target platforms are required.');return{ok:issues.length===0,issues};
}
export function summarizeGameProduction(state){
const tasks=Array.isArray(state?.tasks)?state.tasks:[],concepts=Array.isArray(state?.concepts)?state.concepts:[];
const passed=GAME_PHASES.filter(p=>state?.phaseGates?.[p.id]===true).length;
const checked=RELEASE_GATES.filter(g=>state?.releaseGates?.[g.id]===true).length;
return{totalTasks:tasks.length,doneTasks:tasks.filter(t=>t.status==='Done').length,blockedTasks:tasks.filter(t=>t.status==='Blocked').length,concepts:concepts.length,phasesPassed:passed,phaseCount:GAME_PHASES.length,releaseReadiness:Math.round(checked/RELEASE_GATES.length*100)};
}
export function createInitialState(){
return{version:1,project:{title:'TGG World',scale:'aaa',engine:'Unreal Engine',platforms:'PC, Android',genre:'Open-world entertainment career simulator',rating:'Mature',budgetUsd:0},tasks:[],concepts:[],levels:[],risks:[],phaseGates:{},releaseGates:{},updatedAt:new Date().toISOString()};
}
export function validateState(state){
const issues=[];if(!state||state.version!==1)issues.push('Unsupported game production state version.');
if(!Array.isArray(state?.tasks)||!Array.isArray(state?.concepts)||!Array.isArray(state?.levels)||!Array.isArray(state?.risks))issues.push('Production collections must be arrays.');
if(state?.tasks?.some(t=>!t.id||!t.title||!GAME_PHASES.some(p=>p.id===t.phase)))issues.push('A task record is malformed.');
if(state?.concepts?.some(c=>!c.id||!c.title||!c.description))issues.push('A concept record is malformed.');
if(state?.levels?.some(l=>!l.id||!l.title||!Array.isArray(l.beats)))issues.push('A level blueprint is malformed.');
if(state?.risks?.some(r=>!r.id||!r.title||!r.mitigation||r.score!==r.impact*r.probability))issues.push('A risk record is malformed.');
return{ok:issues.length===0,issues};
}


function flowSlug(value) {
  return String(value || "project").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 36) || "project";
}

export function buildGameFlowImportPlan(state, generatedAt = new Date().toISOString()) {
  if (!state || !Array.isArray(state.tasks) || !Array.isArray(state.concepts) || !Array.isArray(state.levels)) {
    throw new TypeError("A valid game production state is required.");
  }
  const projectTitle = String(state.project?.title || "TGG Game Project").trim() || "TGG Game Project";
  const slug = flowSlug(projectTitle);
  const stamp = new Date(generatedAt).toISOString().replace(/[^0-9]/g, "").slice(0, 14);
  const definitionId = "tgg-game-" + slug + "-production-v1";
  const executionId = "tgg-game-" + slug + "-run-" + stamp;
  const candidates = [
    ...state.tasks.map(task => ({
      sourceType: "production-task", sourceId: task.id, taskName: task.title,
      input: { phase: task.phase, department: task.department, owner: task.owner, priority: task.priority, definition: task.definition, sourceStatus: task.status }
    })).filter(task => task.input.sourceStatus !== "Done"),
    ...state.concepts.filter(concept => concept.status !== "Approved").map(concept => ({
      sourceType: "concept-review", sourceId: concept.id, taskName: "Concept review: " + concept.title,
      input: { category: concept.category, purpose: concept.purpose, description: concept.description, interaction: concept.interaction, status: concept.status }
    })),
    ...state.levels.filter(level => level.status !== "Approved").map(level => ({
      sourceType: "level-review", sourceId: level.id, taskName: "Level review: " + level.title,
      input: { type: level.type, goal: level.goal, location: level.location, beats: level.beats, validation: level.validation, status: level.status }
    }))
  ];
  const tasks = candidates.map((item, index) => {
    const sourceId = flowSlug(item.sourceId || ("item-" + index));
    return {
      idempotency_key: executionId + "-" + sourceId,
      execution_id: executionId,
      definition_id: definitionId,
      task_name: String(item.taskName || "Untitled production task").slice(0, 180),
      task_type: "human",
      task_reference: "game-production-supervisor",
      input: { sourceType: item.sourceType, sourceId: item.sourceId, projectTitle, ...item.input },
      max_attempts: 1,
      project_id: null,
      metadata: { source: "tgg.game-production-pack.v1", supervisor: "game-production-supervisor", sourceStatusIsAdvisory: true }
    };
  });
  const definitionTasks = tasks.map(task => ({
    id: task.idempotency_key,
    name: task.task_name,
    task_type: task.task_type,
    task_reference: task.task_reference
  }));
  const completed = state.tasks.filter(task => task.status === "Done").map(task => ({ id: task.id, title: task.title, status: task.status }));
  return {
    schema: "tgg.flow-import-plan.v1",
    generatedAt,
    source: { product: "TGG Game Production Supervisor", schema: "tgg.game-production-pack.v1", projectTitle, projectRef: null },
    definition: { id: definitionId, name: projectTitle + " — Game Production", description: "Human-reviewed production tasks exported from the TGG Game Production Supervisor.", version: 1, tasks: definitionTasks, input_schema: {}, output_schema: {}, status: "active" },
    execution: { id: executionId, definition_id: definitionId, definition_version: 1, input: { projectTitle, summary: summarizeGameProduction(state), completedSourceTasks: completed.length }, created_by: "game-production-supervisor", project_id: null, metadata: { source: "tgg.game-production-pack.v1", completedSourceTasks: completed } },
    tasks,
    completedSourceTasks: completed,
    safeguards: ["Import creates pending human tasks only; it never marks work complete.", "No project_id is assigned until a real TGG FLOW project mapping exists.", "Task status from the source pack is advisory and must be reviewed.", "This is an offline import plan; no network request or credential is included."]
  };
}

export function readGameProductionPack(pack) {
  if (pack?.schema !== 'tgg.game-production-pack.v1') {
    throw new TypeError('Choose a TGG Game Studio production pack.');
  }
  const readGates = (source, entries) => {
    if (!source || typeof source !== 'object' || Array.isArray(source)) {
      throw new TypeError('The production pack is missing its review gates.');
    }
    return Object.fromEntries(entries.filter(({ id }) => source[id] === true).map(({ id }) => [id, true]));
  };
  const project = pack.project;
  const checkedProject = validateProject(project);
  if (!checkedProject.ok) throw new TypeError(checkedProject.issues.join(' '));
  const collections = ['tasks', 'concepts', 'levels', 'risks'];
  for (const name of collections) {
    if (!Array.isArray(pack[name]) || pack[name].some((entry) => !entry || typeof entry !== 'object')) {
      throw new TypeError('The production pack has a malformed ' + name + ' list.');
    }
  }
  const state = {
    ...createInitialState(),
    project,
    tasks: pack.tasks,
    concepts: pack.concepts,
    levels: pack.levels,
    risks: pack.risks,
    phaseGates: readGates(pack.phaseGates, GAME_PHASES),
    releaseGates: readGates(pack.releaseGates, RELEASE_GATES),
  };
  const checkedState = validateState(state);
  if (!checkedState.ok) throw new TypeError(checkedState.issues.join(' '));
  return state;
}
