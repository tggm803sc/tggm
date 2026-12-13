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


## Separate opt-in game controller

TGG Server's programmatic `privateControllerPreview.authenticate` option is
separate from co-op. It is off by default and not enabled in the public Pages
game or the normal CLI. An operator must already have a verified private
application origin and host authenticator that confirms ingress, active and
unrevoked login, expiry, subject, session ID, and explicit controller host or
pad scope. Admin/viewer tokens, room codes, and untrusted identity headers are
not enough. The handler only permits direct literal loopback or the configured
private HTTPS Tailscale origin, never Funnel or a public fallback. This code
does not set up networking, pair a device silently, or change a host setting.

An authorized private game host can explicitly mount
`mountPrivateController(root, 'host')` from
`src/world/game/private-controller-panel.mjs`; the separately authenticated
phone page mounts `'pad'`. The user presses Start and enters the short-lived
single-use code on the second login of the same account. The code is never
placed in URLs or logs; the server stores only its temporary hash. The host can
stop the pair, and the relay expires and rate-limits both sides. Only one
cardinal direction and a one-shot Interact action reach normal gameplay input.
Short stale samples release to neutral; no OS keys, command inputs, device
control, phone permissions, host scanning, save or account mutations, or auto
deployment are available.

`node world/scripts/check-private-controller.mjs` uses two real Chromium
contexts on loopback with isolated fixture identities, one a phone-sized
emulated-touch context. It proves the D-pad reaches the production gameplay
input adapter, not the complete playable scene, a physical Android device, or an
authorized private production identity.
