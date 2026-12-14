/**
 * Exact-head three-way QA (original source / global batch / local 18-batch)
 * in the same frozen-traffic scene at BOTH normal driving camera checkpoints.
 * Persist EVERY JSON, screenshot, PNG diff, and summary BEFORE asserting the
 * observational diagnostic. Parent 215-draw gate is NEVER recalibrated.
 */
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {comparePerClumpStrategy,assertPerClumpDiagnostic}
  from './chester-per-clump-strategy.mjs';
const url=new URL(process.argv[2]||'http://127.0.0.1:4173/chester-perf.html');
if(!['127.0.0.1','localhost'].includes(url.hostname)||
  url.pathname!=='/chester-perf.html')
  throw Error('qa_browser_must_use_local_fixture_only');
const sha=process.env.TGG_BUILD_REF;
if(!/^[0-9a-f]{40}$/i.test(sha||''))throw Error('exact_head_sha_required');
url.searchParams.set('tggChesterGrassBatch','0');
const dir=path.resolve(process.env.TGG_EVIDENCE_DIR||'chester-per-clump-evidence');
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,args:[
  '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist','--disable-background-timer-throttling',
]});
const page=await browser.newPage({viewport:{width:430,height:970},deviceScaleFactor:1});
const errors=[],results=[];
page.on('pageerror',err=>errors.push('page: '+String(err.message).slice(0,500)));
page.on('console',msg=>{if(msg.type()==='error')
  errors.push('console: '+msg.text().slice(0,500));});
