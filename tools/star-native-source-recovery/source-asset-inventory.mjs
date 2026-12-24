// Read-only recovery inventory. Does not invoke UE, import files or inspect Saved.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const SKIP = new Set(['saved','intermediate','binaries','deriveddatacache','.git','.proof','node_modules','configbackup','logs','saves','savegames']);
const MAP_KEYS = new Set(['GameDefaultMap','EditorStartupMap','ServerDefaultMap','GlobalDefaultGameMode']);
const MAX_FILES = 50000, MAX_HASH = 256 * 1024 * 1024;
const isDir = p => { try { const s=fs.lstatSync(p); return s.isDirectory() && !s.isSymbolicLink(); } catch(e) { if(e.code==='ENOENT') return false; throw e; } };
const inside=(root,p)=> { const r=path.relative(root,p); return r!=='' && !r.startsWith('..'+path.sep) && r!=='..' && !path.isAbsolute(r); };
const rel=(root,p)=>path.relative(root,p).split(path.sep).join('/');
const isFile = p => { try { const s=fs.lstatSync(p); return s.isFile() && !s.isSymbolicLink(); } catch(e) { if(e.code==='ENOENT') return false; throw e; } };
function safeFile(root,p) {
  if(!inside(root,p)||!isFile(p)) return false;
  let current=root;
  for(const component of path.relative(root,p).split(path.sep)) {
    if(SKIP.has(component.toLowerCase())) return false;
    current=path.join(current,component);
    if(fs.lstatSync(current).isSymbolicLink()) return false;
  }
  return inside(root,fs.realpathSync(p));
}
function textFile(root,p) {
  if(!safeFile(root,p)) return null;
  if(fs.statSync(p).size>2_000_000) throw Error('oversized configuration '+rel(root,p));
  return fs.readFileSync(p,'utf8');
}
function fingerprint(root,p,isAsset) {
  if(!safeFile(root,p)) throw Error('unsafe file path: '+rel(root,p));
  const fd=fs.openSync(p,'r');
  try {
    const stat=fs.fstatSync(fd), prefix=Buffer.alloc(128);
    const len=fs.readSync(fd,prefix,0,prefix.length,0);
    const h=prefix.subarray(0,len);
    const lfs=h.toString('ascii').startsWith('version https://git-lfs.github.com/spec/v1');
    const ueHeader=len>=4 && (h.readUInt32LE(0)===0x9e2a83c1 || h.readUInt32BE(0)===0x9e2a83c1);
    const type=isAsset ? lfs?'LFS_POINTER':ueHeader?'UE_PACKAGE_HEADER_ONLY':'UNRECOGNIZED_PACKAGE' : 'SOURCE';
    let digest=null;
    if(stat.size<=MAX_HASH){
      const hash=createHash('sha256'), buffer=Buffer.alloc(1024*1024);
      let pos=0;
      while(pos<stat.size){
        const amount=fs.readSync(fd,buffer,0,Math.min(buffer.length,stat.size-pos),pos);
        if(!amount) throw Error('file changed during inventory: '+rel(root,p));
        hash.update(buffer.subarray(0,amount));pos+=amount;
      }
      const after=fs.fstatSync(fd);
      if(after.size!==stat.size || after.mtimeMs!==stat.mtimeMs) throw Error('file changed during inventory: '+rel(root,p));
      digest=hash.digest('hex');
    }
    return {path:rel(root,p),bytes:stat.size,type,sha256:digest,hashSkipped:digest===null?'size-limit':null};
  } finally {fs.closeSync(fd);}
}
function walk(root,dir,fn,depth=0,counter={n:0}) {
  if(!isDir(dir)) return;
  if(depth>24) throw Error('inventory depth exceeded');
  if(dir!==root && !inside(root,fs.realpathSync(dir))) throw Error('directory escaped root');
  for(const ent of fs.readdirSync(dir,{withFileTypes:true})){
    if(++counter.n>MAX_FILES) throw Error('inventory entry limit exceeded');
    if(ent.isSymbolicLink() || SKIP.has(ent.name.toLowerCase())) continue;
    const p=path.join(dir,ent.name);
    if(ent.isDirectory()) walk(root,p,fn,depth+1,counter);
    else if(ent.isFile()) fn(p);
  }
}
function mapSettings(ini=''){
  const found={},duplicates=[];
  let active=false;
  for(const raw of ini.split(/\r?\n/)){
    const line=raw.trim();
    if(line.startsWith('[')){active=line.toLowerCase()==='[/script/enginesettings.gamemapssettings]';continue;}
    if(!active||line.startsWith(';')||line.startsWith('#'))continue;
    const m=/^(\w+)\s*=\s*(.*?)$/.exec(line);
    if(m&&MAP_KEYS.has(m[1])){
      if(Object.hasOwn(found,m[1])) duplicates.push(m[1]);
      found[m[1]]=m[2];
    }
  }
  return {found,duplicates};
}
function resolveMap(name) {
  const m=/^\/Game\/([A-Za-z0-9_]+(?:\/[A-Za-z0-9_]+)*)(?:\.([A-Za-z0-9_]+))?$/.exec(name??'');
  if(!m || (m[2] && m[2]!==m[1].split('/').at(-1))) return null;
  return 'Content/'+m[1]+'.umap';
}
function analyze(projectFile) {
  const root=fs.realpathSync(path.dirname(projectFile));
  const project=JSON.parse(textFile(root,projectFile));
  const maps=mapSettings(textFile(root,path.join(root,'Config','DefaultEngine.ini'))??'');
  const assets=[],sources=[],backups=[],generators=[];
  const counter={n:0};
  walk(root,path.join(root,'Source'),p=>{
    const n=path.basename(p);
    if(/(?:\.bak(?:$|[.-])|\.backup(?:$|[.-])|\.PRE_[^.]*_BACKUP$)/i.test(n)){
      if(/TggWorld|MusicCareer|MovingDay|FamilyHouse|RoadNetwork/i.test(n)) backups.push(fingerprint(root,p,false));
    }else if(/\.Build\.cs$|\.Target\.cs$|(?:TggWorldGameMode|TggWorldPlayerCharacter|TggWorldPlayerController|TGGLifeContractSubsystem|MTGGMusicCareerSubsystem|WBP_FamilyHouse|TggRoadNetwork)\.(?:cpp|h)$/i.test(n)){
      sources.push(fingerprint(root,p,false));
    }
  },0,counter);
  walk(root,path.join(root,'Content'),p=>{
    if(/\.(umap|uasset)$/i.test(p)) assets.push(fingerprint(root,p,true));
    else if(/\.py$/i.test(p)&&/map|asset|level/i.test(path.basename(p))) generators.push(fingerprint(root,p,false));
  },0,counter);
  const assetByPath=new Map(assets.map(a=>[a.path,a]));
  const configuredMaps=Object.fromEntries(['GameDefaultMap','EditorStartupMap','ServerDefaultMap'].map(key=>{
    const filename=resolveMap(maps.found[key]), a=filename?assetByPath.get(filename):null;
    return [key,{configured:maps.found[key]??null,asset:filename,classification:a?.type??'MISSING_OR_NOT_PROJECT_MAP'}];
  }));
  const modules=Array.isArray(project.Modules)?project.Modules.map(m=>({name:m.Name,type:m.Type,buildRules:sources.some(s=>s.path==='Source/'+m.Name+'/'+m.Name+'.Build.cs')})):[];
  const generatedMapCandidates=assets.filter(a=>/\.umap$/i.test(a.path)&&a.type==='UE_PACKAGE_HEADER_ONLY');
  const blockers=[];
  if(project.EngineAssociation!=='5.8')blockers.push('NOT_UE_5_8');
  for(const m of ['TggWorld','MultiplayerFramework']){
    if(!modules.some(z=>z.name===m&&z.type==='Runtime'&&z.buildRules)) blockers.push('MISSING_REGISTERED_MODULE:'+m);
  }
  if(!sources.some(a=>/^Source\/TggWorld\/.*\/?TggWorldGameMode\.cpp$/i.test(a.path))) blockers.push('MISSING_CANONICAL_MODE_SOURCE');
  if(maps.found.GlobalDefaultGameMode!=='/Script/TggWorld.TggWorldGameMode') blockers.push('WRONG_DEFAULT_MODE');
  for(const key of ['GameDefaultMap','EditorStartupMap']){
    if(configuredMaps[key].classification!=='UE_PACKAGE_HEADER_ONLY') blockers.push('MISSING_MAP_PACKAGE:'+key);
  }
  if(maps.duplicates.length) blockers.push('DUPLICATE_MAP_SETTINGS');
  return {projectFile:path.basename(projectFile),engineAssociation:project.EngineAssociation??null,modules,defaultGameMode:maps.found.GlobalDefaultGameMode??null,configuredMaps,duplicates:maps.duplicates,assets,sources,backups,generators,mapCandidates:generatedMapCandidates.map(a=>a.path),blockers,sourceStatus:blockers.length?'BLOCKED':'INVENTORY_CANDIDATE_ONLY',runtimeStatus:'UNTESTED'};
}
export function inventoryRoot(input) {
  const supplied=path.resolve(input);
  if(!isDir(supplied)) throw Error('root is missing or is a symbolic link: '+input);
  const root=fs.realpathSync(supplied);
  const unreal=path.join(root,'game','unreal');
  // Only explicit project roots or the conventional repository Unreal folder.
  const start=isDir(path.join(root,'game'))&&isDir(unreal)&&inside(root,fs.realpathSync(unreal))?unreal:root;
  const candidates=[];
  function discover(dir,depth){
    if(!isDir(dir))return;
    for(const ent of fs.readdirSync(dir,{withFileTypes:true})){
      if(ent.isSymbolicLink()||SKIP.has(ent.name.toLowerCase()))continue;
      const p=path.join(dir,ent.name);
      if(ent.isFile()&&/\.uproject$/i.test(ent.name)) candidates.push(p);
      else if(ent.isDirectory()&&depth<1&&/^(TggWorld(?:Reboot)?|Unreal)$/i.test(ent.name)) discover(p,depth+1);
    }
  }
  discover(start,0);
  return {rootLabel:path.basename(root),projectCount:candidates.length,projects:candidates.sort().map(analyze)};
}
export function inventory(roots) {
  if(!roots.length||roots.length>8) throw Error('supply 1-8 explicit repository, backup or Unreal project directories');
  return {version:1,readOnly:true,scope:'explicit roots, Source and Content only; selected startup config',runtimeStatus:'UNTESTED',roots:roots.map(inventoryRoot)};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{console.log(JSON.stringify(inventory(process.argv.slice(2)),null,2));}
  catch(e){console.error('RECOVERY INVENTORY FAILED: '+e.message);process.exitCode=1;}
}
