#!/usr/bin/env node
/**
 * TGG Reef: bounded, keyless public-browser missions in isolated Chromium.
 * Uses TGG's existing BrowserEngine/Session. Never accepts issue prose or JS.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {Session} from '../src/engine.mjs';
import {MISSION_ORIGINS,validateMission,safePageUrl,displayUrl,validateOutboundRequest,publicText} from './policy.mjs';

const id=process.argv[3];
const mode=process.argv[2];
if(!['plan','run'].includes(mode)||!Object.hasOwn(MISSION_ORIGINS,id)){
  process.stderr.write('Usage: node world/tools/tgg-browser/reef/run.mjs plan|run example|tgg-world\n');
  process.exit(2);
}
const missionPath=new URL('./missions/'+id+'.json',import.meta.url);
const mission=validateMission(JSON.parse(await fs.readFile(missionPath,'utf8')),id);
const output=path.resolve(process.env.TGG_REEF_EVIDENCE_DIR||'artifacts/tgg-reef');
if(mode==='plan'){
  process.stdout.write(JSON.stringify({name:mission.name,origin:mission.origin,steps:mission.steps.map(x=>x.action),readOnly:true})+'\n');
  process.exit(0);
}
await fs.mkdir(output,{recursive:true});
let browser,session;
const result={
  schema:'tgg.reef.run.v1',mission:id,name:mission.name,approvedOrigin:mission.origin,
  startedAt:new Date().toISOString(),status:'running',readOnly:true,
  steps:[],data:Object.create(null),screenshots:[],
};
try{
  browser=await chromium.launch({headless:true});
  const context=await browser.newContext({viewport:{width:1280,height:800},
    serviceWorkers:'block',acceptDownloads:false,permissions:[]});
  const page=await context.newPage();
  session=new Session({name:'reef-'+id,context,page,evidenceDir:output,viewport:'laptop'});
  await context.route('**/*',route=>{
    if(validateOutboundRequest(route.request(),mission.origin))return route.continue();
    return route.abort('blockedbyclient');
  });
  // Service workers can escape a network-routing policy; never permit them.
  // This browser context is disposable, with no saved credentials or cookies.
  await context.routeWebSocket('**/*',socket=>socket.close());
  page.on('dialog',dialog=>dialog.dismiss().catch(()=>{}));
  page.on('download',download=>download.cancel().catch(()=>{}));
  context.on('page',other=>{if(other!==page)other.close().catch(()=>{});});
  page.setDefaultTimeout(12000);
  page.setDefaultNavigationTimeout(20000);
  for(const step of mission.steps){
    const started=Date.now();
    let detail=null;
    switch(step.action){
      case 'goto':{
        const target=safePageUrl(step.path,mission.origin);
        const response=await session.goto(target,{timeout:20000});
        safePageUrl(response.url,mission.origin);
        if(!response.status||response.status>=400)throw new Error('navigation_http_error');
        detail={url:displayUrl(response.url),status:response.status};
        break;
      }
      case 'wait':
        await page.locator(step.selector).first().waitFor({state:'visible',timeout:12000});
        detail={selector:step.selector};
        break;
      case 'assertText':{
        const text=await page.locator(step.selector).first().textContent();
        if(!String(text||'').includes(step.contains))throw new Error('text_assertion_failed');
        detail={selector:step.selector,matched:true};
        break;
      }
      case 'extract':{
        const value=publicText(await page.locator(step.selector).first().textContent());
        result.data[step.key]=value;
        detail={key:step.key,characters:value.length};
        break;
      }
      case 'links':{
        const raw=await page.locator(step.selector).evaluateAll(nodes=>nodes.slice(0,60)
          .filter(node=>node.tagName==='A'&&node.hasAttribute('href'))
          .map(node=>({text:String(node.textContent||'').trim(),href:node.href})));
        const links=[];
        for(const item of raw){
          try{
            const link=safePageUrl(item.href,mission.origin);
            links.push({text:publicText(item.text).slice(0,150),url:displayUrl(link)});
          }catch{}
          if(links.length>=20)break;
        }
        result.data[step.key]=links;
        detail={key:step.key,count:links.length};
        break;
      }
      case 'openLink':{
        // Pure navigation to a verified anchor href; no event handlers or forms.
        const anchor=page.locator(step.selector).first();
        const tag=await anchor.evaluate(node=>node.tagName);
        if(tag!=='A')throw new Error('open_link_requires_anchor');
        const href=await anchor.getAttribute('href');
        const target=safePageUrl(href,mission.origin);
        const response=await session.goto(target,{timeout:20000});
        safePageUrl(response.url,mission.origin);
        if(!response.status||response.status>=400)throw new Error('linked_navigation_http_error');
        detail={url:displayUrl(response.url),status:response.status};
        break;
      }
      case 'screenshot':{
        const file=await session.screenshot(step.name,{fullPage:false});
        const name=path.basename(file);
        result.screenshots.push(name);
        detail={file:name};
        break;
      }
      default:throw new Error('unsupported_action');
    }
    result.steps.push({action:step.action,ok:true,durationMs:Date.now()-started,detail});
  }
  result.finalUrl=displayUrl(page.url());
  const body=publicText(await page.locator('body').first().textContent().catch(()=>'')); 
  result.pageTextDigest=crypto.createHash('sha256').update(body).digest('hex');
  result.pageTextPreview=body.slice(0,500);
  const sessionEvidence=session.evidence();
  result.observability={requests:sessionEvidence.requests,
    consoleErrorCount:sessionEvidence.consoleErrors.length,
    pageErrorCount:sessionEvidence.pageErrors.length,
    failedRequestCount:sessionEvidence.failedRequests.length};
  result.status='success';
}catch(error){
  result.status='failed';
  result.error=String(error?.message||error).slice(0,180)
    .replace(/https?:\/\/[^\s)]+/g,'[url]');
  if(session){
    try{
      const page=session.page;
      result.failedPage={url:displayUrl(page.url()),title:publicText(await page.title()),
        body:publicText(await page.locator('body').first().textContent({timeout:1000}).catch(()=>'' )).slice(0,300),
        htmlLength:(await page.content()).length};
      const screenshot=await session.screenshot('failure',{fullPage:false});
      result.screenshots.push(path.basename(screenshot));
    }catch{}
  }
}finally{
  if(session)await session.close().catch(()=>{});
  if(browser)await browser.close().catch(()=>{});
  result.finishedAt=new Date().toISOString();
  const file=path.join(output,'reef-'+id+'.json');
  await fs.writeFile(file,JSON.stringify(result,null,2)+'\n','utf8');
  process.stdout.write(JSON.stringify({status:result.status,mission:id,steps:result.steps.length,
    artifact:file,error:result.error||null})+'\n');
}
if(result.status!=='success')process.exitCode=1;
