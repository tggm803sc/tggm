# TGG Maps 2027 — Phase 3 status

Date: 2027-01-02. Branch: `star/tgg-maps-android-2027`. Draft PR: #1299. Nothing merged.
Previous pushed head: `88a50fc` (Phase 2). Phase 3 changes are on the same branch.

## Status labels

| Label | Meaning | State here |
|-------|---------|------------|
| BUILD_SUCCESS | Unit tests and the debug APK build pass | **PASS**: 82/82 unit tests, debug APK 2027.2.0 (versionCode 2) built, stable test-signed, `apksigner` v2 verified |
| EMULATOR_TESTED | APK installed and used on an accelerated Android emulator | **PASS**: Android 15 (API 35) x86_64 KVM emulator, standard 2.5 GB and lower-memory 1.5 GB runs (6/6 instrumentation tests), live offline road route in airplane mode, deep link, nearby search |
| PHYSICAL_DEVICE_TESTED | APK installed and used on a real Android phone | **NOT TESTED**: no physical phone is attached to this workspace |

## Emulator test evidence

- Emulator: `tgg_maps_api35` AVD, Android 15 (API 35), `google_apis` x86_64, Pixel 6
  profile, 1080x2400, hardware acceleration `/dev/kvm`, SwiftShader GPU.
- APK: `com.tgg.maps` version 2027.2.0 (versionCode 2), minSdk 26, targetSdk 35.
  Local stable test-signed APK: 62,156,454 bytes, SHA-256
  `caa70af428e10caedb58abec82356654c7d1397ec6312e34de46b0685bec2804`,
  certificate SHA-256 `69136cff51155d0ba1a1944983f86a79c62cabc324b3c36bd44b4773a13a962d`
  (`apk-sha256.txt`, `apk-verify.txt`, `stable-signing.txt`).
- Unit tests: 82 passed, 0 failed, 0 skipped (`unit-tests.txt`).
- Instrumentation tests: 6 passed, 0 failed (`instrumentation-tests.txt`), run on the
  lower-memory 1.5 GB emulator in 2m26s; earlier standard-memory run also passed 6/6.
- Lower-memory: guest MemTotal 1,502,836 kB, SwapTotal 1,127,120 kB, 4 vCPU, 6/6 pass
  (`low-memory-phone-test.txt`). A 1.0 GB attempt made the Android 15 Google APIs
  emulator itself unstable (System UI ANR) and is not claimed as passed.
- Crash log: `crash-logcat.txt` (empty = no app crash in the crash buffer).
- GitHub Actions latest green runs on commit `37f8bfc`: push run 53238877248 and PR run
  53238882018, both completed success (unit/build job and emulator job).
  The emulator job now collects receipts while the emulator is still up; the fresh
  6-test XML is `instrumentation/TEST-emulator-5554 - 15-_app-.xml`, `crash-logcat.txt`
  is empty (0 bytes), `emulator-getprop.txt` shows Android 15 / SDK 35.
  CI debug APK artifact: 61,952,390 bytes, SHA-256
  `fb13d828c8f4942f8e80853a5f514856a20cba93e5cc6650465ecd9ce54da18f`.
  Details: `ci-run.txt`. Earlier Phase 3 run 51999024131 on commit `8518e9e` was also
  success.

## Phase 3 items — honest status

