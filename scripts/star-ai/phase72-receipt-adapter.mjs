/** Controller-facing read-only receipt adapter. No process execution, no live checkpoint writes. */
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { listProductionTargets, evaluateProductionGate } from '../../world/src/integrations/production-pipeline.js';

const assets = listProductionTargets().filter(x => x.source);
const nativeSource = {
  ...Object.fromEntries(assets.map(x => [x.source.glb_path, x.source.sha256])),
  'chester-family-house-layout.json': '60618f410b03df47b798049a5b6c5c6386427bf4a3b0ebcad21cb3cbd5b5bd4b',
  'export-receipt.json': '808c494822c946ce3a3aea4d39fde5ff85d2b32101ffd9d3b6e4e3421f0d0b69',
};
const requiredStartup = ['TGG.Native.Startup.ExplicitOptIn', 'TGG.Native.Startup.OperatorIsolation'];
const nativeFiles = [
  'importer-console.log','ubt-before-plugin.log','ubt-with-python-plugin.log','ubt-build-receipt.json',
  'editor-import.log','native-import-receipt.json','startup-editor.log','startup-console.log','automation-report/index.json'
];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const hex = (x,n) => typeof x === 'string' && x.length === n && /^[0-9a-f]+$/.test(x);
const assert = (ok, msg) => { if (!ok) throw Error(msg); };
const integer = x => Number.isSafeInteger(x) && x > 0;

function checkPath(p) {
  assert(typeof p === 'string' && !p.split(/[\\/]/).includes('..'), 'Path traversal');
  const absolute = path.resolve(p);
  let cursor = absolute;
  for (;;) {
    try {
      const s = fs.lstatSync(cursor);
      assert(!s.isSymbolicLink(), 'Redirected path refused');
      assert(fs.realpathSync.native(cursor).toLowerCase() === cursor.toLowerCase(), 'Redirected or alias path refused');
    } catch (e) { if (e.code !== 'ENOENT') throw e; }
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }
  return absolute;
}
function qaDirectory(root, id) {
  assert(hex(id,32), 'Invalid run ID');
  const real = checkPath(root);
  assert(path.basename(real) === 'isolated_qa' && !real.split(path.sep).some(p => /^(saved|savegames|saves|live)$/i.test(p)), 'Invalid QA root');
  return checkPath(path.join(real,id));
}
function read(root, name) {
  assert(typeof name === 'string' && !path.isAbsolute(name) &&
    /^[a-zA-Z0-9._/-]+$/.test(name) && name.split('/').every(p => p && p !== '.' && p !== '..'), 'Invalid receipt file name');
  const p = checkPath(path.join(root,name));
  const s = fs.lstatSync(p);
  assert(s.isFile() && s.nlink===1 && s.size>0 && s.size<=128*1024*1024, 'Expected regular nonempty single-link QA file');
  return fs.readFileSync(p);
}
const json = bytes => JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''));
function fileMap(root, entries, allowed) {
  assert(Array.isArray(entries) && entries.length <= 100, 'Invalid file list');
  const result = new Map();
  for (const f of entries) {
    assert(f && allowed(f.path) && !result.has(f.path) && hex(f.sha256,64) && integer(f.bytes), 'Invalid or duplicate file pin');
    const bytes = read(root,f.path);
    assert(bytes.length === f.bytes && sha(bytes) === f.sha256, 'Payload SHA/size mismatch: '+f.path);
    result.set(f.path, bytes);
  }
  return result;
}

