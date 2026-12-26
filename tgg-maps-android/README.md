# TGG Maps 2027 — native Android

TGG Maps is a native Kotlin Android navigation app for the TGG ecosystem. It uses
MapLibre GL Native with OpenStreetMap data through OpenFreeMap and free, open-source
routing (OSRM public demo, FOSSGIS OSM routing, and an in-app offline road router over
downloaded OpenStreetMap road graphs). It uses only free, open-source tools and needs
no paid API keys.

The app lives in its own folder. It does not change TGG World, its saves, or any
live application.

## Phase 3 status

| Label | State |
|-------|-------|
| BUILD_SUCCESS | **PASS** — 82/82 unit tests, debug APK 2027.2.0 built, stable test-signed, `apksigner` verified |
| EMULATOR_TESTED | **PASS** — Android 15 (API 35) x86_64 emulator with KVM, including a 1.5 GB lower-memory run (6/6 instrumentation tests) and live offline road navigation in airplane mode |
| PHYSICAL_DEVICE_TESTED | **NOT TESTED** — no physical phone is attached to this workspace |

Full evidence: [receipts/STATUS.md](receipts/STATUS.md), [receipts/](receipts/),
and the draft PR #1299 on branch `star/tgg-maps-android-2027` (never merged).

## Phase 3 features

| # | Feature | Where |
|---|---------|-------|
| 1 | True offline road navigation: A* router, `.graph` road graphs for Chester, Rock Hill, Fort Mill, Charlotte, in-app download | `navigation/OfflineGraphRouter.kt`, `data/OfflineGraphManager.kt`, `OfflineScreen.kt`, `scripts/build_road_graphs.py`, `offline-graphs/` |
| 2 | Lane guidance, speed limits, route alternatives, avoid tolls | `RouteModels.kt`, `RouteParser.kt`, `NavigationApi.kt`, `OfflineGraphRouter.kt`, `MapScreen.kt` |
| 3 | Saved Home/Work/Favorites, parking memory, private trip history | `features/SavedPlacesStore.kt`, `SettingsScreen.kt`, `MapScreen.kt` |
| 4 | Driving, walking, cycling, truck profiles | `features/TravelProfile.kt`, `NavigationApi.kt`, `OfflineGraphRouter.kt`, `MapsViewModel.kt` |
| 5 | Optional street-level imagery (Mapillary, CC BY-SA 4.0, no paid key) | `features/StreetImagery.kt`, Settings Mapillary token, Mapillary web viewer button |
| 6 | Traffic adapters that never fabricate live traffic | `features/TrafficAdapter.kt` (`NoTrafficAdapter`, `OpenTrafficFeedAdapter` 15-min freshness), Settings feed URL |
| 7 | Parking memory, nearby businesses, gas stations and EV charging (Overpass/OSM) | `features/NearbyApi.kt`, `MapsViewModel.kt`, NEARBY chips |
| 8 | Star AI hands-free commands and voice-recognizer button | `features/VoiceCommands.kt`, `StarAiScreen.kt`, `MapsViewModel.kt` |
| 9 | TGG Connect approval and authorized worker testing | Local relay test, `receipts/connect-phase3.txt` |
| 10 | Battery-efficient GPS policy (navigation vs cruising vs stationary vs battery saver) | `features/GpsPolicy.kt`, `MapsViewModel.kt` (`applyGpsPolicy`, `gpsPolicyLabel`) |
| 11 | Android Auto companion (trip screen; map stays on phone) | `car/TggMapsCarAppService.kt`, `res/xml/automotive_app_desc.xml`, manifest service |
| 12 | TGG ecosystem bridge: `tggmaps://navigate?lat=&lon=&name=` deep link, share payload to World/OS/Phone/Watch | `features/EcosystemBridge.kt`, `MainActivity.kt` |
| 13 | Lower-memory test (1.5 GB emulator, 6/6 pass) | `receipts/low-memory-phone-test.txt` |
| 14 | Stable test signing from env vars/secrets; private key outside repo | `app/build.gradle.kts`, optional CI secrets step |
| 15 | Expanded tests and updated APK | 82 unit tests, 6 emulator tests, `receipts/apk-sha256.txt` |

