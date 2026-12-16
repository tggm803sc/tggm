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

The button requires a trusted, version-matched QA sidecar in a disposable development copy of Studio. Its fixed paths are `qa/node.exe`, `qa/local-qa-engine-studio.mjs`, `qa/local-qa-auto-next.mjs`, `qa/local-qa-browser-guard.mjs`, the two existing QA scripts, and the known Playwright dependency and browser under `qa/node_modules` and `qa/browsers`. No arbitrary executable, URL, or filesystem path is selectable. If the QA sidecar is missing, Studio explains that nothing started. The normal portable ZIP does not include it. The separate **TGG-Engine-Studio-Local-QA-Windows-x64** test archive includes the matching sidecar and Chromium. Extract it into its own folder and open the same Studio EXE there; do not copy it over the installed Studio. The Windows build checks the native dry run and that packaged Chromium can open a fresh page. That is not a pass for the actual road or market checks.

The test serves only game assets from the pinned local package on a random loopback port, uses new browser profiles, and stores no evidence on a network service. Leave your installed Studio, existing browser windows and normal game saves alone while validating this feature in a separate copy.
