/**
 * Exercise the actual compiled Studio entry and the very files uploaded from
 * this Live Preview run. Browser routing changes only fixture responses;
 * the built bundle and on-disk stamp remain untouched.
 */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile, realpath, stat} from 'node:fs/promises';
import {extname, isAbsolute, relative, resolve, sep} from 'node:path';
import {chromium} from 'playwright';

const root=await realpath(process.argv[2]??'dist');
const stampPath='tgg-preview-build.json';
const stamp=JSON.parse(await readFile(resolve(root,stampPath),'utf8'));
const builtCommit=process.env.GITHUB_SHA;
const run=process.env.GITHUB_RUN_ID;
const attempt=process.env.GITHUB_RUN_ATTEMPT;
assert.match(builtCommit??'',/^[0-9a-f]{40}$/);
assert.match(run??'',/^[1-9][0-9]*$/);
assert.match(attempt??'',/^[1-9][0-9]*$/);
assert.equal(stamp.commit,builtCommit,'artifact stamp must equal the real checkout');
assert.equal(stamp.run,run,'artifact stamp must equal this workflow run');
assert.equal(stamp.attempt,attempt,'artifact stamp must equal this attempt');

const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript',
  '.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png',
  '.woff2':'font/woff2'};
const inside=file=>{
  const rel=relative(root,file);
  return !!rel&&!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep);
};
const server=createServer(async (req,res)=>{
  try{
    if(req.method!=='GET')return res.writeHead(405).end();
    const raw=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
    const file=await realpath(resolve(root,'.'+raw));
    if(!inside(file)||!(await stat(file)).isFile())return res.writeHead(404).end();
    res.writeHead(200,{'content-type':mime[extname(file)]??'application/octet-stream','cache-control':'no-store'});
    res.end(await readFile(file));
  }catch{
    if(!res.headersSent)res.writeHead(404);
    res.end();
  }
});
await new Promise((ok,fail)=>{
  server.once('error',fail);
  server.listen(0,'127.0.0.1',ok);
});
let browser;
try{
  browser=await chromium.launch();
  const appOrigin='http://127.0.0.1:'+server.address().port;
  const page=await browser.newPage({acceptDownloads:true});
  const faults=[];
  let downloads=0;
  page.on('pageerror',error=>faults.push(error.message));
  page.on('download',()=>downloads++);
  await page.route('**/*',route=>new URL(route.request().url()).origin===appOrigin?route.continue():route.abort());
  await page.goto(appOrigin+'/game-studio/index.html');
  const panel=page.locator('#studio-preview-identity');
  const check=panel.getByRole('button',{name:'Check preview build'});
  const exportButton=panel.getByRole('button',{name:'Download build receipt'});
  const fields=panel.locator('[data-sha]');
  const status=panel.getByRole('status');
  await check.click();
  await status.filter({hasText:'Exact preview checkout confirmed.'}).waitFor();
  assert.equal(await fields.textContent(),builtCommit);
  assert.equal(await exportButton.isEnabled(),true);
  const [download]=await Promise.all([page.waitForEvent('download'),exportButton.click()]);
  const raw=JSON.parse(await readFile(await download.path(),'utf8'));
  assert.equal(download.suggestedFilename(),'tgg-preview-identity-'+builtCommit.slice(0,12)+'.json');
  assert.deepEqual(raw,{
    schema:'tgg.studio.preview-identity.v1',scope:'build-identity-only',
    build:{checkoutSha:builtCommit,workflow:'tgg-live-preview',runId:run,runAttempt:attempt},
    environment:{surface:'browser',input:'not-recorded',physicalDevice:'not-verified'},
    evidence:{embeddedMarkerMatchesSameOriginManifest:true},checkedAt:raw.checkedAt,
  });
  assert.ok(Number.isFinite(Date.parse(raw.checkedAt)));

  // Replace a valid receipt's manifest before export. A stale retry with the
  // same commit/run must not be exported using the previous green display.
  let replacement={...stamp,attempt:attempt==='1'?'2':'1'};
  await page.route('**/'+stampPath,route=>route.fulfill({json:replacement}));
  await exportButton.click();
  await status.filter({hasText:'preview files disagree'}).waitFor();
  assert.equal(await exportButton.isDisabled(),true);
  assert.equal(await fields.isVisible(),false);
  assert.equal(downloads,1);

  replacement={...stamp,run:run==='1'?'2':'1'};
  await check.click();
  await status.filter({hasText:'preview files disagree'}).waitFor();
  assert.equal(await exportButton.isDisabled(),true);

  replacement={...stamp,commit:(builtCommit[0]==='0'?'1':'0')+builtCommit.slice(1)};
  await check.click();
  await status.filter({hasText:'preview files disagree'}).waitFor();
  assert.equal(await exportButton.isDisabled(),true);
  assert.equal(await fields.textContent(),'');

  await page.unroute('**/'+stampPath);
  await page.route('**/'+stampPath,route=>route.fulfill({status:404}));
  await check.click();
  await status.filter({hasText:'build stamp is missing or unreadable'}).waitFor();
  assert.equal(await exportButton.isDisabled(),true);
  assert.equal(downloads,1,'only the original, matching bundle may export');
  assert.deepEqual(faults,[]);
  console.log('PASS compiled Studio',JSON.stringify({checkout:builtCommit,run,attempt,matchingReceipt:true,
    staleAttemptBlockedOnExport:true,staleRunBlocked:true,tamperedCheckoutBlocked:true,missingBlocked:true,
    surface:'Chromium',physicalDevice:false}));
}finally{
  await browser?.close();
  await new Promise(ok=>server.close(ok));
}
