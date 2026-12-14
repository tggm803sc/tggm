/**
 * Hosted-only disposable browser test of offline keyless preview.
 * Static file:// page, network disabled, no provider calls or external assets.
 */
import {chromium} from 'playwright';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdir,writeFile} from 'node:fs/promises';

const out=process.env.TGG_HIGGSFIELD_PREVIEW_OUTPUT;
if(!out||!path.isAbsolute(out))throw Error('offline_artifact_dir_required');
const file=path.join(out,'index.html');
const evidence=path.join(out,'playwright');
await mkdir(evidence,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:1100,height:950}});
const errors=[],external=[];
page.on('pageerror',error=>errors.push(String(error.message||error)));
page.on('request',request=>{
  const url=request.url();
  if(!url.startsWith('file://'))external.push(url.slice(0,180));
});
try{
  await page.route(/https?:\/\//,async route=>{
    external.push(route.request().url().slice(0,180));
    await route.abort();
  });
  await page.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded'});
  await page.locator('#board').waitFor({state:'visible'});
  const select=page.locator('#shot');
  const count=await select.locator('option').count();
  if(count<2)throw Error('multiple_storyboard_shots_not_available');
  const baseline=await page.locator('#board').screenshot({path:path.join(evidence,'storyboard-shot-01.png')});
  if(baseline.length<5000)throw Error('canvas_not_rendered');
  await select.selectOption({index:1});
  await page.locator('#play').click();
  await page.waitForTimeout(400);
  const t=Number(await page.locator('#seek').inputValue());
  if(t<=0||t>=1000)throw Error('animatic_play_control_did_not_advance');
  await page.locator('#play').click();
  await page.locator('#seek').fill('600');
  const after=Number(await page.locator('#seek').inputValue());
  if(after!==600)throw Error('animatic_seek_not_wired');
  const shot=await page.locator('#board').screenshot({path:path.join(evidence,'storyboard-shot-02-60percent.png')});
  if(shot.length<5000)throw Error('second_canvas_frame_not_rendered');
  if(errors.length||external.length)throw Error('offline_preview_error_or_network_request');
  await writeFile(path.join(evidence,'browser-acceptance.json'),JSON.stringify({
    schema:1,status:'passed',totalShots:count,playAdvancedTo:t,
    scrubbedTo:after,previewOnly:true,networkRequests:external,
    browserErrors:errors,physicalHardware:false,ownerApproved:false,
    providerCalls:0,renderedAiVideo:false,
  },null,2)+'\n');
  console.log('TGG_HIGGSFIELD_BROWSER_PASS',JSON.stringify({shots:count,animated:true,offline:true}));
}catch(error){
  await writeFile(path.join(evidence,'browser-failure.json'),JSON.stringify({
    status:'failed',reason:String(error.message||error),errors,external,
  },null,2)+'\n');
  console.error('TGG_HIGGSFIELD_BROWSER_FAIL',error);
  process.exitCode=1;
}finally{await browser.close();}
