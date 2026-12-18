# Android Physical-Device Checklist — Auto Builder Phase 3

Use this on the phone itself. **No result in this checklist has been claimed from the cloud browser.** Browser-emulation checks are recorded separately in the Phase 3 evidence file.

## Before starting

- Use the FreeBuff app/browser session that has the builder open.
- Confirm the execution server is online in the cockpit.
- Record: phone model, Android version, browser version, display size, WebGL renderer, and whether hardware acceleration is enabled.

## Steps

1. Open the builder. Reload once. Confirm the header, device line and server status are visible.
2. Rotate portrait → landscape → portrait. Confirm there is no sideways scrolling and the primary action remains reachable.
3. Tap every build-mode, dimension and device selector. Confirm each target is finger-sized and the selected state changes.
4. Create a new project from a short brief. Watch the queue move through real stages; do not judge it only by the final scaffold.
5. Stop/close while a stage is incomplete, reopen the same project, and confirm the stage, task statuses and history are restored.
6. Run AUTO NEXT. Confirm it starts at the next unfinished stage and does not repeat completed stages.
7. Open the live preview. Use touch movement/action controls where the generated project has them.
8. Focus a text field. Let the Android keyboard open, type, scroll, submit, and confirm the keyboard does not cover the submit control.
9. Open the 3D/4D preview and confirm WebGL starts. If it does not, confirm the “WebGL unavailable” fallback appears and that no fake scene is shown.
10. Switch quality/device profiles. Record observed FPS and any visible memory pressure or stutter; this is hardware evidence, not a cloud estimate.
11. Export the package from the cockpit. Download and reopen the archive; verify `preview.html`, `dist/`, tests, README and the generated build.
12. For the PWA acceptance project, use the browser install flow if offered. Confirm the icon/name/start URL, then launch it once with the network disabled.
13. Capture screenshots and the failure text for any blocked step.

## Results to send back

- Physical device result: PASS / FAIL / BLOCKED
- WebGL renderer and FPS
- Portrait and landscape result
- Keyboard-open result
- Queue resume result
- Export/reopen result
- Any console/network failure
- Install flow result, if available

Cloud browser emulation is **not** a substitute for this checklist. VR/AR remains **BLOCKED** unless an actual compatible headset and controller are used.
