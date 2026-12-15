# TGG World: private Android reconnect check

This is a **phone-local disposable test**, not a deployment. The Studio link and regular career are untouched. Android verification remains **pending** until the recording meets the checks below.

## What to download

- [Exact tested Game Studio ZIP](https://github.com/tggm803sc/tggm/actions/runs/49419894403/artifacts/16824235824) from the [Live Preview run](https://github.com/tggm803sc/tggm/actions/runs/49419894403). Download it while signed in to GitHub. Keep this original ZIP zipped.
- [Phone-local launcher](./tgg-android-reconnect-preview.py). Use **Download raw file**, and put the script alongside `tgg-live-preview.zip` in the phone's Downloads. If GitHub adds a number to the ZIP's name, pass that filename to the command instead.

## Start on your BLU phone

In Termux, run `termux-setup-storage` if you have not granted access to Downloads, and `pkg install python` if Python is not installed. Then run:

```sh
cd ~/storage/downloads
python tgg-android-reconnect-preview.py tgg-live-preview.zip
```

Open the printed `127.0.0.1` URL in Chrome on that same phone. Leave Termux running until the test is over. The URL is generated on startup and is never hosted publicly. The launcher rejects a ZIP with the wrong SHA-256 and serves the verified game unchanged apart from a QA toolbar inserted into the Game Studio page. A fresh port isolates browser storage from the normal game.

## Record the pass

1. Open the test room, choose **Open disposable game**, and start a fresh test career. Enable **Auto-approve** and wait for **Handoff active**.
2. Begin recording. Tap **Pause game feed**. The pause button blocks actual game heartbeat messages, not Wi-Fi or a display label. Show **Game feed paused** and the disabled driving controls.
3. Tap **Take Back Controls** while paused. Tap **Restore game feed**.
4. Show that the feed returned and **Your controls** stayed in effect, with no old input replayed. About ten seconds is fine if the clip clearly captures all three events. Missing or unclear evidence is **inconclusive**. Do not open the regular save.

When done, end the disposable session and press Ctrl+C in Termux.

## Evidence and boundaries

- Draft: [#663](https://github.com/tggm803sc/tggm/pull/663). Game draft head: `30e8b757fbe6fa8b27fcd40cbdba7651b16acb76`. Tested archive build stamp: `387e56aacddffdbb377f0990932842f2b55d92d8`.
- ZIP SHA-256: `99abd6c97cf587d1f0afd6b21b11e53391bb10e46c7ec4844733e47e71d957af`.
- [Browser verification](https://github.com/tggm803sc/tggm/actions/runs/49419894403/job/152117257481) passed the deliberate drop, control cutoff, reconnect and persistent take-back checks. That was hosted Chromium, not Android.
- The separate launcher served that exact archive locally, with byte-identical world entry and build stamp. A local fixture also verified rejection of mismatched ZIPs, foreign Host headers and non-archive paths. No Android result yet.
- This is not a public preview, a Windows deployment, or proof of remote access to your truck. If the artifact has expired, stop and use a newly verified artifact with a matching launcher pin.
