# Private co-op playtest

Run the existing Vite dev server with `TGG_COOP=1 npm run dev -- --host 127.0.0.1`. For a production build playtest, run `TGG_COOP=1 npm run build` then `TGG_COOP=1 npm run preview -- --host 127.0.0.1`. On PowerShell use `$env:TGG_COOP = '1'` before those commands. Use only an authorized private/local network. Do not expose an editor or dev server publicly.

1. Open the same hosted game in two independent browser sessions, enter the family home or Chester, and finish waking up if prompted.
2. In Private co-op, create a room and send its invite code only to the other tester. They open the same host and enter it in Join room.
3. Walk on one client and view the remote 3D guest on the other. The room shows up to four participants. Leaving removes the remote guest; a disconnected participant times out.
4. Existing saves are independent. This prototype sends only on-foot presence, not account or career names, chat, purchases, missions, furniture, vehicles, or inventory. Nearby guests use the approved mobile Casual Man rig with idle/walk animation. Your full avatar is not transferred. If the model cannot load, no substitute human is shown.

Room state is memory-only. There is no matchmaking or room list. The official static Pages build does not enable the panel. The identical origin must serve the enabled production game and its `POST /__tgg/coop/*` relay. A private host also needs network access for both testers; a room code is not a VPN or a substitute for host access. Public deployment is not supported by this preview. This is a presence playtest, not server-authoritative gameplay.

Tests: `node --test test/coop-rooms.test.js test/coop-guests.test.js` and `node scripts/check-private-coop.mjs http://127.0.0.1:3000/world.html /tmp/tgg-coop.png` against the opted-in existing preview.

### Room presentation is not a career profile

Leave **Room nickname** blank to appear as **Guest**. You can instead type up to 24
letters, numbers, spaces, hyphens or underscores. Choose one of three existing
jacket/trouser palettes on the approved 3D rig; no outside assets or full character
data are accepted. The panel lists names and outfits only for other players in the
same area. Names are nicknames, not verified identities. Use a nickname you want
your invited players to see, not personal information.

These settings are selected on room entry and retained for that temporary
membership during a short reconnect. They are not copied from, or written back to,
your career or account. To change them mid-room, leave and rejoin. No player profiles
are kept by the relay after the membership expires or ends.

### Slice 5 staged lobby (no public listener)

Open **Private co-op** in a consenting local preview. Choose **City hangout** or
**Studio jam**, choose a 2- or 4-seat room, and share its 32-character invite
out of band. There is no discoverable public room directory. The server has a
32-session ceiling across rooms and retains no state after the process exits.
Other players are guest rigs in the same supported on-foot scene (the family
home, Chester, the district, or Studio 808), never copies of career avatars.

Jam rooms have preset Count-in, Ready and Encore cues and three short synth
pads. Sound starts muted in each tab and never uses a microphone. There is no
text or voice chat; pad cues are polled and are not sample-synchronized.
Mute hides that player's cues for you; Block hides mutual
presence and each other's results. Moderation is attached to the temporary
membership. This is not an account-level ban across reinvites.

A room host can start a short practice race (three ordered checkpoints) or
studio show (four timed taps). The relay decides timing, accepted inputs,
score and results; this is not an overworld driving race or an actual venue
payout. It never reads, transmits or credits a career save. Score, nickname
and moderation remain scoped to that room. Reconnecting in the same tab within
15 seconds rotates the seat's credentials; old credentials and expired seats
are refused. Reloading a tab starts outside the room.

The opt-in launcher is loopback only. Two players are demonstrated with
independent browser profiles on one machine; joining from another device,
production authorization, account moderation, WAN latency and service rollout
are separate acceptance work. Test staged capacity with
`node --test test/slice5-lobby.test.js` from the World directory.
