#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const live = args.has('--live') || args.has('--require-live');
const requireLive = args.has('--require-live');
const checks = [];
const check = (name, ok, detail='') => checks.push({name, status:ok?'PASS':'FAIL', detail});
const readJson = async file => JSON.parse(await fs.readFile(path.join(ROOT,file),'utf8'));
const exists = async file => { try { await fs.access(path.join(ROOT,file)); return true; } catch { return false; } };

let pkg, projects, deployProjects;
try { pkg = await readJson('package.json'); check('root package manifest', true); }
catch (error) { check('root package manifest', false, String(error)); }
try { projects = await readJson('tgg-projects/registry.json'); check('TGG Projects registry JSON', true); }
catch (error) { check('TGG Projects registry JSON', false, String(error)); }
try { deployProjects = await readJson('tgg-deploy/projects.json'); check('TGG Deploy project allowlist JSON', true); }
catch (error) { check('TGG Deploy project allowlist JSON', false, String(error)); }

for (const file of [
  'tgg-source/Dockerfile','tgg-source/server.mjs','tgg-source/repo-store.mjs','tgg-source/openapi.json',
  'tgg-connect/Dockerfile','tgg-connect/server.mjs','tgg-connect/backup.mjs','tgg-connect/core-store.mjs','tgg-connect/credential-store.mjs','tgg-connect/client.mjs','tgg-connect/cli.mjs','tgg-connect/worker.mjs','tgg-connect/git-bridge.mjs','tgg-connect/openapi.json','tgg-connect/ADAPTER-QUICKSTART.md',
  'tgg-projects/Dockerfile','tgg-projects/server.mjs','tgg-projects/state-store.mjs','tgg-projects/openapi.json',
  'tgg-ci/README.md','.github/workflows/tgg-deploy-check.yml',
  'tgg-living-city/package.json','tgg-living-city/build.mjs','tgg-living-city/src/index.html',
  'deployment/start-tgg-deploy.sh','deployment/start-tgg-deploy.ps1',
  'deployment/start-tgg-platform-termux.sh','deployment/start-tgg-platform.ps1',
  'scripts/tgg-platform-start.mjs','scripts/tgg-platform-doctor.mjs'
]) check('required file: '+file, await exists(file));

for (const script of ['check:tgg-source','check:tgg-projects','check:tgg-connect','check:tgg-deploy','check:tgg-platform','tgg:platform:start','tgg:platform:doctor','tgg:connect:relay','tgg:connect:cli','tgg:connect:worker','tgg:connect:backup:verify']) {
  check('npm script: '+script, Boolean(pkg?.scripts?.[script]));
}
check('TGG World registered in Projects', Boolean(projects?.projects?.some(x=>x.id==='tgg-world')));
check('TGG Living City deploy target enabled', deployProjects?.projects?.['tgg-living-city']?.enabled === true);
check('TGG Living City is separate from Unreal and Graphics Studio', /separate from Unreal TGG World and TGG Graphics Studio/i.test(deployProjects?.projects?.['tgg-living-city']?.description||''));
check('TGG OS deploy target enabled', deployProjects?.projects?.['tgg-os']?.enabled === true);
check('TGG World browser target enabled', deployProjects?.projects?.['tgg-world']?.enabled === true);
check('TGG World remains separate browser target', /separate from the Unreal TGG World/i.test(deployProjects?.projects?.['tgg-world']?.description||''));
check('TGG Source declared primary code host', projects?.primary_code_host === 'tgg-source');
check('TGG CONNECT registered in Projects', Boolean(projects?.projects?.some(x=>x.id==='tgg-connect')));

if (live) {
  const endpoints = {
    projects: (process.env.TGG_PROJECTS_URL || 'http://127.0.0.1:10020').replace(/\/$/,''),
    source: (process.env.TGG_SOURCE_URL || 'http://127.0.0.1:10030').replace(/\/$/,''),
    deploy: (process.env.TGG_DEPLOY_URL || 'http://127.0.0.1:8788').replace(/\/$/,''),
    connect: (process.env.TGG_CONNECT_URL || 'http://127.0.0.1:10050').replace(/\/$/,'')
  };
  const get = async (url,extraHeaders={}) => {
    const response = await fetch(url,{signal:AbortSignal.timeout(4000),headers:{accept:'application/json',...extraHeaders}});
    const data = await response.json().catch(()=>({}));
    if (!response.ok) throw new Error('HTTP '+response.status);
    return data;
  };
  for (const [service,url] of Object.entries(endpoints)) {
    try {
      const health = await get(service==='deploy'?url+'/v1/health':url+'/health');
      check('live '+service+' health', health.ok === true && (health.service || health.authority), health.service || health.authority || 'unexpected health payload');
    } catch (error) {
      check('live '+service+' health', false, String(error?.message||error));
    }
  }
  try {
    const data=await get(endpoints.connect+'/v1/adapters',{authorization:'Bearer '+String(process.env.TGG_CONNECT_TOKEN||'')});
    const sourceAdapter=data.adapters?.find(item=>item.adapter_id==='tgg-source');
    const projectsAdapter=data.adapters?.find(item=>item.adapter_id==='tgg-projects');
    check('CONNECT native Source adapter active',sourceAdapter?.status==='active',sourceAdapter?.status||'missing adapter');
    check('CONNECT native Projects adapter active',projectsAdapter?.status==='active',projectsAdapter?.status||'missing adapter');
  } catch(error) { check('CONNECT native adapter health',false,String(error?.message||error)); }
  try {
    const data=await get(endpoints.projects+'/v1/projects',{authorization:'Bearer '+String(process.env.TGG_PROJECTS_INTERNAL_TOKEN||'')});
    check('live Projects registry API', data.ok===true && Array.isArray(data.projects), 'projects='+(data.projects?.length??0));
  } catch(error) { check('live Projects registry API',false,String(error?.message||error)); }
  try {
    const data=await get(endpoints.source+'/v1/repos');
    check('live Source repository API', data.ok===true && Array.isArray(data.repositories), 'repositories='+(data.repositories?.length??0));
  } catch(error) { check('live Source repository API',false,String(error?.message||error)); }
  try {
    const data=await get(endpoints.deploy+'/v1/projects',{authorization:'Bearer '+String(process.env.TGG_DEPLOY_TOKEN||'')});
    check('live Deploy project API', Array.isArray(data.projects), 'projects='+(data.projects?.length??0));
  } catch(error) { check('live Deploy project API',false,String(error?.message||error)); }
  try {
    const data=await get(endpoints.projects+'/v1/dashboard');
    check('live Projects dashboard bridge', data.ok===true, 'dashboard API reachable');
  } catch(error) { check('live Projects dashboard bridge',false,String(error?.message||error)); }
}

const failed=checks.filter(x=>x.status==='FAIL');
const report={schema:'tgg.platform.doctor.v1',authority:'TGG',mode:live?'live':'repository-contract',status:failed.length?'BLOCKED':(live?'LIVE_CHECKED':'CONTRACT_CHECKED'),checks,passed:checks.length-failed.length,failed:failed.length};
console.log(JSON.stringify(report,null,2));
if (failed.length && (requireLive || !live)) process.exitCode=1;
if (failed.length && live && !requireLive) process.exitCode=0;
