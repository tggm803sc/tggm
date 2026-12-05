# Android Acceptance — Run 1

| Field | Value |
| --- | --- |
| Device model | |
| Android version | |
| Chrome version | |
| GPU / DPR | |
| Artifact SHA-256 | `b8caca81ba5258aa369a24cd3c5973ea8d8b9f536ea4ea8270bb85ab4b903054` |
| Tester | |
| Date | |
| Start / end | |

> Use the pass criteria in `criteria.md` (offline appendix). Results: `P` pass, `F` fail, `B` blocked, `GAP` known gap, `N/A` not applicable. The eight gap rows must not be marked `P` on this build.

| # | Check | Basis | Priority | Result | Evidence ID / defect | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| A1 | Mid-range phone in matrix | Device-only | P0 | | | |
| A2 | Second vendor / flagship | Device-only | P0 | | | |
| A3 | Older + current Android | Device-only | P1 | | | |
| A4 | Baseline recorded (GPU/DPR) | Device-only | P0 | | | |
| A5 | Transfer + hash verified | Device-only | P0 | | | |
| A6 | Opens from Files/Downloads | Device-only | P0 | | | |
| A7 | Airplane-mode launch | Device-only | P0 | | | |
| A8 | Ready time ≤ 8 s | Device-only | P0 | | | |
| A9 | WebGL capability | Code-verified — gap | P1 | | | |
| A10 | First frame + 0/1 HUD | Device-only | P0 | | | |
| A11 | Re-launch clean run | Device-only | P1 | | | |
| A12 | README install/shortcut | Client-only | P1 | | | |
| A13 | Coarse-pointer UI | Code-verified | P0 | | | |
| A14 | Joystick movement | Device-only | P0 | | | |
| A15 | Run threshold | Code-verified | P1 | | | |
| A16 | Multi-touch move + jump | Device-only | P0 | | | |
| A17 | Jump feel / no stuck jump | Device-only | P0 | | | |
| A18 | Drag-look vs page gesture | Code-verified — gap | P1 | | | |
| A19 | Page gestures suppressed | Code-verified — gap | P1 | | | |
| A20 | Pause / resume | Code-verified | P0 | | | |
| A21 | Win buttons ≥ 44 px | Code-verified — gap | P1 | | | |
| A22 | Android Back | Code-verified — gap | P2 | | | |
| A23 | Keyboard / gamepad | Code-verified | P2 | | | |
| A24 | Idle FPS | Device-only | P0 | | | |
| A25 | Movement FPS | Device-only | P0 | | | |
| A26 | 10-minute thermal | Device-only | P1 | | | |
| A27 | Memory growth | Device-only | P1 | | | |
| A28 | Background / foreground | Device-only | P0 | | | |
| A29 | Context-loss recovery | Code-verified — gap | P1 | | | |
| A30 | Battery / data saver | Device-only | P2 | | | |
| A31 | Console cleanliness | Device-only | P0 | | | |
| A32 | Autosave across kill | Device-only | P0 | | | |
| A33 | File open on device | Device-only | P0 | | | |
| A34 | Project identity counts | Device-only | P0 | | | |
| A35 | Corrupt file handling | Code-verified | P1 | | | |
| A36 | Storage pressure | Device-only | P1 | | | |
| A37 | Backup restore drill | Device-only | P1 | | | |
| A38 | Library persistence | Device-only | P1 | | | |
| A39 | Clear-site-data warning | Client-only | P1 | | | |
| A40 | Portrait / landscape | Device-only | P0 | | | |
| A41 | Rotation mid-run | Code-verified | P1 | | | |
| A42 | Notch / gesture bar | Code-verified — gap | P1 | | | |
| A43 | Text legibility | Device-only | P1 | | | |
| A44 | Audio after gesture | Device-only | P1 | | | |
| A45 | Reduced motion | Code-verified — gap | P2 | | | |

## Run summary

| Field | Value |
| --- | --- |
| Date | |
| Tester | |
| Device / Android / Chrome | |
| GPU / DPR | |
| Artifact SHA-256 | `b8caca81…` |
| P0 pass / fail | |
| P1 pass / accepted / open | |
| Known gaps observed (A9, A18, A19, A21, A22, A29, A42, A45) | |
| Open defects | |
| Verdict | pass / blocked |
| Signature | |

**Evidence naming:** `A12-run1-pinch` style. Attach the original recording or screenshot plus the console log; put the evidence name in the last column. Client-only rows use `H-A12` and are checked at handoff.
