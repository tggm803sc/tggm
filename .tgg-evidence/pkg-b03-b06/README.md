# TGG AUTO NEXT B03–B06 — guarded candidate / Gemini handoff
Owner decision dated 2026-12-19: Jordan is the protagonist's name; Local is his nickname. Preserve stable local character ID, profile IDs, saved names and mission IDs. No unresolved chronology decision: the New Life and bus paths stay separate pending an owner-approved connective scene.

This bundle contains a two-file source patch against c9962ef1 and an optional locally executed Node runner. Gemini / authorized TGG worker should execute it on The-Studio, not in the dirty working tree. The patch updates canon documentation and fixes Windows CLI URL conversion; no runtime character rename or save migration. Machine-readable canon consumers still need a compatibility audit before changing fields.

Run with Node from the extracted directory:
  node run-b03-b06.mjs "C:\Users\mjaco\tggm" c9962ef1

The runner creates a unique detached worktree and sibling evidence folder, installs pinned dependencies there, applies the exact patch after git apply --check, stages only the two candidate files for tree identity, and runs available B03–B06 suites plus the existing browser acceptance harness on a fresh loopback origin and the separately installed canonical browser suite. It creates no commit, pushes nothing, and never uses production saves or another running service. Dependency and Chromium downloads require network availability. It does not reuse or terminate any existing dev server. It stops only its own newly launched preview. Each test's exit code/log hash is recorded in handoff.json; missing tests appear as blockers. No status is retail-ready. The candidate tree SHA denotes staged content, not a committed release.

Before execution, confirm the exact base is still intended; reconcile with latest main in a separate review rather than applying the patch blindly. Review prior world-test-raw.log to identify the two not yet named failures, then handle any additional failing tests in the isolated tree. Compare all actual evidence and update existing ten collaboration files without replacing their schema; owner must approve any integration. A failed scenario is not a reason to disable guards or inject movement/progress.

Next: B07 owner-approved outcome branches and career gates; B08 real UE project and map fingerprint/packaging; B09 device lab physical tests, accessibility, license and clean install. No release until all applicable gates pass. No fabricated completion percent or claims of Gemini execution from ChatGPT.
