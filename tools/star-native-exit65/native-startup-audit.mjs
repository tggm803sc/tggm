import {lstatSync,readFileSync,readdirSync,realpathSync} from 'node:fs';
import {join,relative,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const EXPECTED_MODE='/Script/TggWorld.TggWorldGameMode';
const MAP_KEYS=['GameDefaultMap','EditorStartupMap','GlobalDefaultGameMode'];
const safeMap=/^\/Game\/([A-Za-z0-9_]+(?:\/[A-Za-z0-9_]+)*)(?:\.([A-Za-z0-9_]+))?$/;
function projectMapFile(value) {
  const hit=safeMap.exec(value);
  if(!hit || (hit[2] && hit[2]!==hit[1].split('/').at(-1))) return null;
  return 'Content/'+hit[1]+'.umap';
}
function mapsSection(ini) {
  const settings=new Map(), duplicates=new Set();
  let active=false;
  for(const raw of ini.split(/\r?\n/)){
    const line=raw.trim();
    if(line.startsWith('[')){active=line.toLowerCase()==='[/script/enginesettings.gamemapssettings]';continue;}
    if(!active||!line||line.startsWith(';')||line.startsWith('#'))continue;
    const m=/^(\w+)\s*=\s*(.*?)\s*$/.exec(line);
    if(m&&MAP_KEYS.includes(m[1])){
      if(settings.has(m[1]))duplicates.add(m[1]);
      settings.set(m[1],m[2]);
    }
  }
  return {settings,duplicates};
}
export function auditStartup({project,ini,gameTarget,editorTarget,files}){
  const blockers=[];
  const has=path=>files.includes(path);
  if(project?.EngineAssociation!=='5.8')blockers.push('expected-ue-5.8');
  const modules=Array.isArray(project?.Modules)?project.Modules:[];
  for(const name of ['TggWorld','MultiplayerFramework']){
    if(!modules.some(m=>m.Name===name&&m.Type==='Runtime'))blockers.push('module-not-registered:'+name);
    if(!has('Source/'+name+'/'+name+'.Build.cs'))blockers.push('module-build-rules-missing:'+name);
    for(const [target,source] of [['game',gameTarget],['editor',editorTarget]]){
      // Conservative source check, not a C# compiler or proof of module loading.
      const unCommented=source.replace(/\/\*[\s\S]*?\*\//g,'').replace(/\/\/[^\r\n]*/g,'');
      const matches=[...unCommented.matchAll(/ExtraModuleNames\s*\.\s*Add(?:Range)?\s*\(([^;]+)\)\s*;/g)];
      if(!matches.some(m=>m[1].includes('"'+name+'"')))blockers.push('target-module-missing:'+target+':'+name);
    }
  }
  if(!files.some(p=>p.startsWith('Source/TggWorld/')&&p.endsWith('/TggWorldGameMode.cpp')))blockers.push('canonical-gamemode-source-missing');
  const {settings,duplicates}=mapsSection(ini);
  for(const name of duplicates)blockers.push('duplicate-map-setting:'+name);
  const gameMode=settings.get('GlobalDefaultGameMode')||null;
  if(gameMode!==EXPECTED_MODE)blockers.push('wrong-default-gamemode');
  const maps={};
  for(const key of ['GameDefaultMap','EditorStartupMap']){
    const value=settings.get(key)||null;
    const file=value?projectMapFile(value):null;
    maps[key]={value,asset:file,exists:file!==null&&has(file)};
    if(!file)blockers.push('not-project-map:'+key);
    else if(!has(file))blockers.push('map-asset-missing:'+key);
  }
  return {sourceStatus:blockers.length?'BLOCKED':'SOURCE_READY',runtimeStatus:'UNTESTED',
    gameMode,maps,registeredModules:modules.map(m=>m.Name),blockers,
    gates:{nativeCompile:'UNTESTED',familyHouse:'UNTESTED',movementAndCamera:'UNTESTED',
      movingDay:'UNTESTED',exit65Native:'UNTESTED',studio808:'UNTESTED',
      lifeSaveParity:'UNTESTED',physicalDevices:'UNTESTED',freshBrowser172:'UNTESTED'}};
}

function inventory(root){
  const files=[];
  function walk(dir,depth=0){
    if(depth>20)throw Error('project inventory depth exceeded');
    for(const ent of readdirSync(dir,{withFileTypes:true})){
      if(ent.isSymbolicLink())continue;
      const path=join(dir,ent.name);
      if(ent.isDirectory()) walk(path,depth+1);
      else if(ent.isFile() && /\.(?:cs|cpp|h|umap)$/i.test(ent.name)){
        files.push(relative(root,path).split(sep).join('/'));
        if(files.length>100000)throw Error('project inventory limit exceeded');
      }
    }
  }
  for(const part of ['Source','Content']){
    const path=join(root,part);
    try{if(lstatSync(path).isDirectory())walk(path);}catch(e){if(e.code!=='ENOENT')throw e;}
  }
  return files.sort();
}
export function auditProject(root){
  root=realpathSync(root);
  function read(path){
    const absolute=join(root,path),actual=realpathSync(absolute);
    if(!actual.startsWith(root+sep)||!lstatSync(absolute).isFile()||lstatSync(absolute).size>2_000_000)throw Error('unsafe project file: '+path);
    return readFileSync(actual,'utf8');
  }
  return auditStartup({
    project:JSON.parse(read('TGGWorldReboot.uproject')),
    ini:read('Config/DefaultEngine.ini'),
    gameTarget:read('Source/TGGWorldReboot.Target.cs'),
    editorTarget:read('Source/TGGWorldRebootEditor.Target.cs'),
    files:inventory(root),
  });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [root,flag,...extra]=process.argv.slice(2);
  if(!root||extra.length||(flag&&flag!=='--report-only'))throw Error('usage: node native-startup-audit.mjs project-directory [--report-only]');
  const result=auditProject(root);
  console.log(JSON.stringify(result,null,2));
  if(result.sourceStatus==='BLOCKED'&&flag!=='--report-only')process.exitCode=1;
}