| # | Item | Status | What was checked | Limits |
|---|------|--------|------------------|--------|
| 1 | True offline road navigation with open-source engine and downloadable regional road graphs | **PASS (emulator)** | In-app A* router over OSM `.graph` files (Chester/Rock Hill/Fort Mill/Charlotte, built with Overpass via `scripts/build_road_graphs.py`). Downloaded Chester graph on device (432,510 bytes). In airplane mode, Studio 808 produced "Offline road route: OSM road graph (Driving)." with real road steps (York Street, 3 steps), 389 m primary / 577 m alternative, and "Demo off-route" rerouted via offline graph (`Reroutes 1`). Screenshots 21, 22, 23. | Only Chester graph downloaded live; other graphs generated and unit-tested. Direct-line fallback remains when no graph is installed and is never called safe navigation. |
| 2 | Lane guidance, speed limits, route alternatives, avoid-toll settings | **PASS with data limit** | Speed limit chip "Limit 50 km/h" and alternatives "Primary · 389 m" / "Alt 1 · 577 m" appeared live on offline route; avoid-tolls toggle tested in instrumentation; OSRM `exclude=toll` and router avoid-tolls unit-tested; lane fields parsed/serialized and synthetic router test asserts lane hint. | Tested Chester step had no OSM `lanes` tag, so no lane chip appeared live. Avoid-tolls online routing is unit-tested, not live-tested against a toll road. |
| 3 | Saved home, work, favorite locations and private trip history | **PASS (emulator)** | Instrumentation test saves Studio 808 as Home and Favorite, saves parking, ends trip, sees Home/Favorite in Settings, sees trip in PRIVATE TRIP HISTORY, clears history ("No trips yet"). History is stored on device only. Screenshot 18. | Work button shares the same store/code path and is unit-tested; physical persistence across reinstall was not tested. |
| 4 | Driving, walking, cycling, truck profiles | **PASS with limit** | UI cycles Driving → Walking → Cycling → Truck → Driving in instrumentation. TravelProfile routing endpoints (OSRM driving/truck, FOSSGIS foot/bike) and offline graph profile rules are unit-tested. | Only driving was live-routed on the emulator; other profiles not live-routed. Truck uses OSRM driving profile (no truck-specific OSRM instance used). |
| 5 | Optional street-level imagery using legally available open imagery | **PARTIAL** | Mapillary config/token, attribution (CC BY-SA 4.0), and web viewer URL are unit-tested; Map button shows status/opens Mapillary web. No paid provider. | No Mapillary token available, so in-app street-level imagery was not live-tested. |
| 6 | Traffic-data adapters without fabricating live traffic | **PASS (unit + honest UI)** | `NoTrafficAdapter` and `OpenTrafficFeedAdapter` (15-minute freshness, stale rejected) unit-tested with MockWebServer; on-device HUD shows "Traffic: No live traffic feed URL set." when no feed is configured. | No real public live-traffic feed was configured or tested on device. |
| 7 | Parking memory, nearby businesses, gas stations and EV charging | **PASS (emulator)** | Parking save tested in instrumentation; Map > Gas stations live via Overpass returned "Nearby OpenStreetMap: Gas stations (7)." (screenshot 25). EV charging, Food and Grocery use the same Overpass adapter and are unit-tested. | Only Gas stations was live-searched on device; other nearby categories unit-tested. |
| 8 | Star AI hands-free navigation commands | **PASS with limit** | Voice command parser unit-tested; Star AI screen has Mic launcher and command chips; instrumentation taps Save parking and Walking mode and checks results ("Parking spot saved", "Travel profile set to Walking", label HANDS-FREE COMMAND, screenshot 19). Ollama live Q&A was verified in Phase 2 (`live-services.txt`). | Actual microphone speech recognition was not exercised in the headless emulator; audible TTS not checked. |
| 9 | TGG Connect approval and authorized worker testing | **PASS (local relay)** | `connect-phase3.txt`: old `maps.trip.summary` task approved from blocked to queued (not executed, no worker op); worker adapter `tgg-maps-worker` registered, scoped credential created, artifact uploaded (sha256 ad67786c...), `artifact.verify` task approved and run once by `worker.mjs --once` → status succeeded, outputs.verified true; scoped-token approval/task-scope negative checks returned 403. | Loopback relay only; maps.trip.summary approved but not executed by design. App-side trip summary creation was tested in Phase 2. |
| 10 | Battery-efficient GPS tracking | **PASS (unit + UI)** | `GpsPolicy` unit-tested for navigation/cruising/stationary/battery saver intervals; ViewModel applies it and HUD shows policy label (e.g. "GPS: Navigation GPS (slow)" in offline screenshot 22); Settings has GPS battery saver switch. | Battery drain was not measured with a hardware power meter; no real drive. |
| 11 | Android Auto compatibility where supported | **PARTIAL (build verified)** | `androidx.car.app:app:1.4.0`; `car/TggMapsCarAppService.kt` with `CarTripState` and `PaneTemplate` companion trip screen (map stays on phone); manifest service and `res/xml/automotive_app_desc.xml` (`<uses name="template"/>`) present in the built APK, see `phase3-manifest.txt`. | Not tested on a car head unit or Desktop Head Unit (unavailable here). |
| 12 | Connect TGG Maps with TGG World, TGG OS, TGG Phone and TGG Watch | **PARTIAL (contract + deep link verified)** | `EcosystemBridge` deep link `tggmaps://navigate?lat=&lon=&name=`, `tgg.maps.share.v1` payload, targets for World/OS/Phone/Watch. Deep link was tested live on emulator: `am start -a VIEW -d tggmaps://navigate?...` opened a route to "Shared Studio 808" ("Route ready: OSRM + OpenStreetMap (Driving).", screenshot 24). Unit tests cover parse/build. | No sibling TGG Android app was installed to receive intents/handoffs; cross-app round trip not tested. |
| 13 | Test on lower-memory Android phones | **PASS (1.5 GB emulator)** | 1.5 GB RAM emulator (guest MemTotal 1,502,836 kB, 4 vCPU) passed 6/6 instrumentation tests; see `low-memory-phone-test.txt`. | Physical low-memory phone not tested. 1.0 GB Android 15 Google APIs emulator itself hit System UI ANR, not counted as pass. |
| 14 | Stable test signing for future APK updates without committing private keys | **PASS** | `app/build.gradle.kts` signs debug/release with env-provided keystore when present; local test keystore/password live outside repo in `$HOME/.tgg/`; local APK is v2 verified with cert SHA-256 69136c...962d; workflow has optional stable-signing step using repository secrets (no secrets in repo). See `stable-signing.txt`. | CI artifact uses runner debug key unless the optional repo secrets are configured, so CI artifact is not updatable over the stable-signed local APK. |
| 15 | Expand automated runtime tests and generate an updated downloadable APK | **PASS** | 82 unit tests (was 45), 6 emulator instrumentation tests (was 4), 26 screenshots in `receipts/screenshots/`, updated APK 2027.2.0 built and verified; CI runs 53238877248 and 53238882018 success on commit `37f8bfc`, artifact `tgg-maps-2027-debug-apk` published (SHA-256 `fb13d828...a18f`). | Physical phone still not tested. CI artifact is runner-debug-signed unless optional stable signing secrets are set; local stable-signed APK is separate. |