function parseGlb(bytes) {
  assert(bytes.length>=28 && bytes.toString('ascii',0,4)==='glTF' && bytes.readUInt32LE(4)===2 &&
    bytes.readUInt32LE(8)===bytes.length && bytes.readUInt32LE(16)===0x4e4f534a,'Bad GLB header');
  const n=bytes.readUInt32LE(12);
  assert(n%4===0 && 28+n<=bytes.length && bytes.readUInt32LE(24+n)===0x004e4942 &&
    bytes.readUInt32LE(20+n)===bytes.length-28-n,'Bad GLB chunks');
  const doc=json(bytes.subarray(20,20+n));
  assert(doc.buffers?.length===1 && ![...doc.buffers,...(doc.images??[])].some(x=>Object.hasOwn(x,'uri')),'External GLB resources');
  return {doc,binary:bytes.subarray(28+n)};
}
function geometry(doc) {
  let meshes=0,triangles=0;
  for (const n of doc.nodes) {
    if (!Object.hasOwn(n,'mesh')) continue;
    meshes++;
    for (const p of doc.meshes[n.mesh].primitives) {
      assert((p.mode??4)===4,'Non-triangle primitive');
      const count=doc.accessors[p.indices??p.attributes.POSITION].count;
      assert(integer(count) && count%3===0,'Malformed triangle count');
      triangles+=count/3;
    }
  }
  return {meshes,triangles};
}
export function verifyRepairCandidate(qaRoot, runId, asset) {
  const root = checkPath(path.join(qaDirectory(qaRoot,runId),asset.asset_id));
  const receiptBytes = read(root,'phase72-repair-receipt.json');
  const r = json(receiptBytes);
  const id=asset.asset_id;
  const names=[id+'.glb',id+'-material-candidate.fbx',id+'-lod1.glb',id+'-lod2.glb',id+'-collision-candidates.fbx','material-sidecar.json','collision-specs.json'];
  assert(r.format==='tgg.phase72.asset-repair.v1' && r.asset_id===id && r.run_id===runId &&
    r.source_commit===asset.source.commit && r.source_sha256===asset.source.sha256 && r.play_tested===false &&
    r.status==='GEOMETRY_LODS_TEXTURE_SIDECAR_CANDIDATE' && r.render_fbx_roundtrip_pass===true &&
    r.collision_fbx_roundtrip_pass===true && r.collision_native_binding==='NOT_TESTED' &&
    r.required_uv_missing===0 && r.mobile_budget===asset.budget.mobile_triangles, 'Invalid repair identity/geometry');
  const files=fileMap(root,r.files,name=>names.includes(name)||/^textures\/image-[0-9]{3}\.(png|jpg)$/.test(name));
  for (const name of names) assert(files.has(name),'Missing repair payload: '+name);
  assert(sha(files.get(id+'.glb'))===asset.source.sha256,'Original source changed');
  const source=parseGlb(files.get(id+'.glb'));
  const baseGeom=geometry(source.doc);
  assert(baseGeom.meshes===r.original.mesh_count && baseGeom.triangles===r.original.triangles,'Source geometry counts differ');
  const mat=json(files.get('material-sidecar.json'));
  const collision=json(files.get('collision-specs.json'));
  assert(mat.format==='tgg.phase72.material-sidecar.v1' && mat.images.length===r.source_images_preserved &&
    mat.materials.length===r.source_materials && mat.missing_required_uv.length===0, 'Material sidecar mismatch');
  assert(mat.images.length===(source.doc.images??[]).length && mat.materials.length===source.doc.materials.length &&
    files.size===names.length+mat.images.length,'Sidecar coverage mismatch');
  assert(isDeepStrictEqual(mat.textures,source.doc.textures??[]) && isDeepStrictEqual(mat.samplers,source.doc.samplers??[]),'Texture metadata mismatch');
  const imageNames=new Set();
  const sourceIndices=new Set();
  for (const im of mat.images) {
    assert(!imageNames.has(im.path) && files.has(im.path) && sha(files.get(im.path))===im.sha256 && files.get(im.path).length===im.bytes,'Source image mismatch');
    const srcImage=source.doc.images[im.index];
    assert(srcImage && !sourceIndices.has(im.index),'Invalid source image index');
    const view=source.doc.bufferViews[srcImage.bufferView];
    const offset=view.byteOffset??0;
    assert(view.buffer===0 && offset>=0 && offset+view.byteLength<=source.binary.length &&
      sha(source.binary.subarray(offset,offset+view.byteLength))===im.sha256,'Source embedded image bytes differ');
    sourceIndices.add(im.index);
    imageNames.add(im.path);
  }
  const materialIndices=new Set();
  for (const m of mat.materials) {
    assert(!materialIndices.has(m.source_index) && isDeepStrictEqual(m.source_material,source.doc.materials[m.source_index]),'Source material identity differs');
    materialIndices.add(m.source_index);
    for (const binding of m.bindings) assert(imageNames.has(binding.image) &&
      sha(files.get(binding.image))===binding.image_sha256, 'Broken material image binding');
  }
  assert(collision.format==='tgg.phase72.collision-candidates.v1' && collision.native_association==='MANUAL_REQUIRED' &&
    collision.native_clearance==='NOT_TESTED' && collision.specs.length===r.collision_count && integer(r.collision_count),'Collision specs mismatch');
  for (const level of ['lod1','lod2']) {
    const l=r.lods[level];
    const actual=geometry(parseGlb(files.get(id+'-'+level+'.glb')).doc);
    assert(actual.meshes===l.mesh_count && actual.triangles===l.triangles,'LOD payload triangle/mesh count mismatch');
    assert(integer(l.triangles) && l.triangles<r.original.triangles && l.mesh_count===r.original.mesh_count &&
      l.roundtrip_pass===true && l.required_uv_pass===true &&
      l.mobile_budget_met===(l.triangles<=asset.budget.mobile_triangles),'LOD metrics mismatch');
  }
  assert(r.lods.lod2.mobile_budget_met===true,'Mobile LOD2 budget not met');
  return {status:'CANDIDATE_BYTES_VERIFIED',assetId:id,receiptSha256:sha(receiptBytes),
    lod1Triangles:r.lods.lod1.triangles,lod2Triangles:r.lods.lod2.triangles,sourceImages:r.source_images_preserved,
    collisionCandidates:r.collision_count,playTested:false};
}

