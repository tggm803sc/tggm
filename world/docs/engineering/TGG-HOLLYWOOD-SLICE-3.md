# Slice 3: Build/Buy Pro and Tru Go Getta Label

This build is a draft for a disposable local career. It does not merge, deploy
or alter the production site. The master Hollywood roadmap path was not present
on the pinned starting revision (`9b5b1d8`). Design inputs were the Slice 3
brief, [Agency](../TGG-AGENCY.md),
[Film Studio playbook](../../../docs/TGG-FILM-STUDIO-MASTER-PLAYBOOK.md) and
[VenueOS Foundation](./TGG-VENUEOS-FOUNDATION-2026-11-28.md).

## Local acceptance and archive

1. Install the pinned World dependencies with `npm --prefix world ci`.
2. Install the Chromium version for the locked Playwright package in `world/`
   with `npx playwright install chromium --only-shell`.
3. From the clean Slice 3 branch, run `world/scripts/verify-slice3-localhost.sh`.
   This runs the complete World Node suite, builds the distinct portable
   target and starts the extracted artifact on loopback. It runs sandboxed
   Chromium against that extracted artifact with an empty browser profile, and
   moves the ZIP to its output directory only if those gates pass.
4. Extract the ZIP to a new folder and run `Start Slice 3.cmd` on Windows
   or `python3 serve.py`. Open `http://127.0.0.1:43673/world.html` and start
   a disposable career. The server binds only to that loopback address.

Do not use live save data or publish this archive. The dedicated port creates
a separate origin; the portable build also uses its own career key.
