# TGG Device Cloud
Self-hosted device control for TGG agents. Phase 1 is a real local Android ADB worker, not an emulator provisioner or hosted service.

## Start
Install Node 20+ and Android platform-tools on a trusted PC/Linux host. Connect an authorized USB debugging device or start an Android SDK emulator. Verify with adb devices. Set TGG_DEVICE_KEY to a locally generated random secret (24+ characters), then run npm start in this directory. Open http://127.0.0.1:8789. Run npm test for mocked worker contract tests.

The host binds to loopback only. Do not expose ADB or this API publicly. A key grants full access to all available devices; single trusted operator only. Use dedicated test devices, never personal accounts. Session expiry releases the logical lease, not the device or app. No billing or paid API dependency; hardware, electricity and network may cost money.

## API
Bearer authentication for /v1/devices (GET), /v1/sessions (GET/POST), /v1/sessions/:id (DELETE), and POST /v1/sessions/:id/screenshot, tap, open-url, back. Create accepts optional deviceId. Screenshot returns PNG bytes. Tap accepts integer x/y. Open-url accepts simple HTTP(S) URLs without query or fragment. Sessions expire after two minutes idle and always within ten minutes of creation. Successful actions cannot extend that deadline. In-flight work keeps its exclusive lease until it settles, but results that arrive after expiry are discarded. ADB commands have a 20-second timeout.

## Next milestones
1. Real hardware acceptance and Android emulator lifecycle provisioning with SDK avdmanager/emulator.
2. Worker enrollment, per-project authorization, isolation/reset, package installation, accessibility, recording, signed streaming and quotas.
3. Remote MCP server and SDK/CLI on this API; no MCP endpoint is shipped yet.
4. macOS worker using Xcode simctl/xcodebuild. Requires Apple hardware/macOS and appropriate signing credentials; no claim of free hosted iOS builds.
5. TGG OS, Autopilot, TGG Agent and TGG CI integration. Keep this worker under existing tgg-cloud rather than duplicate the platform.
