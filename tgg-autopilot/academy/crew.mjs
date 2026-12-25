import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
export const roles = Object.freeze(['director','narrative','level-architect','qa','reviewer']);
const hash = value => createHash('sha256').update(value).digest('hex');
const canonUrl = new URL('../../game/world/story-canon-v1.json', import.meta.url);
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
export function inspectCanon(canon) {
  if (canon.schema !== 'tgg.world.story-canon.v1' || canon.protagonist !== 'Local' ||
      canon.rules?.mayaStoryBeforeAirportReturn !== false || canon.rules?.unapprovedCharacterDetailsMayBeInvented !== false) throw Error('Unsupported canon; review required');
  const mission = canon.acts?.flatMap(a=>a.missions??[]).find(m=>m.id==='deadline-at-gate-9');
  const gate = canon.gates?.find(g=>g.id==='maya-story');
  const events = ['van-collected','cargo-loaded','cargo-delivered','van-returned'].map(e=>'airport-cargo:'+e);
  if (!mission || !same(mission.journalEvents,events) || !same(gate?.requires,events)) throw Error('Cargo gate contract changed; review required');
  return { protagonist:canon.protagonist, missionId:mission.id, title:mission.title, contact:mission.contact, gateId:gate.id, requiredEvents:events };
}
export function gateUnlocked(events,required) {
  if(!Array.isArray(events)) return false;
  const relevant=events.filter(e=>required.includes(e));
  return same(relevant,required);
}
export function reachable(grid) {
  if(!Array.isArray(grid) || !grid.length || grid.length>32 || grid.some(r=>typeof r!=='string'||r.length!==grid[0].length||r.length>32||!/^[#.SE]+$/.test(r))) return false;
  const cells=grid.join(''); if(cells.split('S').length!==2 || cells.split('E').length!==2) return false;
  const s=cells.indexOf('S'), w=grid[0].length, seen=new Set([s]), queue=[s];
  for(let i=0;i<queue.length;i++){
    const p=queue[i], x=p%w,y=Math.floor(p/w);
    if(cells[p]==='E') return true;
    for(const [nx,ny] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]) {
      const n=ny*w+nx;
      if(nx>=0&&nx<w&&ny>=0&&ny<grid.length&&cells[n]!=='#'&&!seen.has(n)){seen.add(n);queue.push(n);}
    }
  } return false;
}
export function chooseGoal({energy,occupied,rememberedAt,now,ttl=10}) {
  if(![energy,rememberedAt,now,ttl].every(Number.isFinite)||energy<0||energy>100||ttl<=0||now<rememberedAt||typeof occupied!=='boolean') throw Error('Invalid perception');
  const memoryActive=now-rememberedAt<ttl;
  const scores={rest:100-energy,work:occupied?0:energy,wait:occupied?70:0,investigate:memoryActive?45:0};
  return {goal:Object.entries(scores).sort((a,b)=>b[1]-a[1])[0][0],memoryActive,scores};
}
// Optional local model only. No endpoint override, tools, shell, credentials, or paid fallback.
export async function localDraft(role, facts, model, request=fetch) {
  if(!roles.includes(role)||!['narrative','level-architect','director'].includes(role)||!/^[A-Za-z0-9_.:-]{1,80}$/.test(model)) throw Error('Invalid role or model');
  const res=await request('http://127.0.0.1:11434/api/generate',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(30000),body:JSON.stringify({model,stream:false,format:'json',options:{num_predict:250},prompt:'Role: '+role+'. Draft one suggestion using only these facts. Do not invent canon or issue commands. Return JSON with only suggestion (string). Facts: '+JSON.stringify(facts)})});
  if(!res.ok) throw Error('Local model unavailable');
  const raw=await res.text(); if(raw.length>30000) throw Error('Model response too large');
  const data=JSON.parse(raw); const draft=JSON.parse(data.response);
  if(Object.keys(draft).length!==1||typeof draft.suggestion!=='string'||!draft.suggestion.trim()||draft.suggestion.length>1600) throw Error('Invalid draft');
  return {role,suggestion:draft.suggestion,review:'UNREVIEWED_MODEL_TEXT'};
}
export async function runCrew({model=null,request=fetch,canonText}={}) {
  const text=canonText??await readFile(canonUrl,'utf8'), canon=JSON.parse(text), facts=inspectCanon(canon);
  const layout=['#######','#S...E#','#######'];
  const reviewCases=[
    {name:'ordered cargo unlocks gate',pass:gateUnlocked(facts.requiredEvents,facts.requiredEvents)},
    {name:'missing return blocks gate',pass:!gateUnlocked(facts.requiredEvents.slice(0,-1),facts.requiredEvents)},
    {name:'reversed order blocks gate',pass:!gateUnlocked([...facts.requiredEvents].reverse(),facts.requiredEvents)},
    {name:'duplicate event blocks gate',pass:!gateUnlocked([...facts.requiredEvents,facts.requiredEvents[0]],facts.requiredEvents)},
    {name:'layout traversable',pass:reachable(layout)},
    {name:'blocked layout rejected',pass:!reachable(['#######','#S.#.E#','#######'])},
    {name:'memory expiry',pass:!chooseGoal({energy:70,occupied:false,rememberedAt:0,now:10}).memoryActive},
    {name:'player needs rest',pass:chooseGoal({energy:15,occupied:false,rememberedAt:0,now:20}).goal==='rest'}
  ];
  const suggestions=[];
  if(model) for(const role of ['director','narrative','level-architect']) suggestions.push(await localDraft(role,facts,model,request));
  return {schema:'tgg.academy.review-packet.v1',mode:model?'local-model-draft':'deterministic-lab',source:{path:'game/world/story-canon-v1.json',sha256:hash(text)},roles,
    brief:{goal:'Verify original cargo mission order without changing the live game',acceptance:'All ordered journal events required; full native and physical evidence separate'},
    artifacts:{quest:{missionId:facts.missionId,title:facts.title,protagonist:facts.protagonist,requiredEvents:facts.requiredEvents,unlock:facts.gateId},dialogue:{speaker:facts.contact,topic:'cargo-offer',lines:null,status:'WRITING_REVIEW_REQUIRED'},scene:{kind:'abstract-layout-lab',grid:layout,notEngineGeometry:true}},
    npc:chooseGoal({energy:70,occupied:false,rememberedAt:1,now:3}),suggestions,qa:reviewCases,labPassed:reviewCases.every(c=>c.pass),
    handoff:{target:'TGG FLOW / TGG Autonomous Suite',status:'OWNER_REVIEW_REQUIRED',dispatch:false,engineImport:false,approved:false,productionMerge:false,physicalGameplayVerified:false}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const args=process.argv.slice(2);
  if(args.length&&!(args.length===2&&args[0]==='--ollama-model')) {console.error('Usage: node crew.mjs [--ollama-model installed-model]');process.exitCode=2;}
  else try{const result=await runCrew({model:args[1]??null});console.log(JSON.stringify(result,null,2));if(!result.labPassed)process.exitCode=1;}catch(e){console.error(e.message);process.exitCode=1;}
}
