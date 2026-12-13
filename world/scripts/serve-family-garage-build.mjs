import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { lstat, mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUILD_PATH, PREVIEW_PREFIX, createGarageBuildService } from '../src/production/family-garage-build.mjs';

const LOOPBACK = '127.0.0.1';
const STUDIO_PREFIX = '/game-studio/';
const TYPES = new Map(Object.entries({
  '.html':'text/html; charset=utf-8', '.js':'application/javascript', '.mjs':'application/javascript',
  '.css':'text/css', '.json':'application/json', '.png':'image/png', '.webp':'image/webp', '.svg':'image/svg+xml',
  '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.glb':'model/gltf-binary', '.gltf':'model/gltf+json',
  '.wasm':'application/wasm', '.woff2':'font/woff2', '.wav':'audio/wav', '.mp3':'audio/mpeg',
}));
function json(res, code, result) {
  res.writeHead(code, {'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(JSON.stringify(result));
}
async function sendFile(res, root, tail) {
  // No path escapes, directories, dotfiles or permissive HTML fallback.
  if (!tail || !tail.split('/').every(x => /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(x))) {
    return json(res,404,{state:'blocked',message:'File not found.'});
  }
  try {
    const path = await realpath(join(root,tail));
    const back = relative(root,path);
    if (!back || back === '..' || back.startsWith('..'+sep) || resolve(root,back) !== path) throw Error();
    const metadata = await lstat(path);
    if (!metadata.isFile()) throw Error();
    res.writeHead(200, {'Content-Type':TYPES.get(extname(path)) || 'application/octet-stream',
      'Content-Length':metadata.size,'Cache-Control':'no-store','Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff'});
    const stream = createReadStream(path);
    stream.on('error',()=>res.destroy());
    stream.pipe(res);
  } catch {
    if (!res.headersSent) json(res,404,{state:'blocked',message:'File not found.'});
    else res.destroy();
  }
}
async function body(req) {
  let size=0;
  const chunks=[];
  for await (const chunk of req) {
    size+=chunk.length;
    if (size>256) return null;
    chunks.push(chunk);
  }
  try { return new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)); }
  catch { return null; }
}
export function createLocalGarageServer({studioRoot, build, sourceCommit}) {
  const jobs=createGarageBuildService({build,sourceCommit});
  const server=createServer({requestTimeout:10000,headersTimeout:5000},async(req,res)=>{
    const address=server.address();
    const expected=address && address.address===LOOPBACK ? LOOPBACK+':'+address.port : '';
    if (!expected || req.socket.remoteAddress!==LOOPBACK || req.headers.host!==expected) {
      return json(res,403,{state:'blocked',message:'Use the exact local Studio address.'});
    }
    const sameOrigin=req.headers.origin==='http://'+expected &&
      (!req.headers['sec-fetch-site'] || req.headers['sec-fetch-site']==='same-origin');
    if (req.url===BUILD_PATH) {
      if (req.method!=='POST') return json(res,405,{state:'blocked',message:'POST required.'});
      if (!sameOrigin ||
          !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']||'') ||
          req.headers['transfer-encoding'] ||
          !/^[1-9][0-9]{0,2}$/.test(req.headers['content-length']||'') ||
          Number(req.headers['content-length'])>256) {
        return json(res,403,{state:'blocked',message:'A bounded same-origin JSON request is required.'});
      }
      try {
        const result=jobs.start(await body(req));
        return json(res,result.code,result.result);
      } catch { return json(res,400,{state:'blocked',message:'Invalid build request.'}); }
    }
    const statusMatch=/^\/__tgg\/studio\/build\/([A-Za-z0-9_-]{16,64})$/.exec(req.url||'');
    if (statusMatch) {
      if (req.method==='GET') {
        if ((req.headers.origin || req.headers['sec-fetch-site']) &&
            ((req.headers.origin && req.headers.origin!=='http://'+expected) ||
            (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin'))) {
          return json(res,403,{state:'blocked',message:'Use the exact local Studio origin.'});
        }
        const found=jobs.status(statusMatch[1]);return json(res,found.code,found.result);
      }
      if (req.method==='DELETE') {
        if (!sameOrigin || req.headers['transfer-encoding'] ||
            (req.headers['content-length'] && req.headers['content-length']!=='0')) {
          return json(res,403,{state:'blocked',message:'A same-origin cancellation without a body is required.'});
        }
        const cancelled=jobs.cancel(statusMatch[1]);return json(res,cancelled.code,cancelled.result);
      }
      return json(res,405,{state:'blocked',message:'GET or DELETE required.'});
    }
    if (req.method!=='GET') return json(res,405,{state:'blocked',message:'GET required.'});
    const path=(req.url || '').split('?')[0];
    if (path==='/') {
      res.writeHead(302,{'Location':STUDIO_PREFIX+'index.html'});return res.end();
    }
    if (path.startsWith(STUDIO_PREFIX)) return sendFile(res,studioRoot,path.slice(STUDIO_PREFIX.length));
    if (path.startsWith(PREVIEW_PREFIX) && jobs.artifact) return sendFile(res,jobs.artifact,path.slice(PREVIEW_PREFIX.length));
    return json(res,404,{state:'blocked',message:'Local preview is not ready.'});
  });
  server.stopGarageBuild=()=>jobs.stop();
  return server;
}

const GARAGE_TESTS=Object.freeze(['test/family-garage-build.test.js','test/world-family-home-garage.test.js',
  'test/world-family-home-garage-apron.test.js','test/world-home-garage-drive.test.js']);
function envForFixedTools() {
  const env={};
  for (const k of ['PATH','Path','SystemRoot','WINDIR','TEMP','TMP','TMPDIR','HOME','USERPROFILE','LANG']) if (process.env[k]) env[k]=process.env[k];
  return {...env, TGG_COOP:'0', CI:'1', GIT_OPTIONAL_LOCKS:'0'};
}
const gitRead=(root,...args)=>execFileSync('git',['--no-optional-locks','-C',root,...args],{
  timeout:30000,maxBuffer:220*1024*1024,windowsHide:true,env:envForFixedTools(),
});
async function fixedNode(project,label,args,ms) {
  console.info('[local garage build] '+label);
  await new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,args,{cwd:project,env:envForFixedTools(),windowsHide:true,stdio:'ignore'});
    const timeout=setTimeout(()=>child.kill(),ms);
    child.once('error',()=>{clearTimeout(timeout);reject(new Error(label+' could not start'));});
    child.once('exit',(code)=>{clearTimeout(timeout);code===0?resolve():reject(new Error(label+' failed or timed out'));});
  });
}
async function launch() {
  if (process.argv.length!==2) throw Error('No command-line arguments are supported.');
  const world=dirname(dirname(fileURLToPath(import.meta.url)));
  const repo=String(gitRead(world,'rev-parse','--show-toplevel')).trim();
  if (String(gitRead(repo,'status','--porcelain','--untracked-files=no')).trim()) throw Error('Use a clean reviewed checkout.');
  const sourceCommit=String(gitRead(repo,'rev-parse','HEAD')).trim();
  if (!/^[a-f0-9]{40}$/.test(sourceCommit)) throw Error('Cannot identify the reviewed source.');
  const tree=String(gitRead(repo,'ls-tree','-lr',sourceCommit,'world'));
  if (/(?:^|\n)(?!100(?:644|755) blob )\d{6}\s/.test(tree)) throw Error('The build source cannot contain links or submodules.');
  const deps=await realpath(join(world,'node_modules'));
  await lstat(join(deps,'vite','bin','vite.js'));
  const scratch=await realpath(tmpdir()), work=await mkdtemp(join(scratch,'tgg-garage-preview-'));
  const removeScratch=async()=>{
    const p=await realpath(work);
    if (dirname(p)!==scratch || !p.startsWith(join(scratch,'tgg-garage-preview-'))) throw Error('Temporary directory identity changed');
    await rm(p,{recursive:true,force:true});
  };
  try {
    const src=gitRead(repo,'archive','--format=tar',sourceCommit,'world');
    const unpack=spawnSync('tar',['-xf','-','-C',work],{input:src,timeout:30000,windowsHide:true,env:envForFixedTools()});
    if (unpack.status!==0) throw Error('Cannot materialize the isolated candidate (system tar required).');
    const project=join(work,'world');
    await symlink(deps,join(project,'node_modules'),process.platform==='win32'?'junction':'dir');
    const studioRoot=await realpath(join(project,'game-studio'));
    const server=createLocalGarageServer({studioRoot,sourceCommit,async build({signal,checkpoint}){
      try {
        checkpoint('testing');
        await fixedNode(project,'Run fixed Family Garage regressions',['--test',...GARAGE_TESTS],60000);
        checkpoint('runtime');
        await fixedNode(project,'Compile existing offline runtime',['scripts/build-game-runtime.mjs'],90000);
        checkpoint('compiling');
        await fixedNode(project,'Compile reviewed world preview',[join(deps,'vite','bin','vite.js'),'build'],180000);
        signal.throwIfAborted();
        const dist=await realpath(join(project,'dist'));
        const entry=await lstat(join(dist,'world.html'));
        if (!entry.isFile()) throw Error('Build artifact missing');
        return dist;
      } catch(e) {
        if (!signal.aborted) console.error('[local garage build] '+e.message);
        throw e;
      }
    }});
    let closed=false;
    const finish=()=>{
      if (closed) return;
      closed=true;
      const stopped=server.stopGarageBuild();
      server.close(()=>{void stopped.then(removeScratch).catch(()=>console.error('Could not remove the isolated temporary build directory.'));});
    };
    server.on('error',()=>{process.exitCode=1;finish();});
    process.once('SIGINT',finish);
    process.once('SIGTERM',finish);
    server.listen(0,LOOPBACK,()=>console.info('Open http://'+LOOPBACK+':'+server.address().port+STUDIO_PREFIX+'index.html'));
  } catch(e) { await removeScratch();throw e; }
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  launch().catch(e=>{console.error('[local garage build] '+e.message);process.exitCode=1;});
}
