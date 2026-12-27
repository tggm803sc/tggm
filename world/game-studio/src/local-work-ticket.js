/** One reviewed, non-sensitive Game Studio task; no provider/network call.
 * Wire format matches AI Studio #35 911eb643 local Work Ticket v1. */
export const TICKET_SCHEMA='tgg.local-work-ticket.v1';
const PROJECTS=new Set(['studio','world','music','fixture']),LANES=new Set(['plan','code','test']);
const ID=/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const FIELDS=['expected_evidence','lane','objective','project','schema','task_id'];
const bytes=s=>new TextEncoder().encode(s);
const invalidUnicode=s=>[...s].some(ch=>{const c=ch.codePointAt(0);return c>=0xd800&&c<=0xdfff;});
// Same conservative client-side indicators as the pinned Work Desk importer;
// the Work Desk independently validates again, including stronger server guard.
function likelySecret(s){
 return /(?:\b(?:password|passwd|pwd|api[_-]?key|access[_-]?token|client[_-]?secret|authorization|credential|private[_-]?key|secret|jwt|token)\b\s*[:=]\s*\S+|\bBearer\s+[A-Za-z0-9._-]+|\bgh[pousr]_[A-Za-z0-9_]{20,}|\bgithub_pat_[A-Za-z0-9_]{20,}|\bAKIA[0-9A-Z]{16}|\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}|-----BEGIN [^-]+PRIVATE KEY-----|\b[a-z][a-z0-9+.-]*:\/\/[^:/\s]+:[^@\s/]+@)/i.test(s);
}
export function buildLocalWorkTicket({task,project,lane,objective,expectedEvidence}={}){
 if(!task||typeof task.id!=='string'||!ID.test(task.id))throw Error('Select one production task with a valid ID.');
 if(!PROJECTS.has(project)||!LANES.has(lane))throw Error('Choose the matching Work Desk project and a review lane.');
 for(const value of [objective,expectedEvidence]){
  if(typeof value!=='string'||!value.trim()||value!==value.trim()||[...value].length>500||/[\u0000-\u001f\u007f]/.test(value)||invalidUnicode(value))
    throw Error('Objective and expected evidence must be 1–500 clean text characters each.');
 }
 if([task.id,objective,expectedEvidence].some(likelySecret))throw Error('Possible credential data detected. Remove sensitive content before export.');
 // Never copy owner, definition, full project/board, paths, saves or other tasks.
 const ticket={schema:TICKET_SCHEMA,project,task_id:task.id,lane,objective,expected_evidence:expectedEvidence};
 const canonical=JSON.stringify(Object.fromEntries(FIELDS.map(k=>[k,ticket[k]])));
 if(bytes(canonical).length>6144)throw Error('Canonical ticket exceeds 6 KiB.');
 return Object.freeze({ticket:Object.freeze(ticket),canonical});
}
export async function ticketHash(canonical){
 if(!globalThis.crypto?.subtle)throw Error('Secure SHA-256 is unavailable in this browser. Ticket export held.');
 const digest=await globalThis.crypto.subtle.digest('SHA-256',bytes(canonical));
 return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
}
export function mountLocalWorkTicket({getTasks,root=document}){
 const find=id=>root.getElementById(id),panel=find('local-work-ticket');
 if(!panel)return {refresh(){}};
 const task=find('local-work-ticket-task'),project=find('local-work-ticket-project'),lane=find('local-work-ticket-lane');
 const objective=find('local-work-ticket-objective'),evidence=find('local-work-ticket-evidence'),review=find('local-work-ticket-review');
 const json=find('local-work-ticket-json'),hash=find('local-work-ticket-hash'),copy=find('local-work-ticket-copy'),download=find('local-work-ticket-download'),status=find('local-work-ticket-status');
 let snapshot=null,generation=0,checking=false;
 const selected=()=>{const matches=getTasks().filter(row=>row?.id===task.value);return matches.length===1?matches[0]:null;};
 function controls(){review.disabled=checking||!selected()||!lane.value||!objective.value.trim()||!evidence.value.trim();copy.disabled=download.disabled=checking||!snapshot;}
 function invalidate(){generation++;snapshot=null;json.value='';hash.textContent='No reviewed ticket.';controls();}
 function refresh(){
  const rows=getTasks(),counts=new Map();for(const row of rows)counts.set(row?.id,(counts.get(row?.id)||0)+1);
  task.replaceChildren(new Option('Select exactly one production task',''),...rows.filter(row=>typeof row?.id==='string'&&ID.test(row.id)&&counts.get(row.id)===1&&typeof row.title==='string').map(row=>new Option(row.title,row.id)));
  objective.value=evidence.value='';lane.value='';invalidate();
  status.textContent='Choose one existing task. No task or model is running.';
 }
 task.addEventListener('change',()=>{
  objective.value=selected()?.title?.trim()||'';evidence.value='';lane.value='';invalidate();
  status.textContent='Review the title and manually enter non-sensitive evidence expectations. Owner, definition and other task data are not copied.';
 });
 for(const field of [project,lane,objective,evidence])field.addEventListener('input',()=>{invalidate();status.textContent='Review the current ticket before copying or downloading.';});
 review.addEventListener('click',async()=>{
  if(checking)return;invalidate();const g=generation;checking=true;controls();
  try{
   const prepared=buildLocalWorkTicket({task:selected(),project:project.value,lane:lane.value,objective:objective.value,expectedEvidence:evidence.value});
   const sha256=await ticketHash(prepared.canonical);
   if(g!==generation)return;
   snapshot=Object.freeze({...prepared,sha256});json.value=prepared.canonical;hash.textContent='Canonical SHA-256: '+sha256;
   status.textContent='Reviewed local ticket. Copy or download, then manually paste into matching Astro Work Desk. No provider request or dispatch.';
  }catch(e){if(g===generation)status.textContent=e.message||'Could not review the ticket.';}
  finally{checking=false;controls();}
 });
 copy.addEventListener('click',async()=>{
  if(!snapshot)return;const item=snapshot;
  try{await navigator.clipboard.writeText(item.canonical);if(snapshot===item)status.textContent='Ticket copied locally. No model request.';}
  catch{if(snapshot===item){json.select();status.textContent='Clipboard unavailable. Copy the selected reviewed JSON manually.';}}
 });
 download.addEventListener('click',()=>{
  if(!snapshot)return;
  const url=URL.createObjectURL(new Blob([snapshot.canonical],{type:'application/json'})),a=root.createElement('a');
  a.href=url;a.download='tgg-local-work-ticket.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  status.textContent='Ticket downloaded locally. No model request or dispatch.';
 });
 panel.addEventListener('toggle',()=>{if(!panel.open){objective.value=evidence.value='';task.value=lane.value='';invalidate();}});
 refresh();return {refresh};
}
