# TGG Studio / Testing Console 2027 — unified draft candidate

One local app with Game-First, QA Command Center, and Autonomous Testing workspaces. TGG-owned, no paid API. This is a clean companion candidate, **not** a replacement of the locally installed TGG-Desktop-Codex.exe. The exact local wrapper/source on The-Studio must be inspected before integrating.

## Studio release order and launch

1. Finish the release-priority PRs #1133, #1150, #1153 and #1154 through their existing gates before promoting this draft. Do not use this console during another Studio GPU job. Preserve Jordan / Local, live 4173 and real saves, and keep Unreal off inside VirtualBox. Never copy, expose or modify `world/public/music/`.
2. Use an explicitly dedicated, trusted **isolated worktree** of tggm with World dependencies installed and a running disposable World preview, e.g. port 41880. Do not use 3000/4173/4174/8088 or a regular career. The console does not start/restart, build, publish, or update the preview. The checkout SHA is metadata and does not independently attest which build the preview is serving.
3. Run from that worktree root:
   ```powershell
   node tools/tgg-desktop-test-console/server.mjs --preview http://127.0.0.1:41880/world.html --state-dir "<verified private shared QA receipt directory>"
   ```
   Open the printed console URL (default http://127.0.0.1:41990). To stop it, Ctrl+C.

## Three workspaces

**Game-First:** Run Test opens one headed Chromium window of its own, in a fresh nonpersistent context. It never attaches to the owner's normal browser, and never sends input. A real screenshot from that window is delivered periodically with a timestamp, not a mockup or a screen share of the desktop. Manually play in the disposable window. The viewer restricts navigation, blocks external requests, WebSockets and music/audio requests. Pause/Resume pauses viewer sampling, **not game time**. Capture copies the actual latest frame into a uniquely named local evidence file. CPU/RAM are measured host usage; GPU uses a fixed local, read-only nvidia-smi query when available. FPS is observed page animation-frame cadence, not in-game native rendered FPS or physical certification. Missing/stale samples remain blank. No telemetry is invented.

**QA Command Center:**
- Chester landmarks: five serial groups of existing *source* regression tests, not proof of visual realism or uninterrupted movement.
- Device playtest: existing `world/scripts/tgg-playtest-matrix.mjs` with fixed profile, plain loopback URL, isolated synthetic browser career, and new per-run evidence directory. Its matrix uses fresh contexts and blocks external requests. Three exact passed smoke rows and completed scorecard are required before a green result. PC/Android/TV/Xbox profiles are input/viewport emulation, not physical-device proof.
- Annex + Walnut browser acceptance: existing `accept-chester-annex.mjs` (staged synthetic career and staged positions, Xbox-style X entrance, console and synthetic mic; not continuous free-roam proof), then `walnut-browser.mjs` (initial disposable approach checkpoint, observes natural warning, closed gate, actual freight obstacle, reopening; no teleport or game-clock acceleration). Both require complete receipts. The new Walnut check is an unverified candidate until run on real Chromium. A phase screenshot that misses the intended phase fails. No claim of a continuous approach or crossing drive is made.

**Autonomous Testing:** QA queue runs the existing matrix and five landmark source check groups serially. Six-stage timeline derives from actual matrix rows, source-suite outcomes, and a written run report. Native TGG Superstar F8 game-only handoff is **unverified** in this checkout: the console does not synthesize F8, send movement input, run a six-hour native shift, or impersonate the local Superstar wrapper. Take Back/Stop revokes the console-owned automation, closes its child process tree (or closes the viewer), and prevents queued jobs from starting. It is not a claim of control of the owner's physical mouse/keyboard. TGG Codex's defect/evidence drawer records real failed subprocess checks and owner-provided reports; no model diagnosis, code edits, or GitHub issue posting is implied.

## Verified direct local coder (opt-in)

The standalone `local-coder/tgg-coder.mjs` is the same dependency-free runner used for the owner-provided RTX 4060 smoke test. It uses Ollama's native loopback API, a bounded 8K context, no tool schemas, and only installed local Qwen2.5 Coder 7B / Qwen3.5 4B models. No model alias is rewritten or downloaded. The original Codex CLI token-limit errors and provider metadata compatibility are separate; this does not turn a small local model into a full Codex agent. The installed Codex profile and existing QA launchers are not modified or redirected, and no unrestricted/no-approval profile is needed for this runner.

In the authorized isolated checkout, append `--enable-local-coder` to the console launch command. Open Autonomous Testing / Local Coder. **Check models** is read-only. **Verify local model** requires selecting an allowlisted model and explicitly confirming that native F8, Chromium gameplay, Unreal, and other GPU jobs are idle. It submits a fixed smoke request, not a user-controlled shell or prompt. Both the console and the standalone runner use the same existing private `gpu-lane.lock`; the separate legacy Connect lock is checked on Windows. The console recognizes the direct runner's lease without claiming a World SHA or authority to release it. No other console runs start until local inference completes and the model unloads. If inference times out or unload cannot be confirmed, the lock stays held for owner inspection. Game Take Back is not a cancellation mechanism for a model request; wait for the bounded inference and unload. A real returned token count, requested/observed context, model name, observed GPU allocation, and time are shown only after the session's actual smoke receipt is written in its private temporary evidence directory. A missing value stays unreported; no past hardware receipt is hardcoded as a new test pass. A local response is not necessarily GPU-offloaded. Standalone advisory mode remains available as a separate terminal action with the same idle confirmation and lane; model text is never executed or applied automatically:

```powershell
node "$env:USERPROFILE\.tgg\tgg-coder.mjs" --ask "Review this small nonprivate code snippet: ..." --state-dir "$env:USERPROFILE\.tgg\qa-state" --confirm-idle
```

Do not route the existing F8/game-control scripts or Codex QA loop to this text-only runner. Do not run the old unrestricted profile as a workaround. Review a known-good backup or create an independently verified, approved Codex profile before attempting full agent operation. No changes to existing Codex configurations, saves, EXE or local model aliases are required for this console integration.

## Safety / evidence

- Atomic generation-owned reservation `gpu-lane.lock` in the participating QA receipt directory, shared with the existing read-only board (`status.mjs`). Two console instances cannot start competing jobs. External Studio jobs must acquire the same lock in the exact same directory or be verified idle separately; this cannot detect unrelated existing GPU processes. No automatic stale lock removal. If a process crashes, verify the owner and browser tree have exited before manually recovering the lock.
- Same-origin authenticated local write requests, exact-run ID for stop/revocation, loopback-only listener; no shell-command textbox, arbitrary remote input, network relay, firewall changes, live-game save access, auto-push, publish or release action.
- Session history and live logs are in memory; run reports, owner bug JSON, captured frames, and browser scorecards/receipts are in the printed temporary evidence directory. These are local only. A report can indicate failed, incomplete, or cancelled; a run's successful report recording does not mean all checks passed.
- No private music upload or file modification. Disposable viewer and timed Walnut probe additionally block audio/music network requests. Existing Annex and matrix scripts use isolated synthetic contexts; never serve a worktree containing private music to an untrusted network.

## Verification

```powershell
node --test tools/tgg-desktop-test-console/console.test.mjs tools/tgg-desktop-test-console/interactive/console.test.mjs tools/tgg-desktop-test-console/local-coder/tgg-coder.test.mjs
node --test tools/tgg-desktop-test-console/interactive/browser.test.mjs
```
Optional `TGG_CHROME` selects an installed Chromium executable. UI acceptance uses a CPU-only browser and synthetic fixtures (including a deliberately simulated local-coder response), not a game GPU workload or RTX inference proof. The path-scoped GitHub hosted check covers this UI and backend; on The-Studio separately run the real opt-in Local Coder smoke, then the game viewer and landmarks only after the shared lane has released. Subprocess, IPC and lock fixture tests are not TGG World gameplay passes.

**Before ready for review / installer:** on The-Studio, after all other GPU work releases the lane, run the browser UI acceptance test, open the actual dedicated disposable viewer, confirm changing real pixels and owner pause/resume/capture, confirm Take Back/Stop closes the exact console-owned child and next job starts only after lock release. Run the actual Annex + Walnut browser checks and in-game approach verification separately. Verify the actual local TGG-Desktop-Codex.exe source path read-only; no overwrite. Verify native F8 game-only handshake before enabling any native autonomous control. Preserve physical Android, Samsung TV, Xbox, RTX 4060, code-signing/installer and live-release gates. Do not mark in-game or UI tests green without exact evidence.
