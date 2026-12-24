import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {inventory,inventoryRoot} from './source-asset-inventory.mjs';

const make=(t)=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'tgg-recovery-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const put=(n,v)=>{const p=path.join(root,n);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,v);return p;};
 put('TGGWorldReboot.uproject',JSON.stringify({EngineAssociation:'5.8',Modules:[{Name:'TGGWorldReboot',Type:'Runtime'}]}));
 put('Config/DefaultEngine.ini','[/Script/EngineSettings.GameMapsSettings]\nGameDefaultMap=/Engine/Maps/Entry\nEditorStartupMap=/Engine/Maps/Entry\nGlobalDefaultGameMode=/Script/TGGWorldReboot.TGGRebootGameMode\n');
 return {root,put};
};
const packageHeader=Buffer.from([0xc1,0x83,0x2a,0x9e,0x00,0x00]);
const get=root=>inventoryRoot(root).projects[0];

test('legacy source and engine-entry map are classified as blocked, not passed',t=>{
 const {root}=make(t), p=get(root);
 assert.ok(p.blockers.includes('WRONG_DEFAULT_MODE'));
 assert.ok(p.blockers.includes('MISSING_MAP_PACKAGE:GameDefaultMap'));
 assert.equal(p.sourceStatus,'BLOCKED');
 assert.equal(p.runtimeStatus,'UNTESTED');
});
test('real package header is fingerprinted but never treated as runtime proof',t=>{
 const {root,put}=make(t);
 put('Content/Maps/FamilyHouse.umap',packageHeader);
 const p=get(root);
 assert.equal(p.assets[0].sha256,createHash('sha256').update(packageHeader).digest('hex'));
 assert.equal(p.assets[0].type,'UE_PACKAGE_HEADER_ONLY');
 assert.deepEqual(p.mapCandidates,['Content/Maps/FamilyHouse.umap']);
 assert.equal(p.runtimeStatus,'UNTESTED');
});
test('LFS pointer and counterfeit package cannot satisfy map gate',t=>{
 const {root,put}=make(t);
 put('Content/Maps/FamilyHouse.umap','version https://git-lfs.github.com/spec/v1\noid sha256:abc\nsize 123\n');
 put('Content/Maps/Fake.uasset','not an Unreal asset');
 put('Config/DefaultEngine.ini','[/Script/EngineSettings.GameMapsSettings]\nGameDefaultMap=/Game/Maps/FamilyHouse.FamilyHouse\nEditorStartupMap=/Game/Maps/FamilyHouse\n');
 const p=get(root);
 assert.equal(p.configuredMaps.GameDefaultMap.classification,'LFS_POINTER');
 assert.ok(p.assets.some(a=>a.type==='UNRECOGNIZED_PACKAGE'));
 assert.equal(p.mapCandidates.length,0);
 assert.ok(p.blockers.includes('MISSING_MAP_PACKAGE:GameDefaultMap'));
});
test('source backups are inventoried separately, without counting as compiled source',t=>{
 const {root,put}=make(t);
 put('Source/TggWorld/TggWorld.Build.cs','class TggWorld {}');
 put('Source/TggWorld/Private/MTGGMusicCareerSubsystem.cpp.20261223.bak','backup');
 put('Source/TggWorld/Private/TggWorldGameMode.cpp.PRE_V018_BACKUP','older');
 const p=get(root);
 assert.equal(p.backups.length,2);
 assert.ok(p.blockers.includes('MISSING_CANONICAL_MODE_SOURCE'));
 assert.equal(p.sources.length,1);
});
test('no Saved, logs, binary, or unrelated root files are inventoried',t=>{
 const {root,put}=make(t);
 put('Saved/SaveGames/Private.umap',packageHeader);
 put('Content/Saved/Profile.umap',packageHeader);
 put('Source/Saves/TggWorldGameMode.cpp','private');
 put('Binaries/TggWorldGameMode.cpp','binary');
 put('unrelated.umap',packageHeader);
 const p=get(root);
 assert.equal(p.assets.length,0);
 assert.equal(p.sources.length,0);
});
test('symbolic links are not followed, including links to a package outside the root',t=>{
 const {root,put}=make(t);
 const external=fs.mkdtempSync(path.join(os.tmpdir(),'tgg-outside-'));
 t.after(()=>fs.rmSync(external,{recursive:true,force:true}));
 fs.writeFileSync(path.join(external,'Hidden.umap'),packageHeader);
 put('Content/inside.txt','x');
 fs.symlinkSync(external,path.join(root,'Content','External'),'junction');
 assert.equal(get(root).assets.length,0);
});
test('valid configured package is still inventory-only and duplicates are flagged',t=>{
 const {root,put}=make(t);
 put('TGGWorldReboot.uproject',JSON.stringify({EngineAssociation:'5.8',Modules:[{Name:'TggWorld',Type:'Runtime'},{Name:'MultiplayerFramework',Type:'Runtime'}]}));
 put('Source/TggWorld/TggWorld.Build.cs','rules');
 put('Source/MultiplayerFramework/MultiplayerFramework.Build.cs','rules');
 put('Source/TggWorld/Private/TggWorldGameMode.cpp','source');
 put('Content/Maps/FamilyHouse.umap',packageHeader);
 const standard='[/Script/EngineSettings.GameMapsSettings]\nGameDefaultMap=/Game/Maps/FamilyHouse.FamilyHouse\nEditorStartupMap=/Game/Maps/FamilyHouse\nGlobalDefaultGameMode=/Script/TggWorld.TggWorldGameMode\n';
 put('Config/DefaultEngine.ini',standard);
 assert.equal(get(root).sourceStatus,'INVENTORY_CANDIDATE_ONLY');
 assert.equal(get(root).runtimeStatus,'UNTESTED');
 put('Config/DefaultEngine.ini',standard+'GameDefaultMap=/Game/Maps/FamilyHouse\n');
 assert.ok(get(root).blockers.includes('DUPLICATE_MAP_SETTINGS'));
});
test('explicit roots stay separate and invalid roots fail clearly',t=>{
 const a=make(t),b=make(t);
 assert.equal(inventory([a.root,b.root]).roots.length,2);
 assert.throws(()=>inventory([]),/explicit/);
 assert.throws(()=>inventoryRoot(path.join(a.root,'does-not-exist')),/missing/);
});

test('configuration directory junction cannot redirect a read into Saved',t=>{
 const {root,put}=make(t);
 fs.rmSync(path.join(root,'Config'),{recursive:true});
 put('Saved/DefaultEngine.ini','[/Script/EngineSettings.GameMapsSettings]\nGlobalDefaultGameMode=/Script/Private.SecretMode\n');
 fs.symlinkSync(path.join(root,'Saved'),path.join(root,'Config'),'junction');
 assert.equal(get(root).defaultGameMode,null);
});
test('conventional repository root locates nested project without searching other folders',t=>{
 const {root}=make(t);
 fs.rmSync(path.join(root,'TGGWorldReboot.uproject'));
 const nested=path.join(root,'game','unreal','TGGWorldReboot');
 fs.mkdirSync(nested,{recursive:true});
 fs.writeFileSync(path.join(nested,'TGGWorldReboot.uproject'),JSON.stringify({EngineAssociation:'5.8'}));
 assert.equal(inventoryRoot(root).projectCount,1);
});