## Offline road graphs

The app builds real road routes offline with its own A* router over compact `.graph`
files made from OpenStreetMap data (Overpass API; ODbL attribution). Four regional
graphs are included in `offline-graphs/`:

| Region | File | Size |
|--------|------|------|
| Chester County | `chester.graph` | 432,510 bytes |
| Rock Hill | `rockhill.graph` | 1,318,676 bytes |
| Fort Mill | `fortmill.graph` | 1,186,642 bytes |
| Charlotte | `charlotte.graph` | 3,696,907 bytes |

Rebuild graphs with `python3 scripts/build_road_graphs.py` (needs network to Overpass).
The app downloads graphs from a configurable URL (Settings `Offline graph URL`, default
`http://10.0.2.2:10080`, which serves `offline-graphs/` from the host during local
testing). Offline tab > OFFLINE ROAD GRAPHS has Download/Delete for each region.

The router handles one-way streets, profiles (driving uses car roads; walking uses
foot paths; cycling uses bike paths; truck prefers major roads), avoid-tolls flags,
and route alternatives. Each step can carry road name, speed limit, lane count and
lane hint. When a region is not installed and the network is down, the app keeps the
clearly labeled direct-line fallback: "Offline route: network unavailable, direct line
to destination." It is never called safe road navigation.

## What works without a network or extra server

- Map style: OpenFreeMap vector tiles (`https://tiles.openfreemap.org/styles/liberty`)
  with attribution. Requires network the first time, or a downloaded offline region.
- GPS: Android `LocationManager` (GPS + network provider), runtime location permission,
  adaptive interval from `GpsPolicy` (slower when cruising/stationary or battery saver).
- Search fallback: 19 bundled places around Chester, Rock Hill, Fort Mill and Charlotte.
- Routing fallback: installed offline road graph first when offline/avoid tolls, then
  OSRM/FOSSGIS online; direct line only as the last clearly labeled fallback.
- Turn-by-turn engine: progress, remaining distance, off-route detection after three
  fixes beyond 40 m, arrival within 25 m, automatic reroute (online or via graph).
- Voice directions: Android offline TextToSpeech with early (300 m), now (60 m) and
  arrival cues. Each cue is spoken once per step and phase.
- 3D: camera tilt (55 degrees while navigating) and gold fill-extrusion buildings from
  the OpenMapTiles `building` layer at zoom 13+.
- Offline maps: MapLibre `OfflineManager` downloads style, tiles and glyphs for four
  regional presets (Chester County, Rock Hill, Fort Mill, Charlotte).

## Network and local services

| Feature | Default endpoint | Notes |
|---------|------------------|-------|
| Map tiles | `https://tiles.openfreemap.org/styles/liberty` | Free OpenFreeMap, no key |
| Search | `https://nominatim.openstreetmap.org` | Public OSM service, descriptive User-Agent, low volume |
| Driving/truck routing | `https://router.project-osrm.org` | Public OSRM demo, no key (`exclude=toll` when avoid tolls) |
| Walking/cycling routing | FOSSGIS OSM routed-foot / routed-bike | Free, no key |
| Offline road graphs | `http://10.0.2.2:10080` | Configurable in Settings; host serves `offline-graphs/` |
| Nearby search | `https://overpass-api.de/api/interpreter` | Overpass/OSM for gas, EV charging, food, grocery |
| Traffic feed | none (blank by default) | Optional JSON feed URL; blank shows "No live traffic feed URL set." |
| Street imagery | Mapillary (token optional) | Optional free token; web viewer opens Mapillary; CC BY-SA 4.0 |
| Ollama | `http://10.0.2.2:11434` | Emulator loopback to host; change in Settings |
| TGG Connect | `http://10.0.2.2:10050` | Local relay; change in Settings |

