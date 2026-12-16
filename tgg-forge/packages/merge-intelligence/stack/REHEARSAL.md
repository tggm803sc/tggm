# TGG Merger: local rehearsal only

Uses the existing TGG PR Stack #753 snapshot to order two layers. Supply a trusted local checkout that already contains the exact current branch refs. The pilot targets ordinary Git source integration only, not deployable builds or the held Studio 808 #720 release. A draft or review blocker is still a blocker for any real merge. Rehearsing it does not change that status.

`node tgg-forge/packages/merge-intelligence/stack/rehearse.mjs /absolute/local/clone < stack.json`

Verifies the exact trunk/head refs from the source checkout, makes a disposable local clone without checkout, and performs Git merge-tree calculations there. Result trees and synthetic commits are receipts only; nothing in them is pushed or shipped. Check source refs before and after a clean rehearsal, and stop on conflict or mismatch. Git needs merge-tree --write-tree support. Exit 0: clean local rehearsal only. Exit 2: held (stale/conflict/unavailable object). Exit 1: invalid input/unavailable local tooling. No references, files, remotes or merges change in the original repository. No release authorization or hosted test claim.

Test: `node --test tgg-forge/packages/merge-intelligence/stack/rehearse.test.mjs`.
