// Private, isolated World build and phone QA. No remote command endpoint.
import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, mkdir, writeFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
const world=join(root,'world'), port=4187;
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
const branch=git('branch','--show-current');
if(!/^star\/world-mobile-qa-2027(?:-[a-z0-9-]+)?$/.test(branch))throw Error('Run only in the isolated star/world-mobile-qa-2027 checkout');
const commit=git('rev-parse','HEAD'), dirty=Boolean(git('status','--porcelain'));
const env={...process.env,TGG_COOP:'0'};
const vite=join(world,'node_modules','vite','bin','vite.js');
function run(...args){const r=spawnSync(process.execPath,args,{cwd:world,env,stdio:'inherit'});if(r.status!==0)throw Error('World build step failed; no preview started');}
if(process.argv.includes('--build')){run('scripts/build-game-runtime.mjs');run(vite,'build');}
else if(!process.argv.includes('--serve-only'))throw Error('Use --build (normal) or --serve-only (previously built CI artifact)');
await stat(join(world,'dist','world.html'));
const nonce=randomBytes(24).toString('hex');
const page=(await readFile(join(root,'tools','tgg-mobile-star','phone-qa.html'),'utf8')).replace('__STAR_NONCE__',nonce).replace('__STAR_COMMIT__',commit);
const reportDir=join(world,'.tgg-studio-qa','phone-'+randomUUID());
await mkdir(reportDir,{recursive:true});
const {preview}=await import(new URL('../../world/node_modules/vite/dist/node/index.js',import.meta.url));
const respond=(res,code,body,type='text/plain')=>{res.writeHead(code,{'content-type':type,'cache-control':'no-store','x-content-type-options':'nosniff'});res.end(body);};
let reports=0;
const plugin={name:'star-private-phone-qa',configurePreviewServer(server){
 server.middlewares.use(async(req,res,next)=>{
  const path=(req.url||'').split('?')[0];
  if(path==='/star-phone-qa.html'){
   if(req.method!=='GET')return respond(res,405,'GET required');
   return respond(res,200,page,'text/html; charset=utf-8');
  }
  if(path!=='/__star/report')return next();
  if(req.method!=='POST'||!String(req.headers['content-type']).startsWith('application/json')||reports>=20)return respond(res,403,'Report rejected');
  try{
   let size=0, chunks=[];
   for await(const chunk of req){size+=chunk.length;if(size>8192){req.destroy();return;}chunks.push(chunk);}
   const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   if(data.nonce!==nonce||data.commit!==commit||data.schema!=='tgg.star.phone-qa.v1'||!['pass','fail','stopped'].includes(data.status)||!Array.isArray(data.checks)||data.checks.length>30||!Array.isArray(data.faults)||data.faults.length>20||typeof data.android!=='boolean'||!data.viewport||!['width','height','dpr'].every(k=>Number.isFinite(data.viewport[k])))return respond(res,400,'Invalid report');
   const clip=x=>String(x??'').slice(0,300);
   const record={schema:data.schema,commit,dirty,status:data.status,androidUserAgent:data.android,viewport:data.viewport,checks:data.checks.map(clip),faults:data.faults.map(clip),error:clip(data.error),received:new Date().toISOString(),evidence:'client-reported QA; not an authenticated hardware attestation'};
   if(record.status==='pass'&&(!record.checks.includes('Family home drawn (over 10 draw calls)')||record.faults.length))return respond(res,400,'Incomplete pass');
   if(reports>=20)return respond(res,429,'Limit reached');
   const n=++reports;await writeFile(join(reportDir,'report-'+n+'.json'),JSON.stringify(record,null,2),'utf8');
   console.log('PHONE QA '+record.status.toUpperCase()+' | Android UA: '+record.androidUserAgent+' | '+record.checks.length+' checks | '+reportDir);
   return respond(res,200,'Saved');
  }catch{return respond(res,400,'Invalid report');}
 });
}};
const server=await preview({configFile:false,root:world,build:{outDir:'dist'},plugins:[plugin],preview:{host:'127.0.0.1',port,strictPort:true,allowedHosts:['the-studio.tail5d0d84.ts.net'],proxy:{}}});
console.log('STAR WORLD QA ONLINE: http://127.0.0.1:'+port+'/star-phone-qa.html');
console.log('Build revision: '+commit+(dirty?' (uncommitted changes present)':''));
console.log('Private phone URL after dedicated Tailscale Serve setup: https://the-studio.tail5d0d84.ts.net:8443/star-phone-qa.html');
console.log('Only use a disposable career on this dedicated origin. No Tailscale routes changed.');
process.on('SIGINT',()=>server.httpServer.close(()=>process.exit(0)));
