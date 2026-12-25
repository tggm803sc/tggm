import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = name => readFileSync(new URL('../TGGWorldReboot/Source/TGGWorldReboot/'+name, import.meta.url),'utf8').replace(/\r\n/g, '\n');
const quarantined = [
  "TGGAutoCoreRecoverySubsystem",
  "TGGAutoVisualMissionSubsystem",
  "TGGFidelityAssetAuditSubsystem",
  "TGGMultiNodeRegistrySubsystem",
  "TGGNodeInstallerBuilderSubsystem",
  "TGGPlayerWASDReceiptSubsystem",
  "TGGStudioAutoSupervisorSubsystem",
  "TGGStudioOSBootstrapSubsystem",
  "TGGStudioOSProvisionerSubsystem",
  "TGGV021VehicleMotionProbeSubsystem",
  "TGGV021VehicleVisualProbeSubsystem",
  "TGGV024MaterialAuditSubsystem",
  "TGGV024MaterialParameterAuditSubsystem",
  "TGGV024MaterialProbeSubsystem",
  "TGGV024PBRMasterScanSubsystem",
  "TGGV025ExternalSourceSnapshotSubsystem",
  "TGGV025PopupForensicSubsystem",
  "TGGV025ShellStormRepairSubsystem",
  "TGGV025VehicleRuntimeQASubsystem",
  "TGGV025WorkstationNativePatchSubsystem",
  "TGGV026AutomationSourceAuditSubsystem",
  "TGGV027AutomationCleanupSubsystem",
  "TGGV031CertificationSubsystem",
  "TGGV031GameModeAuditSubsystem",
  "TGGV032PixelAuditSubsystem",
  "TGGV033FramePacingAuditSubsystem",
  "TGGV110EnvironmentProbeSubsystem",
  "TGGV110Port8877ResolverSubsystem",
  "TGGV111ServiceHealerSubsystem",
  "TGGV112Port8878ProbeSubsystem",
  "TGGV114InstallSubsystem"
];
test('legacy workstation and QA subsystem classes refuse automatic creation',()=>{
  for(const name of quarantined){
    assert.match(read(name+'.h'),/ShouldCreateSubsystem\(UObject\* Outer\) const override \{ return false; \}/,name);
    assert.ok(read(name+'.cpp').includes('OnWorldBeginPlay'),name+' implementation retained');
  }
});
test('native gameplay Tick runs only opt-in isolated V014, not legacy mission or cold restart',()=>{
  const source=read('TGGRebootGameMode.cpp');
  const begin=source.slice(source.indexOf('void ATGGRebootGameMode::BeginPlay'),source.indexOf('void ATGGRebootGameMode::Tick'));
  const tick=source.slice(source.indexOf('void ATGGRebootGameMode::Tick'),source.indexOf('AStaticMeshActor* ATGGRebootGameMode::SpawnMesh'));
  assert.doesNotMatch(begin,/InitializeColdRestartVerification\(\)/);
  assert.match(tick,/if \(TGGNativeQA::IsEnabled\(\)\)\s*\{\s*RunAutomatedPlaytest\(DeltaSeconds\);/);
  assert.doesNotMatch(tick,/RunAutomated(Mission|CompletionState|ColdRestart)Test\(/);
  assert.match(tick,/UpdateMission\(\);/);
  assert.match(source,/if \(!TGGNativeQA::IsEnabled\(\) \|\| bVerificationFinished/);
});
test('QA does not load or write the ordinary career slots; V014 slot is unique and verified cleaned',()=>{
  const mode=read('TGGRebootGameMode.cpp'), city=read('TGGCityRPGSubsystem.cpp');
  for(const fn of ['LoadProgress','SaveProgress']) assert.ok(mode.includes('void ATGGRebootGameMode::'+fn+'()\n{\n    if (TGGNativeQA::IsEnabled()) return;'));
  assert.match(city,/if \(!TGGNativeQA::IsEnabled\(\)\)\s*\{\s*if \(USaveGame\* Existing = UGameplayStatics::LoadGameFromSlot/);
  assert.match(city,/void UTGGCityRPGSubsystem::SaveProgress\(\)\s*\{\s*if \(TGGNativeQA::IsEnabled\(\)\) return;/);
  assert.match(mode,/VerifySlot = TGGNativeQA::VerificationSlot\(\)/);
  assert.match(mode,/bSaveReloadPass = bSaveReloadPass && bDeleted && !UGameplayStatics::DoesSaveGameExist/);
});
test('QA receipt policy uses unique project Saved paths and shipping is disabled',()=>{
  const p=read('TGGNativeQAPolicy.h');
  assert.match(p,/#if UE_BUILD_SHIPPING\s*return false;/);
  assert.match(p,/FParse::Param\(CommandLine, TEXT\("TGGNativeQA"\)\)/);
  assert.match(p,/FGuid::NewGuid\(\)/);
  assert.match(p,/FPaths::ProjectSavedDir\(\), TEXT\("TGGQA"\), RunId\(\)/);
  assert.match(p,/if \(!IsEnabled\(\)\) return false;/);
  assert.doesNotMatch(p,/C:\/Users/);
  assert.match(read('TGGRebootCharacter.cpp'),/bTGGMovementQAEnabled = TGGNativeQA::IsEnabled\(\) && FParse::Param/);
});
test('visual assets and single-instance guard remain, with receipt writes restricted to QA',()=>{
  for(const name of ['TGGCinematicAtmosphereSubsystem.cpp','TGGFidelityShowcaseSubsystem.cpp','TGGFidelitySurfacePassSubsystem.cpp','TGGV020PlacementSubsystem.cpp','TGGSingleInstanceGuardSubsystem.cpp']){
    const s=read(name);
    assert.doesNotMatch(s,/C:\/Users/);
    assert.match(s,/TGGNativeQA::WriteReceipt/);
  }
  assert.match(read('TGGV020PlacementSubsystem.cpp'),/SpawnVerifiedLevel01Assets\(InWorld\);/);
  assert.match(read('TGGSingleInstanceGuardSubsystem.cpp'),/CreateMutexW/);
});
test('legacy Creator QA tickers do not arm from game startup; explicit gameplay remains',()=>{
  assert.doesNotMatch(read('TGGCreatorRuntimeAudit.cpp'),/AddTicker\(FTickerDelegate::CreateStatic\(&TickAudit/);
  const creator=read('TGGCreatorGameplay.cpp');
  assert.doesNotMatch(creator,/AddTicker\(FTickerDelegate::CreateStatic\(&QATick/);
  assert.match(creator,/AddTicker\(FTickerDelegate::CreateStatic\(&GameplayTick/);
  assert.match(creator,/TGG.Creator.Gameplay.Start/);
});
