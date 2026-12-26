import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const runner=readFileSync(new URL('./run_ue58_isolated_qa.ps1',import.meta.url),'utf8');
const pin='c5ba25c25d824087bbae8822ee01f65361ff266a';
const old='4e5ce0906b225cb4a1aa9db3c580f651aaf8b45f';
const blob='514c98cdbbb2423b54fa423ecfd85e5fc5ebc32d';
test('runner requires current scripted-manager importer ancestry, never old API pin',()=>{
  const pins=runner.match(/foreach \(\$pin in @\(([^\n]+)\)\) \{/);
  assert.ok(pins);
  const ids=[...pins[1].matchAll(/'([a-f0-9]{40})'/g)].map(m=>m[1]);
  assert.deepEqual(ids,['75e1a51ec02300dd6b6ef001b1e96522d5f34889','1641219b26000ed7c41ece02a37df60ef9b3f00d',pin]);
  assert.ok(!runner.includes(old));
  assert.match(runner,/merge-base --is-ancestor \$pin HEAD[\s\S]*?\$LASTEXITCODE -ne 0[\s\S]*?throw/);
});
test('exact committed importer blob prevents a descendant reverting the API fix',()=>{
  assert.ok(runner.includes("$PinnedSceneImporterBlob='"+blob+"'"));
  assert.ok(runner.includes("('{0}:tools/star-native-authored-assets/ImportFamilyHouse.py' -f $Commit)"));
  assert.match(runner,/\$SceneImporterTreeBlob -cne \$PinnedSceneImporterBlob\) \{ throw/);
  assert.ok(runner.includes("rev-parse','HEAD'"));
});
test('ancestry and importer blob checks precede any worktree output, process or editor execution',()=>{
  const index=x=>{const i=runner.indexOf(x);assert.ok(i>=0,x);return i;};
  const ancestry=index('merge-base --is-ancestor'), check=index('$SceneImporterTreeBlob -cne');
  assert.ok(ancestry<check);
  for (const key of ['Get-Process UnrealEditor','New-Item -ItemType Directory','& $Shell -NoProfile','& $Editor @EditorArgs']) assert.ok(check<index(key),key);
  assert.ok(index("GitValue @('status','--porcelain')")<ancestry);
  assert.ok(runner.includes("$SceneImporter=Join-Path $Root 'tools\\star-native-authored-assets\\ImportFamilyHouse.py'"));
  assert.ok(runner.includes('@($UProject,$Importer,$SceneImporter,$Editor)'));
});
test('existing native safety constraints and non-playtested result remain intact',()=>{
  assert.match(runner,/qa\/tgg-native-import-/);
  assert.ok(runner.includes('Primary or unregistered checkout refused'));
  assert.ok(runner.includes('Reparse path'));
  assert.ok(runner.includes('Use fresh worktree: existing save or TGGQA directory refused'));
  assert.ok(runner.includes("gameplay='NOT_VERIFIED'"));
  assert.ok(runner.includes('play_tested=$false'));
  assert.ok(runner.includes('TGG.Native.Startup'));
});
