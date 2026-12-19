import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createCareerSave,SAVE_KEY,writeSave } from '../src/world/save.js';
import { skipMovingDay } from '../src/world/entry.js';
import { withWorldPosition } from '../src/world/world-position.js';
import { COUCH_MARKS } from '../src/world/game/couch-controls.js';

const [address,out]=process.argv.slice(2);
const url=new URL(address);
assert.equal(url.hostname,'127.0.0.1');assert.equal(url.searchParams.get('qa'),'family-house');
await mkdir(out,{recursive:true});
const qaKey='tgg-world:qa:family-house:saves:v1',sentinel='untouched-couch-ordinary-save';
let game=skipMovingDay(createCareerSave({profile:{id:'couch-solo-check',name:'Jordan Couch QA',careerId:'producer',cash:126}}).save).save;
game.settings={...game.settings,sound:false,profile:'mobile-low',reducedMotion:true};
game=withWorldPosition(game,{version:1,sceneId:'scene-family-home',mode:'foot',player:{x:2.85,z:8.95,y:0,heading:0},vehicle:null,seatId:null});
const data=new Map();
assert.ok(writeSave(game,{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}).ok);
const envelope=data.get(SAVE_KEY);
const browser=await chromium.launch({executablePath:process.env.TGG_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage',
  '--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const ctx=await browser.newContext({viewport:{width:1080,height:675},reducedMotion:'reduce',serviceWorkers:'block',
    storageState:{cookies:[],origins:[{origin:url.origin,localStorage:[{name:qaKey,value:envelope},{name:SAVE_KEY,value:sentinel}]}]}});
  const external=[],errors=[],networkRoom=[];
  await ctx.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.pathname.startsWith('/__tgg/coop'))networkRoom.push(u.pathname);
    if(u.origin===url.origin||u.protocol==='blob:'||u.protocol==='data:')return r.continue();
    external.push(u.origin);return r.abort();
  });
  await ctx.addInitScript(()=>{
    window.couchTestPads=Array.from({length:4},(_,index)=>({index,id:'Synthetic Xbox '+index,mapping:'standard',connected:true,
      axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))}));
    Object.defineProperty(navigator,'getGamepads',{value:()=>window.couchTestPads.map(pad=>pad.connected?pad:null)});
  });
  const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(38000);
  const session=page.getByRole('region',{name:'Couch Crew',exact:true});
  const state=()=>session.evaluate(el=>el.couchSnapshot());
  const inputs=values=>page.evaluate(values=>{
    for(const [i,x,z,look] of values)window.couchTestPads[i].axes=[x,z,look??0,0];
  },values);
  const rec=async(value)=>page.evaluate(value=>{window.couchTestPads[0].connected=value;},value);
  async function launch(count,keyboard){
    await page.getByRole('button',{name:/^Game Modes/}).press('Enter');
    await page.getByRole('button',{name:'Couch Crew',exact:true}).press('Enter');
    await session.getByLabel('Seats').selectOption(String(count));
    await session.getByLabel('Player 1 uses keyboard').setChecked(keyboard);
    await session.getByRole('button',{name:'Start Couch Crew'}).press('Enter');
    await page.waitForFunction(n=>document.querySelector('.w-couch-canvas')?.dataset.renderedSeats===String(n),count,{timeout:95000});
    await page.waitForFunction(()=>document.querySelector('.w-couch')?.couchSnapshot?.().passes>0);
    assert.equal(await session.locator('canvas').count(),1);
    const result=await state();
    assert.equal(result.players.length,count);
    assert.equal(new Set(result.players.map(row=>row.view)).size,count);
    assert.equal(new Set(result.players.map(row=>JSON.stringify(row.camera))).size,count);
    assert.ok(result.players.every(p=>p.skinned>0&&p.grounded));
    return result;
  }
  async function leave(){
    await page.keyboard.press('Escape');
    await page.getByRole('button',{name:/^Game Modes/}).waitFor();
    assert.equal(await session.count(),0);
    const storage=await page.evaluate(([regular,qa])=>[localStorage.getItem(regular),localStorage.getItem(qa)],[SAVE_KEY,qaKey]);
    assert.deepEqual(storage,[sentinel,envelope]);
  }
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  const two=await launch(2,true);
  await page.keyboard.down('w');
  await inputs([[0,1,0]]);
  await page.waitForFunction(initial=>{
    const players=document.querySelector('.w-couch').couchSnapshot().players;
    return players[0].z<initial[0].z-.65&&players[1].x>initial[1].x+.65;
  },two.players);
  await page.keyboard.up('w');
  await inputs([[0,0,0]]);
  const twoAfter=await state();
  assert.ok(Math.abs(twoAfter.players[0].x-two.players[0].x)<.05);
  assert.ok(Math.abs(twoAfter.players[1].z-two.players[1].z)<.05);
  await page.screenshot({path:out+'/couch-keyboard-pad.png'});
  console.log('PASS two live views: keyboard and Xbox input moved different players simultaneously');
  await leave();

  const three=await launch(3,false);
  await inputs([[0,-1,0],[1,0,-1],[2,1,0]]);
  await page.waitForFunction(initial=>{
    const p=document.querySelector('.w-couch').couchSnapshot().players;
    return p[0].x<initial[0].x-.55&&p[1].z<initial[1].z-.55&&p[2].x>initial[2].x+.55;
  },three.players);
  await inputs([[0,0,0],[1,0,0],[2,0,0]]);
  const before=await state();
  await rec(false);
  await session.getByText('Reconnect original controller',{exact:true}).waitFor();
  await inputs([[0,-1,0],[1,0,-1]]);
  await page.waitForFunction(z=>document.querySelector('.w-couch').couchSnapshot().players[1].z<z-.5,before.players[1].z);
  assert.ok(Math.abs((await state()).players[0].x-before.players[0].x)<.06);
  await rec(true);
  await session.getByText('Release controls to resume',{exact:true}).waitFor();
  await inputs([[0,0,0],[1,0,0]]);
  await session.getByText('Release controls to resume',{exact:true}).waitFor({state:'hidden'});
  await page.screenshot({path:out+'/couch-three-controls.png'});
  console.log('PASS three separate pads and disconnect/neutral reconnect without seat swap');
  await leave();

  const four=await launch(4,false);
  await inputs([[0,-1,0],[1,0,-1],[2,1,0],[3,0,1]]);
  await page.waitForFunction(initial=>{
    const p=document.querySelector('.w-couch').couchSnapshot().players;
    return p[0].x<initial[0].x-.45&&p[1].z<initial[1].z-.45&&p[2].x>initial[2].x+.45&&p[3].z>initial[3].z+.45;
  },four.players);
  await inputs([[0,0,0],[1,0,0],[2,0,0],[3,0,0]]);
  console.log('PASS four separate Xbox local controls and four unique native cameras');
  const steer=async target=>page.evaluate(target=>new Promise((resolve,reject)=>{
    const stopAt=performance.now()+35_000;
    const timer=setInterval(()=>{
      const state=document.querySelector('.w-couch').couchSnapshot();
      let arrived=0;
      for(const [index,p] of state.players.entries()){
        const x=target.x-p.x,z=target.z-p.z,len=Math.hypot(x,z);
        if(len<.6)arrived++;
        const scale=len<.6?0:Math.min(1,len*1.4)/len;
        window.couchTestPads[index].axes=[x*scale,z*scale,0,0];
      }
      if(arrived===state.players.length||performance.now()>stopAt){
        clearInterval(timer);
        window.couchTestPads.forEach(p=>{p.axes=[0,0,0,0];});
        if(arrived===state.players.length)resolve(true);
        else reject(new Error('Waypoint blocked '+JSON.stringify(state.players.map(({x,z})=>({x,z})))));
      }
    },55);
  }),target);
  const checkIn=async expected=>{
    await page.evaluate(()=>window.couchTestPads.forEach(p=>{p.buttons[2]={pressed:true,value:1,touched:true};}));
    await page.waitForFunction(n=>document.querySelector('.w-couch').couchSnapshot().stage===n,expected);
    await page.evaluate(()=>window.couchTestPads.forEach(p=>{p.buttons[2]={pressed:false,value:0,touched:false};}));
  };
  await steer(COUCH_MARKS[0]);await checkIn(1);
  // The second mark is outside the fence. Take the published north gate,
  // then follow the west side of the same park; don't cross collision.
  await steer({x:53.8,z:26.3});
  await steer({x:53.8,z:22.15});
  await steer({x:41.8,z:22.15});
  await steer(COUCH_MARKS[1]);await checkIn(2);
  await session.getByText('Crew loop complete',{exact:true}).waitFor();
  await page.screenshot({path:out+'/couch-four-finish.png'});
  console.log('PASS all four real Chester players cleared the two shared marks with their own X inputs');
  await leave();
  await page.getByRole('button',{name:/^Continue(?:\s|$)/i}).first().press('Enter');
  await page.waitForFunction(()=>window.__TGG_WORLD__?.save?.profile?.id==='couch-solo-check'&&
    window.__TGG_WORLD__.session?.playerIdentity?.status==='licensed',null,{timeout:95000});
  assert.equal(await page.evaluate(()=>window.__TGG_WORLD__.save.profile.cash),126);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),SAVE_KEY),sentinel);
  assert.deepEqual(errors,[]);
  assert.deepEqual(networkRoom,[]);
  assert.deepEqual(external,[]);
  await writeFile(out+'/couch-proof.json',JSON.stringify({p1KeyboardP2Controller:true,threePads:true,fourPads:true,oneCanvasDistinctCameras:true,
    sharedMarks:2,disconnectedSeatNeutralGate:true,byteIdenticalSavesBeforeContinue:true,ordinaryContinue:true,
    roomRequests:networkRoom,externalRequests:external,pageErrors:errors},null,2));
  console.log('PASS isolated save bytes, normal Continue, no room or external requests');
}finally{await browser.close();}
