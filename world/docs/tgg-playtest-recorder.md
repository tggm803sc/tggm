# TGG World playtest recorder

Open **Pause → TGG Playtest** or press **F9** in live gameplay.
**Shift+F9** still opens/closes the developer collision overlay.

- Choose **Start trace and play**, reproduce the issue, reopen TGG Playtest, and
  choose **Stop trace**. A trace stops after five minutes and retains up to
  300 gameplay action changes. It records action labels, not what you type.
  Menus, background tabs and editable fields are excluded from gameplay tracing.
- Choose **Make report without trace** if all you need is a note or screenshot.
  Capture up to two resized frames, directly from the game renderer. The
  screenshot excludes the browser chrome and page overlays. Review or remove it.
- **Record voice note** requests microphone access only when you press it.
  Capture stops after at most 15 seconds, or is discarded if you leave before
  finishing. Voice notes are capped at 512 KiB. The microphone never turns on
  just by starting gameplay tracing. Text works if voice is unavailable.
- The summary shows sampled FPS and, where the browser reports it, JavaScript
  heap usage. Unavailable metrics are left blank in the report instead of
  guessed. This is not a physical device benchmark.
- **Download local report** saves an unsigned JSON file. Review the notes and
  evidence before giving it to anyone. A TGG Cloud operator can import the
  reviewed file into the approved beta portal and sign its canonical contents
  with the server key. The signature verifies the bytes the server signed; it
  is not proof of who played or whether the gameplay claim is true.
- Share only the intended evidence with TGG Projects or use **Copy redacted
  issue summary** and **Open GitHub issue draft**. The clipboard summary excludes
  notes, the input trace, screenshots and voice. The issue opens blank and
  nothing is posted automatically.
- **Share crash counts with beta portal** is a separate opt-in for authenticated
  beta hosts. Only the fixed error type is sent (up to ten per game session).
  Messages, stacks, screenshot/audio, save data, and URL details are not sent.
  **Turn off crash sharing** stops it immediately on this device. Leaving the
  live game also stops the listeners. Static Pages and offline builds do not
  send crash records.
- **Discard report**, leaving the live game, or reloading clears all
  in-memory evidence. Reports do not change game saves and are not auto-sent.
  Previously downloaded copies remain on the player's device.

Use `VITE_TGG_BUILD_SHA` at build time to trace reports back to a source revision;
an unspecified revision is labeled `dev`.

## Local browser regression

With the game running on an isolated loopback server, run:

```sh
cd world
node --test test/playtest-recorder.test.js
node scripts/accept-playtest-recorder.mjs http://127.0.0.1:4173/world.html
TGG_PLAYTEST_PORTRAIT=1 node scripts/accept-playtest-recorder.mjs http://127.0.0.1:4173/world.html
```

Playwright uses a fresh game session, simulated Xbox input and a synthetic
microphone. Set `TGG_CHROME` if using a non-default Chromium executable. It
does not contact GitHub or the cloud, use the real microphone, or test a
physical Xbox controller/phone.
