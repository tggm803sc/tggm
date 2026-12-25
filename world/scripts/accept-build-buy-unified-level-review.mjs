import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const url=process.argv[2];if(!url)throw new Error('fixture URL required');
const browser=await chromium.launch({executablePath:process.env.TGG_CHROME||undefined,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const context=await browser.newContext({viewport:{width:1600,height:1000},acceptDownloads:true});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);await page.locator('dialog[open]').waitFor();
 const before=await page.evaluate(()=>window.qa.state().cash);
 await page.getByText('Architecture sketch & furnishing presets',{exact:true}).click();
 await page.getByLabel('Architecture furnishing pocket').selectOption('living');
 await page.getByRole('button',{name:'Sketch enclosing perimeter'}).click();
 await page.getByText('TGG Live & Unreal review',{exact:true}).click();
 const capture=async()=>{
  await page.getByRole('button',{name:'Prepare detached Unreal review'}).click();
  await page.getByLabel('Unreal scene review status').filter({hasText:'Review ready'}).waitFor();
  return await page.getByLabel('Detached scene package JSON').inputValue();
 };
 const ground=await capture();
 assert.ok(JSON.parse(ground).wall_segments.length>0);
 await page.getByLabel('Architecture review floor').selectOption('penthouse');
 await page.getByRole('button',{name:'Sketch enclosing perimeter'}).click();
 await page.getByRole('button',{name:'Clear sketch only'}).click();
 const upper=await capture();
 assert.equal(ground,upper,'conceptual upper sketch must never become ground export');
 await page.getByLabel('Architecture review floor').selectOption('ground');
 await page.getByRole('button',{name:'Clear sketch only'}).click();
 const empty=await capture();
 assert.equal(JSON.parse(empty).wall_segments.length,0);
 const state=await page.evaluate(()=>window.qa.state());assert.equal(state.cash,before);assert.equal(state.room.items.length,0);assert.deepEqual(errors,[]);
 console.log('PASS independent conceptual upper sketch never changes ground scene review package; no save changes');
}finally{await browser.close();}
