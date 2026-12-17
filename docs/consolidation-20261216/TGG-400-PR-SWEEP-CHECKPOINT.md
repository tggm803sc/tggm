# TGG World open-PR consolidation: first checkpoint

- Pinned main: `9b5b1d8cb2e9c6bb69ea9c09c4bbe13edbdf6bc9` (#720 is already merged there).
- Snapshot: 400 open PRs, 390 drafts and 10 non-drafts. Oldest open is #281, newest #866. 168 have an exact open-PR base-branch relationship.
- Compared all 400 immutable heads to the pinned snapshot. This is an inventory and Git history/tree preflight, **not** proof of inclusion, runtime tests, or release approval.

| Disposition | Count |
| --- | ---: |
| Already in main | 4 |
| Superseded (#846 by #865, #855 by #866) | 2 |
| Disposable QA-only | 1 |
| Needs integration review | 393 |
| Included in consolidated game | 0 |

Of the 393 still open for review, 183 have changed-path preimages compatible with pinned main in isolation. The other 210 have divergent main paths. These are overlap warnings, not a claim that all 210 have textual conflicts. There are 359 tracked paths shared by more than one candidate; for example, 79 touch the game session file. The 222 file-type/path flags require a workflow, infrastructure, media, or credential/publication audit; they are not findings of leaked secrets.

## Requested priority lanes

- #865: exact-main Chapter 2 draft has both focused Continue receipts; no combined-build proof yet.
- #866: standing view passed with all four pads, readable notebook, 184 meshes and doorway passage. Bring the cumulative bedroom paths only; do not reapply #720.
- #763: existing 2B proof is on an older base; reconcile conflicts against current main. #807 depends on the #566 → #805 furniture stack.
- #856: use the underlying #834 change once. The northbound run still recorded a traffic fine; distinguish it from the deliberate wall collision test.
- #858/#860: shared gameplay source must not be imported twice. #860 exposes a timing stall and does not fix arrival.
- #861: the existing hosted evidence run does not execute the Bridge-specific tests; pin and run them before accepting any hosted claim. Keep its review output advisory.

## Build and hosting hold

No consolidated game build, CI, merge, PR closure, or deployment was performed at this checkpoint. The prior owner instruction requires fake-save verification on a distinct origin before a public preview. Separate project paths on the same hostname share storage, cache and service-worker surfaces; a localStorage prefix alone is not a security boundary. Deterministic Ubuntu CI uses no AI endpoints and is not a substitute for independent human approval.

Detailed files: `disposition-manifest.csv` (one row per open PR) and `preflight-conflicts.json` (changed-path analysis). A successor listed in the manifest is not assumed integrated.
