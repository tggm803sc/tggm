# Studio content updates

This first updater keeps the EXE and shortcut in place after the updater-enabled alpha is installed once. Content packages contain only the built Game Studio and TGG World web files, never an EXE. The release delivery channel is not automatic yet.

In Studio, choose **Updates → Stage verified content ZIP**, select the dedicated `TGG-Engine-Studio-Content.zip` (not a portable Windows ZIP), and paste the separately verified SHA-256. Keep playing; the staged version is only selected when Studio next launches. The running game is not restarted. **Use bundled version next launch** restores the original package; existing per-build disposable profiles stay separate. Only use content from the official tested TGG build.

An owner-approved delivery process can run `TGG-Engine-Studio.exe --stage-content-update <zip> <sha256>` to stage without interacting with the current window. Use the verified receipt, not a checksum from an untrusted archive. No background service, auto-download, elevation, public hosting, or binary self-replacement is enabled.
