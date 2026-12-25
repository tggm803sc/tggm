import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const url=process.argv[2];if(!url)throw new Error('fixture URL required');
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME||undefined,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const context=await browser.newContext({viewport:{width:1600,height:1000},acceptDownloads:true});
 const page=await context.newPage();const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);await page.locator('dialog[open]').waitFor();
 const before=await page.evaluate(()=>window.qa.state().cash);
 assert.ok(Number.isFinite(before));
 await page.getByText('Architecture sketch & furnishing presets',{exact:true}).click();
 await page.getByLabel('Architecture furnishing pocket').selectOption('living');
 await page.getByRole('button',{name:'Sketch enclosing perimeter'}).click();
 await page.getByRole('button',{name:'Copy selected sketch to conceptual levels'}).click();
 await page.getByLabel('Architecture review floor').selectOption('penthouse');
 assert.match(await page.getByLabel('Architecture sketch report').innerText(),/1 enclosed rooms/);
 await page.getByRole('button',{name:'Prepare aligned elevator proposal'}).click();
 await page.getByRole('button',{name:'Validate vertical portal review'}).click();
 const status=page.getByLabel('Vertical review report');
 assert.match(await status.innerText(),/Ground 0.0 m/);assert.match(await status.innerText(),/Rooftop 9.6 m/);
 assert.match(await status.innerText(),/Review route connected/);assert.match(await status.innerText(),/\$11,400 hypothetical estimate/);
 const input=page.getByLabel('Vertical portal review JSON');const d=JSON.parse(await input.inputValue());
 d.blocked=[{floor:'mezzanine',x:2,z:2}];await input.fill(JSON.stringify(d));
 await page.getByRole('button',{name:'Validate vertical portal review'}).click();assert.match(await status.innerText(),/blocked/);
 assert.equal(await page.evaluate(()=>window.qa.state().cash),before);assert.equal(await page.evaluate(()=>window.qa.state().draft.items.length),0);
 assert.deepEqual(errors,[]);console.log('PASS existing editor conceptual floor selector, 3.2m levels, aligned rooftop elevator route review and blocked intermediate cell rejection with unchanged cash and room');
}finally{await browser.close();}
