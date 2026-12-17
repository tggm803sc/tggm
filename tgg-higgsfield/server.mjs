import http from 'node:http';
import {ROUTE, validateBrief, renderBoard} from './live-generator.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {init,createJob,getJob,listJobs,updateJob,cancelJob,retryJob} from './job-store.mjs';
import {providerConfig,providerHealth} from './provider-router.mjs';

const ROOT=path.dirname(fileURLToPath(import.meta.url));
const PORT=Number(process.env.TGG_HIGGSFIELD_PORT||10040);
const HOST=process.env.TGG_HIGGSFIELD_HOST||'0.0.0.0';
const TGG_PROJECTS_URL=String(process.env.TGG_PROJECTS_URL||'http://127.0.0.1:10020').replace(/\/$/,'');
const PRESETS_FILE=path.join(ROOT,'presets.json');
const PROVIDER_CATALOG_FILE=path.join(ROOT,'provider-catalog.json');
const GAME_ASSET_PROFILE_FILE=path.join(ROOT,'game-asset-profile.json');

const liveEnabled=HOST==='127.0.0.1' && process.env.TGG_HIGGSFIELD_LIVE_GENERATOR==='1';
function liveRequest(req){
  return liveEnabled && ['127.0.0.1:'+PORT,'localhost:'+PORT].includes(req.headers.host) &&
    (!req.headers.origin || req.headers.origin==='http://'+req.headers.host);
}
function liveStatus(job){
  const asset=job.metadata?.live_asset_id||null;
  return {id:job.id,status:job.status,progress:job.progress,assetId:asset,review:'pending',publication:'not_published',
    error:job.status==='failed'?'Generation or TGG Projects save failed. Try again when the local services are healthy.':null};
}
async function liveBrief(req){
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')) throw new Error('json_required');
  const chunks=[]; let size=0;
  for await (const c of req) {
    size+=c.length;
    if (size>4096) throw new Error('concept_request_too_large');
    chunks.push(c);
  }
  return validateBrief(JSON.parse(Buffer.concat(chunks).toString('utf8')));
}

async function loadPresetCatalog(){
  return JSON.parse(await fs.readFile(PRESETS_FILE,'utf8'));
}
async function loadProviderCatalog(){
  return JSON.parse(await fs.readFile(PROVIDER_CATALOG_FILE,'utf8'));
}
async function loadGameAssetProfile(){
  return JSON.parse(await fs.readFile(GAME_ASSET_PROFILE_FILE,'utf8'));
}
function providerModelIds(catalog){
  return new Set(Object.values(catalog.modes||{}).flat().map(item=>item.id));
}
function presetAliases(value){
  const key=String(value||'').trim();
  const aliases={
    cinematic:'tgg-cinematic-world',
    street:'tgg-midnight-street',
    midnight:'tgg-midnight-street',
    natural:'tgg-natural-world',
    avatar:'tgg-avatar-vfx',
    music:'tgg-music-video',
    trailer:'tgg-game-trailer'
  };
  return aliases[key]||key||'tgg-cinematic-world';
}
async function resolvePreset(value,mode){
  const catalog=await loadPresetCatalog();
  const id=presetAliases(value);
  const preset=(catalog.presets||[]).find(item=>item.id===id)||null;
  if(!preset)throw new Error('preset_not_found');
  if(Array.isArray(preset.modes)&&preset.modes.length&&!preset.modes.includes(String(mode||'image')))throw new Error('preset_mode_not_supported');
  return preset;
}

function higgsfieldAppManifest(){
  return {
    ok:true,
    owner:'TGG',
    app:'tgg-higgsfield',
    name:'TGG Higgsfield',
    engine:'tgg-creative-engine',
    provider_mode:providerConfig().mode,
    provider_bridge_optional:true,
    external_provider_required:false,
    openapi:'/openapi.json',
    health:'/health',
    capabilities:[
      'image-jobs','video-jobs','preset-catalog','render-recipes','reference-assets','local-engine-worker','engine-health','project-context','progress','outputs',
      'cancel','retry','project-checkpoints','project-assets','project-events',
      'provider-catalog','game-asset-profile','sprite-jobs','audio-jobs','3d-jobs','provider-provenance'
    ]
  };
}

