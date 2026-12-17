import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import {mkdtemp,readFile,readdir,rm,symlink,stat} from 'node:fs/promises';
import {STORYBOARD_PANELS} from '../../world/src/world/data/story.js';
import {CAMERA_RIGS,validateStoryboardRequest,inferRig,cameraRigFrames,
  generateStoryboard,toShotList,toCameraManifest} from './storyboard.mjs';
import {renderShotSvg,renderOfflinePlayer} from './preview.mjs';
import {exportKeylessStoryboard,validateOutputDirectory} from './export.mjs';

test('reuses real TGG World authored storyboard panels, not invented AI images or clips',()=>{
  const board=generateStoryboard({sceneId:'sc-air-01',shotCount:8});
  const authored=STORYBOARD_PANELS.filter(s=>s.sceneId==='sc-air-01');
  assert.equal(board.shotCount,authored.length);
  assert.ok(board.shots.length>0);
  assert.deepEqual(board.shots.map(x=>x.id),authored.map(x=>x.id));
  assert.ok(board.shots.every(x=>x.assetSource==='TGG World authored screenplay'));
  assert.equal(board.gates.providerConnected,false);
  assert.equal(board.gates.ownerApproved,false);
  assert.equal(board.provenance.externalMedia,false);
});
test('five camera rigs emit deterministic bounded keyframes without randomness',()=>{
  assert.deepEqual(CAMERA_RIGS,['dolly','orbit','crane','handheld','fpv-tracking']);
  for(const rig of CAMERA_RIGS){
    const a=cameraRigFrames({rig,duration:6,seed:'sb-01'});
    const b=cameraRigFrames({rig,duration:6,seed:'sb-01'});
    assert.deepEqual(a,b);assert.equal(a.length,9);
    assert.equal(a[0].t,0);assert.equal(a.at(-1).t,6);
    assert.ok(a.every(frame=>frame.position.every(Number.isFinite)));
  }
  assert.deepEqual(inferRig('Handheld over the shoulder'), 'handheld');
  assert.equal(inferRig('Crane down to curb'), 'crane');
  assert.equal(inferRig('Cinematic orbit around the van'), 'orbit');
  assert.equal(inferRig('FPV chase'), 'fpv-tracking');
  assert.throws(()=>cameraRigFrames({rig:'shell'}),/camera_rig_not_allowlisted/);
});
test('request validation rejects unapproved URLs, commands, unknown scenes and unbounded shots',()=>{
  for(const input of [
    {sceneId:'https://example.com/sneaky'},
    {sceneId:'../secret'},
    {sceneId:'sc-air-01',shell:'rm -rf /'},
    {sceneId:'sc-air-01',command:'curl https://x'},
    {sceneId:'sc-air-01',url:'http://127.0.0.1:10040/v1/render'},
    {sceneId:'sc-air-01',shotCount:500},
    {sceneId:'sc-air-01',shotCount:-1},
    {sceneId:'sc-air-01',lighting:'provider-bridge'},
    {sceneId:'sc-air-01',aspectRatio:'4:3'},
  ]) assert.throws(()=>validateStoryboardRequest(input));
  assert.throws(()=>validateStoryboardRequest([]),/invalid_request/);
  assert.throws(()=>cameraRigFrames({subject:{x:Infinity,y:1,z:2}}),/invalid_camera_subject/);
});
test('camera manifests and shot timing are stable, sensible and review-only',()=>{
  const a=generateStoryboard({sceneId:'sc-air-01',shotCount:2});
  const b=generateStoryboard({sceneId:'sc-air-01',shotCount:2});
  assert.deepEqual(a,b);
  const list=toShotList(a),cams=toCameraManifest(a);
  assert.equal(list.shots.length,2);
  assert.equal(list.shots[0].start,0);
  assert.equal(list.shots[1].start,list.shots[0].end);
  assert.equal(list.totalDuration,a.totalDuration);
  assert.equal(cams.keyframes.length,2);
  assert.equal(cams.provider,'none');
  assert.equal(cams.requiresApproval,true);
});
test('procedural SVGs and standalone Canvas contain no external media requests',()=>{
  const a=generateStoryboard({sceneId:'sc-air-01',shotCount:2});
  const svg=renderShotSvg(a.shots[0]),html=renderOfflinePlayer(a);
  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(html.includes('<canvas id="board"'));
  assert.ok(html.includes('requestAnimationFrame(frame)'));
  assert.ok(html.includes('connect-src \'none\''));
  assert.ok(html.includes('OWNER REVIEW PENDING'));
  assert.ok(html.includes('tgg-board-data'));
  assert.ok(!html.includes('fetch('));
  assert.ok(!html.includes('<iframe'));
  assert.ok(!html.includes('src="http'));
  assert.ok(!html.includes('api.higgsfield'));
  assert.throws(()=>renderShotSvg({...a.shots[0],lighting:'remote'}),/invalid_preview_mode/);
});
test('injected HTML in a review description cannot become a browser script',()=>{
  const a=generateStoryboard({sceneId:'sc-air-01',shotCount:1});
  a.shots[0].authoredCamera='<script>window.pwned=true</script>';
  const html=renderOfflinePlayer(a);
  assert.ok(!html.includes('<script>window.pwned=true</script>'));
  assert.ok(html.includes('&lt;script&gt;window.pwned=true&lt;/script&gt;'));
  assert.ok(html.includes('\\u003cscript\\u003ewindow.pwned=true'));
});
test('path confinement rejects outside writes and refuses root itself',()=>{
  const root=path.resolve(os.tmpdir(),'tgg-allowed-root');
  for(const dest of [root,root+'-evil',path.resolve(root,'..','other'),'/etc',path.resolve(root,'../secret')])
    assert.throws(()=>validateOutputDirectory(dest,root),/output_outside_allowed_root/);
  assert.throws(()=>validateOutputDirectory('relative',root),/absolute_output_paths_required/);
  assert.equal(validateOutputDirectory(path.join(root,'safe'),root).target,path.join(root,'safe'));
});
test('exporter writes only review artifacts under disposable root; no overwrite',async t=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'tgg-higgsfield-test-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const dir=path.join(root,'shots');
  const r=await exportKeylessStoryboard({allowedRoot:root,outDir:dir,
    request:{sceneId:'sc-air-01',shotCount:3}});
  assert.equal(r.providerCalls,0);
  assert.equal(r.externalUploads,0);
  assert.equal(r.ownerApproved,false);
  assert.equal(r.shots,3);
  const files=await readdir(dir);
  assert.deepEqual(files.sort(),r.files.slice().sort());
  for(const f of files)assert.equal((await stat(path.join(dir,f))).isFile(),true);
  const board=JSON.parse(await readFile(path.join(dir,'storyboard.json'),'utf8'));
  assert.equal(board.shots.length,3);
  assert.equal(board.gates.liveSaveWrites,false);
  const html=await readFile(path.join(dir,'index.html'),'utf8');
  assert.ok(html.includes('Play'));
  await assert.rejects(exportKeylessStoryboard({allowedRoot:root,outDir:dir}),
    /EEXIST/);
});
test('symlink escape is rejected even when output path lexically falls below root',async t=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'tgg-higgsfield-symlink-'));
  const outside=await mkdtemp(path.join(os.tmpdir(),'tgg-higgsfield-outside-'));
  t.after(async()=>{await rm(root,{recursive:true,force:true});await rm(outside,{recursive:true,force:true});});
  await symlink(outside,path.join(root,'link'));
  await assert.rejects(exportKeylessStoryboard({allowedRoot:root,outDir:path.join(root,'link','shots')}),
    /output_symlink_escape_forbidden/);
  assert.deepEqual(await readdir(outside),[],'blocked symlink must not create any outside directory');
});
