import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {createCareerSave,SAVE_KEY,writeSave} from '../src/world/save.js';
import {createPlayerProfile,defaultAvatarConfig} from '../src/world/avatar-config.js';
import {FULLSCREEN_PREFERENCE_KEY} from '../src/world/fullscreen.js';
const url=new URL(process.argv[2]);assert.equal(url.hostname,'127.0.0.1');const out=process.argv[3]||'/tmp/tgg-viewport-proof';await mkdir(out,{recursive:true});
const pr=createPlayerProfile({avatar:defaultAvatarConfig({name:'Viewport QA'}),backgroundId:'graft',careerId:'producer',now:10});assert.ok(pr.profile);
const created=createCareerSave({profile:{...pr.profile,cash:500},now:20});assert.ok(created.save);
const save={...created.save,settings:{...created.save.settings,sound:false,reducedMotion:true}};
const memory=new Map(),sentinel='ordinary-save-must-not-change-display-qa';assert.ok(writeSave(save,{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}).ok);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const samples=[],errors=[],external=[];
async function newContext(options){
 const ctx=await browser.newContext({...options,reducedMotion:'reduce',serviceWorkers:'block',storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:'tgg-world:qa:family-house:saves:v1',value:memory.get(SAVE_KEY)},{name:SAVE_KEY,value:sentinel}]}]}});
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===url.origin||['blob:','data:'].includes(u.protocol))return r.continue();external.push(u.origin);return r.abort();});
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(90000);return {ctx,page};
}
async function resume(page){
 await page.getByRole('button',{name:/^continue(?:\s|$)/i}).first().click();
 await page.waitForFunction(id=>window.__TGG_WORLD__?.save?.profile?.id===id&&window.__TGG_WORLD__?.session?.debugPose().scene==='scene-family-home',pr.profile.id);
 await page.evaluate(()=>window.__TGG_WORLD__.session.skipCinematic?.());
}
async function fill(page,label){
 await page.waitForFunction(()=>{const c=document.querySelector('.w-game .w-canvas-host > canvas'),g=c?.closest('.w-game'),h=c?.parentElement;if(!c||!g||!h||!c.width||!c.height)return false;
 const a=c.getBoundingClientRect(),b=g.getBoundingClientRect(),d=h.getBoundingClientRect();
 return window.__TGG_WORLD__?.session?.debugRenderAudit()?.calls>0&&[a,b,d].every(r=>Math.abs(r.x)<2&&Math.abs(r.y)<2&&Math.abs(r.width-innerWidth)<3&&Math.abs(r.height-innerHeight)<3)&&Math.abs((c.width/c.height)-(a.width/a.height))<.03;});
 const data=await page.evaluate(()=>{const c=document.querySelector('.w-game .w-canvas-host > canvas'),r=c.getBoundingClientRect();return {css:[r.width,r.height],viewport:[innerWidth,innerHeight],buffer:[c.width,c.height],ratio:c.width/r.width,dpr:devicePixelRatio,inline:[c.style.width,c.style.height],documentFull:!!document.fullscreenElement,draws:window.__TGG_WORLD__.session.debugRenderAudit().calls};});
 assert.ok(data.draws>0);assert.ok(data.ratio>0&&data.ratio<=data.dpr+.02);assert.deepEqual(data.inline,['100%','100%']);assert.equal(await page.evaluate(k=>localStorage.getItem(k),SAVE_KEY),sentinel);
 const record={label,...data};console.log('VIEWPORT SAMPLE '+JSON.stringify(record));
 if(['03-resized-landscape-windowed','06-mobile-low-landscape'].includes(label)){const jpg=await page.screenshot({type:'jpeg',quality:66,timeout:90000});await writeFile(out+'/'+label+'.jpg',jpg);record.sha256=createHash('sha256').update(jpg).digest('hex');}
 samples.push(record);return data;
}
const pref=page=>page.evaluate(k=>localStorage.getItem(k),FULLSCREEN_PREFERENCE_KEY);
const full=page=>page.evaluate(()=>!!document.fullscreenElement);
try{
 const {ctx,page}=await newContext({viewport:{width:1280,height:800},deviceScaleFactor:1.25});
 await page.goto(url.href,{waitUntil:'domcontentloaded'});

 const fs=page.getByRole('button',{name:'FULL SCREEN',exact:true});await fs.waitFor();
 assert.equal(await page.evaluate(()=>document.fullscreenEnabled),true);assert.equal(await full(page),false);
 await fs.click();await page.waitForFunction(()=>!!document.fullscreenElement);assert.equal(await pref(page),'on');
 await resume(page);await fill(page,'01-desktop-fullscreen');
 const before=await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry,profile:window.__TGG_WORLD__.save.profile.id}));
 await page.reload({waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'RESTORE FULL SCREEN',exact:true}).waitFor();
 assert.equal(await full(page),false);assert.equal(await pref(page),'on');
 await resume(page);await fill(page,'02-reloaded-windowed');
 // Slow hosted software rendering should not dominate display geometry proof.
 await page.evaluate(()=>window.__TGG_WORLD__.session.applyProfile('mobile-low'));
 await page.setViewportSize({width:960,height:540});await fill(page,'03-resized-landscape-windowed');
 // F11 is browser/OS chrome, not DOM fullscreen state; headless can't certify physical chrome.
 await page.keyboard.press('F11');assert.equal(await full(page),false);assert.equal(await pref(page),'on');
 await page.getByRole('button',{name:/^pause/i}).first().click();const restore=page.getByRole('button',{name:'RESTORE FULL SCREEN',exact:true});await restore.click();await page.waitForFunction(()=>!!document.fullscreenElement);
 await page.getByRole('button',{name:'EXIT FULL SCREEN',exact:true}).click();await page.waitForFunction(()=>!document.fullscreenElement);assert.equal(await pref(page),null);
 const resumeButton=page.locator('.w-pause .tgg-pause-item.is-primary');if(await resumeButton.isVisible())await resumeButton.click();await fill(page,'04-explicit-windowed');
 assert.deepEqual(await page.evaluate(()=>({cash:window.__TGG_WORLD__.save.profile.cash,entry:window.__TGG_WORLD__.save.world.entry,profile:window.__TGG_WORLD__.save.profile.id})),before);await ctx.close();
 const mobile=await newContext({viewport:{width:390,height:844},deviceScaleFactor:2.5,isMobile:true,hasTouch:true});await mobile.page.goto(url.href,{waitUntil:'domcontentloaded'});await resume(mobile.page);
 await mobile.page.evaluate(()=>window.__TGG_WORLD__.session.applyProfile('mobile-low'));
 const portrait=await fill(mobile.page,'05-mobile-low-portrait');assert.ok(portrait.ratio<portrait.dpr);
 await mobile.page.setViewportSize({width:844,height:390});await fill(mobile.page,'06-mobile-low-landscape');
 await mobile.page.reload({waitUntil:'domcontentloaded'});await resume(mobile.page);await fill(mobile.page,'07-mobile-reloaded');
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await mobile.ctx.close();
 const receipt={actualChromium:true,documentFullscreenByUserClick:true,reloadRestoresIntentWithoutAutoRequest:true,explicitExitClearsIntent:true,F11DocumentStateSeparate:true,physicalBrowserChromeNotCertified:true,mobileDprEmulated:true,regularSaveUntouched:true,careerIdentityCashEntryUnchanged:true,externalRequests:0,pageErrors:0,samples};
 await writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2));console.log('PASS responsive fullscreen and reload/Continue '+JSON.stringify(receipt));
}finally{await browser.close();}
