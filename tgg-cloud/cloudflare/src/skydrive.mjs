// Owner-selected files only. No filesystem bridge, background sync, or commands.
export const SKYDRIVE_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>TGG SkyDrive</title><style>
:root{color-scheme:dark;font-family:system-ui,sans-serif;background:#090a0d;color:#eee}*{box-sizing:border-box}body{margin:0}main{max-width:940px;margin:auto;padding:28px 18px}header{display:flex;gap:15px;align-items:center;justify-content:space-between;border-bottom:1px solid #3b3323;padding-bottom:20px}h1{font-size:clamp(28px,6vw,44px);margin:0;color:#eec46a;letter-spacing:-1px}h2{margin-top:0;font-size:19px}.eyebrow{font-size:11px;letter-spacing:2px;color:#bda366;font-weight:bold}p{color:#aaa;line-height:1.5}.card{border:1px solid #302c22;background:#141416;border-radius:18px;padding:20px;margin:18px 0}.badge{background:#212622;color:#9de7aa;border:1px solid #3a523c;border-radius:30px;padding:8px 12px;font-size:12px}.row{display:flex;gap:12px;align-items:center;flex-wrap:wrap}button{font-size:14px;font-weight:700;background:#eec46a;color:#12100c;border:0;border-radius:9px;padding:12px 16px;cursor:pointer}button.secondary{background:#242424;border:1px solid #525252;color:#eee}button:disabled{opacity:.45;cursor:default}input[type=file]{display:block;max-width:100%;margin:15px 0}input[type=checkbox]{accent-color:#eec46a}label{font-size:14px;line-height:1.5}#files{list-style:none;padding:0;margin:0}li{display:flex;justify-content:space-between;gap:12px;align-items:center;border-top:1px solid #2d2d2d;padding:12px 0}li div{min-width:0;overflow-wrap:anywhere}small{color:#aaa;display:block;margin-top:4px}#status{min-height:24px;color:#eec46a;overflow-wrap:anywhere}.danger{color:#f6ba9d}footer{color:#aaa;font-size:12px;line-height:1.5}@media(max-width:450px){header{align-items:flex-start}.badge{max-width:135px}li{flex-wrap:wrap}}
</style></head><body><main><header><div><div class="eyebrow">TRU GO GETTA · PRIVATE WORKSPACE</div><h1>TGG SkyDrive</h1></div><span class="badge" id="identity">Checking access…</span></header>
<p>Share selected TGG project files from your PC or phone. No desktop control, background scan, or automatic upload.</p>
<section class="card"><h2>Share a file</h2><p id="limit">Checking upload limit…</p><input type="file" id="file" disabled><label><input type="checkbox" id="consent" disabled> I selected this file and approve storing it in the private TGG Cloud shelf. It contains no credentials or personal saves.</label><p class="danger">Only share approved project exports, logs or screenshots. Do not select passwords, keys, unreleased personal media or private saves.</p><button id="upload" disabled>Upload selected file</button> <button id="refresh" class="secondary" disabled>Refresh shelf</button><p id="status" role="status" aria-live="polite"></p></section>
<section class="card"><h2>Private file shelf</h2><ul id="files"></ul><small id="count"></small></section>
<footer>Files are stored in the existing access-protected TGG Cloud relay. Downloads are verified against SHA-256 before saving. This screen does not grant any AI or other account additional access.</footer></main>
<script type="module" src="/v1/skydrive.js"></script></body></html>`;
export const SKYDRIVE_JS = `
const HARD = 48*1024*1024;
const el = id => document.getElementById(id);
const state = {ready:false, limit:0, busy:false};
const hex = /^[a-f0-9]{64}$/;
const sdkPath = /^\\/v1\\/artifacts\\/[0-9a-f-]{36}\\/[a-zA-Z0-9._-]{1,100}$/i;
const request = (path, options={}) => fetch(path,{credentials:"same-origin",redirect:"error",cache:"no-store",...options});
const digest = async b => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),v=>v.toString(16).padStart(2,"0")).join("");
const status = message => { el("status").textContent = message; };
const safeName = text => text.normalize("NFKC").replace(/[^a-zA-Z0-9._-]/g,"_").replace(/^\\.+/,"").slice(0,100)||"artifact.bin";
function reflect(){
  const f=el("file").files[0];
  el("file").disabled=!state.ready||state.busy;
  el("consent").disabled=!state.ready||state.busy;
  el("refresh").disabled=!state.ready||state.busy;
  el("upload").disabled=!state.ready||state.busy||!f||f.size<1||f.size>state.limit||!el("consent").checked;
}
function validArtifact(a) { return a && typeof a.downloadPath==="string"&&sdkPath.test(a.downloadPath)&&hex.test(a.sha256||"")&&Number.isInteger(a.size)&&a.size>0&&a.size<=HARD; }
async function json(path, options){const r=await request(path,options);if(!r.ok)throw Error("Request failed ("+r.status+")");return r.json();}
async function list(){
  const data=await json("/v1/artifacts");
  if(!data.ok||!Array.isArray(data.artifacts))throw Error("Unexpected inventory");
  const list=el("files");list.replaceChildren();
  for(const a of data.artifacts){
    const tr=document.createElement("li"), meta=document.createElement("div"), name=document.createElement("strong"), detail=document.createElement("small"), btn=document.createElement("button");
    name.textContent=String(a.filename||"Unnamed artifact");detail.textContent=Number(a.size).toLocaleString()+" bytes · "+(validArtifact(a)?"SHA-256 available":"Verification unavailable");
    meta.append(name,detail);btn.textContent="Verify & download";btn.className="secondary";btn.disabled=!validArtifact(a);btn.addEventListener("click",()=>download(a,btn));tr.append(meta,btn);list.append(tr);
  }
  el("count").textContent=data.artifacts.length+" files"+(data.truncated?" · first page only":"");
}
async function download(a,btn){
  if(state.busy||!validArtifact(a))return;
  state.busy=true;btn.disabled=true;reflect();status("Verifying download…");
  try{
    const head=await request(a.downloadPath,{method:"HEAD"});
    if(!head.ok||head.headers.get("x-tgg-sha256")!==a.sha256||Number(head.headers.get("content-length"))!==a.size)throw Error("Metadata mismatch");
    const r=await request(a.downloadPath);
    if(!r.ok||r.headers.get("x-tgg-sha256")!==a.sha256||Number(r.headers.get("content-length"))!==a.size||!r.body)throw Error("Download metadata mismatch");
    const reader=r.body.getReader(), bytes=new Uint8Array(a.size);let at=0;
    try{for(;;){const {value,done}=await reader.read();if(done)break;if(value.byteLength>bytes.length-at){await reader.cancel();throw Error("Download size exceeded");}bytes.set(value,at);at+=value.byteLength;}}finally{reader.releaseLock();}
    if(at!==a.size||await digest(bytes)!==a.sha256)throw Error("Download checksum mismatch");
    const url=URL.createObjectURL(new Blob([bytes],{type:"application/octet-stream"}));const link=document.createElement("a");link.href=url;link.download=safeName(String(a.filename||"artifact.bin"));document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);status("Checksum verified. Save started.");
  }catch(e){status(e.message+"; nothing saved.");}finally{state.busy=false;btn.disabled=false;reflect();}
}
async function upload(){
  const f=el("file").files[0];
  if(!state.ready||state.busy||!el("consent").checked||!f||f.size<=0||f.size>state.limit)return;
  state.busy=true;reflect();status("Hashing selected file…");
  try{const hash=await digest(await f.arrayBuffer()),filename=safeName(f.name);
    const result=await json("/v1/artifacts",{method:"POST",headers:{"content-type":"application/octet-stream","x-tgg-filename":filename,"x-content-sha256":hash},body:f});
    if(!result.ok||result.artifact?.sha256!==hash||result.artifact?.bytes!==f.size||!sdkPath.test(result.artifact?.downloadPath||""))throw Error("Upload receipt did not match");
    const head=await request(result.artifact.downloadPath,{method:"HEAD"});
    if(!head.ok||head.headers.get("x-tgg-sha256")!==hash||Number(head.headers.get("content-length"))!==f.size)throw Error("Stored proof did not match");
    el("file").value="";el("consent").checked=false;status("Upload verified. Refreshing private shelf…");await list();status("Upload and stored checksum verified.");
  }catch(e){status(e.message+". Check shelf before retrying; upload may have completed.");}finally{state.busy=false;reflect();}
}
el("file").addEventListener("change",()=>{el("consent").checked=false;reflect();});
el("consent").addEventListener("change",reflect);el("upload").addEventListener("click",upload);
el("refresh").addEventListener("click",()=>list().catch(e=>status(e.message)));
(async()=>{try{
  if(!crypto.subtle)throw Error("Secure browser context required");
  const [auth,health]=await Promise.all([json("/v1/identity"),json("/health")]);
  if(!auth.ok||!auth.identity?.email||!health.accessConfigured||!health.storageConfigured||!Number.isInteger(health.uploadLimitBytes)||health.uploadLimitBytes<=0||health.uploadLimitBytes>HARD)throw Error("Private relay is not ready");
  state.limit=health.uploadLimitBytes;el("identity").textContent="Owner access verified";el("limit").textContent="Maximum "+(state.limit/1024**2).toFixed(1)+" MiB per file.";
  await list();state.ready=true;status("Ready.");
}catch(e){el("identity").textContent="Access unavailable";status(e.message);}finally{reflect();}})();
`;
export function skyDriveResponse(path){
  const html=path==="/v1/skydrive";
  return new Response(html?SKYDRIVE_HTML:SKYDRIVE_JS,{headers:{
    "content-type":html?"text/html; charset=utf-8":"text/javascript; charset=utf-8",
    "cache-control":"private, no-store","x-content-type-options":"nosniff",
    "referrer-policy":"no-referrer",
    "content-security-policy":"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
  }});
}
