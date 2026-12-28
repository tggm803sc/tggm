# TGG Audio Studio XL — Native Desktop Preview 0.2.0
An original Tru Go Getta 24-track recording/mixing workstation in an Electron executable. No external browser, localhost server, API key, paid services, or account is required at runtime. Audio processing uses offline-capable Web Audio in the bundled Chromium runtime, not a native ASIO/VST DAW engine.

## Free development build
- Node.js 24, npm. Install pinned dependencies with `npm ci`.
- `npm test` checks source behavior, WAV encoding, channel mapping and main-process security.
- `npm start` opens the native desktop window.
- On Windows x64, `npm run dist:win` produces an NSIS setup EXE.
- On Apple Silicon Mac, `npm run dist:mac:arm64` produces a DMG; Intel Mac uses `npm run dist:mac:x64`.
- No paid signing identity is used. Windows EXE is unsigned; Mac uses local ad-hoc signing, not Apple Developer ID or notarization. OS Gatekeeper/SmartScreen may require review; don't disable system security protections.
- QA flag runs a disposable profile with Chromium synthetic audio input, a silent software audio sink, and exports test signal receipts. Automated smoke includes real offline EQ/compression/pan DSP, all 24 channels, loop/seek, synthetic mic capture, WAV output and project integrity. Real audio interface, physical microphone, actual USB MIDI and cross-machine OS installation remain separate acceptance tests.
- All audio and session data stay local. Native window disallows external navigation, webviews, external windows, camera, screen capture, and MIDI SysEx. Recording begins only after the user chooses Record. Export .wav or .tgg via a save dialog.

The hardware control surface is a separate prototype, not included in this software build. This source is intentionally isolated in the TGG public build branch. No production branch merge.
