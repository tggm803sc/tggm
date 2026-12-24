import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL('../TGGWorldReboot/Source/MultiplayerFramework/' + file, import.meta.url), 'utf8');

// Source-level regression only; compiling these types still requires UBT.
for (const name of ["DashComponent","InventoryComponent","LootTableSpawner","MatchmakingEloComponent","ScoreboardTracker","SpeedHackValidator","StatusEffectTracker","TradeExchangeComponent","WeaponCombatComponent"]) {
  test(name + ' uses the actor-component tick API', () => {
    assert.match(read(name + '.h'), /: public UActorComponent\b/);
    const cpp = read(name + '.cpp');
    assert.match(cpp, /\bPrimaryComponentTick\.bCanEverTick\b/);
    assert.doesNotMatch(cpp, /\bPrimaryActorTick\b/);
  });
}
for (const name of ['MatchmakingQueueManager', 'RespawnManager']) {
  test(name + ' retains the actor tick API', () => {
    assert.match(read(name + '.h'), /: public AActor\b/);
    assert.match(read(name + '.cpp'), /\bPrimaryActorTick\.bCanEverTick\b/);
    assert.doesNotMatch(read(name + '.cpp'), /\bPrimaryComponentTick\b/);
  });
}

for (const name of ['SpeedHackValidator', 'TradeExchangeComponent', 'LootTableSpawner', 'StatusEffectTracker', 'ScoreboardTracker', 'MatchmakingEloComponent']) {
  test('runtime pawn uses original ' + name, () => {
    assert.match(read(name + '.h'), new RegExp('class MULTIPLAYERFRAMEWORK_API U' + name + ' : public UActorComponent'));
    assert.match(read('Public/Tests/TGGRuntimeTestPawn.h'), new RegExp('UPROPERTY\\([^)]*VisibleAnywhere[^)]*\\)\\s+U' + name + '\\*\\s+' + name + '\\s*;'));
    assert.ok(read('Private/Tests/TGGRuntimeTestPawn.cpp').includes('#include "' + name + '.h"'));
    assert.ok(read('Private/Tests/TGGRuntimeTestPawn.cpp').includes('CreateDefaultSubobject<U' + name + '>'));
  });
}
