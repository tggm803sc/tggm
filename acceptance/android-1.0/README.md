# TGG 1.0 — Android Acceptance Evidence Kit

Prepared 2026-11-21. **Physical testing has not started.**

This kit records the two Android acceptance runs for the frozen release candidate. It is additive: it does not modify the game, the build, the checkpoint or the validation plan.

## Frozen identity

| Item | Value |
| --- | --- |
| Artifact | `checkpoints/tgg-1.0-rc-2026-11-21.html` |
| Size | 1,305,718 bytes |
| SHA-256 | `b8caca81ba5258aa369a24cd3c5973ea8d8b9f536ea4ea8270bb85ab4b903054` |
| Build | `dist/assets/index-DR9plKdp.js` |
| Build SHA-256 | `75c41298ecfb13ac5536fceaa4ca4d6a8fe1d0b50364f19549fa842b8919f853` |

Verify the artifact **before and after** every run:

```sh
./verify-artifact.sh /path/to/tgg-1.0-rc-2026-11-21.html
```

Run 1 should use the mid-range phone; Run 2 the second-vendor or flagship device. If the same device is used twice, record why in both sheets.

## Kit contents

| File | Use |
| --- | --- |
| `criteria.md` | Offline A1–A45 pass criteria — no external validation Doc needed |
| `run-sheet-run1.md` | Fillable sheet for device 1 |
| `run-sheet-run2.md` | Fillable sheet for device 2 |
| `evidence-index.csv` | Sortable copy of the same 45 checks |
| `defect-log.md` | One row per defect, linked by evidence ID |
| `verify-artifact.sh` | Hash and size check against the frozen RC |
| `run1/`, `run2/` | Original screenshots, recordings and console logs |

## Preflight

- [ ] Device charged; at least 2 GB free storage.
- [ ] Chrome stable updated; record the version.
- [ ] Artifact copied locally and hash verified on desktop **and** on the device.
- [ ] Airplane mode available for A7.
- [ ] A second device or browser profile available for the A32/A37 kill-and-reopen checks.
- [ ] Kit folder copied next to the evidence folder; originals stay untouched.
- [ ] `run-sheet-runN.md` copied to `runN/run-sheet.md` before filling.

## Run procedure

1. Create the evidence folder for the run: `run1/` or `run2/`.
2. Record the device header in the run sheet: model, Android, Chrome, GPU/DPR, tester, date.
3. Run `verify-artifact.sh` and save its output as `runN/hash-before.txt`.
4. Work through A1–A45 in order. Put `P`, `F`, `B`, `GAP` or `N/A` in **Result**.
5. Name every item's evidence `A<number>-run<1|2>-<short>` (for example `A19-run1-pinch`). Attach the recording or screenshot and the console log.
6. Log every failure in `defect-log.md` with a `D-###` ID and use that ID in the sheet.
7. Fill the run summary and sign it.
8. Re-run `verify-artifact.sh`; save it as `runN/hash-after.txt`.
9. Zip the run folder with the filled sheet and index; keep the originals.

## Result codes

| Code | Meaning |
| --- | --- |
| `P` | Pass, with evidence |
| `F` | Fail, with a defect ID |
| `B` | Blocked; record why |
| `GAP` | Known implementation gap; record the observed impact |
| `N/A` | Not applicable; record why |

## Gap rules

Eight rows are **code-verified — gap** and must never be marked `P` on this build:

**A9, A18, A19, A21, A22, A29, A42, A45**

- Record the actual impact as `GAP`, `F` or `N/A`; only a new build can close a gap.
- A42 is a P1 gap with disclosure. Escalate to P0 only if a clipped control makes the game unplayable.
- A9 and A29 are failure-mode gaps: if the device does not reproduce them, record that fact; the code gap remains open.

Two rows are **client-only** and are verified at handoff, not on the phone:

- **A12** — README explains opening the file; no PWA or home-screen promise.
- **A39** — README warns that clearing site data removes autosave and library.

## Evidence integrity

- Keep the original file; do not crop, re-encode, trim or annotate it.
- Record the full console for A31, not only errors.
- One folder per device and per run; never mix devices in one folder.
- If an item needs a second attempt, keep both and note which one is authoritative.

## Handoff

Deliver the two run folders, both filled run sheets, the filled `evidence-index.csv`, `defect-log.md` and both hash outputs. Do not deliver the kit as a substitute for the raw evidence.
