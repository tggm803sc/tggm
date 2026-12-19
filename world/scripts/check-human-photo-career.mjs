/** Synthetic photo verification through production world.html, not a fixture mount. */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url=new URL(process.argv[2]);
assert.equal(url.protocol,'http:');
assert.equal(url.hostname,'127.0.0.1');
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]});
try {
  const ctx=await browser.newContext({viewport:{width:1040,height:720},deviceScaleFactor:.8,
    serviceWorkers:'block',reducedMotion:'reduce'});
  const page=await ctx.newPage(), errors=[];
  await ctx.route('**/*',route=>{
    const request=new URL(route.request().url());
    return request.origin===url.origin||['data:','blob:'].includes(request.protocol) ? route.continue() : route.abort();
  });
  await ctx.routeWebSocket('**/*',socket=>socket.close());
  page.setDefaultTimeout(35000);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',msg=>{if(/WebGLProgram|VALIDATE_STATUS|context lost/i.test(msg.text()))errors.push(msg.text());});
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Start a New Life',exact:true}).click();
  const open=()=>page.getByRole('button',{name:'Advanced editor',exact:true}).click();
  const studio=page.getByRole('dialog',{name:'Avatar creator',exact:true});
  const sculpt=()=>studio.getByRole('button',{name:'Human Sculpt',exact:true}).click();
  const panel=studio.locator('#studio-human-photos');
  const save=studio.getByRole('button',{name:'Save look',exact:true});
  const exportBtn=studio.getByRole('button',{name:'Export avatar GLB',exact:true});
  await open();
  await panel.waitFor({state:'hidden'});
  assert.equal(await save.isEnabled(),true);
  await sculpt();
  await panel.waitFor({state:'visible'});
  await studio.getByText('Local Photo Projection & Custom Drip',{exact:true}).click();
  assert.equal(await save.isDisabled(),true);
  assert.equal(await exportBtn.isEnabled(),true);
  const consent=panel.getByRole('checkbox');
  const frontInput=panel.getByLabel('Front photo',{exact:true});
  assert.equal(await frontInput.isDisabled(),true);
  await consent.check();
  const baseline=await page.evaluate(()=>JSON.stringify({local:{...localStorage},session:{...sessionStorage}}));
  const synthetic=await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=144;c.height=172;
    const x=c.getContext('2d');
    return ['#a1694e','#ac7864','#25b493'].map((color,i)=>{
      x.fillStyle=color;x.fillRect(0,0,c.width,c.height);
      x.fillStyle=['#341d1f','#341d1f','#e6bf55'][i];
      x.fillRect(24,50,28,17);x.fillRect(87,50,28,17);
      return c.toDataURL().split(',')[1];
    });
  });
  const upload=async(label,i)=>{
    await panel.getByLabel(label,{exact:true}).setInputFiles({
      name:`synthetic-${i}.png`,mimeType:'image/png',buffer:Buffer.from(synthetic[i],'base64'),
    });
    await panel.getByRole('status').filter({hasText:/Image ready|Artwork ready/}).waitFor();
  };
  const mark=async(points)=>{
    for(const [x,y] of points){
      await panel.getByLabel('Horizontal percentage').fill(String(x));
      await panel.getByLabel('Vertical percentage').fill(String(y));
      await panel.getByRole('button',{name:'Mark point'}).click();
    }
  };
  await upload('Front photo',0);
  await mark([[30,35],[70,35],[50,81],[55,59]]);
  await upload('Side photo (optional)',1);
  await mark([[68,35],[31,50],[57,81]]);
  await panel.getByRole('button',{name:'Project onto 3D head'}).click();
  await studio.locator('#studio-human-photos[data-face-applied=true]').waitFor();
  assert.equal(await exportBtn.isDisabled(),true);
  await upload('Artwork image',2);
  for(const garment of ['hoodie','tee','jacket','sneakers']){
    await panel.getByLabel('Artwork garment').selectOption(garment);
    await studio.locator('#studio-human-photos[data-artwork-applied=true]').waitFor();
  }
  assert.equal(await save.isDisabled(),true);
  assert.deepEqual(await panel.locator('input[type=file]').evaluateAll(elements=>elements.map(el=>el.files.length)),[0,0,0]);
  assert.equal(await page.evaluate(()=>JSON.stringify({local:{...localStorage},session:{...sessionStorage}})),baseline);
  await consent.uncheck();
  await studio.locator('#studio-human-photos[data-face-applied=false][data-artwork-applied=false]').waitFor();
  assert.equal(await exportBtn.isEnabled(),true);
  assert.equal(await frontInput.isDisabled(),true);
  await studio.getByRole('button',{name:'Back to playable look',exact:true}).click();
  await panel.waitFor({state:'hidden'});
  assert.equal(await save.isEnabled(),true);
  await save.click();
  await studio.waitFor({state:'hidden'});
  await open(); await sculpt();
  await studio.getByText('Local Photo Projection & Custom Drip',{exact:true}).click();
  assert.equal(await consent.isChecked(),false);
  assert.equal(await frontInput.isDisabled(),true);
  await studio.locator('#studio-human-photos[data-face-applied=false][data-artwork-applied=false]').waitFor();
  assert.equal(await page.evaluate(()=>JSON.stringify({local:{...localStorage},session:{...sessionStorage}})),baseline);
  assert.deepEqual(errors,[]);
  console.log('PASS world.html → Advanced Editor → Human Sculpt; all four garments, consent clears both materials, save/export guard, playable save and clean reopen.');
}finally{await browser.close();}
