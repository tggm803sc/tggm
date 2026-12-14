/**
 * Real 240-frame paired A/B evidence in ONE browser tab and ONE constructed
 * Chester scene. Does not load a player save, interact with real Studio, run
 * the normal-touch route or change game quality between A and B.
 *
 * Both capture JSONs + PNGs and amplified diff PNGs are WRITTEN FIRST.
 * Strict acceptance is asserted only after all diagnostics are saved.
 */
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {compareMatchedChester,assertMatchedChesterResult} from './chester-matched-gate.mjs';

const uri=process.argv[2]||process.env.TGG_CHESTER_BENCH_URL||
  'http://127.0.0.1:4173/chester-perf.html';
const head=process.env.TGG_BUILD_REF;
const output=path.resolve(process.env.TGG_EVIDENCE_DIR||'chester-matched-ab-evidence');
if(!/^[a-f0-9]{40}$/i.test(head||''))throw Error('exact_head_required');
const fixedUrl=new URL(uri);
if(fixedUrl.hostname!=='127.0.0.1'&&fixedUrl.hostname!=='localhost')
  throw Error('localhost_only_qa_benchmark');
if(fixedUrl.pathname!=='/chester-perf.html')throw Error('qa_page_only');
fixedUrl.searchParams.set('tggChesterGrassBatch','0');
await mkdir(output,{recursive:true});

const browser=await chromium.launch({headless:true,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist','--disable-background-timer-throttling',
]});
const page=await browser.newPage({viewport:{width:430,height:970},deviceScaleFactor:1});
const browserErrors=[],results=[];
const requestedCheckpoints=process.env.TGG_CHESTER_CHECKPOINTS||'';
if(requestedCheckpoints&&requestedCheckpoints!=='grass-overview')
  throw Error('chester_benchmark_checkpoint_not_allowlisted');
const checkpoints=requestedCheckpoints==='grass-overview'?
  ['grass-overview']:['handoff','family-frontage'];
page.on('pageerror',err=>{browserErrors.push(String(err.stack||err.message).slice(0,1500));});
page.on('console',message=>{if(message.type()==='error')
  browserErrors.push(message.text().slice(0,700));});

