# TGG Connect selected disposable Studio session — policy rehearsal

This is an additive review inside the **existing TGG Connect operator console**
at `/console#control-review`. It is disabled by default. Opt-in
`TGG_CONTROL_REVIEW=1` is supported only on explicit loopback (`127.0.0.1` or
`::1`), with the existing local Connect master authentication and same-Origin/
Host checks. No new listener, worker, credential, remote bridge, native host,
camera, desktop sharing, screen capture or keyboard/mouse injection is added.
No transport is installed and no real Windows window is enumerated. Do not
enable/restart a running Studio or Connect instance simply to run this review.

The safe first proof uses a fresh data directory and isolated subprocess as
provided by the test below. The console explicitly labels its sole selectable
target a **synthetic TGG Game Studio Shared Test Room fixture**; the shown
window/room/session/receiver IDs are generated identifiers, never OS handles.
Native view and input remain unavailable even when the policy is acknowledged.

## Owner-visible flow

1. Connect through the existing local operator session. The review remains
   unavailable until this exact Connect instance was deliberately opted in.
2. Select the synthetic disposable canvas target. Its exact window, room,
   session and named receiver identifiers are shown. The default is read-only
   view-policy review; nothing is captured.
3. Choose view or the game-only pulse policy rehearsal and press **Allow**.
   A single-use selection ID binds the request; invalidating or using it
   prevents late approvals. A separate receiver and game acknowledgement are
   checked against the same exact target/grant. The synthetic fixture is
   deliberately not a native acknowledgement. The in-memory lease expires
   within 30 seconds, and the status explicitly continues to report no
   native access / forwarding / capture.
4. **Take Back** invalidates the lease and any pending selection immediately.
   The console release hook requests Take Back on blur/page hide; the server
   lease expires even if that request is lost. A fresh explicit selection is
   needed to rehearse again. Simulate feed loss demonstrates revocation, not a
   real screen disconnect. No grants/captures survive process restart.

The policy contract requires a trusted in-process host proof on binding and
every new observation, an exact same-target acknowledgement from the named
receiver and game, independently verified proof callbacks, monotonic frame
sequence and a rendered-frame age less than 700 ms. Hidden, unfocused,
protected, ordinary/non-disposable, unknown, stale/replayed or disconnected
targets fail closed. The maximum lease is 30 seconds; no poll or later valid
frame automatically grants control again. The game-only action predicate
reviews only strictly sequenced `pulse` keys `w,a,s,d,space,e`, a strict
subset of the existing native Game Studio command contract. It has no dispatch
callback and always returns `forwarded:false`. It is not exposed as an HTTP
input API. Unknown endpoint/mode/extra key or target substitution is rejected.
The fixture's 200 ms synthetic heartbeat timer runs only during an explicitly
selected review lease; it is not a rendered game frame or native receipt.

Endpoints under `/v1/control-review/`: GET `status`; POST `select`,
`allow`, `take-back`, `simulate-loss`. Every action is owner-only with exact
registered fixture identity. No endpoint registers a window, takes a screenshot,
sends input or executes a shell, command, file read/write, password prompt or
clipboard operation. There is no capture buffer, recording or persistent
permission state.

## Existing source audit — reuse, not replacement

Read the actual referenced TGG World draft source before selecting this scope:

