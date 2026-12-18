/** Run actual routed cues through Chromium's WebAudio graph at 48 kHz. */
import assert from 'node:assert/strict';
import {createServer as createHttp} from 'node:http';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {createServer as createVite} from 'vite';

const route='/world-foley-proof';
const vite=await createVite({root:fileURLToPath(new URL('../',import.meta.url)),
  appType:'custom',server:{middlewareMode:true,hmr:false}});
const server=createHttp(async(req,res)=>{
  if(req.url!==route)return vite.middlewares(req,res);
  res.setHeader('Content-Type','text/html');
  res.end(await vite.transformIndexHtml(route,`<!doctype html><button>Test local foley</button><script type="module">
    import {createAudio} from '/src/world/game/audio.js';
    import {createWorldFoley,FOLEY_KINDS} from '/src/world/game/world-foley.js';
    window.measure=async(muted=false)=>{
      const result={};
      for(const kind of FOLEY_KINDS){
        const rate=48000;
        const ctx=new OfflineAudioContext(2,rate,rate);
        const audio=createAudio({enabled:!muted,createContext:()=>ctx});
        const foley=createWorldFoley((cue,opts)=>audio.cue(cue,opts));
        if(kind.startsWith('foot-')){
          const surface=kind.slice(5);
          for(let i=0;i<22;i++)foley.step({delta:1/60,distance:3.5/60,speed:3.5,grounded:true,surface});
        }else if(kind==='turbo-blowoff'){
          for(let i=0;i<4;i++)foley.turbo({delta:.05,speed:20,boosting:true,throttle:.9});
          foley.turbo({delta:.05,speed:20,boosting:false,throttle:.1});
        }else foley.interaction(kind,{pan:.5});
        const rendered=await ctx.startRendering();
        const left=rendered.getChannelData(0),right=rendered.getChannelData(1);
        let energy=0,other=0,peak=0,hash=0;
        for(let i=0;i<left.length;i++){
          energy+=left[i]*left[i]; other+=right[i]*right[i];
          peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
          hash=(Math.imul(hash,31)+Math.round(left[i]*99999))>>>0;
        }
        result[kind]={rms:Math.sqrt(energy/left.length),other:Math.sqrt(other/right.length),peak,hash};
        audio.dispose();
      }
      return result;
    };
  </script>`));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
  browser=await chromium.launch({executablePath:process.env.TGG_CHROME||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
  await page.goto('http://127.0.0.1:'+server.address().port+route);
  await page.waitForFunction(()=>window.measure);
  const data=await page.evaluate(()=>window.measure());
  const mute=await page.evaluate(()=>window.measure(true));
  const signatures=new Set();
  for(const [kind,row] of Object.entries(data)){
    assert.ok(row.peak>.01&&row.peak<.40,kind+': '+row.peak);
    assert.ok(row.rms>.001,kind);
    if(kind==='basketball-swish'||kind==='fridge-open'||kind==='stove-sizzle')assert.ok(row.other>row.rms,kind+' stereo pan');
    assert.equal(mute[kind].peak,0,kind+' muted graph');
    signatures.add(row.hash);
  }
  assert.equal(signatures.size,8);
  assert.deepEqual(errors,[]);
  console.log('WORLD_FOLEY_WEB_AUDIO_PASS',JSON.stringify({cues:Object.keys(data),signatures:signatures.size,errors}));
}finally{
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
  await vite.close();
}