## Live local services used

- Ollama 0.40.26 on host CPU, model `llama3.2:1b` (Phase 2 Q&A verified; still used for Star AI).
- Local graph HTTP server on host port 10080 serving `offline-graphs/` (emulator sees
  `10.0.2.2:10080`) for the Chester road-graph download.
- TGG Connect relay from `tgg-connect/server.mjs` on loopback port 10050, data folder
  under `$HOME/.tgg/connect`. Tokens are not stored in this repository.

## Fixed or learned during Phase 3

1. Deep link first appeared broken; the cause was the test shell command: an unquoted
   `&` truncated the URL at `lat`. With proper shell quoting it worked. Added unit tests
   for the deep link/share contract; removed the flaky ActivityScenario deep-link test.
2. Lower-memory runs first failed `demoFixes` because the emulator emulated a default
   California location (~4,477 km route) since `geo fix` had not been applied after
   boot. Seeding Chester GPS after the app requested updates fixed it; reroute wait was
   raised to 90 s for slow devices without weakening assertions.
3. A 1.0 GB Android 15 Google APIs emulator became unstable (System UI ANR); the test
   was moved to 1.5 GB, which passed 6/6.
4. Star AI command label was adjusted to "HANDS-FREE COMMAND" and the saved-places
   screenshot scroll was fixed; both were rebuilt into the final APK.

## Still not verified

- Physical phone install and use (no phone attached).
- Android Auto head unit / Desktop Head Unit behavior.
- In-app street-level imagery without a Mapillary token.
- Live traffic feed on device.
- Audible TTS output and real microphone speech recognition.
- Sibling TGG app handoff (World/OS/Phone/Watch) end to end.
- Real driving, real traffic, battery drain, and long offline drives.
- 1.0 GB Android 15 emulator (unstable) and physical low-memory phone.