export function verifyNativeRun(qaRoot, context) {
  const root=qaDirectory(qaRoot,context.runId);
  assert(/^qa\/tgg-native-import-[A-Za-z0-9-]+$/.test(context.branch) && hex(context.commit,40) &&
    integer(context.fence) && context.qaRoot==='isolated_qa/'+context.runId,'Invalid expected context');
  const receiptPath=checkPath(path.join(root,'native-qa-receipt.json'));
  if (!fs.existsSync(receiptPath)) return {status:'UNVERIFIED_LOCAL_EXECUTION_REQUIRED',playTested:false};
  const rBytes=read(root,'native-qa-receipt.json');
  const r=json(rBytes);
  assert(r.format==='tgg.phase73-75.native-run.v1' && r.run_id===context.runId && r.fence===context.fence &&
    r.branch===context.branch && r.commit===context.commit && r.qa_root===context.qaRoot &&
    r.play_tested===false && r.gameplay==='NOT_VERIFIED' && hex(r.project_before_sha256,64) &&
    hex(r.project_after_sha256,64),'Stale, unsafe or promoted native receipt');
  assert(Object.keys(r.source_sha256).length===Object.keys(nativeSource).length &&
    Object.entries(nativeSource).every(([name,hash])=>r.source_sha256[name]===hash),'Native source mismatch');
  const files=fileMap(root,r.files,name=>nativeFiles.includes(name));
  if (r.status==='HOLD') return {status:'HOLD_NATIVE_FAILED_OR_INCOMPLETE',receiptSha256:sha(rBytes),playTested:false};
  assert(r.status==='NATIVE_RECEIPTS_REVIEW_REQUIRED' && r.importer_exit===0 && r.startup_exit===0 &&
    r.compile==='BUILD_RECEIPTS_PRESENT' && r.asset_import==='SCENE_IMPORT_RECEIPT_PRESENT' &&
    r.startup==='REPORT_PRESENT_REVIEW_REQUIRED' && hex(r.importer_run_id,32),'Unexpected native status');
  for (const n of nativeFiles) assert(files.has(n),'Missing native log/report: '+n);
  const b=json(files.get('ubt-build-receipt.json'));
  const i=json(files.get('native-import-receipt.json'));
  const report=json(files.get('automation-report/index.json'));
  assert(b.run_id===r.importer_run_id && b.branch===context.branch && b.exit_code===0 && b.plugin_rebuild_exit_code===0,'Build receipt failed');
  assert(i.run_id===r.importer_run_id && i.native_import==='SCENE_IMPORT_SAVED' && i.native_gameplay==='NOT_VERIFIED' &&
    i.content_root==='/Game/TGGWorld/IsolatedImport/QA_'+r.importer_run_id &&
    Object.entries(nativeSource).every(([name,hash])=>i.preflight?.asset_sha256?.[name]===hash),'Import receipt failed');
  for (const [key,name] of [['house','FamilyHouse'],['car','MeridianHorizon']]) {
    const scene=i[key];
    assert(scene?.map===i.content_root+'/'+name+'/'+name+'_Preview' && integer(scene.new_actors) &&
      integer(scene.static_mesh_components) && scene.transform_parity==='NOT_VERIFIED' &&
      scene.collision==='NOT_VERIFIED','Unexpected imported scene evidence');
  }
  assert(Array.isArray(report.tests) && report.tests.length>=2 &&
    requiredStartup.every(name=>report.tests.filter(t=>t.fullTestPath===name).length===1) &&
    report.tests.every(t=>t.state==='Success' && t.errors===0),'Startup automation missing, failed or skipped');
  return {status:'NATIVE_BUILD_IMPORT_STARTUP_RECEIPTS_REVIEW_REQUIRED',receiptSha256:sha(rBytes),
    startupTests:report.tests.length,playTested:false};
}

