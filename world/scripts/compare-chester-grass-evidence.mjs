/**
 * Compare a previously captured 240-frame SwiftShader baseline with an exact
 * candidate head. Screenshots are diagnostics, not a false "zero differences"
 * assertion: original grass heights are randomized between independent runs.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const [baselineDir, candidateDir, outputDir] = process.argv.slice(2);
if (!baselineDir || !candidateDir || !outputDir) {
  throw new Error('usage: compare-chester-grass-evidence.mjs baseline-dir candidate-dir output-dir');
}
await mkdir(outputDir,{recursive:true});
const labels=['handoff','family-frontage','living-room'];
const results=[];
const gates=[];
const controls = row => ({
  renderer:row.graphics?.renderer, profile:row.graphics?.profile, pixelRatio:row.graphics?.pixelRatio,
  renderScale:row.graphics?.renderScale, adaptiveScale:row.renderBudget?.adaptiveScale,
  mode:row.mode, player:row.playerPosition??row.position,
  vehicle:row.vehiclePosition, camera:row.cameraPose, traffic:row.trafficState,
});
function compareControls(base,now) {
  return Object.fromEntries(Object.keys(base).map(key=>{
    const a=base[key]??null,b=now[key]??null;
    return [key,{baseline:a,candidate:b,state:a===null||b===null?'unobserved':JSON.stringify(a)===JSON.stringify(b)?'match':'mismatch'}];
  }));
}
for (const label of labels){
  const read=async dir=>JSON.parse(await readFile(path.join(dir,'chester-perf-'+label+'.json'),'utf8'));
  let base, now;
  try { [base,now]=await Promise.all([read(baselineDir),read(candidateDir)]); }
  catch(error) { gates.push('Missing or malformed evidence at '+label+': '+(error.code??error.name)); continue; }
  const original=base.graphics?.stats?.drawCalls;
  const optimized=now.graphics?.stats?.drawCalls;
  const savings=original-optimized;
  const row={
    label,
    controls:compareControls(controls(base),controls(now)),
    baseline:{frames:base.frames,drawCalls:original,triangles:base.graphics?.stats?.triangles,p50Ms:base.p50Ms,p95Ms:base.p95Ms,fps:base.observedFps,
      adaptiveScale:base.renderBudget?.adaptiveScale,sceneBuildAttach:base.sceneBuildAttach,
      renderer:base.graphics?.renderer},
    candidate:{frames:now.frames,drawCalls:optimized,triangles:now.graphics?.stats?.triangles,p50Ms:now.p50Ms,p95Ms:now.p95Ms,fps:now.observedFps,
      adaptiveScale:now.renderBudget?.adaptiveScale,sceneBuildAttach:now.sceneBuildAttach,
      renderer:now.graphics?.renderer,playerPosition:now.playerPosition,
      vehiclePosition:now.vehiclePosition,chesterGrassBatch:now.chesterGrassBatch},
    drawCallsSaved:savings,
    measuredDrawReductionPercent:Math.round(savings/original*1000)/10,
    fpsDelta:now.observedFps-base.observedFps,
  };
  results.push(row);
  if(base.frames!==240||now.frames!==240||!Number.isFinite(savings))
    gates.push('Invalid 240-frame evidence for '+label);
  if(label!=='living-room'){
    if(now.chesterGrassBatch?.applied!==true||now.chesterGrassBatch?.blades!==216)
      gates.push('Chester batch provenance missing at '+label);
    // Traffic, camera and SwiftShader render costs vary between two runs.
    // The actual optimized 216 blades contribute 215 fewer submissions;
    // require a substantial measured reduction without claiming a fixed FPS.
    if(savings<125) gates.push('Chester draw-call reduction not confirmed at '+label+': '+savings);
    if(now.graphics?.renderScale!==base.graphics?.renderScale)
      gates.push('Render resolution changed at '+label);
  }
}
const screenshots=[
  ['chester-return.png','chester-return.png','return'],
  ['chester-family-living-room.png','chester-family-living-room.png','living-room'],
];
const receipt = () => writeFile(path.join(outputDir,'chester-grass-compare.json'),JSON.stringify({
  baselineRun:49232148285,baselineHead:'dbed03544c11db0e0fbe13ad71b87b33aa262e16',
  candidateHead:process.env.TGG_BUILD_REF||'unknown',softwareOnly:true,
  note:'Unobserved controls are not matches. Pixel differences do not prove a matched camera, traffic state, or visual regression.',
  gates,results,
},null,2)+'\n');
await receipt();
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const page=await browser.newPage();
 for(const [prior,current,label] of screenshots){
  try {
  const [oldImage,newImage]=await Promise.all([
    readFile(path.join(baselineDir,prior)),
    readFile(path.join(candidateDir,current)),
  ]);
  const analysis=await page.evaluate(async ({oldData,newData})=>{
    function open(data){return new Promise((resolve,reject)=>{
      const image=new Image();
      image.onload=()=>resolve(image);
      image.onerror=()=>reject(new Error('PNG decode failed'));
      image.src='data:image/png;base64,'+data;
    });}
    const [a,b]=await Promise.all([open(oldData),open(newData)]);
    if(a.width!==b.width||a.height!==b.height){
      return {error:'different-dimensions',baseline:[a.width,a.height],candidate:[b.width,b.height]};
    }
    const canvas=document.createElement('canvas');
    canvas.width=a.width;canvas.height=a.height;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(a,0,0);const prev=ctx.getImageData(0,0,canvas.width,canvas.height);
    ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(b,0,0);
    const next=ctx.getImageData(0,0,canvas.width,canvas.height);
    const diff=ctx.createImageData(canvas.width,canvas.height);
    let change=0,total=0;
    for(let i=0;i<prev.data.length;i+=4){
      const da=Math.abs(prev.data[i]-next.data[i]);
      const db=Math.abs(prev.data[i+1]-next.data[i+1]);
      const dc=Math.abs(prev.data[i+2]-next.data[i+2]);
      const magnitude=(da+db+dc)/3;
      total+=magnitude;
      if(magnitude>=24)change++;
      diff.data[i]=da;diff.data[i+1]=db;diff.data[i+2]=dc;diff.data[i+3]=255;
    }
    ctx.putImageData(diff,0,0);
    return {width:a.width,height:a.height,changedPixelsOver24:change,changedFraction:change/(a.width*a.height),
      meanAbsoluteChannelDifference:total/(a.width*a.height),
      diffDataUrl:canvas.toDataURL('image/png')};
  },{oldData:oldImage.toString('base64'),newData:newImage.toString('base64')});
  const {diffDataUrl,...metadata}=analysis;
  if(diffDataUrl){
    await writeFile(path.join(outputDir,'chester-'+label+'-difference.png'),Buffer.from(diffDataUrl.split(',')[1],'base64'));
  }
  results.push({screenshot:label,...metadata,comparisonOnly:true});
  } catch(error){
    gates.push('Screenshot comparison unavailable at '+label+': '+(error.code??error.name));
  }
 }
}catch(error){gates.push('Browser comparison unavailable: '+(error.code??error.name));}
finally{await browser?.close();}
await receipt();
for(const row of results)console.log('CHESTER_COMPARE',JSON.stringify(row));
if(gates.length) { for(const gate of gates) console.error(gate); process.exitCode=1; }
