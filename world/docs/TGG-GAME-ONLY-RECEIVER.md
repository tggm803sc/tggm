# Game-only receiver pilot

This is an offline in-process contract, not an installed Codex integration. The test host binds a private MessagePort to a named receiver, offers one grant after explicit owner consent, and waits for both that receiver and the current room to acknowledge the same grant and room. The only proposed action in this pilot is one forward step. Take Back discards the grant before notifying the game or receiver. Expiry, a feed interruption on the next check, a room change, or a closed receiver cannot be used to resume the old grant.

A future host must verify it owns a disposable room, bind the intended authenticated receiver out of band (a client label is not an identity proof), connect confirmGame only to an independently validated game acknowledgement for that exact offer, and close on navigation, visibility loss, or transport disconnect. The game callback must emit only a bounded pulse to that same test room; it must not synthesize OS input. The contract is not imported by the installed UI and adds no endpoint, remote route, or provider integration. The existing label continues to show Codex disconnected. Do not claim a Windows Codex connection until a real session proves the grant, one step, and Take Back in its own isolated room.

A draft offline host adapter is in `world/game-studio/src/game-only-host.js`. It binds a named receiver to a private MessageChannel, checks out-of-band proof, and routes only a verified game acknowledgement to `confirmGame()`. It is draft-only and adds no network route, endpoint or installed-UI import. Its tests are in `world/test/game-only-host.test.js`.

Run both test files from `world/`:

```
node --test test/game-only-receiver.test.js test/game-only-host.test.js
```

17 local tests pass: 8 receiver tests and 9 host tests.