const PNG_MAGIC=Buffer.from([137,80,78,71,13,10,26,10]);
async function imageDiff(left,right,prefix){
  const out=await page.evaluate(async({a,b})=>{
    const read=src=>new Promise((resolve,reject)=>{
      const img=new Image();img.onload=()=>resolve(img);
      img.onerror=()=>reject(Error('screenshot_png_decode_failed'));
      img.src='data:image/png;base64,'+src;
    });
    const [l,r]=await Promise.all([read(a),read(b)]);
    if(l.width!==r.width||l.height!==r.height)
      throw Error('screenshot_dimensions_changed');
    const canvas=document.createElement('canvas');
    canvas.width=l.width;canvas.height=l.height;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(!ctx)throw Error('png_diff_context_missing');
    ctx.drawImage(l,0,0);
    const li=ctx.getImageData(0,0,canvas.width,canvas.height);
    ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(r,0,0);
    const ri=ctx.getImageData(0,0,canvas.width,canvas.height);
    const diff=ctx.createImageData(canvas.width,canvas.height);
    let changed=0,sum=0;
    for(let i=0;i<li.data.length;i+=4){
      const dr=Math.abs(li.data[i]-ri.data[i]);
      const dg=Math.abs(li.data[i+1]-ri.data[i+1]);
      const db=Math.abs(li.data[i+2]-ri.data[i+2]);
      const avg=(dr+dg+db)/3;sum+=avg;if(avg>=24)changed++;
      diff.data[i]=Math.min(255,dr*2);
      diff.data[i+1]=Math.min(255,dg*2);
      diff.data[i+2]=Math.min(255,db*2);
      diff.data[i+3]=255;
    }
    ctx.putImageData(diff,0,0);
    return {width:canvas.width,height:canvas.height,changedPixelsOver24:changed,
      changedFraction:changed/(canvas.width*canvas.height),
      meanAbsoluteChannelDifference:sum/(canvas.width*canvas.height),
      png:canvas.toDataURL('image/png')};
  },{a:left.toString('base64'),b:right.toString('base64')});
  const {png,...numbers}=out;
  const bytes=Buffer.from(png.split(',')[1]||'','base64');
  if(bytes.length<40||!bytes.subarray(0,8).equals(PNG_MAGIC))
    throw Error('invalid_generated_png_diff');
  const name=prefix+'-amplified-diff.png';
  await writeFile(path.join(dir,name),bytes);
  return {...numbers,diffSaved:true,diffFile:name,
    autoOwnerApproved:false,requiresHumanVisualReview:true};
}
try{
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:120000});
  await page.waitForFunction(()=>!!window.__TGG_CHESTER_PERF__?.state()?.sceneIdentity,
    null,{timeout:120000});
  const session=await page.evaluate(()=>window.__TGG_CHESTER_PERF__.state());
  console.log('CHESTER_THREE_WAY_SESSION',JSON.stringify({
    sha,sessionId:session.sessionId,sceneIdentity:session.sceneIdentity,
  }));
  for(const checkpoint of ['handoff','family-frontage']){
    const configured=await page.evaluate(label=>
      window.__TGG_CHESTER_PERF__.setCheckpoint(label),checkpoint);
    const captures=[],images=[];
    console.log('CHESTER_THREE_WAY_POSE',JSON.stringify(configured));
    for(const mode of ['0','1','2']){
      const toggled=await page.evaluate(value=>
        window.__TGG_CHESTER_PERF__.setBatchMode(value),mode);
      if(toggled.mode!==mode||toggled.sourceBlades!==216||
        toggled.perClumpBatches!==18||toggled.perClumpInstances!==12||
        !toggled.sameScene)throw Error('unverified_18x12_strategy_toggle');
      const item=await page.evaluate(head=>
        window.__TGG_CHESTER_PERF__.capture240(head),sha);
      if(item.checkpoint!==checkpoint||item.tggChesterGrassBatch!==mode)
        throw Error('wrong_capture_checkpoint_or_mode');
      const png=await page.locator('#chester-perf-canvas').screenshot({timeout:90000});
      const prefix='chester-'+checkpoint+'-'+mode;
      item.screenshot=prefix+'.png';
      await writeFile(path.join(dir,prefix+'.png'),png);
      await writeFile(path.join(dir,prefix+'.json'),JSON.stringify(item,null,2)+'\n');
      captures.push(item);images.push(png);
      console.log('CHESTER_THREE_WAY_CAPTURE',JSON.stringify({
        checkpoint,mode,drawCalls:item.drawCalls,triangles:item.triangles,
        frames:item.frames,p50Ms:item.p50Ms,p95Ms:item.p95Ms,
        originalBladesInFrustum:item.sourceGrassFrustum?.sourceInFrustum,
        visibleClumps:item.sourceGrassFrustum?.perClumpInFrustum,
      }));
    }
    const sourceToLocal=await imageDiff(images[0],images[2],
      'chester-'+checkpoint+'-original-vs-local');
    const globalToLocal=await imageDiff(images[1],images[2],
      'chester-'+checkpoint+'-global-vs-local');
    const result=comparePerClumpStrategy(captures,{
      originalVsPerClump:sourceToLocal,
      globalVsPerClump:globalToLocal,
    });
    results.push(result);
    await writeFile(path.join(dir,'chester-'+checkpoint+'-three-way-comparison.json'),
      JSON.stringify(result,null,2)+'\n');
    console.log('CHESTER_THREE_WAY_COMPARE',JSON.stringify({
      checkpoint,diagnosticPassed:result.diagnosticPassed,
      failures:result.failures,metrics:result.metrics,
      sourceVsLocalPixelDiff:sourceToLocal.changedFraction,
      globalVsLocalPixelDiff:globalToLocal.changedFraction,
    }));
  }
  const all={
    schema:1,sha,source:'Three.js Chromium SwiftShader, one page, one scene, two driving poses',
    exactThreeWayCaptures:6,totalFrameSamples:6*240,
    comparisons:results,errors,ownerApproved:false,
    parentGlobalStrict215Gate:'unchanged_and_parent_realistic_checkpoints_failed',
    normalTouchRoute:'PR #644 separately passed 164 steps; not rerun by this QA child',
    deviceAcceptance:false,gameSaveMutation:false,
    diagnosticPassed:results.length===2&&results.every(x=>x.diagnosticPassed)&&errors.length===0,
  };
  await writeFile(path.join(dir,'chester-per-clump-summary.json'),
    JSON.stringify(all,null,2)+'\n');
  if(errors.length)throw Error('browser_page_errors');
  for(const result of results)assertPerClumpDiagnostic(result);
  console.log('CHESTER_THREE_WAY_RESULT PASS',JSON.stringify({
    sha,diagnosticPassed:true,checkpoints:results.length}));
}catch(error){
  await writeFile(path.join(dir,'chester-per-clump-failure.json'),
    JSON.stringify({sha,reason:String(error.message||error),results,errors,
      ownerApproved:false},null,2)+'\n');
  console.error('CHESTER_THREE_WAY_RESULT FAIL',String(error.stack||error));
  process.exitCode=1;
}finally{await browser.close();}
