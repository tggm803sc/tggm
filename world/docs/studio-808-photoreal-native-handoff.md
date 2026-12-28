# Studio 808 — playable first slice and visual quality target

This is an isolated draft, not a release. TGG's own studio design is the target: walnut, graphite, glass, warm brass, live-room recording, and realistic 3D characters. The aspirational concept art is not a gameplay screenshot. The procedural browser set remains a step toward photorealism, not a finished photoreal game. No GTA assets, footage, music or proprietary creator UI are bundled.

## Browser player flow

1. Enter Studio 808 through the mission or the walk-in venue, using existing foot movement and activity prompts.
2. In the existing private Co-op panel choose **Studio 808 recording**, create a room, and invite up to three teammates. Local server opt-in `TGG_COOP=1` and its existing authorized boundary are required. This is not a public matchmaking service.
3. Enter the same studio. Select microphone arm individually. The host starts a shared countdown; each armed player records their own local take. Host stops or takes time out. Players can preview, download or share their own recording explicitly.
4. Shared audio is bounded (1 MiB per member), ephemeral and room-scoped. Host departure cancels. Leaving removes shared takes. Recording is not synchronized at the sample level, not live voice chat, and not a mixed master track.
5. Open TGG Video Creator from the co-op panel or Film Studio Production Supervisor. Choose two authorized video files, edit the caption, preview, and export a 9:16 silent clip. Text storyboard creates editable sentence-derived scene cards and a silent clip. Shorter uploaded video sources loop to match duration. No uploads, scraping, paid APIs, linked account publishing, AI-generated footage or article/PDF extraction. Future adapters should require explicit user authorization for any media.

## Unreal handoff (free, isolated)

The asset exporter `node scripts/export-studio-808-native.mjs <out-dir>` (from world) uses existing Three.js, Chromium and Playwright to export both static environment kits as GLB with a collision/spawn manifest, material maps and SHA-256. It does not generate an Unreal level, rig, Blueprint, or gameplay code. The static DAW pixels are placeholders for the eventual native render target; interaction remains in browser code. The mobile renderer uses lower-resolution maps, fewer instanced channels and fewer shadow features.

On The-Studio use a detached/isolated QA worktree of this exact branch; no changes to live game or career data. Export, then import both GLBs into a dedicated test Content directory through the installed Unreal Interchange workflow. Validate axes and cm scale against the meter manifest. Author/import separate collision from manifest; verify no blocked spawn, console, booth or exit. Recreate the runtime material/DAW/recording authority and the UI in native Unreal, with local mic consent and role-based access. Use separate native test map, Unreal cook/build and runtime test receipts for desktop RTX 4060. Phone APK requires separate native mobile materials/lighting, Android package smoke, real touch controls, permission prompts, mic capture, thermal/frame timing, and install/play evidence on user's BLU B1661V. Do not report native or physical device success without evidence.

## Verified targeted local evidence

- 30 targeted Node checks passed: studio layout and capsule reachability, PBR textures, mixer controls, venue regressions, co-op recording authority, local server boundary. These are not all 172 world checks.
- Two real Chromium browser clients (desktop engineer, touch-emulated vocalist) passed the shared recording consent and actual encoded download test using synthetic microphone audio (17,769 bytes). No physical microphone or user's device was accessed.
- Studio scene render harness using original scene builders and game character constructor rendered mission and free-roam scenes without page errors; isolated rendering is not a full-world playtest.
- Creator exported a 540x960 silent split-screen clip and editable storyboard on desktop (613,314 and 493,721 bytes) and Android-sized touch emulation (604,201 and 517,406 bytes) with zero page errors. Synthetic color videos only; actual source videos may require browser-supported decode formats.
- Full branch CI, physical phone, physical TV, and UE compile/runtime require separate verification.

## Next free-only gates

Upgrade realistic environment geometry and lighting room-by-room, use original or permitted PBR textures, verify collision/navigation and playable game cameras first, then profile phone memory/GPU/frame timing and make a native visual match pass. Implement native recording transport before claiming cross-platform multiplayer. Add opt-in live game replay capture, audio mixing of authorized takes, PDF/article/storyboard import, local speech or licensed media, templates, prompt analysis, FFmpeg export, and user-controlled local publish packages. No production merges or new paid services.

## Native asset export / import evidence

Blender 4.3.2 successfully imported both generated GLBs via the included `verify-studio-808-glb.py` script, matching all exported mesh counts and SHA-256 hashes: mission 556 meshes, venue 598 meshes; 15 materials and 20 images each. This is a portable static asset preflight, not an Unreal import or build. The export intentionally expands instanced console elements for compatibility; merge/group them into native optimized meshes and author LODs before mobile cook.
