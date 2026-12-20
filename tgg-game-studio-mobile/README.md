# TGG Game Studio 2027 Mobile
Native Android Java activity, API 23+, no external runtime libraries. Isolated ID com.tgg.gamestudio. Draft layouts, character/vehicle specs and queued tasks persist in private app preferences, not in World save files. Export uses Android share. GitHub browser issue drafts require explicit user submission. The editor is a 2D planning grid, not an integrated 3D renderer or game save importer.

## Existing TGG integrations
- World: public game preview in a separate WebView; the viewer's local storage is independent from Chrome and existing Android apps. Use a disposable career.
- tools/tgg-studio-2027: existing desktop launcher/Unreal export and local Ollama QA remain unchanged; repository shortcut.
- tgg-connect: existing /health, /v1/tasks and tgg.connect.task.v1 API. Set up your private Tailscale HTTPS Serve endpoint to the loopback CONNECT service (10050), with restrictive tailnet ACLs. Do not use Funnel. Register an owner-controlled adapter with capability studio.draft.review and mint a project-scoped tasks:read/tasks:write token for that adapter. The Android token is session-only; never use a master token. The app submits tasks blocked for approval, never approves or runs them. A compatible actual worker is not supplied and must be set up separately. Auto Mode only prepares the next local task for review.
- tgg-ai-studio: browser repository shortcut; no remote execution claimed.
- No live changes, no paid APIs, no production merge.

## Build
Run bash build.sh with Android SDK platforms/android-35 and build-tools installed. Debug signed APK. GitHub public hosted workflow builds and verifies signing and manifest. Device smoke: install, create/edit/undo grid objects, restart and confirm persistence, save Character and Vehicle drafts, queue and export task, verify GitHub issue opens but not submitted, reject invalid CONNECT URL, test actual private health only after owner setup, launch disposable beta career.