| Existing work | Observed code and limitation |
|---|---|
| [#699](https://github.com/tggm803sc/tggm/pull/699) Windows Studio wrapper `2c12c7d` | `world/desktop-engine/Program.cs` hosts WebView2 and expands the same native window to TV fullscreen. The WebView permission handler explicitly denies permission requests. No verified native selected-window capture or Windows input channel. |
| [#756](https://github.com/tggm803sc/tggm/pull/756) local Team Viewer `3d70e2c4` | Same-computer silent disposable canvas viewer, explicitly started/stopped, feed-loss controls; no desktop screen, remote image transport or input. |
| [#795](https://github.com/tggm803sc/tggm/pull/795) private view consent `dd683243` | Separate same-account fixture view proposal with explicit pairing and revocation; no shipped router/listener mount, device or network proof. |
| [#796](https://github.com/tggm803sc/tggm/pull/796), [#809](https://github.com/tggm803sc/tggm/pull/809), [#818](https://github.com/tggm803sc/tggm/pull/818) | Actual Shared Test Room status distinguishes local game feed/handoff from Codex connectivity. Focused WASD/arrows/E and pointer pad map to game-only pulses, not global keyboard hooks, OS mouse coordinates or arbitrary clicks. #818 explicitly labels Codex disconnected despite local handoff. |
| [#821](https://github.com/tggm803sc/tggm/pull/821), [#835](https://github.com/tggm803sc/tggm/pull/835), [#853](https://github.com/tggm803sc/tggm/pull/853) `5217539c` | Read actual `game-only-host.js`, `game-only-receiver.js`, `game-only-room-adapter.js`, `beta-room-handoff.js`, `beta-room.js`, `game-only-commands.js` and `beta-room-bridge.js`. Named private MessageChannel receiver, validated game ack, exact scope/grant/room, command sequence, Take Back, feed loss and closed receiver. #853 merged into its own review branch, not main. The existing local owner Shared Test Room passes an infinite local lease; **do not reuse this for remote or native control**. The 30s policy here is separate and synthetic. |
| [#826](https://github.com/tggm803sc/tggm/pull/826) offline stdio pilot | Injected disposable #821 host only; no named deployed Codex, network listener or Windows control. |
| [#1166](https://github.com/tggm803sc/tggm/pull/1166) Android Screen Controller | Separate permission-gated Android beta source. No screen uploads or actual physical Android proof. Not adopted by this Windows/Connect rehearsal. |

The existing Game Studio room remains authoritative. Do not duplicate its bridge
or expand the allowlist. The OS Workspace can open the already existing
`/console#control-review` anchor; it does not send consent/input.

## Remaining physical-host gate (not implemented)

- Bind a fresh owner-visible **disposable** Game Studio window and its actual
  authenticated receiver to the existing #821/#853 handoff. Do not discover
  arbitrary OS windows, take desktop-wide pictures, capture non-game/protected
  windows, use OS-wide input APIs, automate passwords/permissions or start
  unattended control. Verify actual rendered canvas frames, foreground focus,
  room identity and unchanged ordinary-save sentinel.
- A future approved host adapter must supply the real selected disposable
  canvas identity, independently authenticated receiver and game proof, exact
  session epoch and real frame freshness. Establish a finite separate host-side
  30s lease (not the existing local infinite lease), release on focus/frame loss,
  target switch, protected window, Take Back, disconnect or timeout. Use existing
  typed game command path only, never raw desktop keyboard/mouse coordinates.
- Require physical Windows review: first read-only picture in the intended
  selected disposable canvas, visibly confirm no captures outside it; then an
  owner-approved one bounded game pulse, physical Take Back, and denial after
  revocation. No arbitrary native host controls or real computer access are
  claimed. Phone/device pairing remains a separate authenticated and explicitly
  approved private-device gate.

## Verification

```sh
node --test tgg-connect/test/*.test.mjs
# Uses existing world Playwright dependency and disposable loopback Connect:
TGG_CHROME=/path/to/approved/chromium node tgg-connect/test/control-review-browser.mjs
```

All tests use synthetic identifiers and disposable service roots. No real
screen, input, ordinary save, password or user file is used.

### Separate native Input Lab metadata review

The existing authenticated opt-in console can prepare or review a closed five-field `tgg.input-lab.intent.v1` request and correlate a manually pasted `tgg.input-lab.receipt.v1` result from the dedicated native Input Lab. No request includes arbitrary commands, text, target, path, credentials, or permissions; five-minute request lifetime, native owner Allow max 30 seconds. Copy the request to the lab, select Review, Allow and Run; copy its actual synthetic result back. The console checks exact request ID, issued/expiry, proof flags and timing, and refuses duplicate result review in this tab. It does not authenticate remote attestation, grant native access or call a host. No new routes, listener, credential use, file reading, storage, or AI self-approval. The existing synthetic policy rehearsal remains separate and unchanged.