function send(res,status,body){
  res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-tgg-owner':'TGG','x-tgg-service':'tgg-higgsfield'});
  res.end(JSON.stringify(body,null,2));
}
async function body(req){const chunks=[];for await(const c of req)chunks.push(c);return chunks.length?JSON.parse(Buffer.concat(chunks).toString('utf8')):{}}

async function creativeEngineHealth(){
  return providerHealth();
}

async function projectsPost(pathname,payload){
  try{
    const response=await fetch(TGG_PROJECTS_URL+pathname,{
      method:'POST',
      headers:{'content-type':'application/json'},
      body:JSON.stringify(payload),
      signal:AbortSignal.timeout(5000)
    });
    const data=await response.json().catch(()=>({}));
    return response.ok?data:null;
  }catch{return null}
}

async function saveJobEvent(job,event,{status=null,metadata={}}={}){
  const projectId=job.project_id||'tgg-higgsfield';
  return projectsPost('/v1/events',{
    project_id:projectId,
    type:'higgsfield-'+event,
    source_service:'tgg-higgsfield',
    source_id:job.id,
    repository:job.source_repo||'tggm803sc/tggm',
    branch:job.source_branch||null,
    sha:job.source_sha||null,
    title:'TGG Higgsfield · '+job.mode+' · '+event,
    status:status||job.status||event,
    metadata:{
      job_id:job.id,
      mode:job.mode,
      preset:job.preset,
      preset_profile:job.preset_profile||null,
      render_spec:job.render_spec||{},
      progress:job.progress,
      output_count:Array.isArray(job.output)?job.output.length:0,
      engine:job.engine,
      provider_model:job.provider_model||null,
      provider_profile:job.provider_profile||null,
      provider_route:job.provider_route||null,
      project_context:job.project_context||null,
      ...metadata
    }
  });
}

async function checkpointJob(job,event){
  const projectId=encodeURIComponent(job.project_id||'tgg-higgsfield');
  return projectsPost('/v1/projects/'+projectId+'/snapshots',{
    repository:job.source_repo||'tggm803sc/tggm',
    branch:job.source_branch||null,
    sha:job.source_sha||null,
    build:job.project_context?.build||job.project_context?.world_build||null,
    status:'higgsfield-'+event,
    title:'TGG Higgsfield · '+job.mode+' · '+event,
    notes:String(job.prompt||'').slice(0,1000),
    metadata:{
      job_id:job.id,
      mode:job.mode,
      preset:job.preset,
      progress:job.progress,
      output_count:Array.isArray(job.output)?job.output.length:0,
      engine:job.engine,
      event
    }
  });
}

async function saveCompletedAsset(job){
  if(job.status!=='completed')return null;
  const projectId=encodeURIComponent(job.project_id||'tgg-higgsfield');
  return projectsPost('/v1/projects/'+projectId+'/assets',{
    type:'higgsfield-'+job.mode,
    source_service:'tgg-higgsfield',
    source_id:job.id,
    title:'TGG Higgsfield '+job.mode+' output',
    status:job.provider_route===ROUTE?'pending-review':'saved',
    outputs:Array.isArray(job.output)?job.output:[],
    metadata:{
      preset:job.preset,
      preset_profile:job.preset_profile||null,
      render_spec:job.render_spec||{},
      reference_assets:job.reference_assets||[],
      recipe:job.recipe||null,
      ...(job.provider_route===ROUTE?{generation:ROUTE,review:'pending',publication:'not_published'}:{prompt:job.prompt}),
      negative_prompt:job.negative_prompt,
      source_repo:job.source_repo,
      source_branch:job.source_branch,
      source_sha:job.source_sha,
      project_context:job.project_context,
      completed_at:job.completed_at,
      engine:job.engine,
      provider_model:job.provider_model||null,
      provider_profile:job.provider_profile||null,
      provider_route:job.provider_route||null
    }
  });
}

