#!/usr/bin/env node
/* TGG Coder direct-local runner. No dependencies; no Codex configuration or game changes. */
import { mkdir, stat, lstat, realpath, readFile, writeFile, copyFile, readdir, unlink, rmdir, rename } from 'node:fs/promises';
import { constants } from 'node:fs';
import { homedir } from 'node:os';
import { resolve, join, parse as parsePath } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { parseArgs } from 'node:util';

const VERSION = '1.0.0';
export const LOCAL_MODELS = ['qwen2.5-coder:7b', 'qwen3.5:4b'];
const BASE = 'http://127.0.0.1:11434';
const SMOKE = 'TGG Studio Coder Online';
const INSTRUCTIONS = 'You are TGG Studio Coder. Give concise, reviewable coding suggestions. Never claim execution or test proof. Preserve Jordan (nickname Local), existing saves, port 4173 and private music. Do not request credentials or private files.';
const wait = ms => new Promise(r => setTimeout(r, ms));
const runFile = promisify(execFile);
const fail = message => { throw new Error(message); };

export function makeApi(base = BASE) {
  const u = new URL(base);
  if (u.protocol !== 'http:' || u.hostname !== '127.0.0.1' || u.username || u.password || u.pathname !== '/' || u.search || u.hash) fail('Only local loopback Ollama is supported.');
  return async (route, body, timeout = 10000) => {
    if (!['/api/version','/api/tags','/api/show','/api/ps','/api/chat'].includes(route)) fail('Unexpected Ollama API route refused.');
    let response;
    try {
      response = await fetch(new URL(route, u), { method: body === undefined ? 'GET' : 'POST',
        headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(timeout), redirect: 'error' });
    } catch (e) {
      fail(`Local Ollama ${route} unavailable or timed out (${e.name}). Start Ollama normally if it is not running.`);
    }
    if (!response.ok) fail(`Local Ollama ${route} returned HTTP ${response.status}. Inspect local Ollama status; do not raise context blindly.`);
    try { return await response.json(); } catch { fail(`Local Ollama ${route} did not return valid JSON.`); }
  };
}
function checkModel(model) { if (!LOCAL_MODELS.includes(model)) fail(`Choose an installed local model: ${LOCAL_MODELS.join(' or ')}.`); }
function modelList(result) { if (!Array.isArray(result?.models)) fail('Ollama model list malformed; refusing inference.'); return result.models; }
function named(entry, model) { return entry?.name === model || entry?.model === model; }
function remote(entry) { return Boolean(entry?.remote_model || entry?.remote_host || entry?.details?.remote_model || entry?.details?.remote_host); }
async function modelDetails(api, model) {
  checkModel(model);
  const installed = modelList(await api('/api/tags')).find(v => named(v, model));
  if (!installed || remote(installed)) fail(`${model} is not confirmed as an installed local model. No pull or cloud fallback was attempted.`);
  const show = await api('/api/show', { model });
  if (remote(show)) fail('Remote model detected; refusing inference.');
  const context = Object.entries(show.model_info ?? {}).filter(([k,v]) => k.endsWith('.context_length') && Number.isSafeInteger(v) && v > 0).map(([,v]) => v);
  return { model, architectureContext: context.length ? Math.max(...context) : null, quantization: show.details?.quantization_level ?? null };
}
function privatePath(path) { return /(?:^|[\\/])world[\\/]public[\\/]music(?:[\\/]|$)/i.test(path); }
async function statePath(dir) {
  if (!dir) fail('Set --state-dir to the EXISTING shared Studio QA receipt directory (or TGG_CONSOLE_STATE_DIR). Never create a substitute lock directory.');
  if (privatePath(dir)) fail('Private music path refused.');
  const canonical = await realpath(resolve(dir));
  if (canonical === parsePath(canonical).root || privatePath(canonical) || !(await stat(canonical)).isDirectory()) fail('Invalid shared QA state directory.');
  return canonical;
}
export async function claimLane(dir, model) {
  const lock = join(await statePath(dir), 'gpu-lane.lock');
  const lease = randomUUID();
  try { await mkdir(lock); } catch (e) {
    if (e.code === 'EEXIST') fail('GPU lane busy or unverified. Do not remove a lock belonging to another job.');
    fail(`GPU lane cannot be acquired (${e.code ?? 'unknown'}).`);
  }
  const metadata = join(lock, `${lease}.json`);
  const owner = { owner: 'tgg-coder-local', lease, pid: process.pid, model, startedAt: new Date().toISOString(), version: VERSION };
  try { await writeFile(metadata, JSON.stringify(owner, null, 2), { flag: 'wx', mode: 0o600 }); }
  catch { fail(`GPU lane metadata write failed; retained ${lock} for owner inspection.`); }
  return { lock, async release() {
    try {
      const info = await lstat(lock); if (!info.isDirectory() || info.isSymbolicLink()) return false;
      const files = await readdir(lock); if (files.length !== 1 || files[0] !== `${lease}.json`) return false;
      const read = JSON.parse(await readFile(metadata, 'utf8'));
      if (read.lease !== lease || read.owner !== owner.owner || read.pid !== owner.pid) return false;
      await unlink(metadata); await rmdir(lock); return true;
    } catch { return false; }
  } };
}
async function laneState(dir) {
  if (!dir) return 'unconfigured';
  let canonical;
  try { canonical = await statePath(dir); } catch { return 'unverified'; }
  try { await lstat(join(canonical,'gpu-lane.lock')); return 'held-or-unverified'; }
  catch (e) { return e.code === 'ENOENT' ? 'unclaimed (cooperating runners only)' : 'unverified'; }
}
async function gpuName() {
  try {
    const { stdout } = await runFile('nvidia-smi', ['--query-gpu=name', '--format=csv,noheader'], { timeout: 4000, windowsHide: true, maxBuffer: 8192 });
    return stdout.trim().split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  } catch { return []; }
}
function count(n) { return Number.isSafeInteger(n) && n >= 0 ? n : null; }
export async function status({ api = makeApi(), dir, model = LOCAL_MODELS[0] } = {}) {
  checkModel(model);
  const [v, tags, ps, lane, gpus] = await Promise.all([api('/api/version'), api('/api/tags'), api('/api/ps'), laneState(dir), gpuName()]);
  const installed = modelList(tags).filter(x=>LOCAL_MODELS.some(n=>named(x,n))&&!remote(x));
  const metadata = await Promise.all(LOCAL_MODELS.filter(n=>installed.some(x=>named(x,n))).map(n=>modelDetails(api,n)));
  return { version: VERSION, ollama: v.version ?? null, installed: metadata, selected: model,
    loaded: modelList(ps).map(x=>({ model: x.name ?? x.model ?? 'unknown', vramBytes: count(x.size_vram), context: count(x.context_length) })),
    gpus, lane, note:'Read-only status. A listed GPU does not prove model inference or idle state.' };
}
export async function infer({ api = makeApi(), dir, legacyDir, model = LOCAL_MODELS[0], confirmIdle = false, verify = false, prompt,
  waitFn = wait, gpuFn = gpuName, output = console.log } = {}) {
  checkModel(model);
  if (!confirmIdle) fail('Confirm F8, Chromium, Unreal and other GPU work are stopped before using --confirm-idle.');
  const question = verify ? `Reply with exactly: ${SMOKE}` : prompt;
  if (typeof question !== 'string' || !question.trim() || Buffer.byteLength(question,'utf8') > 4096) fail('Supply one nonempty prompt of at most 4096 UTF-8 bytes. No automatic project/file upload.');
  const details = await modelDetails(api, model);
  const context = Math.min(8192, details.architectureContext ?? 8192);
  if (context < 4096) fail('Model context is too small for this runner.');
  if (Buffer.byteLength(question,'utf8') > context - 2048) fail('Prompt too large for the declared context. Split it into smaller requests.');
  const lease = await claimLane(dir, model);
  let sent = false, completed = false, safeRelease = false, answer, receipt;
  try {
    if (legacyDir) {
      const legacy = await laneState(legacyDir);
      // The legacy directory is optional, but a present/unreadable lock is not assumed idle.
      let exists = true;
      try { await lstat(legacyDir); } catch(e) { if(e.code==='ENOENT') exists=false; else throw e; }
      if (exists && !legacy.startsWith('unclaimed')) fail('Legacy Connect GPU lane is held or unverified; no model request made.');
    }
    if (modelList(await api('/api/ps')).length !== 0) fail('Ollama already has a model loaded. Wait for it to unload naturally; no model was stopped.');
    sent = true;
    const result = await api('/api/chat', { model, messages: [{ role: 'system', content: INSTRUCTIONS }, { role:'user',content:question }],
      stream:false, keep_alive:'15s', options:{num_ctx:context,num_predict:verify?48:768,temperature:0.2},
      ...(model==='qwen3.5:4b'?{think:false}:{}) }, 120000);
    if (result?.done !== true || typeof result?.message?.content !== 'string' || (result.model && result.model !== model)) fail('Ollama did not return a complete response for the requested model.');
    completed = true;
    answer = result.message.content.trim();
    const loaded = modelList(await api('/api/ps')).find(x=>named(x,model));
    const gpu = await gpuFn();
    const vramBytes = count(loaded?.size_vram), totalBytes = count(loaded?.size);
    const gpuProven = vramBytes !== null && vramBytes > 0;
    receipt = { type:verify?'local-smoke':'local-response',model,at:new Date().toISOString(),promptTokens:count(result.prompt_eval_count),generatedTokens:count(result.eval_count),
      requestedContext:context,observedContext:count(loaded?.context_length),gpuNames:gpu,vramBytes,totalBytes,
      gpuOffload:gpuProven?(totalBytes!==null&&vramBytes>=totalBytes?'full':'partial-or-unverified'):'unverified-or-CPU',
      exactSmokeReply:verify?answer===SMOKE:undefined,finishReason:result.done_reason??null };
    // Keep the reservation until the short-lived model has actually unloaded.
    for (let i=0;i<=16;i++) {
      if (modelList(await api('/api/ps')).length === 0) { safeRelease = true; break; }
      if (i<16) await waitFn(2000);
    }
    if (!safeRelease) fail('Model still loaded after the bounded wait. GPU lane retained for safe owner inspection.');
  } finally {
    // A failed/timed-out inference is ambiguous: retain the lane instead of opening a race.
    if (!sent || (completed && safeRelease)) {
      if (!await lease.release()) fail(`Cannot verify ownership/release of ${lease.lock}; leave the lane blocked.`);
    } else {
      output(`GPU lane RETAINED at ${lease.lock}; no automatic stale-lock deletion. Verify Ollama and Studio processes before recovering.`);
    }
  }
  output(JSON.stringify(receipt,null,2));
  if (verify) {
    if (!receipt.exactSmokeReply) fail('Ollama responded, but exact smoke text did not match.');
    if (receipt.vramBytes > 0 && receipt.gpuNames.length === 1 && /RTX 4060\b/i.test(receipt.gpuNames[0])) output('TGG Studio Coder RTX 4060 Online (observed Ollama GPU allocation; lane released).');
    else output('TGG Studio Coder responding locally; RTX 4060 inference not verified.');
  } else { output(answer); if (receipt.finishReason==='length') output('[Output limit reached; ask for the next small section.]'); }
  return receipt;
}