async function producePixelDifference(basePng,candidatePng,label){
  const result=await page.evaluate(async ({base64a,base64b})=>{
    const decode=src=>new Promise((resolve,reject)=>{
      const image=new Image();image.onload=()=>resolve(image);
      image.onerror=()=>reject(Error('png_decode_failed'));
      image.src='data:image/png;base64,'+src;
    });
    const [left,right]=await Promise.all([decode(base64a),decode(base64b)]);
    if(left.width!==right.width||left.height!==right.height)
      throw Error('png_dimensions_mismatch');
    const canvas=document.createElement('canvas');
    canvas.width=left.width;canvas.height=left.height;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(!ctx)throw Error('png_diff_canvas_unavailable');
    ctx.drawImage(left,0,0);
    const a=ctx.getImageData(0,0,canvas.width,canvas.height);
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(right,0,0);
    const b=ctx.getImageData(0,0,canvas.width,canvas.height);
    const diff=ctx.createImageData(canvas.width,canvas.height);
    let changed=0,total=0;
    for(let i=0;i<a.data.length;i+=4){
      const r=Math.abs(a.data[i]-b.data[i]);
      const g=Math.abs(a.data[i+1]-b.data[i+1]);
      const blue=Math.abs(a.data[i+2]-b.data[i+2]);
      const magnitude=(r+g+blue)/3;
      if(magnitude>=24)changed++;
      total+=magnitude;
      // Increase faint differences 2x to make them reviewable.
      diff.data[i]=Math.min(255,r*2);
      diff.data[i+1]=Math.min(255,g*2);
      diff.data[i+2]=Math.min(255,blue*2);
      diff.data[i+3]=255;
    }
    ctx.putImageData(diff,0,0);
    return {width:canvas.width,height:canvas.height,
      changedPixelsOver24:changed,
      changedFraction:changed/(canvas.width*canvas.height),
      meanAbsoluteChannelDifference:total/(canvas.width*canvas.height),
      png:canvas.toDataURL('image/png')};
  },{base64a:basePng.toString('base64'),base64b:candidatePng.toString('base64')});
  const {png,...metadata}=result;
  const diffName='chester-'+label+'-amplified-diff.png';
  const bytes=Buffer.from(png.split(',')[1],'base64');
  const magic=Buffer.from([137,80,78,71,13,10,26,10]);
  if(bytes.length<40||!bytes.subarray(0,8).equals(magic))
    throw Error('invalid_diff_png');
  await writeFile(path.join(output,diffName),bytes);
  return {...metadata,diffSaved:true,diffFile:diffName,
    humanVisualReviewRequired:true,autoVisualApproval:false};
}
try{
  await page.goto(fixedUrl.href,{waitUntil:'domcontentloaded',timeout:150000});
  await page.waitForFunction(()=>Boolean(window.__TGG_CHESTER_PERF__?.state()?.sceneIdentity),
    null,{timeout:150000});
  const startState=await page.evaluate(()=>window.__TGG_CHESTER_PERF__.state());
  console.log('CHESTER_MATCHED_SESSION',JSON.stringify({
    sessionId:startState.sessionId,scene:startState.sceneIdentity,
    grass:startState.grassBatch,mode:startState.mode,
  }));
  for(const checkpoint of checkpoints){
    const captures=[],images=[];
    const configured=await page.evaluate(label=>
      window.__TGG_CHESTER_PERF__.setCheckpoint(label),checkpoint);
    console.log('CHESTER_MATCHED_POSE',JSON.stringify(configured));
    for(const mode of ['0','1']){
      const toggled=await page.evaluate(value=>
        window.__TGG_CHESTER_PERF__.setBatchMode(value),mode);
      if(toggled.mode!==mode||toggled.sourceBlades!==216||!toggled.sameScene)
        throw Error('grass_toggle_not_216_same_scene');
      const capture=await page.evaluate(sha=>
        window.__TGG_CHESTER_PERF__.capture240(sha),head);
      const image=await page.locator('#chester-perf-canvas').screenshot({timeout:90000});
      const name='chester-'+checkpoint+'-'+mode+'.png';
      capture.screenshot=name;
      await writeFile(path.join(output,name),image);
      await writeFile(path.join(output,'chester-'+checkpoint+'-'+mode+'.json'),
        JSON.stringify(capture,null,2)+'\n');
      captures.push(capture);images.push(image);
      console.log('CHESTER_MATCHED_CAPTURE',JSON.stringify({
        checkpoint,mode,frames:capture.frames,
        drawCalls:capture.drawCalls,triangles:capture.triangles,
        p50Ms:capture.p50Ms,p95Ms:capture.p95Ms,fps:capture.observedFps,
        sourceGrassFrustum:capture.sourceGrassFrustum,
      }));
    }
    let visual=null;
    try{visual=await producePixelDifference(images[0],images[1],checkpoint);}
    catch(err){visual={diffSaved:false,reason:String(err.message||err)};}
    const compared=compareMatchedChester(captures[0],captures[1],{visual});
    results.push(compared);
    // Save the comparison for EVERY checkpoint before throwing on any failed gate.
    await writeFile(path.join(output,'chester-'+checkpoint+'-comparison.json'),
      JSON.stringify(compared,null,2)+'\n');
    console.log('CHESTER_MATCHED_COMPARISON',JSON.stringify({
      checkpoint,savings:compared.drawCallsSaved,strictPass:compared.strictPass,
      findings:compared.findings,visual:compared.visual,
    }));
  }
  const summary={
    schema:1,headSha:head,browser:'Chromium SwiftShader software-only',
    diagnosticOverviewOnly:requestedCheckpoints==='grass-overview',
    replacesGameplayPerformanceEvidence:false,
    checkpoints:results,source:'same build, same tab, same scene; frozen local traffic',
    normalTouchRoute:'separate unmodified CI job',physicalAndroid:false,
    ownerVisualSignoff:false,strictPass:results.length===checkpoints.length&&results.every(r=>r.strictPass),
    browserErrors,
  };
  await writeFile(path.join(output,'chester-matched-summary.json'),
    JSON.stringify(summary,null,2)+'\n');
  if(browserErrors.length)throw Error('chester_browser_errors');
  for(const item of results)assertMatchedChesterResult(item);
  console.log('CHESTER_MATCHED_RESULT PASS',head);
}catch(error){
  // Preserve artifacts even on Playwright exceptions, missing frames, visual
  // differences or threshold regressions. Never suppress exit code 1.
  await writeFile(path.join(output,'chester-matched-failure.json'),JSON.stringify({
    headSha:head,result:'failed',reason:String(error?.message||error),
    results,browserErrors,
  },null,2)+'\n');
  console.error('CHESTER_MATCHED_RESULT FAIL',error?.stack||error);
  process.exitCode=1;
}finally{await browser.close();}
