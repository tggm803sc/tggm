/* Original local work ticket: one pasted object, one explicit review, one local proposal. */
(function(){
 "use strict";
 const SCHEMA="tgg.local-work-ticket.v1", RECEIPT="tgg.local-work-ticket.receipt.v1";
 const FIELDS=["expected_evidence","lane","objective","project","schema","task_id"];
 const PROJECTS=new Set(["studio","world","music","fixture"]), LANES=new Set(["plan","code","test"]);
 const HASH=/^[0-9a-f]{64}$/, ID=/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
 const bytes=s=>new TextEncoder().encode(s);
 const invalidUnicode=s=>[...s].some(ch=>{const c=ch.codePointAt(0);return c>=0xd800&&c<=0xdfff;});
 // This parser accepts only a flat JSON object with string fields; unlike
 // JSON.parse alone it refuses duplicate keys before preview or inference.
 function flatObject(raw){
  let at=0;
  const ws=()=>{while(/[ \t\n\r]/.test(raw[at]||"")&&at<raw.length)at++;};
  const take=c=>{ws();if(raw[at]!==c)throw Error("Ticket is not a valid six-field JSON object.");at++;};
  const read=()=>{ws();const re=/"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y;re.lastIndex=at;const m=re.exec(raw);if(!m)throw Error("Ticket fields must be JSON strings.");at=re.lastIndex;return JSON.parse(m[0]);};
  const obj=Object.create(null);take("{");ws();
  if(raw[at]!=="}")for(;;){
   const key=read();if(Object.hasOwn(obj,key))throw Error("Duplicate ticket field; review the original JSON.");take(":");obj[key]=read();ws();
   if(raw[at]!==",")break;at++;
  }
  take("}");ws();if(at!==raw.length)throw Error("Paste exactly one JSON object.");return obj;
 }
 function likelySecret(s){
  return /(?:\b(?:password|passwd|pwd|api[_-]?key|access[_-]?token|client[_-]?secret|authorization|credential|private[_-]?key|secret|jwt|token)\b\s*[:=]\s*\S+|\bBearer\s+[A-Za-z0-9._-]+|\bgh[pousr]_[A-Za-z0-9_]{20,}|\bgithub_pat_[A-Za-z0-9_]{20,}|\bAKIA[0-9A-Z]{16}|\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}|-----BEGIN [^-]+PRIVATE KEY-----|\b[a-z][a-z0-9+.-]*:\/\/[^:/\s]+:[^@\s/]+@)/i.test(s);
 }
 function parseTicket(raw, project){
  if(typeof raw!=="string"||!raw.length||bytes(raw).length>8192||invalidUnicode(raw))throw Error("Ticket JSON is limited to 8 KiB of valid UTF-8.");
  const value=flatObject(raw);
  if(Object.keys(value).sort().join(",")!==FIELDS.join(","))throw Error("Ticket must contain only six declared text fields.");
  if(value.schema!==SCHEMA||!PROJECTS.has(value.project)||!LANES.has(value.lane)||!ID.test(value.task_id))throw Error("Invalid ticket schema, project, lane or task ID.");
  if(value.project!==project)throw Error("Ticket does not match the selected Work Desk project.");
  for(const key of ["objective","expected_evidence"]){
   const v=value[key];if(!v.trim()||v!==v.trim()||[...v].length>500||/[\u0000-\u001f\u007f]/.test(v)||invalidUnicode(v))throw Error("Objective and evidence must be 1–500 clean text characters each.");
  }
  if([value.task_id,value.objective,value.expected_evidence].some(likelySecret))throw Error("Possible credential data detected. Remove secrets; nothing has been sent.");
  const canonical=JSON.stringify(Object.fromEntries(FIELDS.map(k=>[k,value[k]])));
  if(bytes(canonical).length>6144)throw Error("Canonical ticket exceeds 6 KiB.");
  return {ticket:Object.freeze({...value}),canonical};
 }
 function validReceipt(data,review,selection){
  const r=data?.ticket_receipt,p=data?.proposal;
  return data?.product==="TGG Local Work Ticket"&&data?.provider==="Ollama (loopback)"&&data?.capability==="completion"&&data?.role==="ticket"&&data?.model===selection.name&&data?.digest===selection.digest&&data?.status==="proposal_only"&&
   ["workspace_modified","commands_executed","tests_executed","persisted"].every(k=>data[k]===false)&&r?.schema===RECEIPT&&r?.ticket_sha256===review.sha&&r?.project===review.ticket.project&&r?.task_id===review.ticket.task_id&&r?.lane===review.ticket.lane&&
   r?.model===selection.name&&r?.model_digest===selection.digest&&r?.scope==="explicit_ticket_only"&&r?.status==="proposal_only"&&r?.claims_verified===false&&typeof p?.answer==="string"&&["steps","checks","risks"].every(k=>Array.isArray(p[k])&&p[k].every(s=>typeof s==="string"));
 }
 async function sha(value){
  const digest=await crypto.subtle.digest("SHA-256",bytes(value));
  return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,"0")).join("");
 }
 function mount(){
  const el=id=>document.getElementById(id),panel=el("localTicketPanel");
  if(!panel)return;
  const project=el("tggQueueProject"),raw=el("localTicketJson"),reviewBtn=el("localTicketReview"),
   refresh=el("localTicketRefresh"),model=el("localTicketModel"),send=el("localTicketSend"),status=el("localTicketStatus"),
   preview=el("localTicketPreview"),result=el("localTicketResult");
  let reviewed=null,inventory=[],generation=0,checking=false,hashing=false,pending=false;
  const current=()=>inventory.find(m=>m.name===model.value);
  function clearResult(){
   result.hidden=true;
   for(const id of ["localTicketReceipt","localTicketAnswer","localTicketSteps","localTicketChecks","localTicketRisks"])el(id).replaceChildren();
  }
  function invalidate(){
   generation++;reviewed=null;preview.hidden=true;el("localTicketPreviewText").textContent="";clearResult();controls();
  }
  function controls(){
   reviewBtn.disabled=hashing||pending||!raw.value.trim();raw.disabled=pending;
   refresh.disabled=checking||pending;model.disabled=checking||pending||!inventory.length;
   send.disabled=checking||hashing||pending||!reviewed||reviewed.ticket.project!==project.value||reviewed.raw!==raw.value||!current();
  }
  function resetModels(){
   inventory=[];model.replaceChildren(new Option("Refresh and select a local model",""));el("localTicketModelMeta").textContent="No exact model selected.";
  }
  function reset(){
   raw.value="";resetModels();invalidate();status.textContent="Paste a non-sensitive work ticket. Nothing is sent automatically.";
  }
  async function request(path,options={}){
   const res=await fetch(path,{...options,redirect:"error",cache:"no-store"});
   const data=await res.json();
   if(!res.ok)throw Error(typeof data.error==="string"?data.error:"Local assistant unavailable.");
   return data;
  }
  raw.addEventListener("input",()=>{invalidate();status.textContent="Review the current ticket before any inference.";});
  reviewBtn.addEventListener("click",async()=>{
   if(pending||hashing)return;
   invalidate();const g=generation,source=raw.value,scope=project.value;hashing=true;controls();
   try{
    const parsed=parseTicket(source,scope),hash=await sha(parsed.canonical);
    if(g!==generation||raw.value!==source||project.value!==scope)return;
    reviewed=Object.freeze({...parsed,sha:hash,raw:source});
    const t=reviewed.ticket;
    el("localTicketPreviewText").textContent="Project: "+t.project+" · Task: "+t.task_id+" · Lane: "+t.lane+"\nObjective: "+t.objective+"\nExpected evidence: "+t.expected_evidence+"\nCanonical SHA-256: "+hash;
    preview.hidden=false;status.textContent="Ticket reviewed in this page. No model request has been made. Select a local model and explicitly generate a proposal.";
   }catch(e){if(g===generation)status.textContent=e.message||"Could not review ticket securely.";}
   finally{hashing=false;controls();}
  });
  refresh.addEventListener("click",async()=>{
   if(checking||pending)return;const g=generation;checking=true;resetModels();clearResult();controls();status.textContent="Checking eligible installed Ollama models…";
   try{
    const data=await request("/api/astro/status/",{signal:AbortSignal.timeout(10000)});
    if(g!==generation)return;
    if(data.provider!=="Ollama (loopback)"||!Array.isArray(data.models))throw Error("Unexpected provider response.");
    if(data.state==="ready")inventory=data.models.filter(m=>typeof m.name==="string"&&typeof m.digest==="string"&&HASH.test(m.digest));
    model.append(...inventory.map(m=>new Option(m.name,m.name)));
    status.textContent=data.message||"No eligible local model. No cloud fallback.";
   }catch{if(g===generation)status.textContent="Local model unavailable. No cloud fallback.";}
   finally{checking=false;controls();}
  });
  model.addEventListener("change",()=>{
   clearResult();const choice=current();el("localTicketModelMeta").textContent=choice?choice.name+" · SHA-256 "+choice.digest:"No exact model selected.";
   controls();
  });
  send.addEventListener("click",async()=>{
   const selection=current(),item=reviewed,g=generation;
   if(pending||checking||hashing||!selection||!item||item.ticket.project!==project.value||item.raw!==raw.value)return;
   pending=true;clearResult();controls();status.textContent="Waiting for the explicitly selected installed model…";
   try{
    const data=await request("/api/astro/propose/",{method:"POST",headers:{"Content-Type":"application/json"},signal:AbortSignal.timeout(200000),
     body:JSON.stringify({model:selection.name,role:"ticket",project:item.ticket.project,ticket_json:item.raw,ticket_sha256:item.sha,model_digest:selection.digest})});
    if(g!==generation||reviewed!==item||project.value!==item.ticket.project)return;
    if(!validReceipt(data,item,selection))throw Error("Local proposal did not match the reviewed ticket and exact model.");
    const r=data.ticket_receipt,p=data.proposal;
    el("localTicketReceipt").textContent=r.project+" · "+r.task_id+" · "+r.lane+" · Ticket SHA-256 "+r.ticket_sha256+" · "+r.model+" · Model SHA-256 "+r.model_digest+" · proposal only; claims not verified.";
    el("localTicketAnswer").textContent=p.answer;
    for(const [id,name] of [["localTicketSteps","steps"],["localTicketChecks","checks"],["localTicketRisks","risks"]]){
     el(id).replaceChildren(...p[name].map(s=>{const li=document.createElement("li");li.textContent=s;return li;}));
    }
    result.hidden=false;status.textContent="Local proposal received. No execution or test verification.";
   }catch(e){if(g===generation){resetModels();status.textContent=(e.message||"Local proposal unavailable.")+" No cloud fallback.";}}
   finally{pending=false;controls();}
  });
  project.addEventListener("change",reset);
  el("tggQueue").addEventListener("close",reset);
  panel.addEventListener("toggle",()=>{if(!panel.open)reset();});
  controls();
 }
 if(typeof module==="object"&&module.exports)module.exports={parseTicket,validReceipt,SCHEMA};
 if(typeof document!=="undefined"){if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();}
})();
