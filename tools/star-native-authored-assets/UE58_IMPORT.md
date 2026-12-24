# UE 5.8 isolated native asset import handoff
This is source and preflight tooling, not a native compile or gameplay certificate. All four
files of artifact 17745820867 (run 51530385905, commit 815ade86) have been independently
SHA-256 verified; the original ZIP digest is 2bf739716d722d09530af693d0b273835bb95460ce0bbfda7edfd27a9abb3e7b.
Artifact expires 2026-12-29. Archive it securely before expiry.

## Cline on The-Studio
- Preserve the dirty master worktree and all existing saves. Create a linked QA worktree on a
  new branch named qa/tgg-native-import-<unique>, based on the published startup-safety commit
  75e1a51 or its descendant. Review and port the local module fixes and PR 1178 pawn member
  declarations from the existing code; commit them in that QA branch. Do not merge unrelated
  draft branches or add duplicate components. The target defaults to the actual published
  TGGWorldRebootEditor target; override only if a verified matching target file exists.
- Bring these four handoff files into the isolated QA checkout (cherry-pick only these tool
  changes, not the entire asset/export branch). Put the four verified authored files in
  that checkout's Unreal project Saved/TGGQA/authored-assets directory, never its production
  content or live save slots. Do not copy any real save.
- Close any Unreal editor voluntarily; the script will refuse to run if one is active.
  From PowerShell run:
  ```powershell
  & "<QA worktree>\tools\star-native-authored-assets\Invoke-TGGNativeImport.ps1" -Worktree "<QA worktree>"
  ```
  Add -BuildOnly to stop after the first verified native build. The normal path runs UBT,
  validates the pinned files, enables only PythonScriptPlugin, rebuilds, then starts a headless
  editor with explicit -TGGNativeQA. Every failure stops; inspect the exact log before fixing and
  retrying. No automated guessing, no reset/stash/force push, no engine or production changes.
- The editor script requires both successful build results and a fresh QA GUID. It uses
  Interchange scene import into separate unique FamilyHouse and MeridianHorizon preview maps.
  It never creates a replacement geometry asset, spawns meshes at origin, or sets default maps.
  The installed UE 5.8 Python API must expose the required Interchange calls; fail closed if
  unavailable. Reference API: Unreal Python 5.7 InterchangeManager / ImportAssetParameters and
  Unreal Python 5.8 LevelEditorSubsystem. This runner and editor script have not executed on
  Windows or Unreal; verify local API availability and compiler logs before actual certification.
- Verify scene orientation, transforms, scales, materials and collision in the editor. The
  layout's actual spawn is x=-5.6, z=-3.0, heading=pi/2. The source reference converts to
  X=300cm, Y=-560cm, yaw=90deg. Native floor/capsule height must be measured; no PlayerStart
  is placed until it can be validated. The house and car are static render exports, not
  working vehicle physics, dynamic doors, NPCs or playable maps. Do not claim them as such.
- Receipt path: Saved/TGGQA/<GUID>/native-import-receipt.json. A saved scene receipt does not
  prove transform parity, collision, player spawn, interaction, driving, or startup safety.
  Proceed to disposable native runtime QA only after those dependencies have evidence.
