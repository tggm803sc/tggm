/** QA-only: run the unmodified #838 game, with an evidence-only extension of Sequence 01. */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export async function watchBedroom(page) {
  return page.evaluate(async()=>{
    const urls=[
      ...performance.getEntriesByType('resource').map(x=>x.name),
      ...Array.from(document.querySelectorAll('link[href]'),a=>a.href),
    ];
    const url=urls.find(u=>/\/three\.module-[a-zA-Z0-9_-]+\.js(?:\?|$)/.test(u));
    if(!url) return {watch:false,reason:'live Three module not found'};
    const mod=await import(url);
    let proto=null;
    for(const val of Object.values(mod)){
      let p=typeof val==='function'?val.prototype:null;
      for(let depth=0;p&&depth<4;depth++,p=Object.getPrototypeOf(p)){
        if(Object.hasOwn(p,'add') && Object.hasOwn(p,'traverse') && Object.hasOwn(p,'getObjectByName')){proto=p;break;}
      }
      if(proto)break;
    }
    if(!proto) return {watch:false,reason:'live Three scene class not found'};
    const original=proto.add;
    const observed={};
    window.__BEDROOM838_QA__=observed;
    proto.add=function(...children){
      const result=original.apply(this,children);
      for(const room of children){
        if(!this.isScene || room?.name!=='scene-family-home') continue;
        const threshold=room.getObjectByName('chester-threshold-preview');
        let total=0, outside=0;
        room.traverse(node=>{if(node.isMesh)total++;});
        threshold?.traverse(node=>{if(node.isMesh)outside++;});
        observed.roomMeshes=threshold ? total-outside : null;
        observed.allMeshes=total;
        observed.thresholdMeshes=outside;
        observed.desk=room.getObjectByName('digital-mindset-bedroom-desk-props');
        const before=this.onBeforeRender;
        this.onBeforeRender=function(renderer,scene,camera,...rest) {
          observed.camera=camera;
          return before?.call(this,renderer,scene,camera,...rest);
        };
        proto.add=original;
        break;
      }
      return result;
    };
    return {watch:true,method:'read attached game room; exclude only its separately-budgeted threshold preview branch'};
  });
}

const orbit=page=>page.evaluate(()=>window.__TGG_WORLD__.session.debugState.camera.orbit);
const settle=page=>page.evaluate(()=>new Promise(r=>{
  let n=0; const tick=()=>++n>=5?r():requestAnimationFrame(tick);requestAnimationFrame(tick);
}));

async function look(page,yaw,pitch) {
  for(let i=0;i<6;i++){
    const now=await orbit(page);
    const delta=Math.atan2(Math.sin(now.yaw-yaw),Math.cos(now.yaw-yaw));
    const dx=Math.max(-124,Math.min(124,Math.round(delta / .005)));
    const dy=Math.max(-80,Math.min(80,Math.round((pitch-now.pitch)/.003)));
    if(Math.abs(dx)<3&&Math.abs(dy)<2)break;
    const view=page.viewportSize();
    const x=Math.round(view.width*(dx<0?.67:.34)), y=Math.round(view.height*(dy<0?.50:.37));
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+dx,y+dy,{steps:4});
    await page.mouse.up();
  }
  await settle(page);
}

async function measure(page) {
  return page.evaluate(()=>{
    const q=window.__BEDROOM838_QA__,s=window.__TGG_WORLD__.session;
    const gfx=window.__TGG_WORLD__.graphics();
    const hardware=q?.desk?.getObjectByName('bedroom-beat-pad-and-notebook');
    const pageMesh=q?.desk?.getObjectByName('bedroom-digital-mindset-notebook-page');
    const probes=[[-3.365,.868,-6.015],[-3.365,.868,-5.925],[-3.235,.868,-6.015],[-3.235,.868,-5.925],[-4.57,.8276,-5.73]];
    const samples=q?.camera ? probes.map((world,i)=>{
      const point=q.camera.position.clone().set(...world).project(q.camera);
      const x=(point.x+1)*.5,y=(1-point.y)*.5;
      const inFrame=x>0&&x<1&&y>0&&y<1&&point.z>-1&&point.z<1;
      const name=inFrame ? s.debugPick({x,y})[0]?.name : null;
      return {part:i===4?'notebook-page':'amber-'+(i+1),x,y,inFrame,hit:name,
        correct:inFrame && name===(i===4?'bedroom-digital-mindset-notebook-page':'bedroom-beat-pad-and-notebook')};
    }):[];
    return {profile:gfx.profile,scene:s.debugState.sceneId,mode:s.debugPose().mode,roomMeshes:q?.roomMeshes??null,
      wholeRootMeshes:q?.allMeshes??null,outsideThresholdMeshes:q?.thresholdMeshes??null,
      pageMap:pageMesh?.material?.map?.image ? [pageMesh.material.map.image.width,pageMesh.material.map.image.height] : null,
      amberTriangles:(hardware?.geometry?.groups?.find(group=>group.materialIndex===1)?.count??0)/3,
      camera:s.debugState.camera,player:s.debugPose().player,samples,
      regularSentinel:localStorage.getItem('tgg-world:saves:v1'),
    };
  });
}

