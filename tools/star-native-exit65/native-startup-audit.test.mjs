import test from 'node:test';
import assert from 'node:assert/strict';
import {auditStartup} from './native-startup-audit.mjs';
const game='/Game/Maps/FamilyHouse';
const ini=(map=game,mode='/Script/TggWorld.TggWorldGameMode')=>`[/Script/EngineSettings.GameMapsSettings]
GameDefaultMap=${map}
EditorStartupMap=${map}
GlobalDefaultGameMode=${mode}
`;
const target='ExtraModuleNames.AddRange(new string[] {"TggWorld", "MultiplayerFramework"});';
const sample=()=>({
  project:{EngineAssociation:'5.8',Modules:[{Name:'TggWorld',Type:'Runtime'},{Name:'MultiplayerFramework',Type:'Runtime'}]},
  ini:ini(),gameTarget:target,editorTarget:target,
  files:['Source/TggWorld/TggWorld.Build.cs','Source/MultiplayerFramework/MultiplayerFramework.Build.cs',
    'Source/TggWorld/TggWorldGameMode.cpp','Content/Maps/FamilyHouse.umap']
});
test('111: canonical configured and tracked entry map is source-ready, never runtime green',()=>{
  const r=auditStartup(sample());
  assert.equal(r.sourceStatus,'SOURCE_READY');assert.equal(r.runtimeStatus,'UNTESTED');
  assert.equal(r.gates.familyHouse,'UNTESTED');assert.equal(r.gates.exit65Native,'UNTESTED');
});
test('111: fallback Entry and reboot mode fail the identity gate',()=>{
  const p=sample(); p.ini=ini('/Engine/Maps/Entry','/Script/TGGWorldReboot.TGGRebootGameMode');
  const r=auditStartup(p);
  assert.equal(r.sourceStatus,'BLOCKED');assert.ok(r.blockers.includes('wrong-default-gamemode'));
  assert.ok(r.blockers.includes('not-project-map:GameDefaultMap'));
});
test('112: absent module registration, build rules, or target linkage blocks',()=>{
  let p=sample();p.project.Modules.pop();
  p.files=p.files.filter(x=>!x.includes('MultiplayerFramework'));
  p.editorTarget='// ExtraModuleNames.Add("MultiplayerFramework");\nExtraModuleNames.Add("TggWorld");';
  const b=auditStartup(p).blockers;
  assert.ok(b.includes('module-not-registered:MultiplayerFramework'));
  assert.ok(b.includes('module-build-rules-missing:MultiplayerFramework'));
  assert.ok(b.includes('target-module-missing:editor:MultiplayerFramework'));
});
test('111: missing project map or mismatched asset object rejected',()=>{
  const p=sample();p.ini=ini('/Game/Maps/Other');assert.ok(auditStartup(p).blockers.includes('map-asset-missing:GameDefaultMap'));
  p.ini=ini('/Game/Maps/FamilyHouse.Other');assert.ok(auditStartup(p).blockers.includes('not-project-map:GameDefaultMap'));
  p.ini=ini('/Game/../Users/Career');assert.ok(auditStartup(p).blockers.includes('not-project-map:GameDefaultMap'));
  p.ini=ini(game+'.FamilyHouse');assert.equal(auditStartup(p).sourceStatus,'SOURCE_READY');
});
test('113: duplicate, stale editor map and non-5.8 engine cannot be called source-ready',()=>{
  const p=sample();p.project.EngineAssociation='5.7';p.ini=ini()+'EditorStartupMap=/Engine/Maps/Entry\n';
  const b=auditStartup(p).blockers;
  assert.ok(b.includes('expected-ue-5.8'));assert.ok(b.includes('duplicate-map-setting:EditorStartupMap'));
  assert.ok(b.includes('not-project-map:EditorStartupMap'));
});
