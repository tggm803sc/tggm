import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const address=new URL(process.argv[2]||'http://127.0.0.1:4187/game-studio/index.html');
if(address.protocol!=='http:'||address.hostname!=='127.0.0.1'||address.username||address.password||
   address.pathname!=='/game-studio/index.html'||address.search||address.hash)
  throw new Error('Use a fresh disposable loopback Game Studio build.');
const source=(await readFile(new URL('../desktop-engine/StudioWindowDiscovery.cs',import.meta.url),'utf8'))
  .match(/internal const string RoomProbeScript = """\s*([\s\S]*?)\s*""";/)?.[1];
assert.ok(source);
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
try {
  const context=await browser.newContext({viewport:{width:1200,height:1100},serviceWorkers:'block'});
  await context.route('**/*',route=>new URL(route.request().url()).origin===address.origin?route.continue():route.abort());
  const page=await context.newPage();
  await page.goto(address.href,{waitUntil:'domcontentloaded'});
  const room=page.getByRole('region',{name:'Shared Test Room',exact:true});
  await room.getByRole('button',{name:'Open disposable game',exact:true}).waitFor({timeout:30000});
  assert.equal(await page.evaluate(source),'room-closed');
  await room.getByRole('button',{name:'Open disposable game',exact:true}).click();
  assert.equal(await page.evaluate(source),'room-open');
  await room.getByRole('button',{name:'End test session',exact:true}).click();
  assert.equal(await page.evaluate(source),'room-closed');
  console.log('PASS: real Game Studio has a named Shared Test Room; exact native probe observed closed → open → closed without starting a career.');
}finally{await browser.close();}
