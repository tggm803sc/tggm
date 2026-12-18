/** Click the real workshop UI on a disposable localhost career. */
import assert from 'node:assert/strict';
import {createServer as createHttp} from 'node:http';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {createServer as createVite} from 'vite';

const route='/motors-yard-check';
const vite=await createVite({root:fileURLToPath(new URL('../',import.meta.url)),
  appType:'custom',server:{middlewareMode:true,hmr:false}});
const server=createHttp(async(req,res)=>{
  if(req.url!==route)return vite.middlewares(req,res);
  res.setHeader('Content-Type','text/html');
  res.end(await vite.transformIndexHtml(route,`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
    <button id="workshop">Enter TGG Motors Yard</button><script type="module">
    import {openMotorsYard} from '/src/world/game/motors-yard-panel.js';
    import '/src/world/game/motors-yard-panel.css';
    import {applyMotorsYardAction} from '/src/world/motors-yard.js';
    import {createCareerSave,readSaveSlots,writeSave} from '/src/world/save.js';
    const scratchStorage={getItem:()=>localStorage.getItem('motors-workshop-proof'),
      setItem:(_,value)=>localStorage.setItem('motors-workshop-proof',value)};
    let save=readSaveSlots(scratchStorage).saves[0];
    if(!save){
      save=createCareerSave({profile:{id:'yard-qa',name:'Jordan',careerId:'music-producer',cash:900}}).save;
      save.world.garage.vehicles[0].condition=85;
      save.world.garage.vehicles[0].tuning={ecu:'touring-ecu'};
      save.world.garage.vehicles.push({id:'compact-sedan',name:'Silver Compact',condition:100,fuel:75});
      save=writeSave(save,scratchStorage).save;
    }
    document.querySelector('#workshop').onclick=()=>openMotorsYard({save,root:document.body,onAction(request){
      const result=applyMotorsYardAction(save,request);
      if(!result.ok)return result;
      save=writeSave(result.save,scratchStorage).save;
      return {...result,save};
    }});
    window.workshopReady=true;
    </script>`));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
  browser=await chromium.launch({executablePath:process.env.TGG_CHROME||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  const url='http://127.0.0.1:'+server.address().port+route;
  for(const mobile of [false,true]){
    const viewport=mobile?{width:390,height:844}:{width:1040,height:720};
    const context=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'});
    try{
      const page=await context.newPage();
      const errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      await page.goto(url);
      const act=button=>mobile?button.tap():button.click();
      const enter=async()=>{await page.waitForFunction(()=>window.workshopReady);await act(page.getByRole('button',{name:'Enter TGG Motors Yard'}));};
      const panel=page.getByRole('dialog',{name:'TGG Motors Yard'});
      await enter();
      await panel.waitFor();
      const box=await panel.boundingBox();
      assert.ok(box.x>=0&&box.x+box.width<=viewport.width&&box.y>=0&&box.height<=viewport.height+1,JSON.stringify(box));
      await act(panel.locator('[data-action="tune-launch"]'));
      await panel.getByText('$760',{exact:true}).waitFor();
      await act(panel.getByRole('button',{name:'Run dyno'}));
      const report=panel.getByRole('table',{name:'Dyno report'});
      await report.waitFor();
      const speeds=await report.getByRole('row').last().getByRole('cell').allTextContents();
      assert.ok(parseInt(speeds[1],10)>parseInt(speeds[0],10),JSON.stringify(speeds));
      await act(panel.getByRole('button',{name:'Repair · $90',exact:true}));
      await panel.getByText('$670',{exact:true}).waitFor();
      assert.equal(await panel.getByRole('button',{name:'Full condition'}).isDisabled(),true);
      await act(panel.getByRole('button',{name:'Close workshop'}));
      await panel.waitFor({state:'detached'});
      await page.reload();
      await enter();
      await panel.getByText('$670',{exact:true}).waitFor();
      assert.equal(await panel.locator('[data-action="tune-launch"]').textContent(),'Active');
      await panel.getByLabel('Owned vehicle').selectOption('compact-sedan');
      assert.equal(await panel.locator('[data-action="tune-stock"]').textContent(),'Active');
      assert.equal(await panel.locator('[data-action="tune-launch"]').textContent(),'Install · $140');
      await panel.getByLabel('Owned vehicle').selectOption('family-sedan');
      await act(panel.locator('[data-action="tune-stock"]'));
      await act(panel.locator('[data-action="tune-launch"]'));
      await panel.getByText('$670',{exact:true}).waitFor();
      assert.equal(await panel.locator('[data-action="tune-launch"]').textContent(),'Active');
      assert.deepEqual(errors,[]);
      console.log('MOTORS_YARD_BROWSER_PASS',mobile?'portrait':'desktop',JSON.stringify({speeds,errors}));
    }finally{await context.close();}
  }
}finally{
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
  await vite.close();
}
