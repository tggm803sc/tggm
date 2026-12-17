# TGG World · Act III Batch C

All three apps are on the existing TGG Phone (P on keyboard). They use the local
career and work without real streaming accounts, revenue, network calls, or
player music uploads.

- **TGG Stream:** see the rolling music/video charts and simulated audience.
  Your released masters and published in-game Director/Gram clips qualify for
  the rankings. Promote a master with one of those clips for a short in-game
  boost. Platinum starts at one million lifetime plays and Diamond at ten
  million. Streaming credits are a separate in-game award from the existing
  nightly record royalties. The career settles each closed city week once.
- **TGG Fest:** scout and sign acts in Label, then assign acts to both festival
  stages in the app. Pick a Charlotte or Hollywood bill and the original
  virtual light and effect settings. Play the three-song headliner from the
  festival stage overlay. Select a highlighted prompt with 1/2/3 or tap it;
  untimed assistance is available. Continue can resume after a saved song.
  The two authored festival grounds are stage presentations, not new
  driveable districts. Audio is synthesized in game.
- **Dynasty:** a qualifying mogul can start a protégée or protégé at Chester
  (29706) in a separate unused career slot. The phone shows the earned-label
  requirements and the included legacy assets before confirmation. The
  original career remains resumable; the protégé starts a fresh progression
  ledger. No real-world funds or other players' careers are involved.

## Verification

Run the complete World suite in `world` with `npm test`. For an isolated
Chromium run, build with `VITE_TGG_ACT3_QA=1 npm run build` and start
`npx vite preview --host 127.0.0.1 --port 48753 --strictPort`. Run
`node scripts/accept-act3-batch-c.mjs http://127.0.0.1:48753/world.html`
with `TGG_CHROMIUM` set to the local Chrome/Chromium binary if needed.
The harness uses separate disposable browser contexts and blocks external
requests. Fixture saves give players already-earned prerequisites; the
game actions being verified still use the visible game UI. A branch-only
GitHub Actions job runs the suite and this browser check without publishing.
