# Studio content updates

This first updater keeps the EXE and shortcut in place after the updater-enabled alpha is installed once. Content packages contain only the built Game Studio and TGG World web files, never an EXE. No release feed is configured by default.

In Studio, choose **Updates → Stage verified content ZIP**, select the dedicated `TGG-Engine-Studio-Content.zip` (not a portable Windows ZIP), and paste the separately verified SHA-256. Keep playing; the staged version is only selected when Studio next launches. The running game is not restarted. **Use bundled version next launch** restores the original package; existing per-build disposable profiles stay separate. Only use content from the official tested TGG build.

An owner-approved delivery process can run `TGG-Engine-Studio.exe --stage-content-update <zip> <sha256>` to stage without interacting with the current window. Use the verified receipt, not a checksum from an untrusted archive. This manual fallback does not enable a background service, elevation, public hosting, or binary self-replacement.

## TGG Bandwidth (approved pilot)

Studio checks once a minute while open for a locally approved
`studio-updates/approved-delivery.json`. It reuses valid files from the selected
build, downloads missing or changed content by SHA-256, and can resume on an
HTTPS host that supports byte ranges. The URL and expected bytes come from
the approval; downloaded data cannot choose which build to activate.

The release operator generates the approval and changed blobs from two exact
verified web-content trees (Python 3.11+):

```text
python world/desktop-engine/pack_bandwidth.py BASE_WEB TARGET_WEB OUT --blob-base-url https://approved-host.example/route/blobs/
```

Publish only the generated blobs to an already approved private HTTPS content
origin with byte range support, and deliver the trusted receipt independently
into the local approval path using an atomic file rename. The helper does not
publish anything. It never uses user game saves or the install root as an archive
input. Do not store account credentials in the URL. No approved feed is
configured by this draft; a later release integration can publish receipts
without the player handling files. The app makes no network calls without an
approved receipt. Wrong base, missing cached bytes, or a standard server
without resume support can use the established verified full ZIP fallback.

Downloads and package staging do not reload a window, replace the EXE, change
the existing shortcut, or touch game saves. The packaged content is selected
on the next normal launch; in-window switching and EXE self-updates are not
enabled. Choosing **Use bundled version next launch** also revokes the local approved receipt, so an in-flight download cannot undo rollback. An authorized release operator must provide a fresh receipt to resume automatic delivery.
