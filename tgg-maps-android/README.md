# TGG Maps 2027 — native Android

TGG Maps is a native Kotlin Android navigation app for the TGG ecosystem. It uses
MapLibre GL Native with OpenStreetMap data through OpenFreeMap. It uses only free,
open-source tools and needs no paid API keys.

The app lives in its own folder. It does not change TGG World, its saves, or any
live application.

## Phase 2 status

| Label | State |
|-------|-------|
| BUILD_SUCCESS | **PASS** — 45/45 unit tests, debug APK built, signed, `apksigner` verified |
| EMULATOR_TESTED | **PASS** — Android 15 (API 35) x86_64 emulator with KVM; UI, tiles, GPS, search, routing, voice cues, 3D buildings, rerouting, offline maps, offline navigation, Ollama, Star AI and TGG Connect tested |
| PHYSICAL_DEVICE_TESTED | **NOT TESTED** — no physical phone is attached to this workspace |

Full evidence: [receipts/STATUS.md](receipts/STATUS.md), [receipts/](receipts/),
and the draft PR #1299 on branch `star/tgg-maps-android-2027` (never merged).

## Workstreams

| # | Workstream | Where |
|---|------------|-------|
| 1 | Native Kotlin Android app (Jetpack Compose, minSdk 26, targetSdk 35) | `app/`, `MainActivity.kt`, `ui/` |
| 2 | MapLibre + OpenStreetMap + OpenFreeMap vector style | `map/MapConfig.kt`, `map/MapController.kt`, `ui/TggMapView.kt` |
| 3 | GPS, destination search, navigation, voice directions | `MapsViewModel.kt`, `data/NavigationApi.kt`, `navigation/`, Android TextToSpeech |
| 4 | Offline maps, 3D maps, automatic rerouting | `MapsViewModel.kt` (MapLibre `OfflineManager`), `MapController.kt` (fill-extrusion buildings), `NavigationEngine` + reroute flow |
| 5 | Star AI, Ollama and TGG Connect | `data/StarAiClient.kt`, `data/TggConnectClient.kt`, `ui/StarAiScreen.kt`, `ui/ConnectScreen.kt` |
| 6 | TGG black-and-gold 2027 design | `ui/theme/Theme.kt`, `res/`, all screens |
| 7 | Gradle and GitHub Actions | `build.gradle.kts`, `settings.gradle.kts`, `app/build.gradle.kts`, `.github/workflows/tgg-maps-android.yml` |
| 8 | Unit and instrumentation tests | `app/src/test/...` (45), `app/src/androidTest/...` (4) |
| 9 | APK build and signature check | `./gradlew assembleDebug`, `receipts/apk-verify.txt` |
| 10 | Honest report | `receipts/STATUS.md` and the task report |

## What works without a network or extra server

- Map style: OpenFreeMap vector tiles (`https://tiles.openfreemap.org/styles/liberty`)
  with attribution. Requires network the first time, or a downloaded offline region.
- GPS: Android `LocationManager` (GPS + network provider), runtime location permission.
- Search fallback: 19 bundled places around Chester, Rock Hill, Fort Mill and Charlotte.
- Routing fallback: direct offline route if OSRM cannot be reached. The app labels it
  "Offline route: network unavailable, direct line to destination." It never presents
  the straight line as safe road navigation.
- Turn-by-turn engine: progress, remaining distance, off-route detection after three
  fixes beyond 40 m, arrival within 25 m, automatic reroute.
- Voice directions: Android offline TextToSpeech with early (300 m), now (60 m) and
  arrival cues. Each cue is spoken once per step and phase.
- 3D: camera tilt (55 degrees while navigating) and gold fill-extrusion buildings from
  the OpenMapTiles `building` layer at zoom 13+.
- Offline maps: MapLibre `OfflineManager` downloads style, tiles and glyphs for four
  regional presets (Chester County, Rock Hill, Fort Mill, Charlotte). A new region is
  activated explicitly so the download starts.

## Network and local services

| Feature | Default endpoint | Notes |
|---------|------------------|-------|
| Map tiles | `https://tiles.openfreemap.org/styles/liberty` | Free OpenFreeMap, no key |
| Search | `https://nominatim.openstreetmap.org` | Public OSM service, descriptive User-Agent, low volume |
| Routing | `https://router.project-osrm.org` | Public OSRM demo server, no key |
| Ollama | `http://10.0.2.2:11434` | Emulator loopback to host; change in Settings |
| TGG Connect | `http://10.0.2.2:10050` | Local relay; change in Settings |

