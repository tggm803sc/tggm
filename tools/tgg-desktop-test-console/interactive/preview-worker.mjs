// The console owns this one fresh Chromium context. Never attaches to a user browser.
import { fileURLToPath,pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';
import { writeFile, rename } from 'node:fs/promises';
import { validatePreview } from './server.mjs';

export function permittedRequest(target,base,navigating=false){
 try{
  const u=new URL(target), b=new URL(base);
  if(u.origin!==b.origin||u.protocol!=='http:')return false;
  const decoded=decodeURIComponent(u.pathname).replaceAll('\\','/').toLowerCase();
  if(/%[0-9a-f]{2}/i.test(decoded)||/(?:^|\/)music(?:\/|$)|\.(?:mp3|wav|ogg|m4a|flac|aac|opus)$/i.test(decoded))return false;
  return !navigating||u.href===b.href;
 }catch{return false;}
}
async function run(){
 const [world,base,out]=process.argv.slice(2);validatePreview(base);
 const {loadStudioBrowser,describeStudioBrowser}=await import(pathToFileURL(join(world,'tools/tgg-browser/src/studio-runtime.mjs')).href);
 const {chromium,launchOptions,diagnostic}=await loadStudioBrowser();
 let browser,context,page,paused=false,closing=false,timer=null,seq=0,capturing=false;
 const emit=data=>{if(process.connected)process.send(data);};
 async function close(){
  if(closing)return;closing=true;clearTimeout(timer);
  try{await context?.close();}finally{await browser?.close();if(process.connected)process.disconnect();}
 }
 process.on('message',m=>{
  if(m?.type==='stop')void close();
  if(m?.type==='viewer-pause'){paused=true;emit({type:'viewer-state',paused});}
  if(m?.type==='viewer-resume'){paused=false;emit({type:'viewer-state',paused});}
 });
 process.on('disconnect',()=>void close());
 try{
  browser=await chromium.launch({headless:false,...launchOptions,
   args:['--disable-background-networking','--disable-dev-shm-usage']});
  console.log('TGG browser receipt: '+JSON.stringify(describeStudioBrowser(diagnostic,browser)));
  if(closing){await browser.close();return;}
  context=await browser.newContext({viewport:{width:1280,height:720},serviceWorkers:'block',acceptDownloads:false});
  await context.route('**/*',route=>{
   const req=route.request();
   return permittedRequest(req.url(),base,req.isNavigationRequest())?route.continue():route.abort('blockedbyclient');
  });
  if(typeof context.routeWebSocket!=='function')throw Error('Playwright routeWebSocket support is required for the isolated viewer.');
  await context.routeWebSocket('**/*',ws=>ws.close());
  page=await context.newPage();
  context.on('page',p=>{if(p!==page)void p.close();});
  page.on('close',()=>void close());page.on('crash',()=>{emit({type:'viewer-error',message:'Disposable Chromium page crashed'});void close();});
  const response=await page.goto(base,{waitUntil:'domcontentloaded',timeout:60000});
  if(!response?.ok()||page.url()!==base)throw Error('Disposable preview did not return the exact expected page.');
  emit({type:'viewer-ready'});
  async function sample(){
   if(closing)return;
   if(!paused&&!capturing){
    capturing=true;
    try{
     // Actual page animation-frame cadence (not a native GPU FPS benchmark).
     const cadence=await page.evaluate(()=>new Promise(resolve=>{
      let count=0;const start=performance.now();let ended=false;
      const finish=()=>{if(ended)return;ended=true;resolve(count>1?Math.round((count-1)*1000/Math.max(1,performance.now()-start)*10)/10:null)};
      const tick=()=>{if(ended)return;count++;if(performance.now()-start>=850)finish();else requestAnimationFrame(tick);};
      requestAnimationFrame(tick);setTimeout(finish,1500);
     }));
     if(!closing&&!paused){
      const bitmap=await page.screenshot({type:'png',timeout:5000});
      const frame=++seq,filename='live-'+frame+'.png';
      const tmp=join(out,filename+'.tmp');await writeFile(tmp,bitmap);await rename(tmp,join(out,filename));
      emit({type:'viewer-frame',frame,filename,at:new Date().toISOString(),cadence});
     }
    }catch(e){if(!closing)emit({type:'viewer-error',message:String(e.message).slice(0,240)});}
    finally{capturing=false;}
   }
   if(!closing)timer=setTimeout(sample,1100);
  }
  void sample();
 }catch(e){emit({type:'viewer-error',message:String(e.message).slice(0,300)});process.exitCode=1;await close();}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await run();
