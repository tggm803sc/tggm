# Private co-op playtest

Run the existing Vite dev server with `TGG_COOP=1 npm run dev -- --host 127.0.0.1`. For a production build playtest, run `TGG_COOP=1 npm run build` then `TGG_COOP=1 npm run preview -- --host 127.0.0.1`. On PowerShell use `$env:TGG_COOP = '1'` before those commands. Use only an authorized private/local network. Do not expose an editor or dev server publicly.

1. Open the same hosted game in two independent browser sessions, enter the family home or Chester, and finish waking up if prompted.
2. In Private co-op, create a room and send its invite code only to the other tester. They open the same host and enter it in Join room.
3. Walk on one client and view the remote 3D guest on the other. The room shows up to four participants. Leaving removes the remote guest; a disconnected participant times out.
4. Existing saves are independent. This prototype sends only on-foot presence, not user names, chat, purchases, missions, furniture, vehicles, or inventory. Guest figures use the lightweight studio rig rather than transferring your full avatar.

Room state is memory-only. There is no matchmaking or room list. The official static Pages build does not enable the panel; online play needs a verified TGG room host. This is a presence playtest, not server-authoritative gameplay.

Tests: `node --test test/coop-rooms.test.js` and `node scripts/check-private-coop.mjs http://127.0.0.1:3000 /tmp/tgg-coop.png` against the opted-in existing preview.
