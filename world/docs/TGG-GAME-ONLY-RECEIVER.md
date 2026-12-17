# Game-only receiver pilot

This is an offline in-process contract, not an installed Codex integration. The test host binds a private MessagePort to a named receiver, offers one grant after explicit owner consent, and waits for both that receiver and the current room to acknowledge the same grant and room. The one-shot action in this pilot is one forward step. A connected grant also accepts an ordered stream of allowlisted TGG commands: movement pulses, vehicle drive pulses, Exit 82 contrast, corridor looks and corridor layout. Each command must carry the exact grant and room and the next sequence number. Game state carries the grant it belongs to, so stale state cannot acknowledge or close a newer grant. Live-editor commands need an armed grant on both the Studio and game sides. Take Back discards the grant before notifying the game or receiver. Expiry, a feed interruption on the next check, a room change, or a closed receiver cannot be used to resume the old grant.

A future host must verify it owns a disposable room, bind the intended authenticated receiver out of band (a client label is not an identity proof), connect confirmGame only to an independently validated game acknowledgement for that exact offer, and close on navigation, visibility loss, or transport disconnect. The game callback must emit only a bounded pulse to that same test room; it must not synthesize OS input. The contract is not imported by the installed UI and adds no endpoint, remote route, or provider integration. The existing label continues to show Codex disconnected. Do not claim a Windows Codex connection until a real session proves the grant, one step, and Take Back in its own isolated room.

A draft offline host adapter is in `world/game-studio/src/game-only-host.js`. It binds a named receiver to a private MessageChannel, checks out-of-band proof, and routes only a verified game acknowledgement to `confirmGame()`. It is draft-only and adds no network route, endpoint or installed-UI import. Its tests are in `world/test/game-only-host.test.js`.

The next draft step wires that host adapter to a disposable room and a named receiver. `world/game-studio/src/game-only-room-adapter.js` wraps an injected room transport with a room token and a fixed message scope. It accepts only acknowledgements for the current offer, rejects a second forward step and any command outside the allowlist or sequence, and revokes the current offer when closed. `world/game-studio/src/game-only-room-wiring.js` maps the host callbacks to room offer, one forward step, bounded command and revoke calls, and maps room feed, acknowledgement and disconnect events back to the host. It buffers a fast room acknowledgement until the host records the offer and ignores callbacks during close. The transport is injected; this draft adds no network route, endpoint, native host or installed-UI import. Its tests are in `world/test/game-only-room-wiring.test.js`.

Run all three test files from the `world/` folder of a checkout that has this branch:

```
node --test test/game-only-receiver.test.js test/game-only-host.test.js test/game-only-room-wiring.test.js
```

34 local tests pass: 9 receiver tests, 10 host tests and 15 wiring tests.
