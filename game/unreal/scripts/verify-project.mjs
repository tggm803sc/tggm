import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => fs.readFile(path.join(root, relative), 'utf8');
const project = JSON.parse(await read('TggWorld.uproject'));
const failures = [];

const modules = new Map((project.Modules ?? []).map((module) => [module.Name, module]));
for (const name of ['TggWorld', 'MultiplayerFramework']) {
  if (!modules.has(name)) failures.push('uproject missing module: ' + name);
}
if (project.EngineAssociation !== '5.4') failures.push('EngineAssociation must stay pinned to 5.4');

const checks = [
  ['Source/TggWorld.Target.cs', ['TargetType.Game', '"TggWorld"', '"MultiplayerFramework"']],
  ['Source/TggWorldEditor.Target.cs', ['TargetType.Editor', '"TggWorld"', '"MultiplayerFramework"']],
  ['Source/TggWorld/TggWorld.Build.cs', ['class TggWorld : ModuleRules', '"MultiplayerFramework"', '"EnhancedInput"']],
  ['Source/TggWorld/Private/TggWorld.cpp', ['IMPLEMENT_PRIMARY_GAME_MODULE', 'TggWorld']],
  ['Source/TggWorld/Public/TggWorldPlayerCharacter.h', ['ATggWorldPlayerCharacter', 'RefreshPlayerProfile', 'Career', 'AvatarStyle']],
  ['Source/TggWorld/Private/TggWorldPlayerCharacter.cpp', ['CameraBoom', 'LoadLocalPlayerProfile', 'MoveForward', 'MoveRight']],
  ['Source/TggWorld/Public/TggWorldPlayerController.h', ['ATggWorldPlayerController', 'OnPlayerProfileCommitted']],
  ['Source/TggWorld/Private/TggWorldPlayerController.cpp', ['CreateWidget', 'SetInputMode', 'OnPlayerProfileCommitted']],
  ['Source/TggWorld/Public/TggPlayerCreationWidget.h', ['UTggPlayerCreationWidget', 'OnProfileCommitted']],
  ['Source/TggWorld/Private/TggPlayerCreationWidget.cpp', ['Recording Artist', 'Entertainment Entrepreneur', 'TGG_Player_Profile', 'CommitProfile']],
  ['Source/TggWorld/Public/TggPlayerProfileSaveGame.h', ['UTggPlayerProfileSaveGame', 'PlayerName', 'Career', 'Background', 'AvatarStyle']],
  ['Source/TggWorld/Private/TggWorldBlockout.cpp', ['Ground_HarborRow', 'Landmark_TGG_HQ', 'Landmark_Studio808', 'Landmark_TheVault']],
  ['Source/TggWorld/Private/TggWorldGameMode.cpp', ['DefaultPawnClass', 'SpawnActor<ATggWorldBlockout>', 'SpawnActor<APlayerStart>']],
  ['Source/MultiplayerFramework/MultiplayerFramework.Build.cs', ['class MultiplayerFramework : ModuleRules', '"AIModule"', '"NavigationSystem"', '"NetCore"']],
  ['Source/MultiplayerFramework/Private/MultiplayerFramework.cpp', ['IMPLEMENT_MODULE', 'MultiplayerFramework']],
  ['Config/DefaultEngine.ini', ['GlobalDefaultGameMode=/Script/TggWorld.TggWorldGameMode', 'PackageName=tgg.world', 'MinSDKVersion=29', 'TargetSDKVersion=34', 'bSupportsVulkan=True', 'bBuildForES31=True']],
  ['Source/TggWorld/Public/TggWorldPlayerCharacter.h', ['ATggWorldPlayerCharacter', 'FollowCamera', 'SetupPlayerInputComponent']],
  ['Source/TggWorld/Private/TggWorldPlayerCharacter.cpp', ['CameraBoom', 'MoveForward', 'MoveRight', 'BlockoutBody', 'LoadGameFromSlot', 'LoadLocalPlayerProfile', 'RefreshPlayerProfile', 'PossessedBy', 'AvatarStyle']],
  ['Source/TggWorld/Private/TggWorldBlockout.cpp', ['Ground_HarborRow', 'Landmark_TGG_HQ', 'Landmark_Studio808', 'Landmark_TheVault']],
  ['Source/TggWorld/Private/TggWorldGameMode.cpp', ['DefaultPawnClass', 'PlayerControllerClass', 'InitGame(', 'SpawnActor<ATggWorldBlockout>', 'SpawnActor<APlayerStart>']],
  ['Source/TggWorld/Private/TggPlayerCreationWidget.cpp', ['ConstructWidget', 'Recording Artist', 'Event Promoter', 'Independent grind', 'Streetwear', 'TEXT(\"Local\")', 'SaveGameToSlot', 'OnProfileCommitted.Broadcast']],
  ['Source/TggWorld/Public/TggPlayerProfileSaveGame.h', ['TEXT(\"Local\")', 'Career', 'Background', 'AvatarStyle']],
  ['Source/TggWorld/Private/TggWorldPlayerController.cpp', ['CreateWidget', 'AddToViewport', 'SetInputMode', 'RefreshPlayerProfile', 'OnPlayerProfileCommitted']],
  ['Source/TggWorld/Public/TggPlayerProfileSaveGame.h', ['PlayerName', 'Career', 'Background', 'AvatarStyle']],
  ['Config/DefaultInput.ini', ['AxisName="MoveForward"', 'AxisName="MoveRight"', 'AxisName="Turn"']]
];
for (const [file, needles] of checks) {
  try {
    const content = await read(file);
    for (const needle of needles) if (!content.includes(needle)) failures.push(file + ' missing ' + needle);
  } catch {
    failures.push('missing project file: ' + file);
  }
}

if (failures.length) {
  console.error('TGG Unreal project structure: FAIL');
  for (const failure of failures) console.error(' - ' + failure);
  process.exitCode = 1;
} else {
  console.log('TGG Unreal project structure: PASS');
  console.log('Project descriptor, game/editor targets, module registration and Android baseline verified.');
  console.log('This is a static structure check, not an Unreal compile or Android package proof.');
}
