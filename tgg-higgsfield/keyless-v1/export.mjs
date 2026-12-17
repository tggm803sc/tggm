/**
 * Keyless artifact generator — all writes confined to a disposable explicitly
 * allowed output subdirectory. No network, shell, provider client or secrets.
 */
import {mkdir,realpath,writeFile,lstat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {generateStoryboard,toShotList,toCameraManifest} from './storyboard.mjs';
import {renderOfflinePlayer,renderShotSvg} from './preview.mjs';

const SUFFIX='tgg-higgsfield-keyless-storyboard';
export function validateOutputDirectory(outDir,rootDir){
  if(typeof outDir!=='string'||typeof rootDir!=='string'
    ||!path.isAbsolute(outDir)||!path.isAbsolute(rootDir))
    throw Error('absolute_output_paths_required');
  const root=path.resolve(rootDir),target=path.resolve(outDir);
  if(target===root||!target.startsWith(root+path.sep))
    throw Error('output_outside_allowed_root');
  if(target.split(path.sep).some(x=>x==='..'||x==='.')||target.length>330)
    throw Error('invalid_output_path');
  return {root,target};
}
export async function exportKeylessStoryboard({request={},outDir,allowedRoot}={}){
  const {root,target}=validateOutputDirectory(outDir,allowedRoot);
  const board=generateStoryboard(request);
  await mkdir(root,{recursive:true});
  const actualRoot=await realpath(root);
  if(actualRoot!==root)throw Error('allowed_root_symlink_forbidden');
  // Reject pre-existing symlinked components BEFORE mkdir can write into them.
  const parts=path.relative(root,target).split(path.sep);
  let cursor=root;
  for(const segment of parts){
    cursor=path.join(cursor,segment);
    try{
      const metadata=await lstat(cursor);
      if(metadata.isSymbolicLink())throw Error('output_symlink_escape_forbidden');
    }catch(error){
      if(error.code!=='ENOENT')throw error;
    }
  }
  await mkdir(target,{recursive:true});
  const actualTarget=await realpath(target);
  if(!actualTarget.startsWith(actualRoot+path.sep))
    throw Error('output_symlink_escape_forbidden');
  const payloads={
    'storyboard.json':JSON.stringify(board,null,2)+'\n',
    'shot-list.json':JSON.stringify(toShotList(board),null,2)+'\n',
    'camera-manifest.json':JSON.stringify(toCameraManifest(board),null,2)+'\n',
    'index.html':renderOfflinePlayer(board),
  };
  for(const shot of board.shots)
    payloads['shot-'+String(shot.number).padStart(2,'0')+'.svg']=
      renderShotSvg(shot,{aspectRatio:board.aspectRatio});
  const names=Object.keys(payloads);
  if(names.some(name=>!/^([a-z0-9-]+)\.(?:json|html|svg)$/.test(name)))
    throw Error('artifact_filename_not_allowlisted');
  for(const name of names){
    await writeFile(path.join(actualTarget,name),payloads[name],{flag:'wx',mode:0o600});
  }
  return {status:'PREVIEW_ONLY_PENDING_OWNER',adapterId:board.adapterId,
    sceneId:board.sceneId,shots:board.shotCount,files:names,
    outputDir:actualTarget,providerCalls:0,externalUploads:0,ownerApproved:false};
}
export async function main(){
  const root=process.env.TGG_HIGGSFIELD_ALLOWED_ROOT;
  const out=process.env.TGG_HIGGSFIELD_PREVIEW_OUTPUT;
  if(!root||!out)throw Error('explicit_disposable_output_root_required');
  const manifest=await exportKeylessStoryboard({
    request:{sceneId:process.env.TGG_HIGGSFIELD_SCENE_ID||'sc-air-01',
      shotCount:8,lighting:'night',aspectRatio:'16:9'},
    outDir:out,allowedRoot:root,
  });
  console.log('TGG_HIGGSFIELD_KEYLESS_PREVIEW',JSON.stringify({
    status:manifest.status,shots:manifest.shots,files:manifest.files,
    noApiKeys:true,noLocalStudio:true,noProviderInference:true,
  }));
  return manifest;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  main().catch(error=>{console.error('TGG_HIGGSFIELD_BLOCKED',String(error.message||error));process.exitCode=1;});
}
