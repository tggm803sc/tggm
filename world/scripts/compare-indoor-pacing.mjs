import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const out=process.argv[2];
const labels=['clear bedroom doorway','hall','hall south','living opening','living'];
const expected='fresh-bedroom-through-hall-to-living-room';
const percentile=(values,q)=>[...values].sort((a,b)=>a-b)[Math.ceil(values.length*q)-1];
const fixed=g=>[g?.profile,g?.pixelRatio,g?.renderScale,g?.graphicsStep,g?.shadows,g?.post,g?.renderer];
const valid=(r)=>r.passed===true&&r.route===expected&&r.input==='touch'&&r.physicalAndroid===false&&
  r.normalControlsOnly===true&&r.debugTeleportUsed===false&&r.viewport.width===390&&r.viewport.height===844&&
  r.indoorPacing.segments.length===5&&r.indoorPacing.segments.every((s,i)=>s.waypoint===labels[i]&&s.waypointReached&&!s.capped&&
  s.gapsMs?.length>0&&s.gapsMs.every(x=>Number.isFinite(x)&&x>0)&&s.graphicsBefore?.profile==='mobile-low'&&s.graphicsAfter?.profile==='mobile-low');
const rs={};
for(const k of ['baseline-1','candidate-1','candidate-2','baseline-2']){
  const rec=JSON.parse(await readFile(join(out,k,'batch17-acceptance.json'),'utf8'));
  assert.equal(valid(rec),true,k+' did not complete the exact mobile browser route');
  rs[k]=rec;
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const rowFor=(r,i)=>r.indoorPacing.segments[i];
const data=Object.fromEntries(Object.entries(rs).map(([k,r])=>{
  const pool=r.indoorPacing.segments.flatMap(x=>x.gapsMs);
  assert(pool.length>=20,k+' did not collect enough rAF samples');
  return [k,{intervals:pool.length,p50:+percentile(pool,.5).toFixed(2),p95:+percentile(pool,.95).toFixed(2),
    hitch50:pool.filter(x=>x>50).length,hitch100:pool.filter(x=>x>100).length}];
}));
const comparable=[1,2].every(pair=>labels.every((_,i)=>{
  const b=rowFor(rs['baseline-'+pair],i),c=rowFor(rs['candidate-'+pair],i);
  return ['graphicsBefore','graphicsAfter'].every(k=>same(fixed(b[k]),fixed(c[k])));
}));
const faster=[1,2].every(i=>data['candidate-'+i].p95<=data['baseline-'+i].p95*.95);
const report={method:'foreground Chromium rAF callback gaps, software-rendered emulated touch; not physical Android FPS',
  baseline:rs['baseline-1'].buildRef,candidate:rs['candidate-1'].buildRef,graphicsProfilesMatched:comparable,
  order:['baseline-1','candidate-1','candidate-2','baseline-2'],runs:data,
  verdict:!comparable?'not-comparable':faster?'repeatable-browser-p95-gain':'no-repeatable-browser-p95-gain'};
console.log('TGG_INDOOR_AB',JSON.stringify(report));
await writeFile(join(out,'indoor-a-b-result.json'),JSON.stringify(report,null,2)+'\n');
