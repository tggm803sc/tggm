# TGG World: Slice 5 localhost playtest

Extract the complete ZIP into its own folder. Use Node.js 22 or newer; no npm
install, game account, cloud service, or map API key is needed to run the bundle.

On Windows, open **Start-Solo.cmd** (or **Start-Coop.cmd**) and then
**Open-TGG-World.url** once the launcher prints the localhost address.

- **Solo**: from the extracted folder, run `node scripts/slice5-localhost.mjs`.
  Open <http://127.0.0.1:48675/world.html>. The room service is disabled.
- **Staged co-op**: stop the solo server, then run
  `node scripts/slice5-localhost.mjs --coop`. Open the same URL in two separate
  browser profiles or Playwright contexts, not just two tabs in one profile.
  Host a private room and share the invite with the second local test profile.
- Stop the local server with Ctrl+C. Room membership and results are temporary.
  The installed game and production browser saves are not part of this preview.
  Use disposable browser profiles. Storage is origin-scoped, so don't choose a
  custom port used by another local game. Do not proxy or expose this server.

This is staged multiplayer on one computer, not cross-device matchmaking or a
public server. Tour destinations and reservations are fictional game content;
nothing books actual travel or uses a map service.
