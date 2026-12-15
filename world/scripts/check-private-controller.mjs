// Real two-browser-context acceptance; no physical device, private host, or saves.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createPrivateControllerRelay } from '../server/lib/private-controller-relay.mjs';
import { chromium } from 'playwright';

const files=new Map(await Promise.all(['controller.js','private-controller-client.mjs','private-controller-panel.mjs'].map(async name=>
  ['/'+name,await readFile(new URL('../src/world/game/'+name,import.meta.url))])));
const pageHtml=(role,vehicle)=>`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body><main></main><script type="module">
import {mountPrivateController} from '/private-controller-panel.mjs';
import {gameplayPad} from '/controller.js';
window.keyEvents=0;
window.addEventListener('keydown',()=>{window.keyEvents++});
window.sample=()=>gameplayPad(null);
window.qaTruck={x:14.2,z:-51,heading:87,speed:2.5};
mountPrivateController(document.querySelector('main'),'${role}',${vehicle?' {readVehicle:()=>window.qaTruck}':'{}'});
</script></body></html>`;
let handler;
const server=createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname.startsWith('/__tgg/controller/')){
    void handler(req,res,url.pathname);return;
  }
  if(files.has(url.pathname)){
    res.writeHead(200,{'content-type':'text/javascript'}).end(files.get(url.pathname));return;
  }
  if(['/host','/pad','/truck','/truck-pad'].includes(url.pathname)){
    res.writeHead(200,{'content-type':'text/html'}).end(pageHtml(['/host','/truck'].includes(url.pathname)?'host':'pad',url.pathname==='/truck'));return;
  }
  res.writeHead(404).end();
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const sessions=new Map([['host-fixture','controller:host'],['phone-fixture','controller:pad']]);
handler=createPrivateControllerRelay({appOrigin:origin,authenticate:req=>{
  const session=req.headers.cookie?.match(/^local-test=([a-z-]+)$/)?.[1];
  const scope=sessions.get(session);
  return scope?{privateIngress:true,active:true,revoked:false,subject:'fixture-user',sessionId:session,
    scopes:[scope],expiresAt:Date.now()+60000}:null;
}});
let browser, mobileBrowser;
try{
  const local=process.env.TGG_SINGLE_PROCESS==='1';
  const options={headless:true,...(local?{args:['--single-process','--no-zygote','--no-sandbox']}:{})};
  browser=await chromium.launch(options);
  mobileBrowser=local?await chromium.launch(options):browser;
  const one=await browser.newContext();
  const two=await mobileBrowser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await one.addCookies([{name:'local-test',value:'host-fixture',url:origin,httpOnly:true,sameSite:'Strict'}]);
  await two.addCookies([{name:'local-test',value:'phone-fixture',url:origin,httpOnly:true,sameSite:'Strict'}]);
  const host=await one.newPage(),phone=await two.newPage();
  await Promise.all([host.goto(origin+'/host'),phone.goto(origin+'/pad')]);
  await host.getByRole('button',{name:'Start phone pairing'}).click();
  const codeOutput=host.locator('output');
  await codeOutput.waitFor({state:'visible'});
  const code=await codeOutput.textContent();
  if(!/^[a-f0-9]{20}$/.test(code))throw Error('Temporary code missing');
  await phone.getByLabel('Private pairing code').fill(code);
  await phone.getByRole('button',{name:'Join phone controller'}).click();
  await host.getByRole('status').getByText('Phone controller connected.').waitFor();
  assert.equal(await codeOutput.textContent(),'');
  const up=phone.getByRole('button',{name:'Up',exact:true});
  const box=await up.boundingBox();
  const touch=await two.newCDPSession(phone);
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
  await host.waitForFunction(()=>window.sample().y===1);
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await host.waitForFunction(()=>window.sample().y===0);
  await phone.getByRole('button',{name:'Interact',exact:true}).click();
  await host.waitForFunction(()=>window.sample().interact===true);
  assert.equal(await host.evaluate(()=>window.sample().interact),false);
  assert.equal(await host.evaluate(()=>window.keyEvents),0);
  await host.getByRole('button',{name:'Stop phone controller'}).click();
  await host.getByRole('status').getByText('Phone controller stopped.').waitFor();
  await phone.getByRole('status').getByText('Controller disconnected. Ask the host for a new code.').waitFor();
  await Promise.all([host.goto(origin+'/truck'),phone.goto(origin+'/truck-pad')]);
  await host.getByRole('button',{name:'Start phone pairing'}).click();
  await host.waitForFunction(()=>/^[a-f0-9]{20}$/.test(document.querySelector('output')?.textContent));
  await phone.getByLabel('Private pairing code').fill(await host.locator('output').textContent());
  await phone.getByRole('button',{name:'Join phone controller'}).click();
  await phone.getByText('Truck · X 14.2',{exact:false}).waitFor();
  const steering=await phone.getByRole('button',{name:'Drive left'}).boundingBox();
  const turn=await two.newCDPSession(phone);
  await turn.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:steering.x+steering.width/2,y:steering.y+steering.height/2}]});
  await host.waitForFunction(()=>{const s=window.sample();return s.x===-1&&s.y===1});
  await host.evaluate(()=>{window.qaTruck=null});
  await host.waitForFunction(()=>window.sample().x===0&&window.sample().y===0);
  await phone.getByText('Truck feed paused',{exact:true}).waitFor();
  await host.evaluate(()=>{window.qaTruck={x:17,z:-51,heading:87,speed:0}});
  await phone.getByText('Truck · X 17',{exact:false}).waitFor();
  assert.deepEqual(await host.evaluate(()=>[window.sample().x,window.sample().y]),[0,0]);
  await turn.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await host.getByRole('button',{name:'Stop phone controller'}).click();
  await host.getByRole('status').getByText('Phone controller stopped.').waitFor();
  await phone.getByRole('status').getByText('Controller disconnected. Ask the host for a new code.').waitFor();
  assert.equal(await host.evaluate(()=>window.keyEvents),0);
  console.log('Private truck: fresh readout, combined turn, stale cutoff, no replay after recovery, take-back.');
  console.log('Two authenticated browser contexts: private join, emulated touch D-pad up/release, one interaction, zero synthetic keys, revocation passed.');
}finally{
  if(mobileBrowser!==browser)await mobileBrowser?.close();
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
