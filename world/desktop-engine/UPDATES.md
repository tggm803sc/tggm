# Studio content updates

This first updater keeps the EXE and shortcut in place after the updater-enabled alpha is installed once. Content packages contain only the built Game Studio and TGG World web files, never an EXE. The release delivery channel is not automatic yet.

In Studio, choose **Updates → Stage verified content ZIP**, select the dedicated `TGG-Engine-Studio-Content.zip` (not a portable Windows ZIP), and paste the separately verified SHA-256. Keep playing; the staged version is only selected when Studio next launches. The running game is not restarted. **Use bundled version next launch** restores the original package; existing per-build disposable profiles stay separate. Only use content from the official tested TGG build.

An owner-approved delivery process can run `TGG-Engine-Studio.exe --stage-content-update <zip> <sha256>` to stage without interacting with the current window. Use the verified receipt, not a checksum from an untrusted archive. No background service, auto-download, elevation, public hosting, or binary self-replacement is enabled.

## Optional startup staging (draft)

If there is no owner-authorized `studio-updates/approved-content.json` beside the application, Studio does not contact GitHub. A trusted delivery process can write that file to pin one official `tggm803sc/tggm` GitHub release content ZIP: `commit` (full 40-character build), `sha256` (of the content ZIP itself), `bytes` (exact ZIP size), and `url` (that repository's release asset named `TGG-Engine-Studio-Content.zip`). Do not point it at the Actions wrapper ZIP or store tokens in the approval. This draft does not discover private artifacts or enable a download channel by itself.

On launch, the app opens its currently selected build first. An approved download runs in the background, uses a partial file for valid HTTP byte-range resume, verifies the exact size, hash and embedded build, and stages for the following launch. It never reloads the running session. Remove the approval to turn off automatic fetch; manual checked ZIP and rollback are unchanged. The initial implementation resumes full content ZIPs; it does not download file-level deltas or replace the desktop EXE.