On a physical phone, use the host's LAN address or an HTTPS tunnel. The app allows
cleartext HTTP only for these local developer endpoints. Tokens stay in private app
storage and are never logged.

Star AI tries Ollama `/api/chat` first. If Ollama is absent or fails, Star AI answers
locally and labels the message `OFFLINE STAR AI`. It never pretends a model answered.
Hands-free commands (voice recognizer button, Star AI chips and text) cover navigate,
walking/cycling/truck mode, avoid tolls, save parking, save home/work/favorite, find
gas/EV/food, reroute, end route and share; commands are parsed locally before chat.

### TGG Connect setup

The trip summary task targets adapter `tgg-maps-2027` with operation
`maps.trip.summary`. The relay requires that adapter to be registered once and each
task must match the adapter's declared capability.

1. Start the local relay: `TGG_CONNECT_TOKEN=<secret> node tgg-connect/server.mjs`.
2. Register the adapter once with the master token (`POST /v1/adapters`, `adapter_id`
   `tgg-maps-2027`, capability `maps.trip.summary`, auth mode `scoped-adapter-token`).
3. Create a scoped credential for `tgg-maps-2027` with `registry:read`, `tasks:read`,
   `tasks:write` for project `tgg-maps-android`. Paste that token in Settings.
4. Open Connect and press Refresh. "Send trip summary" creates a task. The relay marks
   it `blocked` until an operator approves it.

Phase 2 tested trip summary creation (task stays `blocked`). Phase 3 tested operator
approval (blocked to queued) and an authorized worker run (`artifact.verify` task
approved, run once, `outputs.verified=true`) plus negative authorization checks; see
`receipts/connect-phase3.txt`. Local relay only, no public deployment.

## Stable test signing

`app/build.gradle.kts` reads optional env vars `TGG_MAPS_KEYSTORE`,
`TGG_MAPS_KEYSTORE_PASSWORD`, `TGG_MAPS_KEY_ALIAS`, `TGG_MAPS_KEY_PASSWORD`. If the
keystore file exists, debug and release builds use that stable test key, so newer test
APKs install over older ones. Without the vars, the normal Android debug key is used.
The keystore and password live outside the repository (`$HOME/.tgg/`) and are never
committed. The workflow's build job has an optional step that decodes a keystore from
repository secrets (`TGG_MAPS_KEYSTORE_BASE64` etc.) when set; otherwise CI uses the
debug key. Details and certificate hash: `receipts/stable-signing.txt`.

## Build and test

Requirements: JDK 17, Android SDK Platform 35, Build-Tools 35.0.0 (34.0.0 works locally).

```bash
cd tgg-maps-android
./gradlew testDebugUnitTest
./gradlew assembleDebug
./gradlew connectedDebugAndroidTest   # needs a running emulator or phone
bash scripts/collect-receipts.sh       # APK, test and device receipts
```

Stable-signed local build example (load secrets from your own env/file, never commit):

```bash
export TGG_MAPS_KEYSTORE="$HOME/.tgg/tgg-maps-test.keystore"
export TGG_MAPS_KEYSTORE_PASSWORD="$(cat "$HOME/.tgg/tgg-maps-test-pass.txt")"
export TGG_MAPS_KEY_ALIAS=tggmaps-test
export TGG_MAPS_KEY_PASSWORD="$(cat "$HOME/.tgg/tgg-maps-test-pass.txt")"
./gradlew --no-daemon testDebugUnitTest assembleDebug
```

Debug APK output:

```
tgg-maps-android/app/build/outputs/apk/debug/app-debug.apk
```

Install on a connected phone or emulator:

