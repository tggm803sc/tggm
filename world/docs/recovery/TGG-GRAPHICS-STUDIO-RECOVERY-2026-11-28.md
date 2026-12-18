# TGG Graphics Studio — recovery record

**Date:** 2026-11-28
**Scope:** Part A of the ecosystem-expansion brief (recover and protect the
existing Graphics Studio before any new work).
**Outcome:** recovered, verified and archived. The two studio commits were never
damaged; they were unreachable from this chat's branch, not deleted.

## What was actually wrong

A fresh chat gets a fresh worktree whose `.git` is a gitfile pointing at the
shared repository (`/workspace/repo.git/worktrees/<chat-id>`). This chat's branch
(`freebuff/7b6f3350b192c26765c6c45c`) held only an imported skeleton, so the
project looked absent.

It was not. Both commits were present in the shared object store the whole time:

| Commit | Subject | Reachable from |
| --- | --- | --- |
| `85c9ffd` `85c9ffdec9269fc859a030d83924646aa9532259` | Add TGG Graphics Studio with a verified GLB optimize-and-export pipeline | `refs/heads/freebuff/767dbf7e4a43a86e1d6056d8` |
| `1deb130` `1deb130d54f1da96ea48ec3197c9bbc7b4b009d2` | Certify texture downscaling with a real textured GLB | same branch (its tip) |

`1deb130`'s parent is `85c9ffd`, so the interrupted texture-certification task had
been **committed** before the interruption. There was no uncommitted work to
rescue: the tree at `1deb130` is clean, and `git status` reports nothing.

## What was done

1. Inspected the object store read-only (`cat-file`, `log`, `show --stat`).
2. Created a **new** branch in this chat's own worktree:
   `recovery/tgg-graphics-studio-1deb130` at `1deb130`.
3. Checked it out. `git status --short` is empty.
4. No other worktree, branch, tag, ref or Git configuration was touched; nothing
   was reset, cleaned, stashed, overwritten, pushed or deployed. The original
   chat's branch still points at `1deb130`.

## Files verified at `1deb130`

Studio modules: `src/graphics/inspect.js`, `optimize.js`, `pipeline.js`,
`presets.js`, `src/graphics-app.js`, `src/graphics.css`, `graphics.html`,
`scripts/build-studio-showcase.mjs`, `scripts/build-textured-prop.mjs`,
`scripts/lib/glb.mjs`, `scripts/lib/png.mjs`, `src/world/game/studio-showcase.js`.

Showcase assets (byte sizes from the tree):

| Asset | Bytes |
| --- | --- |
| `public/assets/studio/studio-monolith-source.glb` | 521,248 |
| `public/assets/studio/studio-monolith-pc.glb` | 198,440 |
| `public/assets/studio/studio-monolith-mobile.glb` | 75,636 |
| `public/assets/studio/textured-block-source.glb` | 1,913,876 |
| `public/assets/studio/studio-monolith-report.json` | 624 lines |
| `public/assets/studio/textured-block-report.json` | 58 lines |

Acceptance and engineering records, both present:
`docs/acceptance/TGG-GRAPHICS-STUDIO-2026-11-28.json`,
`docs/acceptance/TGG-GRAPHICS-TEXTURES-2026-11-28.json`,
`docs/engineering/TGG-GRAPHICS-STUDIO-2026-11-28.md`.

Tests: `test/graphics-studio.test.js` plus `test-support/studio-harness.js`.

## Verification evidence

| Check | Command | Result |
| --- | --- | --- |
| Graphics Studio focus | `node --test test/graphics-studio.test.js` | **18 passed, 0 failed** |
| Full repository | `npm test` | **1261 passed, 0 failed** |
| Production build | `npm run build` | **ok**, 6.16 s |

The full-suite and build numbers were produced after the TGG Cloud work landed on
the same branch, so they cover the recovered studio **and** the new product.
The focused studio run is the one that certifies the studio alone.

## Recovery archive — checksums only, files removed

The archive was built and verified, then deliberately **not kept in the tree**.
The branch `recovery/tgg-graphics-studio-1deb130` and the shared object store
already hold that history in full, so a 28 MB bundle plus 2.8 MB of patches inside
the repository bought nothing and would be copied into every checkpoint of the
workspace. They were removed from the still-unpushed commits; the checksums below
are the record that they were produced and verified.

| Artifact (produced, then removed) | Bytes at verification | SHA-256 |
| --- | --- | --- |
| full-history `git bundle` | 28,725,120 | `ec4eb9bcfec81b85ca423275d2e6c1bdb1777c11d30139e6dc3c898d8b9367b4` |
| `0001-Add-TGG-Graphics-Studio-with-a-verified-GLB-optimize.patch` | 395,557 | `b9d0ed567aec0fd07e0265836c9a3541d3ed9179967c9271a05a48f4b8b337f2` |
| `0002-Certify-texture-downscaling-with-a-real-textured-GLB.patch` | 2,457,721 | `887b91e4648cf760c2a251d6da4f380fb14692c298e45cce1ffae26a9b88e5f8` |

Verification performed before removal:

- `git bundle verify` → *the bundle contains ref
  `refs/heads/recovery/tgg-graphics-studio-1deb130`, records a complete history*.
- Cloned the bundle, checked out `4d8cbd1` (the parent of `85c9ffd`), applied both
  patches with `git am`, and compared trees:
  restored `7060f5c67c1a93cf98db28a77d88696e10b28df8` = source
  `7060f5c67c1a93cf98db28a77d88696e10b28df8`. **Identical**, two commits applied.
  The temporary clone was then deleted.

Restoring the checkpoint needs none of those files — the object store already has
the commits:

```bash
# in the original workspace (or any clone of the shared repository):
git switch -c recovery/graphics-1deb130 1deb130
```

If a standalone transfer artifact is ever needed for a machine without the object
store, re-cut it on demand rather than storing it here:

```bash
git bundle create tgg-graphics-studio-1deb130.bundle recovery/tgg-graphics-studio-1deb130
git bundle verify tgg-graphics-studio-1deb130.bundle
```

## Environment and low-memory workflow

The VM reports **7,936 MB RAM, 7,568 MB available, 4 cores, 0 swap**. Chosen
workflow for this class of machine:

- focused test file first: `NODE_OPTIONS=--max-old-space-size=2048 node --test test/<file>`
- full suite and build: `NODE_OPTIONS=--max-old-space-size=3072 npm test|run build`
- one heavy job at a time, no parallel builds, no watch mode, edits in small
  batches; `npm ci` (lockfile preserved, no dependency upgrades)

## Honest scope note

This recovery ran in the **Cloud** VM, which is not the user's Desktop machine
and has no access to it. The commits were intact here, so no rebuild was needed —
but if the original Local workspace is a different machine, this branch (or a
bundle re-cut from it on demand) is the transfer artifact, not a claim that the
Local folder was inspected.

## What remains

- The **LOD system** is not started. No LOD code exists in `src/graphics/`.
- Nothing was pushed and nothing was deployed.
- The studio's own texture certification stands at `1deb130`; further texture work
  should start from that commit, not from a rebuild.
- TGG Graphics Studio remains a separate product from TGG World and from any
  Unreal TGG World work; the recovery did not merge or restructure it.
