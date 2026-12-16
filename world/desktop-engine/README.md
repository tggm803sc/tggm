# TGG Engine Studio 2027 · Windows desktop alpha

This is the first native Windows editor for the existing TGG World runtime. It packages the real Game Studio viewport and tools, not a second world or a dependency on Unreal/Unity. Three.js remains the shared renderer so the same project can target desktop and browser.

Use the portable **TGG Engine Studio Windows x64** ZIP from a verified build. Extract the entire ZIP and open `TGG-Engine-Studio.exe`; keep the `web` folder beside the program. Requires the Microsoft Edge WebView2 Runtime. This alpha is unsigned and is not a system-wide installer.

- **Playtest / Live Editor** opens the disposable game and live scene panel.
- **Production Tools** opens the existing production suite.
- The bundle runs from a local virtual origin, without a local network listener or external sites. Its build-specific profile does not share the Chrome or Edge browser's career data.
- The desktop shell intentionally does not activate TGG Remote, provide arbitrary Windows control, publish the game, or access a normal career.

The initial Windows check is **packaging and entrypoint validation**, not physical Windows UI or performance proof. Next: edit one scene prop, export a revision, play the same scene, and verify persistence on The Studio. Focus the next shared-life slice on the existing apartment grid, smart refrigerator action, needs update, and save/resume. The desktop and browser use the same engine code; fixes should not fork.

### Run Next Test (isolated QA draft)

**Run Next Test** runs the three supported checks in sequence once for the loaded build: Richburg north, Richburg south, and Chester Market. It is not the full 100-task backlog. **Watch QA** opens a separately launched Chromium window for each check; it is off by default. **Stop Test** stops the queue and closes its browser. **QA Receipt** displays the build ID and results from local temporary storage. A second run of the same build in the same Studio session asks before replaying checks.

The button requires a trusted, version-matched QA sidecar in a disposable development copy of Studio. Its fixed paths are `qa/node.exe`, `qa/local-qa-engine-studio.mjs`, `qa/local-qa-auto-next.mjs`, `qa/local-qa-browser-guard.mjs`, the two existing QA scripts, and the known Playwright dependency and browser under `qa/node_modules` and `qa/browsers`. No arbitrary executable, URL, or filesystem path is selectable. If the QA sidecar is missing, Studio explains that nothing started. This draft's normal portable ZIP does not include it. The Windows packaging check provisions a temporary copy of the helper for native dry-run verification and removes it before artifact creation; it does not install or launch a browser.

The test serves only game assets from the pinned local package on a random loopback port, uses new browser profiles, and stores no evidence on a network service. Leave your installed Studio, existing browser windows and normal game saves alone while validating this feature in a separate copy.

### Assemble an opt-in private QA candidate

The source-only staging helper makes a **new** unpacked folder without running the Windows executable, installing a tool, or pushing an archive. Only use outputs from the trusted Windows portable build and a prepared **Windows x64** QA toolchain, not paths inside the active app, normal browser profile, or a general Downloads folder. Keep the current installed Studio closed to this workflow.

1. Use the existing Windows portable-build job in a private workspace. For the QA toolchain, prepare only `node.exe`, the checked-in-lock versions of `node_modules/playwright` and `node_modules/playwright-core`, and the already approved Playwright Chromium, headless-shell, FFmpeg and WinLdd revision folders under `browsers/`. Use the package-provided browser installers only on the approved build worker, never as a side effect of the Studio button. Do not copy the whole browser cache or any personal Chrome profile.
2. The trusted build producer can compute each pristine directory's identity using `node world/scripts/package-local-qa-candidate.mjs --fingerprint-directory <path>`. Independently verify those inputs and give the consumer this JSON plus its own SHA-256 through the existing trusted build receipt. A digest printed from an unreviewed folder is not approval.

```json
{
  "schema": "tgg-engine-studio-qa-inputs/v1",
  "buildId": "<full packaged commit>",
  "studioTreeSha256": "<trusted portable folder fingerprint>",
  "runtimeTreeSha256": "<trusted QA runtime folder fingerprint>"
}
```

3. Stage into an empty, private workspace location separate from both inputs:

```text
node world/scripts/package-local-qa-candidate.mjs --stage-private-candidate PORTABLE RUNTIME PRIVATE_OUTPUT TRUSTED_RECEIPT_JSON TRUSTED_RECEIPT_SHA256
```

The candidate includes a local receipt with all input and helper digests. It is not signed, published, or installed by this operation. In a separate approved Windows session, its existing `--verify-local-qa` executable check confirms setup without opening a browser. The toolbar click and a genuine playable pass remain separate acceptance checks. The ordinary portable artifact is unchanged.
