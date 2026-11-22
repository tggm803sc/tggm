# A1–A45 Offline Acceptance Criteria

This appendix is self-contained: testers do not need the external validation Doc. It mirrors the validation plan at revision 7 (2026-11-21) for the frozen RC `b8caca81…` (1,305,718 bytes).

**Results:** `P` pass, `F` fail, `B` blocked, `GAP` known implementation gap, `N/A` not applicable.

**Known gaps in this build:** A9, A18, A19, A21, A22, A29, A42, A45. Record their real impact; never mark them `P`. A42 is a P1 gap with disclosure. **Client-only:** A12 and A39 are checked at handoff.

## 3.1 Device matrix

| # | Item | Expected | Priority |
| --- | --- | --- | --- |
| A1 | Mid-range Android phone (4–6 GB RAM, 1080p, Chrome stable) | Included in the run | P0 |
| A2 | Flagship or second vendor device | Included in the run | P0 |
| A3 | Android versions | At least one older (10/11) and one current (14/15) if available | P1 |
| A4 | Record baseline | Model, Android version, Chrome version, RAM, DPR, GPU renderer from `chrome://gpu` | P0 |

## 3.2 Install and launch

| # | Check | Pass criterion | Priority |
| --- | --- | --- | --- |
| A5 | Transfer artifact | File copied to device with hash verified on desktop and after transfer | P0 |
| A6 | Open from local storage | Opens from Files/Downloads in Chrome without a web server | P0 |
| A7 | Airplane mode launch | Loads fully with networking disabled (offline export embeds the runtime) | P0 |
| A8 | Ready time | Loading overlay clears; target ≤ 8 s on mid-range, no error overlay | P0 |
| A9 | WebGL capability | WebGL 2 canvas renders. The runtime builds `WebGLRenderer` without a capability check, so a device without a usable context fails at renderer construction with an uncaught error, not the scene error card; record the failure mode and treat a blank screen as a P1 gap | P1 |
| A10 | First frame | Scene, Aria, Embers and core visible; HUD score `0`, `0 / 1 found` | P0 |
| A11 | Re-launch | Closing and reopening the file starts a clean run | P1 |
| A12 | Install/shortcut instructions | README explains opening the file from Files/Downloads. The build has no web manifest or service worker, and a local `file://` page cannot rely on Add to Home screen; do not promise a shortcut | P1 |

## 3.3 Touch controls and input

| # | Check | Pass criterion | Priority |
| --- | --- | --- | --- |
| A13 | Coarse-pointer UI | Joystick and JUMP appear; keyboard-only hint is not the primary guidance | P0 |
| A14 | Movement | Joystick drag moves Aria in the expected direction; knob recentres on release | P0 |
| A15 | Run threshold | Full deflection runs; partial deflection walks | P1 |
| A16 | Multi-touch | Move + jump simultaneously without losing either input | P0 |
| A17 | Jump feel | Jump responds within one frame; no stuck jump after release | P0 |
| A18 | Look/drag | Dragging the scene orbits without a page scroll or text selection. Only the joystick sets `touch-action:none`; the canvas does not, so Android may cancel the drag with `pointercancel` — record the behaviour and treat a lost drag as a P1 input gap | P1 |
| A19 | Page gestures | Pinch zoom is not reliably suppressed (`maximum-scale=1` is ignored by Chrome Android for accessibility) and the canvas sets no `overscroll-behavior` or `touch-action:none`; verify no pull-to-refresh or zoom during play and treat any occurrence as a known platform gap | P1 |
| A20 | Pause/resume | Pause and Resume buttons respond; state is retained | P0 |
| A21 | Win-card buttons | PLAY AGAIN and KEEP EXPLORING are comfortably tappable; measure them. Current CSS (`padding:11px 20px`, inherited 16px font) yields roughly 37–41 px, below the 44 px guideline — record the size and treat <44 px as a P1 accessibility note | P1 |
| A22 | Android back | No history or back handler: Android back leaves the page and ends the run. Best score is written on `beforeunload`/`visibilitychange`; confirm that and document that back abandons the run | P2 |
| A23 | Hardware keyboard/gamepad | Connected keyboard and a standard gamepad control the game; the exported runtime reads `navigator.getGamepads()` | P2 |

