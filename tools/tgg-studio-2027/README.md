# TGG Engine Studio 2027

On Windows, double-click `Launch-Studio-2027.cmd` or run `powershell -NoProfile -File tools/tgg-studio-2027/launch_studio_2027.ps1` from this checkout. The shortcut respects your Windows PowerShell execution policy. No global installs, services, credentials, or policy changes are made by the launcher.

Use the existing Node/npm and Git installs. If World dependencies or Playwright Chromium are missing, run `npm ci` then `npx playwright install chromium` from `world`. Start your existing local Ollama server and ensure it already has `qwen3.5:4b`, `tgg:latest`, and `tgg-agent-work:latest` installed. The tools never download a model or use cloud inference. Set `TGG_VISION_MODEL`, `TGG_CRITIC_MODEL`, and `TGG_WORK_MODEL` to override the corresponding names.

- Open the regular live game, the existing 8088 preview, or serve this checkout on loopback port 4173. The 4173 server runs in a separate terminal, so you can playtest it from the same menu. Close that terminal to stop the preview.
- Vision QA uses Playwright mouse/keyboard (or emulated phone taps) against the game only. The browser is headed by default and has a disposable profile, so existing careers and browser sessions are not used. Set `TGG_HEADLESS=1` for headless runs. One command issues at most 30 game inputs; it cannot type text, execute model-provided code, follow external sites, or write to live services.
- The critic reads the latest local playthrough and writes advisory findings only. Screenshots, logs, and model output stay in the ignored `world/.tgg-studio-qa/` directory; nothing is submitted or uploaded.
- Main sync fetches from the official origin. It only fast-forwards when you are already on a clean local `main`. It does not switch branches, stash, discard edits, or push.

## Game Studio workstation

Choose **S. Open existing TGG Game Studio workstation** to open the same checkout's Game Production Supervisor at the local 4173 preview. If 4173 is already running, it is reused only if it serves the existing Game Studio page; no process is stopped or replaced. The page identifies its Git checkout at Vite startup/build (not a runtime certification), shows the last verified parent draft and links to the existing exact-draft Build Desk. Worker/Auto Next heartbeat is unavailable unless an independently verified controller is integrated. The **Live Chester sprint checklist** accepts a same-origin read-only status path on localhost only, after explicit Start. To opt in to a running loopback TGG progress server on port 18771, set `TGG_STUDIO_STATUS_PORT=18771` in the environment before starting this checkout's Vite server; it exposes only `/__tgg_chester_progress` via GET to `/status`, denies non-loopback requests, and never writes status or starts a worker. No server is restarted by this tool. The report displays actual source timestamps, task evidence and human estimates, not a simulated countdown.

The workstation opens the original Family House Build/Buy editor in a disposable in-memory review with the authored 3D scene, its colliders and real catalog visuals. Closing discards the review; no career or production project save changes. Playable television and Studio 808 remain in TGG World and are reached through their actual career interactions. Native asset binding and private co-build UI remain on hold; the existing read-only GLB workshop is linked separately.

## Unreal Engine bridge

- **7. Launch Unreal Engine (TGGWorldReboot)** opens `%USERPROFILE%\Documents\Unreal Projects\TGGWorldReboot\TGGWorldReboot.uproject` using Windows' existing Unreal project association. If it isn't present, it opens the checkout's `game/unreal/TGGWorldReboot/TGGWorldReboot.uproject`. Unreal and the appropriate engine version must already be installed.
- **8. Sync Unreal .glb Models** copies Binary glTF exports (with embedded textures) from `Exports/TGG` next to that project into `world/public/models/unreal/`. Export the models you want to share from Unreal first; the bridge does not export or copy `.uasset` files. Set `TGG_UNREAL_GLB_EXPORT_DIR` to an absolute directory path if your exports are elsewhere.
- Sync keeps subdirectories and updates matching models in place. It never deletes files, uploads models, or publishes a build. Use an export folder that contains only assets you intend to share with the browser game. Once synced, models can be referenced relative to the game base URL, for example `models/unreal/chester/porch.glb`.

## Export a game scene or car to Unreal

1. Open **TGG Engine Studio 2027** with `Launch-Studio-2027.cmd` and choose **E. Export Scene / Car to Unreal (.glb)**. It uses the existing 8088 preview if running, so your local career and placed furniture are available. That preview must be built from a revision that includes Unreal export; the launcher won't rebuild or restart it. If 8088 isn't running, the launcher starts a loopback-only preview of the current checkout at `http://127.0.0.1:4174/world.html?unrealExport=1`. Browser saves are scoped to their origin, so the 4174 preview does not share the 8088 career or affect the live game.
2. The export panel reads that preview's saved career without starting gameplay. Or use the **Build / Buy** export control in Chester to include the current furnishing draft, even before applying it. Select **Export Chester Family House** or **Export Meridian Horizon**.
3. In desktop Chrome or Edge, grant the browser write access to the exact checkout folder shown by the launcher: `world/public/models/unreal/`. The launcher creates that folder if needed. If folder access is unavailable, use the downloaded `.glb` and move it there manually. No web server writes to the checkout, and export doesn't upload or commit assets.
4. In Unreal, use **File → Import Into Level** for the furnished house so its parts keep their placements, or use **Import** in the Content Browser for the car. See [Epic's Interchange import guide](https://dev.epicgames.com/documentation/en-us/unreal-engine/importing-assets-using-interchange-in-unreal-engine). The export transfers model geometry and supported materials, not game state, custom shader behavior, or scripts.

If your 8088 preview is older and you don't want to rebuild it, run `node scripts/launch-studio-unreal-export.mjs` from `world` for the separate 4174 preview.

For scripted use from `world`:

```powershell
node scripts/tgg_vision_brain_player.mjs http://127.0.0.1:8088/world.html portrait 12
node scripts/run_custom_tgg_brain.mjs .tgg-studio-qa/playthrough-EXAMPLE/playthrough.json
```