On a physical phone, use the host's LAN address or an HTTPS tunnel. The app allows
cleartext HTTP only for these local developer endpoints. The token stays in private
app storage and is never logged.

Star AI tries Ollama `/api/chat` first. If Ollama is absent or fails, Star AI answers
locally and labels the message `OFFLINE STAR AI`. It never pretends a model answered.

### TGG Connect setup

The trip summary task targets adapter `tgg-maps-2027` with operation
`maps.trip.summary`. The relay requires that adapter to be registered once and each
task must match the adapter's declared capability.

1. Start the local relay: `TGG_CONNECT_TOKEN=<secret> node tgg-connect/server.mjs`.
2. Register the adapter once with the master token:

   ```bash
   curl -X POST http://127.0.0.1:10050/v1/adapters \
     -H "Authorization: Bearer $TGG_CONNECT_TOKEN" \
     -H "Content-Type: application/json" \
     -d '{"schema":"tgg.connect.adapter.v1","adapter_id":"tgg-maps-2027",
          "display_name":"TGG Maps 2027","version":"2027.1.0","runtime":"android",
          "capabilities":["maps.trip.summary"],"auth_modes":["scoped-adapter-token"],
          "scopes":["project:*"],"limits":{}}'
   ```

3. Create a scoped credential for `tgg-maps-2027` with `registry:read`,
   `tasks:read`, `tasks:write` for project `tgg-maps-android`:
   `POST /v1/credentials`. Paste that token in Settings.
4. Open Connect and press Refresh. "Send trip summary" creates a task. The relay
   marks it `blocked` until an operator approves it.

The Phase 2 test used a local relay, Ollama 0.40.26 with `llama3.2:1b`, and the
registered adapter `tgg-maps-2027`. Details are in `receipts/live-services.txt`.

## Build and test

Requirements: JDK 17, Android SDK Platform 35, Build-Tools 35.0.0.

```bash
cd tgg-maps-android
./gradlew testDebugUnitTest
./gradlew assembleDebug
./gradlew connectedDebugAndroidTest   # needs a running emulator or phone
bash scripts/collect-receipts.sh       # APK, test and device receipts
```

Debug APK output:

```
tgg-maps-android/app/build/outputs/apk/debug/app-debug.apk
```

Install on a connected phone or emulator:

```bash
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

The APK is debug-signed. On a phone, allow install from the file manager or browser
("Install unknown apps") for this one test install. Do not use it for production.

## CI and downloadable APK

`.github/workflows/tgg-maps-android.yml` runs on pushes and pull requests for
`tgg-maps-android/**` and on manual dispatch:

- **Test and build debug APK**: unit tests, debug APK build, `aapt2` badging,
  `apksigner` verify, SHA-256 file. Uploads artifact `tgg-maps-2027-debug-apk`
  (the APK to install on a physical phone) and `tgg-maps-2027-unit-tests`.
- **Instrumentation tests on Android emulator**: boots an API 35 x86_64 emulator,
  runs the 4 on-device tests, and uploads `tgg-maps-2027-emulator-receipts`
  (screenshots, crash log, test XML, emulator log). The job runs on `ubuntu-24.04`
  with KVM.

Both jobs passed on run 51984609217 (commit `273601b`): build job success, emulator
job success on an API 35 KVM emulator (4/4 tests, 18 screenshots, empty crash log).
See [receipts/ci-run.txt](receipts/ci-run.txt).

Download the APK from that run on branch `star/tgg-maps-android-2027`:
https://github.com/tggm803sc/tggm/actions/runs/51984609217 (artifact
`tgg-maps-2027-debug-apk`). The APK is also available in the workspace at
`tgg-maps-android/app/build/outputs/apk/debug/app-debug.apk`; its SHA-256 is in
`receipts/apk-sha256.txt`. Debug APKs are not bit-reproducible, so the CI run makes
its own debug key and its own SHA-256; compare against the sha file inside the
artifact zip you download.

## Honest limits

- No physical phone is attached here, so installation and use on a real phone is not
  verified. The debug APK is built and ready for that step.
- Voice cues ran through the emulator TextToSpeech engine and appeared in the HUD,
  but audible sound was not checked in a headless emulator.
- OSM Nominatim and OSRM are public community services. They are free but not
  guaranteed for heavy use. Self-host them for production scale.
- Offline map regions need network while downloading. Offline search uses bundled
  places; offline routing uses a marked direct line because no offline road router is
  bundled. That line is not safe road navigation.
- 3D buildings depend on the style's `building` layer (`render_height` attribute)
  and appear at zoom 13+.
- TGG Connect task approval and worker execution are relay-side operator steps and
  were not exercised.
