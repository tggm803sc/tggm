# Star AI — native startup preflight and Exit 65 gate repair (111–120)

Independent draft based on PR #1170's native-safety head 75e1a51ec02300dd6b6ef001b1e96522d5f34889. No native configuration, module registration, C++ source, personal saves, or existing draft head is changed. Only one existing browser source file is changed; reconcile this small diff with Cline's eventual Phase 33 commit before integration.

## Actual defect and repair

At the archived base, the inbound corridor gate returned to Chester at z <= 12 even for x=-30, 100, NaN or Infinity (using the actual exported handoff function). The outbound arrival likewise accepted positions outside the paved forecourt, and the existing SC-9 departure accepted nonfinite cross-axis values. Four of six added Node tests failed against the original GitHub blob 959ce0f1bc9c97c73bd26c3a12af6ca132e1b09f.

The repair checks both coordinates are finite, bounds the inbound gate by the authored SC9_DECK, and bounds the outbound gate by the built arrival forecourt. The original valid lane crossings, speeds, headings and latch behavior are retained. Six of six regression tests pass with the patch. This is a handoff bug fix, not a live driving certification. Existing Exit 78 story/return sign labels and geometry are intentionally unchanged pending author review; this branch does not conflate their authored naming with real SC-9/I-77 Exit 65 geography.

## Native startup identity

The GitHub native-safety candidate still has Engine/Maps/Entry in both startup map settings, TGGRebootGameMode as default and only TGGWorldReboot registered. The other known mega-1000x branch contains a browser-oriented runtime, not the missing Unreal module. Cline Phase 33 and local master branch were not visible in GitHub branch search at inspection. Do not guess map paths or register nonexistent modules.

The read-only preflight detects missing source, module linkage, wrong GameMode, non-project maps and missing .umap assets. Configuration readiness is not compilation or runtime verification. It intentionally reports BLOCKED on the inspected fallback project. It never scans Saved, changes config, starts Unreal or modifies saves.

    node tools/star-native-exit65/native-startup-audit.mjs game/unreal/TGGWorldReboot

A blocked source gate exits 1; --report-only explicitly prints diagnostic evidence without imposing a CI failure. Neither mode certifies gameplay. Once Cline's published branch is available, run the strict form against that exact checkout. Actual entry map and module registration remain held until Cline finishes and the canonical asset is identified.

## Scope of task progress

- 111: GitHub canonical-source inventory and startup identity preflight implemented; canonical Cline entry map remains unconfirmed.
- 112: Module/target linkage checks implemented; registration edits explicitly on hold.
- 113: Native Family House preflight and fail-closed runtime status; actual compile, launch and house QA pending.
- 114–115: Native movement/camera and Moving Day runtime pending.
- 116: Real browser SC-9/Exit 65 gate repair and focused tests; existing corridor/park collision and route checks run in CI. Continuous live travel and native road geometry remain pending.
- 117–119: Studio 808 gameplay, life-state parity and physical devices pending; no fabricated receipts.
- 120: Read-only source gate and focused regression workflow; fresh 172 matrix and complete native/physical acceptance pending.

Run focused contracts with Node 22+, no install needed:

    node --test tools/star-native-exit65/exit65-gates.test.mjs tools/star-native-exit65/native-startup-audit.test.mjs

The hosted route job additionally installs the existing pinned Three.js dependency and runs established scene/geometry tests. No paid APIs, deploy or production merges.
