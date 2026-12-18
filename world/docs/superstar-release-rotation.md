# Yung Superstar release rotation

The car receiver on **98.7 Charlotte Heat**, the Studio 808 monitors, the
Chester Family House boombox, and venue stage rings share the same 21-release
roster. The labels are release titles, not verified filename mappings or
licensed recordings. The roster does not unlock missions, copy audio, change
campaign saves, or join the generated station's automatic broadcast.

Select a release, choose your own local audio file, then press **Play track**.
Choosing a file never starts playback. Only one file (up to 64 MB) is retained
in the current game session; replacing it or reloading makes the old file
unavailable. Playback pauses the built-in radio and releases it on Stop, venue
exit, mute, decode failure, or natural completion. The receiver remains silent
if it was not already playing.

The local file uses a temporary browser object URL. It is not uploaded,
serialized, matched by filename, or included in a public build. The existing
public-build guard continues to exclude private catalog recordings.

From `world/`, run the focused proof with
`node scripts/prove-superstar-release-rotation.mjs` after installing
Playwright Chromium (or set `TGG_CHROMIUM_PATH`). It uses a generated silent WAV,
checks the four controls and the actual generated receiver, and makes no
external requests.