## 3.4 Performance and stability

| # | Check | Pass criterion | Priority |
| --- | --- | --- | --- |
| A24 | Idle FPS | 60 s idle, report average/min; target ≥ 30 fps on mid-range | P0 |
| A25 | Movement FPS | 60 s movement with Embers visible; report average/min and jank | P0 |
| A26 | Thermal | 10-minute run; no forced quality collapse, no crash, FPS reported | P1 |
| A27 | Memory | No unbounded growth over 10 minutes; no tab reload | P1 |
| A28 | Background/foreground | Switch apps, lock/unlock; game resumes or fails visibly, never silently | P0 |
| A29 | WebGL context loss | No app-level context-loss handler or message; three.js installs its own lost/restored listeners inside the renderer, but visible recovery is unverified. Record whether the scene returns; loss without recovery is a known P1 gap, not a pass | P1 |
| A30 | Battery saver / data saver | Behaviour documented; no broken input or black canvas | P2 |
| A31 | Console | No uncaught errors. Known benign output: a `/favicon.ico` 404 and GPU/perf warnings; anything else fails | P0 |

## 3.5 Persistence, storage and recovery on device

| # | Check | Pass criterion | Priority |
| --- | --- | --- | --- |
| A32 | Autosave across app switch | With the save hint showing saved (default autosave interval 1 s), kill Chrome or switch apps, reopen studio → `Creator 1.0 QA` intact. A kill inside the debounce window can lose the last edit; record the timing | P0 |
| A33 | File → Open on device | Project JSON opens from Android Files; autosave then survives refresh | P0 |
| A34 | Project identity | 1 character, 1 Wave clip, 4 shots, 1 core pickup, 1 Embers system, 6 root objects | P0 |
| A35 | Corrupt file handling | Truncated/invalid JSON shows a clear error; no partial world replaces the project | P1 |
| A36 | Storage pressure | Near-quota save shows an error and does not lose the previous autosave | P1 |
| A37 | Backup restore drill | Restore from autosave backup / exported project file succeeds on device | P1 |
| A38 | Library assets | Saved assets persist across browser restart (IndexedDB) | P1 |
| A39 | Clear-site-data warning | README warns that clearing site data removes the autosave (localStorage) and the library (IndexedDB); the studio itself shows no such warning | P1 |

## 3.6 Display, accessibility and platform behaviour

| # | Check | Pass criterion | Priority |
| --- | --- | --- | --- |
| A40 | Portrait and landscape | HUD, Pause, score and win card remain fully visible; no clipped controls | P0 |
| A41 | Rotation mid-run | Run survives or resets predictably; no frozen canvas | P1 |
| A42 | Notch / gesture bar | No `viewport-fit=cover` or `env(safe-area-inset-*)` in the exported page, so browser default insets apply; verify no control sits under the cutout or home bar. A clipped control is a P1 gap with disclosure; escalate to P0 only if it makes the game unplayable | P1 |
| A43 | Text legibility | HUD and win card readable at default system font scale | P1 |
| A44 | Audio | No unexpected audio before a gesture; cues are audible after a tap | P1 |
| A45 | Reduced motion | Current state documented (no in-game toggle) and disclosed as a follow-up | P2 |

## Exit rules

- All **P0** checks pass on both devices.
- No P0 row may be recorded as `GAP`; a P0 implementation gap blocks acceptance and requires a new build.
- P1 checks pass, or each miss is documented and accepted in writing.
- No open P0 defect; no crash, no silent data loss, no external network dependency for the offline artifact.
- Every row has a result and an evidence ID for both runs.
