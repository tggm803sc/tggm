# TGG Maps 2027 — native Android

TGG Maps is a native Kotlin Android navigation app for the TGG ecosystem. It uses
MapLibre GL Native with OpenStreetMap data through OpenFreeMap. It uses only free,
open-source tools and needs no paid API keys.

The app lives in its own folder. It does not change TGG World, its saves, or any
live application.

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
| 8 | Unit tests | `app/src/test/java/com/tgg/maps/` |
| 9 | APK build and signature check | `./gradlew assembleDebug`, `apksigner verify` |
| 10 | Honest report | `README.md` and the task report |

## What works without a network or extra server

- Map style: OpenFreeMap vector tiles (`https://tiles.openfreemap.org/styles/liberty`)
  with attribution. Requires network the first time.
- GPS: Android `LocationManager` (GPS + network provider), runtime location permission.
- Search fallback: 19 bundled places around Chester, Rock Hill, Fort Mill and Charlotte.
- Routing fallback: direct offline route if OSRM cannot be reached.
- Turn-by-turn engine: progress, remaining distance, off-route detection after three
  fixes beyond 40 m, arrival within 25 m, automatic reroute.
- Voice directions: Android offline TextToSpeech with early (300 m), now (60 m) and
  arrival cues. Each cue is spoken once per step and phase.
- 3D: camera tilt (55 degrees while navigating) and gold fill-extrusion buildings from
  the OpenMapTiles `building` layer at zoom 13+.
- Offline maps: MapLibre `OfflineManager` downloads style, tiles and glyphs for four
  regional presets and lists/deletes saved regions.

## Network and local services

| Feature | Default endpoint | Notes |
|---------|------------------|-------|
| Map tiles | `https://tiles.openfreemap.org/styles/liberty` | Free OpenFreeMap, no key |
| Search | `https://nominatim.openstreetmap.org` | Public OSM service, descriptive User-Agent, low volume |
| Routing | `https://router.project-osrm.org` | Public OSRM demo server, no key |
| Ollama | `http://10.0.2.2:11434` | Emulator loopback to host; change in Settings |
| TGG Connect | `http://10.0.2.2:10050` | Local relay; change in Settings |

On a physical phone, use the host's LAN address or an HTTPS tunnel. The app allows
cleartext HTTP only for these local developer endpoints. Use a scoped TGG Connect
token. The token stays in private app storage and is never logged. Sending a trip
summary needs `tasks:write`; the relay may keep it blocked for approval.

Star AI tries Ollama `/api/chat` first. If Ollama is absent or fails, Star AI answers
locally and labels the message `OFFLINE STAR AI`. It never pretends a model answered.

## Build

Requirements: JDK 17, Android SDK Platform 35, Build-Tools 35.0.0.

```bash
cd tgg-maps-android
./gradlew testDebugUnitTest
./gradlew assembleDebug
```

Debug APK output:

```
tgg-maps-android/app/build/outputs/apk/debug/app-debug.apk
```

Install on a connected device or emulator:

```bash
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

## CI

`.github/workflows/tgg-maps-android.yml` runs on pushes and pull requests for
`tgg-maps-android/**` and on manual dispatch. It sets up JDK 17 and Android SDK 35,
runs unit tests, builds the debug APK, checks the APK with `aapt2` and `apksigner`,
and uploads the APK and test reports as artifacts.

## Honest limits

- This workspace has no Android emulator or physical device, so the APK is compiled,
  unit-tested and signature-checked, but not launched on a device here.
- OSM Nominatim and OSRM are public community services. They are free but not
  guaranteed for heavy use. Self-host them for production scale.
- Offline regions need network while downloading. Offline search uses bundled places;
  offline routing uses a direct line unless a local routing server is added.
- 3D buildings depend on the style's `building` layer (`render_height` attribute).
