# TV Watch split view

This draft extends the selected verified-clip player. It does not publish or start a live stream.

- Left: optional still frames from a draft build. The same watch directory may serve `build-frame.json` with schema 1, a positive increasing integer `sequence`, 40-character lowercase hex `sourceSha`, UNIX milliseconds `capturedAt`, lowercase hex `imageSha256`, and `file` equal to `frames/<imageSha256>.png`. A frame must be a real PNG at most 960 by 540 and 512 KiB. Serve HTTPS, JSON/PNG MIME types, no redirects. The source SHA and timestamp are displayed; the frame SHA is checked before display. Only publish frames explicitly cleared for this audience; this PR does not wire such a publisher. Publish the immutable image before its descriptor. A missing descriptor or failed image keeps the prior picture or standby.
- Right: the existing verified clip contract and playback rules. No game renderer, remote relay, pairing, credentials, or game saves. Missing or bad still frames do not alter the video.
- Test on an isolated HTTPS clip-only preview. Prove the still frame appears, reject a bad replacement frame while the verified clip still plays and loops, and prove a valid new clip can play. Stop if the Samsung freezes. Do not reopen the full #531 game on the Samsung or move the public bookmark based on Chromium results.
