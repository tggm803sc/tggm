import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [inputA, inputB, output, readyA, readyB, frameFixture] = process.argv.slice(2);
const root = new URL('../../public/tv-watch/', import.meta.url);
const files = new Map();
for (const [name,type] of [['index.html','text/html'],['watch.css','text/css'],['watch.js','text/javascript']]) {
  files.set('/'+name, [type,await readFile(new URL(name,root))]);
}
for (const input of [inputA,inputB]) {
  const bytes = await readFile(input);
  const digest = createHash('sha256').update(bytes).digest('hex');
  files.set('/clips/'+digest+'.mp4', ['video/mp4',bytes]);
}
const [a,b] = [...files.keys()].filter(key=>key.startsWith('/clips/')).map(key=>key.slice(1));
const manifest = (sequence,title,file) => ({
  schema:1, status:'ready', verified:true, sequence, title, file,
  mediaSha256: file.slice(6,-4), sourceSha:'a'.repeat(40), publishedAt:Date.now()
});
const [approvedA,approvedB]=await Promise.all([readyA,readyB].map(async path=>JSON.parse(await readFile(path,'utf8'))));
assert.equal(approvedA.file,a);
assert.equal(approvedB.file,b);
const png = await readFile(frameFixture);
const digest = createHash('sha256').update(png).digest('hex');
const framePath = 'frames/'+digest+'.png';
const brokenPath = 'frames/'+'d'.repeat(64)+'.png';
files.set('/'+framePath, ['image/png', png]);
files.set('/'+brokenPath, ['image/png', png]);
const frame = (sequence, sha, file) => ({schema:1, sequence, sourceSha:'b'.repeat(40), capturedAt:Date.now(), imageSha256:sha, file});
let frameFeed = frame(1,digest,framePath);
let feed=approvedA, polls=0, requests=[], feedUnavailable=false;
const server = createServer((req,res)=>{
  const path = new URL(req.url,'http://127.0.0.1').pathname;
  requests.push(path);
  if (path === '/build-frame.json') {
    res.setHeader('Content-Type','application/json');
    return res.end(JSON.stringify(frameFeed));
  }
  if (path === '/ready.json') {
    polls++;
    if (feedUnavailable) { res.statusCode=503; return res.end(); }
    res.setHeader('Content-Type','application/json');
    return res.end(JSON.stringify(feed));
  }
  const file = files.get(path);
  if (!file) {res.statusCode=404; return res.end();}
  res.setHeader('Content-Type',file[0]);
  if (file[0] === 'video/mp4') {
    res.setHeader('Accept-Ranges','bytes');
    const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
    if (match) {
      const start = Number(match[1]), end = Math.min(match[2] ? Number(match[2]) : file[1].length-1,file[1].length-1);
      if (start > end) { res.statusCode=416; res.setHeader('Content-Range','bytes */'+file[1].length); return res.end(); }
      res.statusCode=206;
      res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+file[1].length);
      res.setHeader('Content-Length',end-start+1);
      return res.end(file[1].subarray(start,end+1));
    }
  }
  res.setHeader('Content-Length',file[1].length);
  res.end(file[1]);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try {
  browser = await chromium.launch({headless:true,channel:'chrome'});
  const page = await browser.newPage({viewport:{width:1280,height:720}});
  const errors = [];
  page.on('pageerror', error=>errors.push(String(error)));
  const sample = () => page.evaluate(() => {
    const v = document.querySelector('video[data-active]');
    return v && { path: new URL(v.currentSrc).pathname, current: v.currentTime, paused: v.paused };
  });
  const playing = async file => {
    await page.waitForFunction(expected => {
      const v=document.querySelector('video[data-active]');
      return v && new URL(v.currentSrc).pathname === '/'+expected && !v.paused && v.currentTime > 0.05;
    }, file, {timeout:20000});
  };
  const nextPoll = async before => {
    const deadline = Date.now()+12000;
    while (polls <= before && Date.now()<deadline) await new Promise(r=>setTimeout(r,100));
    assert.ok(polls>before,'one visible manifest request reached the fixture');
  };
  await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');
  try {
    await playing(a);
  } catch (error) {
    console.log('initial playback diagnostics', JSON.stringify({
      polls, requests, errors, browser: await page.evaluate(() => ({
        status:document.querySelector('#status')?.dataset.diagnostic,
        codec:document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E"'),
        videos:[...document.querySelectorAll('video')].map(v=>({state:v.readyState,time:v.currentTime,paused:v.paused,error:v.error?.code}))
      }))
    }));
    throw error;
  }
  await page.waitForFunction(()=>document.querySelector('#build-status').dataset.diagnostic==='showing');
  const still = await page.locator('#build-screen img').getAttribute('src');
  assert.match(still,/^blob:/);
  assert.ok((await page.locator('#build-screen').boundingBox()).x < (await page.locator('#screen').boundingBox()).x);
  frameFeed=frame(2,'d'.repeat(64),brokenPath);
  await page.screenshot({path:join(output,'01-first-playing.png')});
  console.log('first decoded fixture visible');

  // A valid-shaped descriptor whose media is missing may never displace A.
  const missing='clips/'+'f'.repeat(64)+'.mp4';
  feed=manifest(2,'Unavailable fixture',missing);
  const missingDeadline=Date.now()+12000;
  while(!requests.includes('/'+missing) && Date.now()<missingDeadline) await new Promise(r=>setTimeout(r,100));
  assert.ok(requests.includes('/'+missing));
  await page.waitForFunction(()=>document.querySelector('#status').dataset.diagnostic==='media-unplayable');
  await playing(a);
  console.log('failed media preserves the active playing clip');

  let oldPolls=polls;
  const beforeBad=requests.filter(path=>path==='/'+b).length;
  feed={...manifest(3,'Unapproved fixture',b), verified:false};
  await nextPoll(oldPolls);
  await playing(a);
  await page.waitForFunction(()=>document.querySelector('#status').dataset.diagnostic==='not-verified');
  assert.equal(requests.filter(path=>path==='/'+b).length,beforeBad);
  oldPolls=polls;
  feed={...manifest(4,'Malformed fixture',b), file:'https://example.invalid/clip.mp4'};
  await nextPoll(oldPolls);
  await playing(a);
  await page.waitForFunction(()=>document.querySelector('#status').dataset.diagnostic==='invalid-metadata');
  assert.ok(!requests.some(path=>path==='/clip.mp4'));

  feed=approvedB;
  await playing(b);
  await page.waitForFunction(()=>document.querySelector('#build-status').dataset.diagnostic==='unavailable',{}, {timeout:16000});
  assert.equal(await page.locator('#build-screen img').getAttribute('src'),still);
  await playing(b);
  await page.screenshot({path:join(output,'02-next-playing.png')});
  assert.match(await page.locator('#status').textContent(),/Second verified/);
  assert.equal(await page.locator('video[data-active]').count(),1);
  console.log('next decoded fixture promoted automatically, without remote or mouse input');
  oldPolls=polls;
  feed=manifest(1,'Stale rollback fixture',a);
  await nextPoll(oldPolls);
  await playing(b);
  await page.waitForFunction(()=>document.querySelector('#status').dataset.diagnostic==='stale-or-current');
  console.log('stale manifest cannot roll back the active clip');

  await page.evaluate(() => {
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  oldPolls=polls;
  await new Promise(r=>setTimeout(r,5600));
  assert.equal(polls,oldPolls);
  assert.equal((await sample()).paused,true);
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await nextPoll(oldPolls);
  await playing(b);
  feedUnavailable = true;
  await page.waitForFunction(()=>document.querySelector('#status').dataset.diagnostic==='feed-unavailable');
  await playing(b);
  feed = approvedB;
  feedUnavailable = false;
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await page.waitForFunction(()=>document.querySelector('#status').dataset.diagnostic==='stale-or-current',{}, {timeout:3500});
  await playing(b);
  console.log('online skips feed backoff without interrupting the verified clip');
  assert.deepEqual(errors,[]);
  assert.equal(await page.locator('canvas').count(),0);
  assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),[]);
  assert.ok(requests.every(p=>p==='/favicon.ico'||p==='/ready.json'||p==='/build-frame.json'||p==='/'+missing||files.has(p)));
  console.log('visibility pauses polling and playback; resume retains B; no game or saves');
} finally {
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
