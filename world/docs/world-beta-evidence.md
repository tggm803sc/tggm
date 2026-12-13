# Summarize TGG World beta evidence

Use the existing gameplay gates to produce evidence. This command **reads** their
already-downloaded, extracted artifacts; it does not run a browser, fetch
credentials, edit files, change a gate, or make a release decision.

```bash
node world/scripts/summarize-beta-evidence.mjs \
  --build CHECKED_OUT_40_CHAR_SHA --pr PR_NUMBER --pr-head PR_HEAD_40_CHAR_SHA \
  ./opening-artifact ./comparison-artifact ./optional-walkability-artifact
```

For a live or direct checkout, omit both PR fields. For GitHub's PR builds,
use the actual merge-checkout SHA recorded by Playwright in `buildRef` or by the
visual harness in `revision.txt`; the PR head is separate and merely
caller-supplied. A matching artifact does not prove that checkout is deployed.

## Existing inputs

- `batch17-acceptance.json`: produced by `scripts/acceptance-continuous.mjs`.
  Use the original extracted report and screenshot files together. The
  summary retains only reviewed checkpoint labels or generic checkpoint
  categories, reported results, and classified errors. Debug starts and
  unsupported/ambiguous device provenance cannot satisfy a route pass.
- Existing PNGs: only allowlisted relative basenames and genuine PNG headers
  satisfy a reference; embedded runner paths are never used as filesystem
  paths. Reported screenshot data is presence only, never a visual sign-off.
- Optional visual archive: `revision.txt` with `base=`, `head=`,
  `merge=` and matching `before-*.png` / `after-*.png`. It reports presence,
  not equal camera settings, visual quality or rendering acceptance.
- Optional collision/clearance companion: capture stdout of
  `node scripts/gate-walkability.mjs` as `walkability.log` alongside a trusted
  `revision.txt` with the same `build=` or `merge=` checkout. Scope is that
  gate's five tested environments, not all collisions or vehicle paths.
  Without the log or exact checkout binding, collision coverage is unknown
  or blocked rather than inferred from completed navigation.

## Monitor consumer

JSON schema version 1 includes the exact requested checkout, separately
labeled PR metadata, aggregate `status`, and one row per artifact directory.
Each route records control mode, viewport, checkpoint count, last completed
and failed checkpoint, observed furnishing/receipt/Continue milestones, and
presence of capture files. A studio self-test is not a paid career receipt.
Move/steering, screenshots, and software-rendered touch do not certify
physical Android, final art quality, or an entire campaign. The current
Playwright contract only verifies emulated-touch or browser-keyboard input;
a payload claiming a physical phone is blocked until a distinct device
evidence contract exists.

Statuses: `pass` (exit 0), `fail` (1), `blocked` (2), `unknown` (3).
Optional missing checks remain unknown independently of a scoped route pass.
Explicit missing referenced screenshots, unsupported mode, invalid revision,
and explicit skipped checks cannot produce an aggregate pass. Standalone
visual/collision archives are valid supplemental inputs, but are not
standalone route passes. No log, save state, URL, device ID, absolute path,
or raw error text is forwarded to the monitor. Do not use this result in
place of protected CI or the release audit.