await init();
http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/live-generator' || url.pathname.startsWith('/live-generator/')){
      if(!liveRequest(req))return send(res,404,{ok:false,error:'not_found'});
      if(req.method==='GET'&&['/live-generator','/live-generator/client.js'].includes(url.pathname)){
        const js=url.pathname.endsWith('.js');
        res.writeHead(200,{
          'content-type':js?'text/javascript; charset=utf-8':'text/html; charset=utf-8',
          'cache-control':'no-store','x-content-type-options':'nosniff',
          'content-security-policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
        });
        return res.end(await fs.readFile(path.join(ROOT,js?'live-generator-client.js':'live-generator.html')));
      }
      if(req.method==='POST'&&url.pathname==='/live-generator/jobs'){
        const fields=await liveBrief(req);
        const job=await createJob({...fields,mode:'image',preset:'tgg-local-lighting-study',provider_route:ROUTE});
        await saveJobEvent(job,'queued');
        return send(res,202,{ok:true,job:liveStatus(job)});
      }
      const match=url.pathname.match(/^\/live-generator\/jobs\/(tgg-hf-[\w-]+)(\/board.svg)?$/);
      if(req.method==='GET'&&match){
        const job=await getJob(match[1]);
        if(job.provider_route!==ROUTE)return send(res,404,{ok:false,error:'not_found'});
        if(!match[2])return send(res,200,{ok:true,job:liveStatus(job)});
        if(job.status!=='completed'||!job.metadata?.live_asset_id)return send(res,404,{ok:false,error:'not_found'});
        res.writeHead(200,{'content-type':'image/svg+xml; charset=utf-8','cache-control':'no-store',
          'x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; sandbox"});
        return res.end(Buffer.from(job.output[0].dataBase64,'base64'));
      }
      return send(res,404,{ok:false,error:'not_found'});
    }
    if(req.method==='GET'&&url.pathname==='/health'){
      const engine=await creativeEngineHealth();
      return send(res,200,{
        ok:true,
        service:'tgg-higgsfield',
        owner:'TGG',
        external_provider_required:false,
        orchestration_ready:true,
        creative_engine_online:engine.ok,
        provider_mode:providerConfig().mode,
        provider_backend_url:providerConfig().backend_url,
        provider_bridge_configured:providerConfig().bridge_configured,
        provider_runtime_ready:providerConfig().ready && engine.ok,
        provider_catalog_ready:true,
        supported_modes:['image','video','sprite','audio','3d']
      });
    }
    if(req.method==='GET'&&url.pathname==='/v1/engine/health')return send(res,200,{ok:true,engine:await creativeEngineHealth()});
    if(req.method==='GET'&&url.pathname==='/v1/presets')return send(res,200,{ok:true,...await loadPresetCatalog()});
    if(req.method==='GET'&&url.pathname==='/v1/provider/catalog')return send(res,200,{ok:true,...await loadProviderCatalog()});
    if(req.method==='GET'&&url.pathname==='/v1/provider/game-assets')return send(res,200,{ok:true,...await loadGameAssetProfile()});
    if(req.method==='GET'&&url.pathname==='/.well-known/tgg-higgsfield.json')return send(res,200,higgsfieldAppManifest());
    if(req.method==='GET'&&url.pathname==='/openapi.json')return send(res,200,JSON.parse(await fs.readFile(path.join(ROOT,'openapi.json'),'utf8')));
    if(req.method==='GET'&&url.pathname==='/v1/jobs'){
      const jobs=await listJobs({
        status:url.searchParams.get('status')||null,project_id:url.searchParams.get('project_id')||null,
        limit:url.searchParams.get('limit')||100
      });
      return send(res,200,{ok:true,jobs:liveRequest(req)?jobs:jobs.filter(job=>job.provider_route!==ROUTE)});
    }
    if(req.method==='POST'&&url.pathname==='/v1/jobs'){
      const input=await body(req);
      const preset=await resolvePreset(input.preset,input.mode);
      const providerCatalog=await loadProviderCatalog();
      const selectedProviderModel=String(input.provider_model||preset.provider_model||'').trim()||null;
      if(selectedProviderModel&&!providerModelIds(providerCatalog).has(selectedProviderModel))throw new Error('provider_model_not_in_verified_catalog');
      const renderSpec={
        ...(preset.defaults||{}),
        ...(input.render_spec&&typeof input.render_spec==='object'?input.render_spec:{})
      };
      const job=await createJob({
        ...input,
        preset:preset.id,
        provider_model:selectedProviderModel,
        provider_profile:selectedProviderModel?{
          model_id:selectedProviderModel,
          catalog_schema:providerCatalog.schema,
          verified_on:providerCatalog.verified_on
        }:null,
        provider_route:providerConfig().mode==='bridge'?'tgg-higgsfield-provider-bridge':'tgg-creative-engine',
        preset_profile:{
          id:preset.id,
          name:preset.name,
          category:preset.category,
          prompt_suffix:preset.prompt_suffix||null
        },
        render_spec:renderSpec,
        recipe:{
          ...(input.recipe&&typeof input.recipe==='object'?input.recipe:{}),
          preset_id:preset.id,
          prompt_suffix:preset.prompt_suffix||null
        }
      });
      const checkpoint=await checkpointJob(job,'queued');
      const event=await saveJobEvent(job,'queued');
      return send(res,202,{ok:true,job,project_saved:Boolean(checkpoint||event),snapshot:checkpoint?.snapshot||null,event:event?.event||null});
    }
    const m=url.pathname.match(/^\/v1\/jobs\/([^/]+)$/);
    if(req.method==='GET'&&m){
      const job=await getJob(decodeURIComponent(m[1]));
      if(job.provider_route===ROUTE&&!liveRequest(req))return send(res,404,{ok:false,error:'not_found'});
      return send(res,200,{ok:true,job});
    }
    if(req.method==='PATCH'&&m){
      const id=decodeURIComponent(m[1]);
      const current=await getJob(id);
      if(current.provider_route===ROUTE){
        if(!liveRequest(req))return send(res,404,{ok:false,error:'not_found'});
        const request=await body(req);
        let next;
        if(request.phase==='start' && ['queued','running'].includes(current.status)){
          next=await updateJob(id,{status:'running',progress:35});
        }else if(request.phase==='render' && current.status==='running'){
          const output=[renderBoard(current.prompt)];
          const saved=await saveCompletedAsset({...current,status:'completed',output,completed_at:new Date().toISOString()});
          const assetId=saved?.asset?.id;
          if(!assetId){
            next=await updateJob(id,{status:'failed',error:'tgg_projects_asset_not_saved'});
          }else{
            next=await updateJob(id,{status:'completed',progress:100,output,metadata:{live_asset_id:assetId}});
          }
        }else throw new Error('invalid_live_phase');
        await saveJobEvent(next,next.status,{metadata:{asset_id:next.metadata?.live_asset_id||null}});
        return send(res,200,{ok:true,job:liveStatus(next)});
      }
      const job=await updateJob(id,await body(req));
      const checkpoint=await checkpointJob(job,job.status);
      const asset=await saveCompletedAsset(job);
      const event=await saveJobEvent(job,job.status,{metadata:{asset_id:asset?.asset?.id||null}});
      return send(res,200,{
        ok:true,
        job,
        project_saved:Boolean(checkpoint||asset||event),
        snapshot:checkpoint?.snapshot||null,
        asset:asset?.asset||null,
        event:event?.event||null
      });
    }
    const action=url.pathname.match(/^\/v1\/jobs\/([^/]+)\/(cancel|retry)$/);
    if(req.method==='POST'&&action){
      const id=decodeURIComponent(action[1]);
      if((await getJob(id)).provider_route===ROUTE)return send(res,404,{ok:false,error:'not_found'});
      if(action[2]==='cancel'){
        const job=await cancelJob(id);
        const checkpoint=await checkpointJob(job,'cancelled');
        const event=await saveJobEvent(job,'cancelled');
        return send(res,200,{ok:true,job,project_saved:Boolean(checkpoint||event),snapshot:checkpoint?.snapshot||null,event:event?.event||null});
      }
      const job=await retryJob(id);
      const checkpoint=await checkpointJob(job,'retry-queued');
      const event=await saveJobEvent(job,'retry-queued',{metadata:{retried_from:id}});
      return send(res,202,{ok:true,job,project_saved:Boolean(checkpoint||event),snapshot:checkpoint?.snapshot||null,event:event?.event||null});
    }
    send(res,404,{ok:false,error:'not_found'});
  }catch(error){
    const msg=String(error?.message||error);
    send(res,/not_found/.test(msg)?404:400,{ok:false,error:msg});
  }
}).listen(PORT,HOST,()=>console.log(JSON.stringify({ok:true,service:'tgg-higgsfield',port:PORT})));