async function install() {
  const source = fileURLToPath(import.meta.url), folder = join(homedir(),'.tgg'), dest = join(folder,'tgg-coder.mjs');
  await mkdir(folder,{recursive:true});
  const norm = p => process.platform==='win32'?p.toLowerCase():p;
  if ((await lstat(folder)).isSymbolicLink() || norm(await realpath(folder)) !== norm(resolve(folder))) fail('Unexpected redirected .tgg directory. Install manually after checking it.');
  if (resolve(source) === resolve(dest)) { console.log(`Already installed: ${dest}`); return; }
  const bytes = await readFile(source);
  let old = false;
  try { const info=await lstat(dest); if (!info.isFile()||info.isSymbolicLink()) fail('Existing runner is not an ordinary file.'); old=true; }
  catch(e) { if(e.code!=='ENOENT') throw e; }
  if (old) {
    if ((await readFile(dest)).equals(bytes)) { console.log(`Already installed: ${dest}`); return; }
    const backup = join(folder,`tgg-coder.backup-${new Date().toISOString().replace(/[:.]/g,'-')}-${randomUUID()}.mjs`);
    await copyFile(dest,backup,constants.COPYFILE_EXCL); console.log(`Previous runner backed up: ${backup}`);
  }
  const temp = join(folder,`.tgg-coder-install-${randomUUID()}.tmp`);
  try { await writeFile(temp,bytes,{flag:'wx',mode:0o600}); await rename(temp,dest); }
  catch (e) { await unlink(temp).catch(()=>{}); throw e; }
  console.log(`Installed: ${dest}\nCodex config, local models and game scripts left untouched. No inference started.`);
}
// Local-only audit: output only selected booleans and backup filenames, never config or script text.
async function audit() {
  const root=homedir(), codex=join(root,'.codex');
  const selected=async(path,checks)=>{
    try {
      const info=await lstat(path); if(!info.isFile()||info.isSymbolicLink()||info.size>1024*1024) return {present:true,inspected:false};
      const text=await readFile(path,'utf8'); return {present:true,inspected:true,...Object.fromEntries(Object.entries(checks).map(([key,regex])=>[key,regex.test(text)]))};
    } catch(e) { return e.code==='ENOENT'?{present:false}:{present:null,inspected:false}; }
  };
  const configChecks={ollamaProvider:/^\s*model_provider\s*=\s*["']ollama["']/m,studioAlias:/^\s*model\s*=\s*["']tgg-studio-coder(?::latest)?["']/m,unrestrictedSandbox:/^\s*sandbox_mode\s*=\s*["']danger-full-access["']/m,neverApproval:/^\s*approval_policy\s*=\s*["']never["']/m};
  const launchChecks={usesTggProfile:/--profile\s+tgg\b/i,usesCodex:/\bcodex(?:\.exe)?\s+exec\b/i};
  let backupNames=[]; try { backupNames=(await readdir(codex)).filter(x=>/(?:config.*(?:bak|backup|old|save)|(?:bak|backup|old|save).*config)/i.test(x)).slice(0,30); }catch{}
  console.log(JSON.stringify({audit:'read-only; config values or secrets are not printed',globalConfig:await selected(join(codex,'config.toml'),configChecks),tggProfile:await selected(join(codex,'tgg.config.toml'),configChecks),gameController:await selected(join(root,'tgg_codex_game_ctrl.ps1'),launchChecks),qaLoop:await selected(join(root,'tgg_codex_qa_loop.ps1'),launchChecks),possibleConfigBackups:backupNames,note:'No changes made. Inspect a verified backup before restoring any overwritten config or launch script.'},null,2));
}
async function main() {
  const {values} = parseArgs({options:{help:{type:'boolean'},install:{type:'boolean'},status:{type:'boolean'},audit:{type:'boolean'},verify:{type:'boolean'},ask:{type:'string'},model:{type:'string',default:LOCAL_MODELS[0]},'state-dir':{type:'string'},'confirm-idle':{type:'boolean'}},strict:true,allowPositionals:false});
  if(values.help) { console.log('TGG Coder direct-local\n--install | --status | --audit | --verify | --ask "question"\nInference requires --state-dir "existing shared QA directory" (or TGG_CONSOLE_STATE_DIR) and --confirm-idle.\nOptional --model qwen2.5-coder:7b or qwen3.5:4b. No tools, game control, file reads or cloud fallback.'); return; }
  const modes=[values.install,values.status,values.audit,values.verify,values.ask!==undefined].filter(Boolean).length;
  if(modes>1) fail('Use one mode at a time.');
  if(values.install) return install();
  if(values.audit) return audit();
  const dir=values['state-dir']??process.env.TGG_CONSOLE_STATE_DIR??(process.platform==='win32'?join(homedir(),'.tgg','qa-state'):undefined);
  const legacyDir=process.platform==='win32'?join(homedir(),'.tgg','platform','connect'):undefined;
  if(values.verify||values.ask!==undefined) return infer({dir,legacyDir,model:values.model,confirmIdle:values['confirm-idle'],verify:values.verify,prompt:values.ask});
  console.log(JSON.stringify({...await status({dir,model:values.model}),legacyLane:legacyDir?await laneState(legacyDir):'not applicable'},null,2));
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  main().catch(e=>{console.error(`TGG CODER BLOCKED: ${e.message}`);process.exitCode=1;});
}
