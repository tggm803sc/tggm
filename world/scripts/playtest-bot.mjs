import { spawn, execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile, rename, rm, stat, open } from 'node:fs/promises';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'http://127.0.0.1:4173/world.html';
const TRACK = 'sequence-01-chester-to-silent-mission-and-continue';
const KEY = 'digital-mindset-touch';
const SHA = /^[0-9a-f]{40}$/;
async function json(path) {
  try { return JSON.parse(await readFile(path, 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
async function save(path, value) {
  const temp = path + '.' + process.pid + '.tmp';
  await writeFile(temp, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
  await rename(temp, path);
}
export function accepts(build, receipt) {
  if (!SHA.test(build) || receipt?.buildRef !== build || receipt?.base !== BASE+'?mission-preview=digital-mindset' ||
      receipt?.route !== TRACK || receipt?.input !== 'touch' || receipt?.passed !== true ||
      receipt?.normalControlsOnly !== true || receipt?.debugTeleportUsed !== false ||
      receipt?.physicalAndroid !== false || !Array.isArray(receipt?.failures) ||
      receipt.failures.length !== 0 || !Array.isArray(receipt?.steps)) return false;
  const ordered=['sequence01:maya-invite-gps-from-chester','sequence01:gps-local-studio-808',
    'sequence01:studio-row-parked-on-foot','sequence01:studio-door','sequence01:studio-808-entered',
    'sequence01:silent-session-saved','sequence01:silent-session-restored'];
  let i=-1;
  for (const name of ordered) {
    const next=receipt.steps.findIndex((row,pos)=>pos>i&&row.name===name);
    if (next<0) return false;
    i=next;
    const row=receipt.steps[i];
    if(name==='sequence01:studio-door' && !/^Press E to enter Studio 808 · Digital Mindset$/i.test(row.prompt))return false;
    if(name.endsWith('session-saved')||name.endsWith('session-restored')) {
      if(row.title!=='Jordan · Digital Mindset'||row.artist!=='Yung Superstar'||row.cue!==36||row.direction!=='raw')return false;
    }
  }
  return true;
}
async function tryLock(path) {
  try { return await open(path, 'wx', 0o600); }
  catch (e) {
    if(e.code!=='EEXIST')throw e;
    const owner=await json(path).catch(()=>null);
    if(!Number.isSafeInteger(owner?.pid)||owner.pid<1) return null;
    try { process.kill(owner.pid,0); return null; }
    catch (err) { if(err.code!=='ESRCH')return null; }
    const recovery=path+'.recovery';
    let gate;
    try {gate=await open(recovery,'wx',0o600);}
    catch(err){if(err.code==='EEXIST')return null;throw err;}
    try {
      const again=await json(path).catch(()=>null);
      if(again?.pid!==owner.pid||again?.started!==owner.started)return null;
      await rm(path,{force:true});
      try {return await open(path,'wx',0o600);}
      catch(err){if(err.code==='EEXIST')return null;throw err;}
    } finally {await gate.close();await rm(recovery,{force:true});}
  }
}
export async function resume({ build, dir, execute }) {
  if(!SHA.test(build))throw Error('A full build commit is required.');
  const folder=join(dir,build,KEY), lock=join(folder,'bot.lock');
  await mkdir(folder,{recursive:true,mode:0o700});
  const handle=await tryLock(lock);
  if(!handle)return {status:'busy',build,route:KEY};
  try {
    await handle.writeFile(JSON.stringify({pid:process.pid,started:Date.now()}));
    const file=join(folder,'status.json'), old=await json(file);
    if(old?.build===build && old.status==='passed' && Number.isSafeInteger(old.attempt) && old.attempt>0 &&
       accepts(build,await json(join(folder,'attempt-'+old.attempt,'batch17-acceptance.json')))) return old;
    if(old?.build===build && old.status==='blocked')return old;
    const attempt=(Number.isInteger(old?.attempt)?old.attempt:0)+1;
    const evidence=join(folder,'attempt-'+attempt);
    await mkdir(evidence,{mode:0o700});
    const status={build,route:KEY,attempt,evidence,status:'running'};
    await save(file,status);
    let problem=null;
    try { await execute(evidence); } catch(e) { problem=String(e.message??e); }
    let receipt;
    try { receipt=await json(join(evidence,'batch17-acceptance.json')); }
    catch { problem ??= 'Unreadable evidence'; }
    const accepted=!problem&&accepts(build,receipt);
    const checkpoints=Array.isArray(receipt?.steps)?receipt.steps:[];
    let screenshot=null;
    for (const name of ['acceptance-failure.png','digital-mindset-saved.png','studio-808-interior.png','studio-808-parking.png']) {
      if(await stat(join(evidence,name)).then(x=>x.isFile(),()=>false)) {screenshot=name;break;}
    }
    const result={...status,status:accepted?'passed':'blocked',checkpoint:checkpoints.at(-1)?.name??null,
      screenshot,next:accepted?'vault-handoff':null,problem:accepted?null:problem??'Missing or mismatched proof'};
    await save(file,result);
    return result;
  } finally {
    await handle.close();
    await rm(lock,{force:true});
  }
}
function execute(build) {
  function awaitExit(child, timeout) {
    return new Promise((ok,fail)=>{
      const timer=setTimeout(()=>{child.kill();fail(Error('Playtest timed out.'));},timeout);
      child.once('error',e=>{clearTimeout(timer);fail(e);});
      child.once('exit',code=>{clearTimeout(timer);code===0?ok():fail(Error('Playtest process exited '+code));});
    });
  }
  return async evidence=>{
    const env=Object.fromEntries(Object.entries(process.env).filter(([name])=>!name.startsWith('TGG_')));
    // Use server ownership and an actual HTML response, never a CLI banner.
    const { preview } = await import('vite');
    const server=await preview({
      root, preview:{host:'127.0.0.1',port:4173,strictPort:true},
    });
    try {
      const address=server.httpServer.address();
      if(!address||typeof address==='string'||address.address!=='127.0.0.1'||address.port!==4173) {
        throw Error('Preview did not bind the bot-owned loopback address.');
      }
      const response=await fetch(BASE,{redirect:'error',signal:AbortSignal.timeout(20000)});
      if(!response.ok||!response.headers.get('content-type')?.includes('text/html')) {
        throw Error('Built world.html not available from the bot-owned preview: '+response.status);
      }
      const html=await response.text();
      if(!/<html(?:\s|>)/i.test(html))throw Error('The preview did not serve a built HTML document.');
      console.log('TGG BOT preview ready',BASE);
      const child=spawn(process.execPath,[join(root,'scripts/acceptance-continuous.mjs'),BASE],{
        cwd:root,stdio:'inherit',env:{...env,GITHUB_SHA:build,TGG_INPUT:'touch',
          TGG_SEQUENCE_01_STUDIO_808:'1',TGG_SEQUENCE_01_GPS:'1',TGG_SEQUENCE_01_MINDSET:'1',TGG_EVIDENCE_DIR:evidence},
      });
      await awaitExit(child,35*60*1000);
    } finally {
      await new Promise(resolve=>{
        server.httpServer.close(resolve);
        server.httpServer.closeAllConnections?.();
      });
    }
  };
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const build=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
  if(process.env.GITHUB_SHA&&process.env.GITHUB_SHA!==build)throw Error('Checkout does not match the requested hosted build.');
  const dir=resolve(process.env.TGG_PLAYTEST_BOT_DIR||join(root,'node_modules','.cache','tgg-playtest-bot'));
  const result=await resume({build,dir,execute:execute(build)});
  console.log('TGG BOT',JSON.stringify(result));
  if(result.status!=='passed')process.exitCode=result.status==='busy'?2:1;
}