```bash
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

Allow install from the file manager or browser ("Install unknown apps") for this test
install. Do not use it for production.

## CI and downloadable APK

`.github/workflows/tgg-maps-android.yml` runs on pushes and pull requests for
`tgg-maps-android/**` and on manual dispatch:

- **Test and build debug APK**: optional stable signing, unit tests, debug APK build,
  `aapt2` badging, `apksigner` verify, SHA-256 file. Uploads artifact
  `tgg-maps-2027-debug-apk` (the APK to install on a physical phone) and
  `tgg-maps-2027-unit-tests`.
- **Instrumentation tests on Android emulator**: boots an API 35 x86_64 emulator, seeds
  GPS at Chester, runs the 6 on-device tests, and uploads `tgg-maps-2027-emulator-receipts`
  (screenshots, crash log, test XML, emulator log). The job runs on `ubuntu-24.04`
  with KVM.

Phase 3 run [51999024131](https://github.com/tggm803sc/tggm/actions/runs/51999024131)
on commit `8518e9e` completed success: build job success (82 unit tests, debug APK
built and verified), emulator job success (6/6 instrumentation tests, 13/13 steps).
Artifacts: `tgg-maps-2027-debug-apk`, `tgg-maps-2027-emulator-receipts`,
`tgg-maps-2027-unit-tests`. Full details are in
[receipts/ci-run.txt](receipts/ci-run.txt); the local stable-signed APK hash is in
[receipts/apk-sha256.txt](receipts/apk-sha256.txt).
CI debug artifacts are rebuilt and signed with the runner debug key when the optional
stable signing secrets are absent, so their SHA-256 and signature differ from the
local stable-signed APK. Debug APKs are not bit-reproducible; compare against the sha
file inside the artifact zip you download.

## Honest limits

- No physical phone is attached here, so installation and use on a real phone is not
  verified. PHYSICAL_DEVICE_TESTED remains NOT TESTED.
- Android Auto: the CarAppService and companion trip screen are built and present in
  the APK, but not tested on a car head unit or Desktop Head Unit (none available).
- Street-level imagery: Mapillary config/web URL is unit-tested and the button opens
  the Mapillary web viewer, but no Mapillary token was available, so the in-app
  street-level flow was not live-tested. Mapillary imagery requires CC BY-SA 4.0
  attribution.
- Traffic: the optional OpenTrafficFeedAdapter is unit-tested for fresh/stale feeds and
  never fabricates live traffic; no public live traffic feed was configured or tested
  on device.
- Voice: hands-free command text/chips and the mic launcher are tested, but actual
  speech recognition was not exercised in the headless emulator; TTS cues appear in
  the HUD, audible sound was not checked.
- Lane guidance is supported by the router/parser/HUD and unit-tested; the tested
  Chester OSM step had no `lanes` tag, so no lane chip appeared live (speed limit and
  alternatives did). OSM lane data is sparse in some areas.
- Profiles are selectable and tested in the UI; only driving was live-routed against
  OSRM during the emulator checks. Walking/cycling/truck endpoints and offline profile
  routing are unit-tested.
- Offline road graphs were downloaded live for Chester; the other three regional graph
  files were generated, tested for parser/router basics, and served, but not each
  downloaded live on the emulator.
- TGG World/OS/Phone/Watch bridge: deep link and share payload contract are implemented
  and the deep link was verified live via `adb`; no sibling TGG Android app was
  installed to receive the intent/handoff.
- Lower-memory testing passed on a 1.5 GB emulator; a 1.0 GB Android 15 Google APIs
  emulator itself became unstable (System UI ANR), so 1.0 GB is not claimed as passed.
  No physical low-memory phone was tested.
- OSM Nominatim, OSRM demo, FOSSGIS and Overpass are public community services. They
  are free but not guaranteed for heavy use; self-host for production scale.
- Offline map regions and road graphs need network while downloading.
- 3D buildings depend on the style's `building` layer (`render_height` attribute) and
  appear at zoom 13+.
- TGG Connect approval and worker run were tested on a local loopback relay only; the
  existing `maps.trip.summary` task was approved (queued) but not executed because no
  worker operation supports it.
