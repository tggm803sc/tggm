# TGG Engine Studio 2027

On Windows, double-click `Launch-Studio-2027.cmd` or run `powershell -NoProfile -File tools/tgg-studio-2027/launch_studio_2027.ps1` from this checkout. The shortcut respects your Windows PowerShell execution policy. No global installs, services, credentials, or policy changes are made by the launcher.

Use the existing Node/npm and Git installs. If World dependencies or Playwright Chromium are missing, run `npm ci` then `npx playwright install chromium` from `world`. Start your existing local Ollama server and ensure it already has `qwen3.5:4b`, `tgg:latest`, and `tgg-agent-work:latest` installed. The tools never download a model or use cloud inference. Set `TGG_VISION_MODEL`, `TGG_CRITIC_MODEL`, and `TGG_WORK_MODEL` to override the corresponding names.

- Open the regular live game, the existing 8088 preview, or serve this checkout on loopback port 4173. The 4173 server runs in a separate terminal, so you can playtest it from the same menu. Close that terminal to stop the preview.
- Vision QA uses Playwright mouse/keyboard (or emulated phone taps) against the game only. The browser is headed by default and has a disposable profile, so existing careers and browser sessions are not used. Set `TGG_HEADLESS=1` for headless runs. One command issues at most 30 game inputs; it cannot type text, execute model-provided code, follow external sites, or write to live services.
- The critic reads the latest local playthrough and writes advisory findings only. Screenshots, logs, and model output stay in the ignored `world/.tgg-studio-qa/` directory; nothing is submitted or uploaded.
- Main sync fetches from the official origin. It only fast-forwards when you are already on a clean local `main`. It does not switch branches, stash, discard edits, or push.

For scripted use from `world`:

```powershell
node scripts/tgg_vision_brain_player.mjs http://127.0.0.1:8088/world.html portrait 12
node scripts/run_custom_tgg_brain.mjs .tgg-studio-qa/playthrough-EXAMPLE/playthrough.json
```
