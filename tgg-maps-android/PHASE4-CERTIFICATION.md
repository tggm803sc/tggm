# TGG Maps 2027 — Phase 4 certification gate

This branch adds code-side hardening and repeatable read-only device evidence. It is not a live release. Keep production and existing data unchanged; use the dedicated scoped Maps credential, private Tailscale HTTPS, and operator approval for execution.

## Test matrix

| Item | Automated / fixture coverage | Live evidence required before PASS |
|---|---|---|
| CONNECT recovery | Separate local relay/worker fixture; scoped registry and tasks, approval denial, synthetic approved digest receipt | The-Studio private health, authenticated registry capability, test trip blocked until approved, separate authorized worker receipt; startup after permitted restart |
| Physical Android | CI build, APK signature and emulator instrumentation | Installed exact APK SHA and version, opened with location permission on actual phone |
| Offline road routes | Real Chester graph fixture and emulator test from Phase 3 | Download region, disconnect network, route along graph and reroute; no straight line claimed as road routing |
| Speed and lanes | Known-only posted limit builder and Kotlin road graph test; old graphs suppress mixed estimates | Compare on-device display to current road signs when safely stopped; missing tags must remain unknown |
| Profiles | Four-profile graph fixture and endpoint selection tests | Actual online/offline results for driving, walking, cycling, and approximate truck; truck is not clearance/weight certified |
| Android Auto | Existing companion implementation compiled | Authorized Desktop Head Unit or actual head unit; verify lifecycle, display and disconnect |
| Traffic | Mock feed attribution, timestamp, stopped traffic, stale/invalid segment checks | Licensed/free actual feed configured and fresh; feed-wide results are not a matched route or traffic-based ETA |
| Street imagery | Existing Mapillary link and config tests | Operator opens actual photo coverage and confirms attribution; no token is committed |
| TGG ecosystem | Deep link roundtrip and malformed input rejection | TGG World, OS, Phone and Watch receive a synthetic destination in isolated tests; no existing saves touched |
| Voice and battery | Existing voice-command and GPS policy tests | Actual microphone, audible TTS, repeated comparable stationary battery measurements; no device interaction during driving |

## Run the read-only Android evidence collector

On a machine with ADB and an explicitly authorized device:

```sh
python scripts/phase4_device_evidence.py --output phase4-device-evidence.json
```

Specify `--serial` only if selecting among multiple authorized devices. The receipt excludes serials, precise locations, raw logs, app data, access tokens and credentials. It collects only whitelisted metadata and never marks any live verification PASS automatically. Exit 2 means no authorized device could be read. Preserve previous receipt files; the script refuses overwrite.

Run the two free Python fixture suites from the Android project directory:

```sh
python -m unittest discover -s scripts -p 'test_phase4_*.py' -v
```

The existing Android CI additionally runs JVM and emulator tests. Record the tested commit SHA and artifact hash, and distinguish build, emulator and physical hardware evidence. Existing legacy graphs mixed default estimated speeds with posted limits; those values may still inform estimated ETA but are not displayed as posted limits. Graphs regenerated with explicit-only semantics can display valid tagged limits. Do not present approximate truck paths, lane counts, or traffic feed contents as certified real-world instructions. Check current road signs and restrictions.

## Safety gates

No public exposure, no paid APIs, no production merge, no secret disclosure. Never restart a running workstation just to test startup without operator authorization. Never change device settings, install software, accept a new remote trust relationship or alter existing credentials as part of the read-only device collector. External live tests require an actual reachable private environment and the existing operator-approved access.
