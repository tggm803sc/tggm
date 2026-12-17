import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile, stat} from 'node:fs/promises';
import {resolve, extname, sep} from 'node:path';
import {pathToFileURL} from 'node:url';

const [folder, engine, executablePath] = process.argv.slice(2);
const {chromium}=await import(pathToFileURL(resolve(engine)).href);
const root=resolve(folder), build=JSON.parse(await readFile(resolve(root,'BUILD.json'),'utf8'));
const normal='tgg-world:saves:v1', qa='tgg-world:qa:digital-mindset:saves:v1', probe='tgg-world:probe';
const isolated='tgg_preview_867_'+normal, sentinel='fake-regular-career-never-touch';
const origin='http://localhost:8088';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.glb':'model/gltf-binary','.json':'application/json','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp'};
const servers=[];
async function host(port) {
  const srv=createServer(async(req,res)=>{
    try{
      const uri=new URL(req.url,'http://localhost'), key=decodeURIComponent(uri.pathname);
      const path=resolve(root,'.'+key);
      if(!path.startsWith(root+sep)||!['GET','HEAD'].includes(req.method)||!(await stat(path)).isFile()) return res.writeHead(404).end();
      res.writeHead(200,{'content-type':types[extname(path)]||'application/octet-stream','cache-control':'no-store','x-content-type-options':'nosniff'});
      res.end(req.method==='HEAD'?undefined:await readFile(path));
    }catch{if(!res.headersSent)res.writeHead(404);res.end();}
  });
  servers.push(srv);
  await new Promise((yes,no)=>{srv.once('error',no);srv.listen(port,'127.0.0.1',yes);});
  return srv.address().port;
}
await host(8088);
const wrong='http://127.0.0.1:'+await host(0);
let browser;
try{
  browser=await chromium.launch({executablePath,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-dev-shm-usage','--disable-background-networking','--disable-component-update']});
  const context=await browser.newContext({viewport:{width:1024,height:680},serviceWorkers:'block',storageState:{cookies:[],origins:[
    {origin,localStorage:[{name:normal,value:sentinel},{name:qa,value:sentinel+'-qa'},{name:probe,value:sentinel+'-probe'}]},
    {origin:wrong,localStorage:[{name:normal,value:sentinel+'-other'}]}
  ]}});
  const external=[],watched=[],bad=[],errors=[];
  await context.route('**/*',r=>{
    const url=new URL(r.request().url());
    if(url.origin===wrong) watched.push(url.pathname);
    if(url.origin===origin||url.origin===wrong||url.protocol==='data:'||url.protocol==='blob:')return r.continue();
    external.push(url.origin); return r.abort();
  });
  await context.routeWebSocket('**/*',ws=>{external.push('websocket');ws.close();});
  const blocked=await context.newPage();
  await blocked.goto(wrong+'/world.html');
  await blocked.waitForFunction(()=>document.documentElement.dataset.tggPreview==='blocked');
  assert.equal(await blocked.evaluate(()=>!!window.__TGG_WORLD__),false);
  assert.deepEqual(watched.sort(),['/preview-boot.js','/world.html']);
  const page=await context.newPage();
  page.setDefaultTimeout(45000);
  page.on('pageerror',error=>errors.push(String(error)));
  page.on('response',r=>{if(r.status()>=400)bad.push(new URL(r.url()).pathname);});
  await page.goto(origin+'/world.html');
  await page.getByRole('button',{name:/^start a new life/i}).first().click();
  await page.getByLabel('Character name').first().fill('Jordan Preview');
  const next=()=>page.getByRole('button',{name:/^continue$/i}).first().click();
  await next();
  await page.locator('.w-card-choice').first().click();
  await next();await next();
  await page.locator('.w-card-choice').filter({hasText:'Music Producer'}).click();
  await next();
  await page.getByRole('button',{name:/^start career$/i}).first().click();
  await page.getByRole('heading',{name:'Pick a car',exact:true}).waitFor();
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click({noWaitAfter:true});
  await page.waitForFunction(k=>Boolean(JSON.parse(localStorage.getItem(k))?.slots?.[0]?.profile?.id),isolated);
  const getSlot=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)).slots[0].profile,isolated);
  const before=await getSlot();
  assert.equal(before.name,'Jordan Preview');
  await page.reload();
  await page.getByRole('button',{name:/^Continue\b/i}).first().click();
  await page.waitForFunction(()=>Boolean(window.__TGG_WORLD__?.session),null,{timeout:90000});
  const after=await getSlot();
  assert.deepEqual([after.id,after.name,after.cash],[before.id,before.name,before.cash]);
  const real=await page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),[normal,qa,probe]);
  assert.deepEqual(real,[sentinel,sentinel+'-qa',sentinel+'-probe']);
  assert.equal(await blocked.evaluate(k=>localStorage.getItem(k),normal),sentinel+'-other');
  assert.deepEqual(external,[]);
  assert.deepEqual(errors,[]);
  assert.deepEqual(bad,[]);
  console.log('TGG_LOCALHOST_8088_PROOF',JSON.stringify({build,ordinaryNewLife:true,normalContinue:true,regularSaveAndProbeUnchanged:true,wrongOriginBlocked:true,noExternalRequests:true}));
}finally{await browser?.close();for(const s of servers)s.close();}