export async function bedroomProof({page,evidenceDir,record,walkTo,captureCheckpoint}) {
  const originally=page.viewportSize();
  const savedOrbit=await orbit(page);
  const capture=await measure(page);
  const qualified=[];
  record('bedroom:attached-geometry',capture);
  try {
    // Native display tier selection only; this does not move or stage Jordan.
    if(capture.profile!=='mobile-low') await page.evaluate(()=>window.__TGG_WORLD__.session.applyDisplayProfile('mobile-low',{silent:true}));
    await page.setViewportSize({width:820,height:620});
    await walkTo(-5.18,-4.51,{tolerance:.40,timeout:22000,label:'bedroom side of desk'});
    for(const [i,target] of [[2.48,.04],[2.83,-.04],[2.16,-.05]].entries()){
      const foot=await page.evaluate(()=>window.__TGG_WORLD__.session.debugPose().player.yaw);
      await look(page,target[0]-foot,target[1]);
      const proof=await measure(page);
      const label='bedroom-player-camera-'+(i+1);
      record('bedroom:camera-sample',{label,...proof});
      await captureCheckpoint(label);
      if(proof.samples.length===5&&proof.samples.every(x=>x.correct)) {qualified.push(label);break;}
    }
  } finally {
    await page.setViewportSize(originally);
    await look(page,savedOrbit.yaw,savedOrbit.pitch);
  }
  const finish=await measure(page);
  record('bedroom:profile-budget',{profile:finish.profile,roomMeshes:finish.roomMeshes,
    strictlyUnder185:finish.roomMeshes!==null&&finish.roomMeshes<185,qualified,
    visibleProofRequiresImageInspection:true,regularSentinel:finish.regularSentinel});
}

const self=fileURLToPath(import.meta.url);
if(process.argv[1]===self && process.argv[2]==='--extend'){
  const [original,out]=process.argv.slice(3);
  let route=await readFile(original,'utf8');
  function insert(anchor,replacement) {
    if(route.split(anchor).length!==2)throw Error('Exact #720 route anchor mismatch: '+anchor);
    route=route.replace(anchor,replacement);
  }
  insert("import { verifyGarage } from './garage-continue.mjs';",
    "import { verifyGarage } from './garage-continue.mjs';\nimport { watchBedroom, bedroomProof } from './bedroom-838-camera-qa.mjs';");
  insert("  await page.goto(base, { waitUntil: 'domcontentloaded' });\n  await page.getByRole('button', { name: /^start a new life/i }).first().click();",
    "  await page.goto(base, { waitUntil: 'domcontentloaded' });\n  try { record('bedroom:observer',await watchBedroom(page)); } catch(error){record('bedroom:observer-error',{reason:error.message});}\n  await page.getByRole('button', { name: /^start a new life/i }).first().click();");
  insert("  await interact(/pack the studio gear/i, 'gear');",
    "  try { await bedroomProof({page,evidenceDir,record,walkTo,captureCheckpoint}); } catch(error){record('bedroom:camera-error',{reason:error.message});}\n  await walkTo(-4.2,-4.4,{tolerance:.9,label:'return to pack gear after camera QA'});\n  await interact(/pack the studio gear/i, 'gear');");
  insert("  await interact(/talk to your mother/i, 'family');",
    "  record('bedroom:crossed-doorway-via-normal-walk',{walk:steps.find(x=>x.name==='walk:clear bedroom doorway'),hall:steps.find(x=>x.name==='walk:hall'),scene:await scene()});\n  await interact(/talk to your mother/i, 'family');");
  insert("  if (silentStory) await finishSilentStudioMission();",
    "  if(silentStory){\n    const unchanged=await page.evaluate(()=>localStorage.getItem('tgg-world:saves:v1'))===untouchedRegular;\n    record('sequence01:normal-door-and-regular-save',{unchanged,scene:await scene()});\n    if(!unchanged) throw Error('regular save sentinel changed');\n  }");
  route=route.replace("sequence-01-chester-to-silent-mission-and-continue","sequence-01-bedroom-camera-and-chester-to-studio-808");
  await writeFile(out,route);
}
