# Private co-op playtest

Run the existing Vite dev server with `TGG_COOP=1 npm run dev -- --host 127.0.0.1`. For a production build playtest, run `TGG_COOP=1 npm run build` then `TGG_COOP=1 npm run preview -- --host 127.0.0.1`. On PowerShell use `$env:TGG_COOP = '1'` before those commands. Use only an authorized private/local network. Do not expose an editor or dev server publicly.

1. Open the same hosted game in two independent browser sessions, enter the family home or Chester, and finish waking up if prompted.
2. In Private co-op, create a room and send its invite code only to the other tester. They open the same host and enter it in Join room.
3. Walk on one client and view the remote 3D guest on the other. The room shows up to four participants. Leaving removes the remote guest; a disconnected participant times out.
4. Existing saves are independent. This prototype sends only on-foot presence, not user names, chat, purchases, missions, furniture, vehicles, or inventory. Nearby guests use the approved mobile Casual Man rig with idle/walk animation. Your full avatar is not transferred. If the model cannot load, no substitute human is shown.

Room state is memory-only. There is no matchmaking or room list. The official static Pages build does not enable the panel. The identical origin must serve the enabled production game and its `POST /__tgg/coop/*` relay. A private host also needs network access for both testers; a room code is not a VPN or a substitute for host access. Public deployment is not supported by this preview. This is a presence playtest, not server-authoritative gameplay.

Tests: `node --test test/coop-rooms.test.js test/coop-guests.test.js` and `node scripts/check-private-coop.mjs http://127.0.0.1:3000/world.html /tmp/tgg-coop.png` against the opted-in existing preview.
