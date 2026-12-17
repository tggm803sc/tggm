#!/usr/bin/env node
/**
 * TGG Fish: keyless, read-only public website inspection on TGG Browser Engine.
 * The only executable page script is this source-controlled fixed extractor.
 */
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createEngine} from '../src/engine.mjs';
import {requestAllowed,safePublicLink,validatePlan} from './policy.mjs';

function parseArguments(argv){
  const options={site:'example',mode:'inspect',path:'',comparePath:'',
    output:'artifacts/tgg-fish'};
  const names={'--site':'site','--mode':'mode','--path':'path',
    '--compare-path':'comparePath','--output':'output'};
  while(argv.length){
    const arg=argv.shift(),name=names[arg];
    if(!name||!argv.length)throw new Error('tgg_fish_invalid_arguments');
    options[name]=argv.shift();
  }
  return options;
}
function visibleText(value,max=500){
  return String(value||'').replace(/[\u0000-\u001f\u007f]+/g,' ')
    .replace(/\s+/g,' ').trim().slice(0,max);
}
function extractPublicPage(page){
  return page.evaluate(()=>{
    const clean=(text,max=300)=>String(text||'').replace(/\s+/g,' ').trim().slice(0,max);
    const nodes=(selector,limit,inner)=>Array.from(document.querySelectorAll(selector))
      .slice(0,limit).map(inner).filter(Boolean);
    const primary=document.querySelector('main')||document.querySelector('article')||document.body;
    return {
      title:clean(document.title),
      description:clean(document.querySelector('meta[name="description"]')?.content||'',600),
      language:document.documentElement.lang||null,
      headings:nodes('h1,h2,h3',40,el=>({level:el.tagName.toLowerCase(),text:clean(el.textContent)})),
      paragraphs:Array.from(primary?.querySelectorAll('p')||[]).slice(0,36)
        .map(el=>clean(el.innerText||el.textContent,650)).filter(Boolean),
      tables:nodes('table',6,table=>({
        headers:Array.from(table.querySelectorAll('thead th')).slice(0,12).map(el=>clean(el.textContent,120)),
        rows:Array.from(table.querySelectorAll('tbody tr')).slice(0,16).map(tr=>
          Array.from(tr.querySelectorAll('th,td')).slice(0,12).map(td=>clean(td.textContent,180)))
      })),
      links:nodes('a[href]',90,el=>({label:clean(el.innerText||el.getAttribute('aria-label'),140),
        href:el.href||''})),
      sample:clean(primary?.innerText||'',12500)
    };
  });
}
function summarize(raw,plan,mode){
  const links=[];
  const seen=new Set();
  for(const item of raw.links){
    const url=safePublicLink(item.href,plan);
    if(url&&!seen.has(url)){links.push({label:visibleText(item.label,140),url});seen.add(url);}
    if(links.length>=40)break;
  }
  return {
    title:visibleText(raw.title,250),description:visibleText(raw.description,600),
    language:raw.language||null,headings:raw.headings.slice(0,40).map(x=>({
      level:x.level,text:visibleText(x.text,300)
    })),
    paragraphs:mode==='inspect'?raw.paragraphs.slice(0,6):raw.paragraphs.slice(0,36),
    tables:mode==='inspect'?[]:raw.tables,
    links,sample:mode==='inspect'?visibleText(raw.sample,1200):visibleText(raw.sample,12000)
  };
}
function difference(before,after){
  const oldHead=new Set(before.headings.map(x=>x.text));
  const newHead=new Set(after.headings.map(x=>x.text));
  return {headingsAdded:[...newHead].filter(x=>!oldHead.has(x)).slice(0,30),
    headingsRemoved:[...oldHead].filter(x=>!newHead.has(x)).slice(0,30),
    titlesDiffer:before.title!==after.title};
}
function markdown(report){
  const lines=['# TGG Fish — read-only public browser report','',
    '- Site: '+report.label,
    '- Mode: '+report.mode,
    '- Status: '+report.status,
    '- Runtime: GitHub-hosted Chromium; no external AI model, keys or logins.',
    '- Policy: fixed destination; HTTPS GET; same origin; service workers blocked.',
    ''];
  for(const page of report.pages){
    lines.push('## '+visibleText(page.data.title,140),'',
      '- URL: '+page.url,
      '- HTTP: '+page.httpStatus,
      '- Screenshot: '+page.screenshot,'',
      '### Headings','');
    for(const heading of page.data.headings.slice(0,20))lines.push('- '+heading.level.toUpperCase()+': '+heading.text.replace(/[<>|]/g,' '));
    lines.push('','### Extracted text','');
    for(const item of page.data.paragraphs.slice(0,12))lines.push('- '+item.replace(/[<>|]/g,' '));
    lines.push('');
  }
  if(report.comparison)lines.push('## Comparison','',
    '- Headings added: '+report.comparison.headingsAdded.join('; '),
    '- Headings removed: '+report.comparison.headingsRemoved.join('; '),
    '- Titles differ: '+report.comparison.titlesDiffer,'');
  return lines.join('\n')+'\n';
}
async function main(){
  const options=parseArguments(process.argv.slice(2));
  const plan=validatePlan(options);
  const output=path.resolve(options.output);
  await mkdir(output,{recursive:true});
  const engine=await createEngine({evidenceDir:output});
  const session=await engine.session({name:'tgg-fish',viewport:'desktop',
    serviceWorkers:'block'});
  const report={schema:'tgg.fish.report.v1',site:plan.site,label:plan.label,
    mode:plan.mode,status:'running',runAt:new Date().toISOString(),pages:[]};
  try{
    session.context.on('page',p=>{if(p!==session.page)p.close().catch(()=>{});});
    await session.context.route('**/*',route=>{
      if(!requestAllowed(route.request(),plan))return route.abort('blockedbyclient');
      return route.continue();
    });
    const targets=[plan.url,...(plan.compareURL?[plan.compareURL]:[])];
    for(let index=0;index<targets.length;index++){
      const response=await session.goto(targets[index],{timeout:35000});
      const finalURL=new URL(response.url);
      const baseURL=new URL(plan.base);
      const prefix=baseURL.pathname.endsWith('/')?baseURL.pathname:baseURL.pathname+'/';
      const baseWithoutSlash=prefix.slice(0,-1);
      if(finalURL.origin!==baseURL.origin
        ||(!finalURL.pathname.startsWith(prefix)&&finalURL.pathname!==baseWithoutSlash)
        ||finalURL.search||finalURL.hash
        ||response.status===null||response.status<200||response.status>=400)
        throw new Error('tgg_fish_navigation_outside_approved_public_page');
      const raw=await extractPublicPage(session.page);
      const screenshot='page-'+(index+1)+'.png';
      await session.page.screenshot({path:path.join(output,screenshot),fullPage:false,
        animations:'disabled',timeout:20000});
      report.pages.push({url:finalURL.origin+finalURL.pathname,
        httpStatus:response.status,screenshot,data:summarize(raw,plan,plan.mode)});
    }
    if(plan.mode==='compare')report.comparison=difference(report.pages[0].data,report.pages[1].data);
    report.status='completed';
    report.metrics={requests:session.requests,blockedNetworkRequests:session.failedRequests.length,
      consoleErrors:session.consoleErrors().length,pageErrors:session.pageErrors.length};
  }catch(error){
    report.status='failed';
    // Never include an arbitrary page URL or renderer stack in the error artifact.
    report.error=visibleText(error?.message,160).replace(/https?:\S+/g,'[url-redacted]');
  }finally{
    await session.close();
    await engine.close();
    await writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
    await writeFile(path.join(output,'report.md'),markdown(report));
  }
  process.stdout.write(JSON.stringify({status:report.status,pages:report.pages.length,
    output,error:report.error||null})+'\n');
  if(report.status!=='completed')process.exitCode=1;
}
main().catch(error=>{
  process.stderr.write('TGG Fish blocked: '+visibleText(error?.message,120)+'\n');
  process.exitCode=1;
});
