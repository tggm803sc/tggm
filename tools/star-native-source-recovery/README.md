# TGG native source recovery — read-only inventory

This is a recovery aid, not an Unreal port, asset generator, compiler, or runtime test. It does not change an Unreal project, launch the editor, access personal career saves, or import/restore anything. Do not run against active worker edits; use completed worktrees or verified snapshots.

Run using the free Node runtime already installed on The-Studio, from a checkout of this isolated branch or from a copy of the single scanner file:

```powershell
node tools/star-native-source-recovery/source-asset-inventory.mjs "C:\Users\mjaco\TGG-WORLD-MASTER-2027" "C:\Users\mjaco\.cline\data\workspaces\chat\tggm-gameplay-worktree" "C:\Users\mjaco\TGG-INTEGRATION-BACKUP-20261223-111812"
```

Supply only directories you own and verify first. The scanner prints JSON to stdout (no output files written). Roots must be explicit; it searches only the conventional `game/unreal` project location or a specified project directory; it inventories selected source files, map/asset packages and editor map/asset scripts under project Source and Content, plus startup settings from Config/DefaultEngine.ini. Excludes Saved, SaveGames, Intermediate, Binaries, logs and symlinks. SHA-256 is reported for candidate files up to 256 MiB. A magic header is not proof that an Unreal package loads. Large files remain candidates with a hash-skipped field.

The archived GitHub tree census in `github-tree-census.json` records 11 historical branch tips, none with tracked .umap/.uasset packages. Seven contain earlier TggWorld source. Do not copy the old UE 5.4 module into the UE 5.8 candidate or alter registration blindly. Use the original project maps/assets and Cline's published Phase 33 handoff; verify locally using the existing strict native-startup audit, opt-in isolated QA and a fresh compile. Preserve all existing drafts and production branches. All runtime gates are UNTESTED.
