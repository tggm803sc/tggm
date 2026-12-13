# TGG World TV Watch — clip-only draft

This is a view-only draft: it embeds an MP4 or WebM fallback, not a game iframe, and has no
career save, controller pairing, login, or connection to The-Studio. Do not update
the current TV URL or publish this draft until playback is verified at a separate
HTTPS address. No physical Samsung certification is implied.

Before switching builds, test the game candidate at its exact source revision,
render a clip on the build machine, independently verify its digest and H.264
video, then serve it at an immutable filename. Publish the clip and its ready
manifest together. Only after the new video actually starts does the watch page
replace the previous clip. No automation builds or promotes a game release.

## Verification
The bundled two-second sample is from exact browser candidate #531, revision
`e482dd28a08df9efe3d264454041f0086a4ceefa`, captured in an isolated browser
using a disposable 2B apartment career. It is not a replay of user saves or a
physical Samsung test.

- `node checks/verify-clip.mjs` validates the supplied media and manifest.
- `bash checks/verify-all.sh ../world` checks the hold and switch behavior using
  two temporary synthetic clips and real browser playback. The temporary
  files do not overwrite the supplied game footage.
- The GitHub verifier has read-only repository permissions and no deploy step.
