# TGG Studio Testing Console — isolated candidate

A TGG-owned testing workspace for the Windows desktop; no paid API or dependency beyond the existing World checkout and Node. This is a clean companion candidate, **not** a replacement of the locally installed TGG-Desktop-Codex.exe. Existing local source must be reviewed before integrating the panel into that EXE.

## Start on The-Studio

1. Finish the current PR #1133 / #1150 and five-landmark verification jobs before occupying the GPU lane. Use an isolated **trusted** worktree of tggm; keep Jordan / Local, the live 4173 preview, and real saves untouched. Do not copy or expose `world/public/music/`. Never start Unreal in VirtualBox.
2. Use an already running **disposable** World preview, e.g. port 41880 (not the live 4173, export 4174, 8088, or 3000 servers). The console neither builds nor starts/restarts a preview. Ensure its source is the same worktree; the checkout SHA shown is not independently attested as the preview's build SHA.
3. From that trusted checkout root, with existing World dependencies installed:
   ```powershell
   node tools/tgg-desktop-test-console/server.mjs --preview http://127.0.0.1:41880/world.html
   ```
   Open the printed local URL (default http://127.0.0.1:41990). No relay, firewall change, LAN binding, login, or desktop control. One test subprocess lane per console; coordinate other Studio jobs before starting GPU Chromium. Stop this console with Ctrl+C.

## What each control actually does

- Chester landmarks: five serial groups of existing **source** tests covering Second Spin, Annex, Motors Yard, the court and Walnut Crossing. These do not certify the appearance or walk/drive between landmarks. Full in-game approach shots and physical sign-off remain separate.
- Device playtest: invokes the existing `world/scripts/tgg-playtest-matrix.mjs` with a fixed profile, plain loopback URL and a new per-run temporary evidence directory. Its normal fixture runs in isolated Playwright contexts and disallows external requests. The matrix's setup errors, failed rows, missing or incomplete scorecard cannot be green. It is input/viewport emulation, not physical Android/TV/Xbox or RTX 4060 certification.
- Stop: cancels only the spawned process group/tree; queues no further tests. Every run gets an ID, checkout SHA and its own report/log. Reports and screenshots may be opened from the UI; session history and unit log are held in memory, matrix receipts are on disk under the printed temporary folder. They are never uploaded automatically.
- PR links open GitHub for current reviews and checks; nothing auto-merges, pushes or changes a release gate.
- No free-text command execution, git write, production publish, game save management or backend for AI control. The local server binds only to 127.0.0.1 and write requests require the same origin and per-session nonce.

## Console verification

From this folder:

```powershell
node --test console.test.mjs
# Playwright and its browser must already be installed for the actual UI acceptance test.
node --test browser.test.mjs
```

Optional `TGG_CHROME` points to an installed Chromium executable. The tests exercise the UI against a temporary fixture and actual subprocesses; fixture passes must not be represented as game passes.

**Acceptance before install:** run the UI test on The-Studio, confirm desktop and mobile layout, use the real isolated World checkout, verify all five landmark approach screenshots separately, validate the actual PR heads, and exercise Save/Continue on disposable careers. Physical GPU/device performance and packaging/installer remain owner approval gates.
