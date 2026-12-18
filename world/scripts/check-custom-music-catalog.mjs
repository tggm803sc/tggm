/** Read-only readiness check. Never opens audio files, follows private links,
 * copies assets, or treats a fixture/absent catalog as actual media proof. */
import { lstat, readFile, realpath } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const worldDefault=fileURLToPath(new URL('..',import.meta.url));
const catalogPath='src/world/story/custom-music-missions.json';
const audioPrefix='./audio/tgg-catalog/';
const manifestLimit=12*1024*1024;
const cap=24;

async function atPath(root, parts, kind){
  for(let i=0;i<parts.length;i++){
    root=join(root,parts[i]);
    const info=await lstat(root);
    if(info.isSymbolicLink())throw Object.assign(new Error('linked path'),{reason:'linked-path'});
    const dir=i!==parts.length-1||kind==='directory';
    if(dir?!info.isDirectory():!info.isFile())throw Object.assign(new Error('path type'),{reason:'wrong-path-type'});
    if(!dir)return {root,info};
  }
  return {root};
}

function localName(audioPath){
  if(typeof audioPath!=='string'||!audioPath.startsWith(audioPrefix))return null;
  try{
    const filename=decodeURIComponent(audioPath.slice(audioPrefix.length));
    if(!filename||/[/\\%\u0000-\u001f\u007f]/u.test(filename)||filename==='.'||filename==='..')return null;
    return filename;
  }catch{return null;}
}

export async function checkCustomMusicCatalog({worldDir=worldDefault,normalize}={}){
  const root=await realpath(worldDir);
  const result={status:'pending',declared:0,valid:0,verifiedAssets:0,issues:[]};
  try{
    let data;
    const found=await atPath(root,catalogPath.split('/'),'file');
    if(found.info.size>manifestLimit)return {...result,status:'invalid',issues:[{error:'catalog-exceeds-read-limit'}]};
    try{data=JSON.parse((await readFile(found.root,'utf8')).replace(/^\uFEFF/, ''));}
    catch{return {...result,status:'invalid',issues:[{error:'malformed-json'}]};}
    const raw=Array.isArray(data)?data:data?.tracks;
    if(!Array.isArray(raw)||!raw.length)return {...result,status:'invalid',issues:[{error:'expected-nonempty-track-list'}]};
    result.declared=raw.length;
    const {MAX_CATALOG_TRACKS}=await import('../src/world/story/custom-music-catalog.js');
    if(raw.length>MAX_CATALOG_TRACKS)
      return {...result,status:'invalid',issues:[{error:'unexpected-catalog-row-count',maximum:MAX_CATALOG_TRACKS}]};
    const validator=normalize??(await import('../src/world/story/custom-music-catalog.js')).validateCustomMusicCatalog;
    let tracks;
    try{tracks=validator(data);}
    catch{return {...result,status:'invalid',issues:[{error:'manifest-validation-failed'}]};}
    if(!Array.isArray(tracks)||tracks.length!==raw.length)
      return {...result,status:'invalid',valid:Array.isArray(tracks)?tracks.length:0,issues:[{error:'one-or-more-rows-were-not-safe-and-playable'}]};
    result.valid=tracks.length;
    const problem=(index,error)=>{if(result.issues.length<cap)result.issues.push({track:index+1,error});};
    for(const [i,track] of tracks.entries()){
      const name=localName(track.audioPath);
      if(!name){problem(i,'not-a-local-catalog-audio-path');continue;}
      try{
        const asset=await atPath(root,['public','audio','tgg-catalog',name],'file');
        if(asset.info.size<=0){problem(i,'empty-audio-file');continue;}
        result.verifiedAssets++;
      }catch(error){problem(i,error.code==='ENOENT'?'missing-local-audio':error.reason??'audio-check-failed');}
    }
    result.status=result.verifiedAssets===result.declared?'files-ready':'assets-incomplete';
    return result;
  }catch(error){
    if(error.code==='ENOENT')return {...result,status:'catalog-missing'};
    return {...result,status:'invalid',issues:[{error:error.reason??'catalog-check-failed'}]};
  }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const result=await checkCustomMusicCatalog();
  console.log(JSON.stringify(result,null,2));
  if(result.status!=='files-ready'&&!(result.status==='catalog-missing'&&process.argv.includes('--allow-missing')))
    process.exitCode=2;
}
