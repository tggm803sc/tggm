import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const root=new URL('../TGGWorldReboot/Source/TGGWorldReboot/',import.meta.url);
const read=n=>fs.readFileSync(new URL(n,root),'utf8');
test('every TGG world subsystem is fenced in the house test',()=>{
  let count=0;
  for(const n of fs.readdirSync(root).filter(n=>n.endsWith('.h'))){
    const h=read(n);
    if(!/public U(?:Tickable)?WorldSubsystem\b/.test(h))continue;
    ++count;
    assert.match(h,/ShouldCreateSubsystem\(UObject\* Outer\) const override\s*\{\s*return (?:false|!TGGNativeQA::IsHouseWalkEnabled\(\) && Super::ShouldCreateSubsystem\(Outer\));/,n);
  }
  assert.ok(count>=30);
});
test('explicit double opt-in; shipping guard; disposable map only',()=>{
  const p=read('TGGNativeQAPolicy.h');
  assert.match(p,/return IsRequested\(CommandLine\) && FParse::Param\(CommandLine, TEXT\("TGGHouseWalkQA"\)\)/);
  assert.match(p,/return IsEnabled\(\) && IsHouseWalkRequested/);
  assert.match(p,/#if UE_BUILD_SHIPPING\s+return false/);
  assert.match(p,/Part.Len\(\) != Count \+ 32/);
  assert.match(p,/FamilyHouse_CollisionReview/);
});
test('legacy city setup, user-settings, and mission tick cannot execute in house mode',()=>{
  const g=read('TGGRebootGameMode.cpp');
  const b=g.slice(g.indexOf('void ATGGRebootGameMode::BeginPlay()'),g.indexOf('void ATGGRebootGameMode::Tick'));
  assert.ok(b.indexOf('if (TGGNativeQA::IsHouseWalkEnabled())') < b.indexOf('LoadProgress();'));
  assert.ok(b.indexOf('if (TGGNativeQA::IsHouseWalkEnabled())') < b.indexOf('Settings->ApplySettings'));
  assert.match(b,/TGGNativeQA::IsHouseWalkMap[\s\S]*?RequestExit\(false\);[\s\S]*?legacy startup skipped[\s\S]*?return;/);
  assert.match(g,/if \(TGGNativeQA::IsHouseWalkEnabled\(\)\) return;\s*UpdateMission\(\);/);
});
test('real movement handler rather than teleport; crossing and grounding required',()=>{
  const c=read('TGGRebootCharacter.cpp');
  const tick=c.slice(c.indexOf('void ATGGRebootCharacter::Tick'),c.indexOf('void ATGGRebootCharacter::WriteMovementQAReceipt'));
  assert.match(tick,/MoveForward\(1\.0f\)/);
  assert.doesNotMatch(tick,/SetActorLocation|TeleportTo/);
  assert.match(tick,/End.X > -170.0/);
  assert.match(tick,/IsMovingOnGround\(\)/);
  assert.match(tick,/physical_keyboard_verified/);
  assert.match(tick,/family-house-walk-qa.json/);
  assert.match(tick,/RequestExit\(false\)/);
});

test('rendered captures are explicit, settled, bounded, and use only the per-run QA directory',()=>{
  const c=read('TGGRebootCharacter.cpp');
  assert.match(c,/bTGGHouseRenderedQA = bTGGMovementQAEnabled && TGGNativeQA::IsHouseWalkEnabled\(\)[\s\S]*?TEXT\("TGGRenderedWalkQA"\)/);
  assert.match(c,/ReceiptPath\(TEXT\("bedroom-render.png"\)\)/);
  assert.match(c,/ReceiptPath\(TEXT\("hallway-render.png"\)\)/);
  assert.match(c,/TGGMovementQAElapsed < 4.0f/);
  assert.match(c,/TGGMovementQAElapsed >= 12.0f/);
  assert.match(c,/TGGHouseCaptureWait >= 7.0f/);
  assert.match(c,/bTGGHouseGroundedThroughout &= GetCharacterMovement\(\)->IsMovingOnGround\(\)/);
  assert.match(c,/FScreenshotRequest::RequestScreenshot\(TGGHouseStartShot, false, false\)/);
  assert.match(c,/FScreenshotRequest::RequestScreenshot\(TGGHouseEndShot, false, false\)/);
  assert.match(c,/family-house-render-qa.json/);
});

test('compact interior camera is scoped to house QA and retains collision probing',()=>{
  const c=read('TGGRebootCharacter.cpp');
  const begin=c.slice(c.indexOf('void ATGGRebootCharacter::BeginPlay'),c.indexOf('void ATGGRebootCharacter::SetupPlayerInputComponent'));
  assert.match(begin,/if \(TGGNativeQA::IsHouseWalkEnabled\(\)\)\s*\{\s*CameraBoom->TargetArmLength = 225.0f;/);
  assert.match(begin,/SetRelativeLocation\(FVector\(0.0f, 0.0f, 55.0f\)\)/);
  assert.match(begin,/CameraLagMaxDistance = 60.0f/);
  assert.match(c,/CameraBoom->bDoCollisionTest = true/);
});