export async function reconcilePhase72To77({qaRoot, assetRunId, context, baselineCandidates, expectedFence}) {
  assert(context?.fence===expectedFence && integer(expectedFence),'Stale controller fence');
  assert(/^qa\/tgg-native-import-[A-Za-z0-9-]+$/.test(context.branch) && hex(context.commit,40) && hex(context.runId,32) &&
    context.qaRoot==='isolated_qa/'+context.runId,'Invalid controller context');
  const repairs=assets.map(asset=>{
    try { return verifyRepairCandidate(qaRoot,assetRunId,asset); }
    catch(e) { return {assetId:asset.asset_id,status:'HOLD_REPAIR',reason:e.message,playTested:false}; }
  });
  let native;
  try { native=verifyNativeRun(qaRoot,context); }
  catch(e) { native={status:'HOLD_NATIVE_RECEIPT_INVALID',reason:e.message,playTested:false}; }
  // Parent contract still requires all five independent steps. Do not synthesize PASS evidence.
  const parentGate=await Promise.all((baselineCandidates??[]).map(candidate=>evaluateProductionGate({candidate,context,evidence:[]})));
  return {format:'tgg.star.phase72-77.review.v1',context:{...context},assetRunId,repairs,native,parentGate,
    overall:'REVIEW_ONLY_NATIVE_GAMEPLAY_AND_BROWSER_PROOF_REQUIRED',playTested:false};
}

/** Optional append-only review file; not the live Star recovery state. No overwrite or fence increment. */
export function publishReview(qaRoot, review) {
  assert(review?.format==='tgg.star.phase72-77.review.v1' && review.playTested===false &&
    integer(review.context?.fence),'Unreviewable proposal');
  const run=qaDirectory(qaRoot,review.context.runId);
  assert(fs.existsSync(run) && fs.lstatSync(run).isDirectory(),'Native QA run not present; no state written');
  const dest=checkPath(path.join(run,'star-review-fence-'+review.context.fence+'.json'));
  const tmp=checkPath(path.join(run,'.review-'+randomUUID()+'.tmp'));
  const fd=fs.openSync(tmp,'wx',0o600);
  try { fs.writeFileSync(fd,JSON.stringify(review,null,2)+'\n'); fs.fsyncSync(fd); }
  finally { fs.closeSync(fd); }
  try { fs.linkSync(tmp,dest); } finally { fs.unlinkSync(tmp); }
  return dest;
}

if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const [root,assetRunId,runId,branch,commit,fenceArg]=process.argv.slice(2);
  const fence=Number(fenceArg);
  const context={branch,commit,runId,fence,qaRoot:'isolated_qa/'+runId};
  const baselineCandidates=assets.map(a=>JSON.parse(fs.readFileSync(new URL('../../assets/production-evidence/'+a.asset_id+'.json', import.meta.url),'utf8')));
  console.log(JSON.stringify(await reconcilePhase72To77({qaRoot:root,assetRunId,context,baselineCandidates,expectedFence:fence}),null,2));
}
