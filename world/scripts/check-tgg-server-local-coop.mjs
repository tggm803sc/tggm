/** Run the existing private co-op browser proof against a built World on local TGG Server. */
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { access, mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTggServer } from '../server/lib/tgg-server.mjs';
import { createCoopMiddleware } from '../server/lib/coop-rooms.mjs';

const dist=resolve(process.argv[2] || 'dist');
const evidence=resolve(process.argv[3] || 'private-coop-tgg-server.png');
await access(join(dist,'world.html'));
const data=await mkdtemp(join(tmpdir(),'tgg-coop-preview-'));
let server;
try {
  const probe=createServer();
  await new Promise((ok,fail)=>{probe.once('error',fail);probe.listen(0,'127.0.0.1',ok);});
  const port=probe.address().port;
  await new Promise((ok,fail)=>probe.close(error=>error?fail(error):ok()));
  const appHost='127.0.0.1:'+port;
  const appOrigin='http://'+appHost;
  server=await createTggServer({dataDir:data,adminToken:randomBytes(32).toString('hex'),
    host:'127.0.0.1',port,appHost,appOrigin,controlHost:'localhost:'+port,controlOrigin:'http://localhost:'+port,
    localCoopPreview:createCoopMiddleware()});
  await server.deploy.createApp({id:'local-world',name:'TGG World Local Co-op Preview'});
  await server.deploy.deploy({appId:'local-world',directory:dist,manifest:{entry:'world.html'}});
  const entry=appOrigin+'/apps/local-world/world.html';
  const page=await fetch(entry);
  if (!page.ok) throw new Error('Built app entry not served.');
  const html=await page.text();
  const moduleScript=html.match(/<script\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1];
  const scriptUrl=moduleScript && new URL(moduleScript,entry);
  if (!scriptUrl || scriptUrl.origin!==appOrigin || !scriptUrl.pathname.startsWith('/apps/local-world/'))
    throw new Error('The built game module does not resolve to the same application origin.');
  const bundle=await fetch(scriptUrl);
  if (!bundle.ok || !/javascript/.test(bundle.headers.get('content-type')||''))
    throw new Error('The TGG Server application plane did not serve the actual JavaScript bundle.');
  await bundle.arrayBuffer();
  console.log('Built game JavaScript served from the literal loopback application origin without a bearer.');
  if ((await fetch(appOrigin+'/api/v1/apps')).status!==404 ||
      (await fetch(appOrigin+'/admin')).status!==404) throw new Error('Management unexpectedly reachable from application origin.');
  await new Promise((ok,fail)=>{
    const script=fileURLToPath(new URL('./check-private-coop.mjs',import.meta.url));
    const names=['PATH','Path','HOME','USERPROFILE','SystemRoot','WINDIR','TEMP','TMP','TMPDIR','DISPLAY','LANG','TGG_CHROMIUM','PLAYWRIGHT_BROWSERS_PATH'];
    const env=Object.fromEntries(names.filter(key=>process.env[key]!==undefined).map(key=>[key,process.env[key]]));
    const browser=spawn(process.execPath,[script,entry,evidence],{env,stdio:'inherit',shell:false,timeout:420000});
    browser.once('error',fail);
    browser.once('exit',(status,signal)=>status===0?ok():fail(new Error('Existing two-client proof did not pass: '+(signal||status))));
  });
} finally {
  await server?.close();
  await rm(data,{recursive:true,force:true});
}
