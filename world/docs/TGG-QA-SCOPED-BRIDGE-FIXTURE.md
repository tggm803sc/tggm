# Scoped QA bridge: development fixture only
Base observation admission #1440 `1f38fd3c6604d855ee7aa0f32f1034f16244314b`; exact planner #1433 `d9dc38b168a568a110d8035910054076d3a2a484` copied without modification. These two contracts previously had independent tests. The new combined fixture gives their actual shared identity boundary an end-to-end regression, without claiming actual engine detection or autonomous native repair.

The test-only process creates two ephemeral Ed25519 key pairs in memory: exact **non-real all-zero fixture revision**, fixture-only scope, no real save, no server/listener or export. It signs only internally authored protocol test vectors (not gameplay). The observation key tests #1440 challenge, frame and accepted-input bracketing, screenshot digest and receipt identity. The separately domain-prefixed synthetic native fixture key exists only within the test function and proves planner sequencing; it is not a native host receipt provider. No callable signer, public API, keys, envelopes, fixture evidence or reports are exported, and no code is wired into the running game.

Run:
```sh
cd world
node --test test/qa-native-repair-planner.test.mjs test/qa-observation-admission.test.mjs test/qa-scoped-bridge-fixture.test.mjs
```

26 tests: 13 existing repair planner, 9 existing observation admission, 4 new cross-contract fixture cases. The new cases verify authenticated observation object identity (copied JSON blocked), stale and revoked scope, unavailable native proof blocks Apply, unapproved/paid/unsupported proposal guards, synthetic no-save preview exactly once, synthetic failed retest enters rollback, exact original state restoration under unchanged fixture sentinel and revocation blocks later stages. None measures real renderer/input/physics or saves.

## Current production status: BLOCKED
The exact World renderer has a same-task actual `captureFrame` path, but no host-authoritative independent frame acceptance record with scoped lease/sequence, measured actual accepted/released semantic input and protected-state checks. The existing native Windows frame gate is outside the reviewed World tree. F9 Playtest, Playwright action calls, Game Studio review feeds, screenshots and signed imported reports are not proof of accepted gameplay or a signed native Preview/Apply/retest/rollback. No new actual signer is shipped, and the existing source-only admission defaults to block without independent host provider.

Required next evidence: real trusted isolated host provider (not page or model JSON), exact signed build/session/scope and accepted normal input with matched readback bytes, protected save/economy guard, actual native fixture dry-run and native operations receipts. The signer must be private to that host, short-lived and independently sample only an explicitly adopted disposable career. Real authenticated native receipt evidence is still required before enabling the planner's preview, Apply, retest or rollback. Do not create a generic sign-this-JSON endpoint, do not use debug pose setters or synthetic input assertions as actual observed results, and do not give the AI arbitrary code/control. No owner career changes. No actual verified repair.
