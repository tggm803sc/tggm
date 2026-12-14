import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const first="  await sampleFollow('bedroom-hall',async()=>{";
const second="  ]) await walkTo(x,z,{label,tolerance,timeout:35000});";
const helper=String.raw`
  // CI-only wall probes, pressed through the same real joystick helpers as the route;
  // debug hooks only observe solver state. Do not write player or save coordinates.
  async function probeGridWall({label,x,z,axis,sign,wall,returnX,returnZ}) {
    await walkTo(x,z,{label:'approach '+label,tolerance:.12,timeout:45000});
    const before=await pose(), heading=before.player.yaw+before.player.orbitYaw;
    const dx=axis==='x'?sign:0, dz=axis==='z'?sign:0, strafe=axis==='x'?'z':'x';
    const samples=[];
    try {
      walkStick={x:(-dx*Math.cos(heading)+dz*Math.sin(heading))*.62,
        y:-(dx*Math.sin(heading)+dz*Math.cos(heading))*.62};
      await updateTouch();
      for(let i=0;i<38;i++){
        await nextPaint();
        const state=await pose();
        const foot=await page.evaluate(()=>window.__TGG_WORLD__.session.debugFoot());
        samples.push({...state.player,scene:state.scene,blocked:foot.blocked});
        if(samples.length>8&&samples.slice(-4).every(s=>s.blocked)) break;
      }
    } finally {walkStick=null; await updateTouch();}
    const closestGap=Math.min(...samples.map(s=>(wall-s[axis])*sign));
    const drift=Math.max(...samples.map(s=>Math.abs(s[strafe]-before.player[strafe])));
    const approach=Math.max(...samples.map(s=>(s[axis]-before.player[axis])*sign));
    const blockedSamples=samples.filter(s=>s.blocked).length;
    if (samples.some(s=>s.scene!=='scene-family-home') || blockedSamples<3 ||
        approach<.22 || closestGap<.30 || closestGap>.75 || drift>.22) {
      throw Error('Held touch failed to prove authored wall '+label+' '+JSON.stringify({closestGap,approach,blockedSamples,drift,before,last:samples.at(-1)}));
    }
    record('collision:solid-wall',{label,axis,sign,wall,scene:before.scene,heldTouch:true,blockedSamples,closestGap,approach,drift});
    await captureCheckpoint(label);
    await walkTo(returnX,returnZ,{label:'back to the allowed route after '+label,tolerance:.27,timeout:45000});
  }
`;
const walk=String.raw`  ]) {
    await walkTo(x,z,{label,tolerance,timeout:35000});
    if(label==='bedroom doorway') await probeGridWall({
      label:'bedroom-wall',x:-1.72,z:-4.80,axis:'x',sign:-1,wall:-3,returnX:-1.5,returnZ:-3.0,
    });
    if(label==='hall south') await probeGridWall({
      label:'living-partition',x:1.2,z:2.35,axis:'z',sign:1,wall:3.5,returnX:-1.6,returnZ:1.5,
    });
  }`;
export function instrument(source) {
  assert.equal(source.split(first).length,2,'pinned bedroom route anchor changed');
  const [before,route]=source.split(first);
  assert.equal(route.split(second).length,2,'pinned bedroom waypoint anchor changed');
  return before+helper+first+route.replace(second,walk);
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href){
  const [source,dest]=process.argv.slice(2);
  assert.equal(source,'scripts/acceptance-continuous.mjs');
  assert.equal(dest,'scripts/acceptance-grid-collision.mjs');
  await writeFile(dest,instrument(await readFile(source,'utf8')),{flag:'wx'});
}
