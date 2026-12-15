# TGG Bot: resumable playtest pilot

The hosted Playtest workflow starts the bot automatically for an eligible pull-request update. It uses an existing build, with the real Chester-to-Studio-808 route behind Playwright. It has one enrolled route, a disposable career, a localhost-only preview, no release or device access, and no access to the real save.

For an isolated local checkout with dependencies, Chromium and a fresh build from that checkout, run `node scripts/playtest-bot.mjs` from `world/`. Run `npm run build` first after source changes. No Studio app startup integration is installed by this pilot.

The local state is stored beneath `world/node_modules/.cache/tgg-playtest-bot` by exact source commit. A second startup reuses a verified result instead of repeating it. An interrupted attempt is resumed from its queue position using a new disposable career. A failed attempt remains blocked on that commit with its last proven checkpoint and screenshot, if available. A pass records `vault-handoff` as the next candidate but does not run or authorize that separate route yet. In GitHub each hosted runner gets isolated temporary storage; it starts again on a new eligible commit, not by reusing local storage from the prior machine.

The artifact includes `status.json`, logs, screenshots and the underlying route receipt. Pass requires Maya's dedicated door, parked arrival, matching story session after Continue and no debug teleport. Physical device results remain separate.
