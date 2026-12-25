import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {chromium} from 'playwright';
const server=await createServer({configFile:false,root:new URL('../',import.meta.url).pathname,server:{host:'127.0.0.1',port:0},plugins:[{name:'preview-smoke',configureServer(s){s.middlewares.use('/__beat_preview_smoke',(_req,res)=>{res.setHeader('content-type','text/html');res.end('<!doctype html><div id="root"></div>');});}}]});
await server.listen();
let browser;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',args:['--no-sandbox']});
 const page=await browser.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const {port}=server.httpServer.address();
 await page.goto('http://127.0.0.1:'+port+'/__beat_preview_smoke');
 await page.evaluate(async()=>{
  const {mountStudioConsole}=await import('/src/world/game/studio-console-ui.js');
  mountStudioConsole({root:document.querySelector('#root')});
 });
 const panel=page.getByRole('region',{name:'Original procedural beat preview'});
 const play=panel.getByRole('button',{name:'Play original beat preview'}),stop=panel.getByRole('button',{name:'Stop preview'});
 assert.equal(await play.isEnabled(),true);assert.equal(await stop.isDisabled(),true);
 await play.click();await panel.getByText('Playing at 136 BPM', {exact:false}).waitFor();
 await panel.getByRole('checkbox',{name:'Mute Kick'}).check();
 await stop.click();await panel.getByText('Preview stopped.',{exact:false}).waitFor();
 await panel.getByRole('spinbutton',{name:'Preview BPM'}).fill('120');
 await panel.getByRole('spinbutton',{name:'Preview BPM'}).press('Tab');
 await play.click();await panel.getByText('Playing at 120 BPM',{exact:false}).waitFor();
 await page.getByRole('button',{name:'Play the session'}).click();
 await panel.getByText('Preview stopped.',{exact:false}).waitFor();
 await panel.getByText('Edit 16-step pattern').click();
 await panel.getByRole('button',{name:'Kick step 1',exact:true}).click();
 assert.equal(await panel.getByRole('button',{name:'Kick step 1',exact:true}).getAttribute('aria-pressed'),'false');
 const downloadEvent=page.waitForEvent('download');
 await panel.getByRole('button',{name:'Export preview WAV'}).click();
 const download=await downloadEvent;
 assert.equal(download.suggestedFilename(),'tgg-original-beat.wav');
 assert.equal(await download.failure(),null);
 const decoded=await page.evaluate(async()=>{
  const mod=await import('/src/world/studio-procedural-beat.js');
  const context=new AudioContext();try{const wav=mod.createProceduralPreview().exportWav(120);const audio=await context.decodeAudioData(wav);return {duration:audio.duration,channels:audio.numberOfChannels,nonSilent:audio.getChannelData(0).some(v=>Math.abs(v)>.01)};}finally{await context.close();}
 });
 assert.equal(decoded.channels,1);assert.ok(Math.abs(decoded.duration-8)<.01);assert.ok(decoded.nonSilent);
 await page.getByRole('button',{name:'Leave the console'}).click();
 assert.equal(await panel.count(),0);assert.deepEqual(errors,[]);
 console.log('Actual Chromium console: explicit play, native WebAudio context, mute UI, stop, BPM restart, main transport stop, teardown PASS. Audible output not independently measured.');
}finally{await browser?.close();await server.close();}
