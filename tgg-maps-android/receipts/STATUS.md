# TGG Maps 2027 — Phase 2 status

Date: 2026-12-26. Branch: `star/tgg-maps-android-2027`. Draft PR: #1299. Nothing merged.

## Status labels

| Label | Meaning | State here |
|-------|---------|------------|
| BUILD_SUCCESS | Unit tests and the debug APK build pass | **PASS**: 45/45 unit tests, debug APK built, signed, `apksigner` verified |
| EMULATOR_TESTED | APK installed and launched on an accelerated Android emulator; UI, map, GPS, search, routing, voice, 3D, reroute, offline, Star AI and Connect exercised | **PASS**: Android 15 (API 35) x86_64 emulator with KVM, see below |
| PHYSICAL_DEVICE_TESTED | APK installed and used on a real Android phone | **NOT TESTED**: no physical phone is attached to this workspace |

## Emulator test evidence

- Emulator: `tgg_maps_api35` AVD, Android 15 (API 35), `google_apis` x86_64, Pixel 6 profile, 1080x2400, hardware acceleration `/dev/kvm` (QEMU `-accel on`), SwiftShader GPU.
- APK: `com.tgg.maps` version 2027.1.0 (versionCode 1), minSdk 26, targetSdk 35. See `apk-sha256.txt` and `apk-verify.txt`.
- Unit tests: 45 passed, 0 failed, 0 skipped (`unit-tests.txt`).
- Instrumentation tests: 4 passed on the emulator (`instrumentation-tests.txt`), saved 9 screenshots.
- Crash log: `crash-logcat.txt` (empty = no app crash in the crash buffer).
- GitHub Actions: run 51984609217 on commit `273601b` completed success. Build job
  success; emulator job success (4/4 tests, 18 screenshots, empty crash buffer).
  APK artifact `tgg-maps-2027-debug-apk` downloaded and verified
  (SHA-256 `6d93db2554ee9da236c20d3573e6bcf36f1df0523582b89bc5bea1eaf4b29b78`,
  60,447,682 bytes, apksigner v2 verified). Details: `ci-run.txt`.

## What was checked on the emulator

| Feature | Check | Result | Screenshot |
|---------|-------|--------|------------|
| UI launch | Main screen, black-and-gold theme, bottom tabs | Works, no crash | `screenshots/01-map.png` |
| Map tiles | OpenFreeMap Liberty vector tiles over OSM | Rendered at Chester | `screenshots/01-map.png` |
| GPS | Android `LocationManager` with emulator `geo fix` at Chester | `GPS active` | `screenshots/01-map.png` |
| 3D buildings | 3D toggle, tilt, fill-extrusion buildings while navigating | Gold 3D buildings visible at zoom 17 | `screenshots/02-map-3d.png`, `screenshots/07-navigation.png` |
| Search | Nominatim + bundled places (online and offline) | Results shown; honest offline notice | `screenshots/15-offline-search.png` |
| Routing | OSRM route and steps; offline fallback | Route ready (`OSRM + OpenStreetMap`); offline notice names the direct line | `screenshots/07-navigation.png`, `screenshots/16-offline-route.png` |
| Voice guidance | Android offline TTS cue shown and spoken state recorded | HUD shows `Voice: In 83 m, keep left on Main Street` | `screenshots/07-navigation.png` |
| Demo GPS fixes | `Demo next fix` advances steps, remaining distance and ETA | Step and distance change | `screenshots/08-after-next-fix.png` |
| Automatic reroute | `Demo off-route` sends 3 off-route fixes | Rerouted via OSRM, `Reroutes 1` | `screenshots/09-after-reroute.png` |
| Offline map download | MapLibre offline region for Chester County (zoom 8-15) | Complete, 20,238,336 byte offline database | `screenshots/13-offline-downloaded.png` |
| Offline navigation | Airplane mode, relaunch, bundled search, direct route and offline reroute | Map tiles render offline; notice says `Offline route: network unavailable, direct line to destination.`; reroute says `Offline reroute`; never called safe road navigation | `screenshots/14-map-offline.png`, `screenshots/16-offline-route.png`, `screenshots/16b-offline-reroute.png` |
| TGG Connect | Local relay on host at `10.0.2.2:10050`, scoped token for registered adapter `tgg-maps-2027` | Relay reachable, 8 adapters, trip summary task created as `blocked` (operator approval) | `screenshots/10-connect-live.png`, `screenshots/11-connect-trip-summary.png` |
| Star AI / Ollama | Local Ollama with `llama3.2:1b` | Reply labelled `OLLAMA · LOCAL MODEL`; probe reachable | `screenshots/12-star-ai-ollama.png` |
| Star AI offline | Airplane mode, Ollama unreachable | Reply labelled `OFFLINE STAR AI` | `screenshots/17-star-ai-offline.png` |

The four automated emulator tests in `app/src/androidTest/java/com/tgg/maps/TggMapsInstrumentedTest.kt` cover the UI, tabs, honest route notice and automatic reroute. They pass with `./gradlew connectedDebugAndroidTest`.

## Live local services used for tests

- Ollama 0.40.26 on host CPU, model `llama3.2:1b` (local, free). No paid API.
- TGG Connect relay from `tgg-connect/server.mjs` using a local data folder under the home directory. Test adapter `tgg-maps-2027` (capability `maps.trip.summary`) was registered on that local relay only, with a scoped token limited to project `tgg-maps-android`, scopes `registry:read`, `tasks:read`, `tasks:write`. Tokens are not stored in this repository.

## Fixed during Phase 2

1. MapLibre `LatLngBounds.from` order was wrong in route fit and offline region bounds. It crashed route drawing. Fixed to `(latNorth, lonEast, latSouth, lonWest)`.
2. New MapLibre offline regions start inactive. The app now calls `region.setDownloadState(STATE_ACTIVE)`, so downloads start and reach 100%.
3. Trip summary targeted `tgg-connect`, which is not a registered adapter ID on the relay. The client now targets `tgg-maps-2027`, operation `maps.trip.summary`; the relay requires that adapter to be registered once.
4. Active map chips were translucent over tiles. They now use an opaque dark base for readable text.

## Still not verified

- Physical phone install and use (no phone attached). The debug APK is ready for that test.
- Voice audio output could not be heard in a headless emulator. TTS engine is present and the app produced cues; audible output needs a device check.
- Real driving GPS, real traffic and long offline drives were not tested.
- TGG Connect trip summary stays `blocked` on the relay until an operator approves it; no approval or worker execution was tested.

