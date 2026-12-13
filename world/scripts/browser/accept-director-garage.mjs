import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const revision = execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const child = spawn(process.execPath,['scripts/serve-family-garage-build.mjs'],{stdio:['ignore','pipe','inherit']});
let browser;
try {
  const address = await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Local Studio launcher not ready')), 30_000);
    const done=(callback,value)=>{clearTimeout(timer);callback(value);};
    let output='';
    child.stdout.on('data', chunk=>{
      process.stdout.write(chunk);
      output=(output+chunk).slice(-4000);
      const match=output.match(/Open (http:\/\/127\.0\.0\.1:[0-9]+\/game-studio\/index\.html)/);
      if(match) done(resolve,match[1]);
    });
    child.once('error',e=>done(reject,e));
    child.once('exit',code=>done(reject,Error('Studio launcher quit: '+code)));
  });
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const buildCalls=[];
  page.on('request', request=>{
    if(request.method()==='POST' && new URL(request.url()).pathname==='/__tgg/studio/build') buildCalls.push(request.postDataJSON());
  });
  await page.goto(address);
  await page.locator('#director-brief-form [name=goal]').fill('Example planning text is not sent to the worker.');
  await page.locator('#director-brief-form [name=done]').fill('The passing preview carries the exact source commit.');
  await page.locator('#director-brief-form button[type=submit]').tap();
  assert.deepEqual(buildCalls,[]);
  await page.locator('#director-run-garage').tap();
  assert.match(await page.locator('#director-garage-status').textContent(), /Preset approved/);
  const link=page.locator('#garage-build-preview');
  await page.waitForFunction(()=> !document.querySelector('#garage-build-preview').hidden ||
    /failed|unavailable|could not|no verified|lost/i.test(document.querySelector('#garage-build-status').textContent),
    null,{timeout:240_000});
  assert.equal(await link.isVisible(),true,await page.locator('#garage-build-status').textContent());
  assert.deepEqual(buildCalls,[{scene:'family-garage',preset:'realistic-garage'}]);
  assert.equal(await link.getAttribute('data-source-commit'),revision);
  const preview=await page.request.get(new URL('/__tgg/studio/preview/world.html',address).href);
  assert.equal(preview.status(),200);
  assert.match(await preview.text(),/<title[^>]*>[^<]*TGG World/i);
  console.log('Director approved exactly one preset; real pilot tested and compiled',revision);
  console.log('Exact receipt and private real game preview returned; no publish');
  await mkdir('director-garage-evidence',{recursive:true});
  await page.locator('.garage-build').screenshot({path:'director-garage-evidence/verified-receipt.png'});
} finally {
  await browser?.close();
  if(child.exitCode===null && child.signalCode===null){
    const exit=once(child,'exit');
    child.kill('SIGTERM');
    await exit;
  }
}
