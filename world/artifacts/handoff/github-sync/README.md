# TGG Gate 9 deadlock — source located, push pending credentials

## Where the work actually lives
- FreeBuff cloud workspace: /workspace/chats/7b6f3350b192c26765c6c45c
- Git worktree of the shared bare repo /workspace/repo.git
- Branch: recovery/tgg-graphics-studio-1deb130
- HEAD: fbbcb34b7074471cffe1b39a2d8e166b606e6477 (tree 81070e663f5c2c90c84b03c1f5f8cae6dce71c76)
- Fix commit: b37552967caea410dd81ac9f453c333c7a8369d5
- Engine commit: cd91ce3

## The fix, exactly
src/world/game/session.js
- 4642: async function openGate9Call(missionId)
- 4657: if (choice == null) return;   <- cancelled dialogue is not "deferred"
- 4682: hud.cancelDialogue?.();      <- start() cancels the open call before the scene swap

## Destination
GitHub tggm803sc/tggm-living-city (Kilo/Codex is on PR #1; it states the
full source import is outstanding). Its Pages workflow is fail-closed until
the real source + asset inventory are committed.

Do NOT push this project to tggm803sc/tggm main: origin/main is an unrelated
history (no src/world) and its Pages workflow deploys from main.

## Push (one command, once a credential exists)
git push origin fbbcb34b7074471cffe1b39a2d8e166b606e6477:refs/heads/recovery/tgg-graphics-studio-1deb130

Blocked today: the sandbox holds no Git credential.
  remote: No anonymous write access.
  fatal: Authentication failed for 'https://github.com/tggm803sc/tggm.git/'

## Files preserved here (unmodified, worktree clean)
- tgg-fbbcb34.bundle — verified complete history, sha256 in SHA256SUMS
- code-only-e46b33e..fbbcb34.patch — 194K, the four engine/fix commits without screenshots
- HEAD.sha

## Update 2026-12-01 (FORGE milestone)
- Transfer-time head was 13feb0e4543554ddb4314842d05f4ed68a4a647c, bundle sha256
  `56edab15071f71257b7c0a3cee9ef4064e590046505284d2a1e5eb19c85d14dd` — the digest
  recorded in the GitHub recovery record (PR #2, `commits.json`).
- Current head is 2ff4f797680695669cb69d2cdd230de9c95c45e4, and `tgg-HEAD.bundle` is
  regenerated with it: sha256 `29350feba020495de4e5c7661a08d0bc3bb5aef4f54879d84361afdf8250e21e`
  (see SHA256SUMS). The three recovered commits are unchanged in both bundles.
- Clean-clone proof at 13feb0e: npm ci ok, build ok, tests 1554 total / 1551 pass / 0 fail / 3 skipped
- Pull-request-only CI gate added: .github/workflows/ci.yml (no Pages deploy)

## Update 2026-12-01 — reconciliation, and head 8bc725d

FreeBuff head is now `8bc725d7deb12205209faca8a2b41c7e59d6dd43` on
`feat/tgg-world-freight-run` (parent `2ff4f79`).
`recovery/tgg-graphics-studio-1deb130` still stands at `2ff4f79`.

`tgg-HEAD.bundle` was re-cut with both refs; sha256
`29e942b36761ce8d6d27f3f5fff804df66fa360f0d3ca1e3a5a37330022f387b`, and
`git bundle verify` reports "The bundle records a complete history."

Import once a git credential exists:

```
git fetch tgg-HEAD.bundle 'refs/heads/*:refs/heads/tgg/*'
git push origin tgg/feat/tgg-world-freight-run:refs/heads/feat/tgg-world-freight-run
```

### What the two GitHub repositories actually contain (checked 2026-12-01)

| Repo | main | Contents |
| --- | --- | --- |
| `tggm803sc/tggm` | `4924f9f` | Unrelated superproject: `tgg-game3d/`, `tgg-app/`, `infra/`, `game/` — 350 files, no `src/world` |
| `tggm803sc/tggm-living-city` | `562d8ef` | Release contract, docs, verifier and Pages workflow only — no application source |

`tggm` main received `cd05999` (airport cargo mission foundation) and `4924f9f`
(player profile + cargo van) on 2026-12-01, both inside `tgg-game3d/`. Those
commits are **not** in this workspace, and this workspace's `src/` is **not** in
either repository. Nothing was overwritten in either direction, and the
unrelated histories were not merged.

A file-by-file connector push would publish a partial `src/world` tree whose
imports resolve nowhere, so it was not done. The bundle is still the only
complete transfer.

## Update 2026-12-01 — freight run moved into the airport, head `faf6ef7`

The Chapter 6 beats sent the player to the Neon Room marquee while the copy named
the Salt Flats counter and the air-cargo hall. The run was rebuilt inside
`scene-airport` instead: the district-staged promenade mission was deleted, and
the four legs now ride geometry the airport already builds — the cargo van at
curb three, crate 808 at the cargo shed, dock four of the Meridian air-cargo hall
(new: hall sign, canopy, freight staging, parked freighter) and the curb again.

The unused Maya gate went with it (`canStartMayaStory`, the stage machine,
`world.freight`): nothing claimed an unlock that no surface read. Completion is
the existing `progress.missionsCompleted`.

- Head: `faf6ef7ce53e2b0f3f6c795f67ed3f728878f686` on `feat/tgg-world-freight-run`
- `tgg-HEAD.bundle` re-cut with both refs, sha256
  `38c6c5f7f774ec93286532cc0ef662677b26cfa96cba6133d085309a446406f9`
  (`git bundle verify` → "The bundle records a complete history")
- Import proof: clean clone of the bundle lands on `faf6ef7` with the full tree
- Tests: `node --test test/world-cargo-freight.test.js` → 9/9; full `npm test`
  → 1563 pass / 0 fail; `npm run build` → exit 0
- Browser: played in the Cloud browser end to end (see
  `artifacts/freight-browser/report.json`), completion panel $900 / +10 rep /
  +320 XP, survives a reload, 390 px layout has no horizontal overflow

Integration branch and PR plan for `tggm-living-city`: `INTEGRATION-PLAN.md`.

## Update 2026-12-01 — heads `3e0afe4` and `8594d56`

- `3e0afe4` drops `scripts/verify-freight-browser.mjs`: it never ran end to end
  (local headless Chromium crashed the renderer at 1440 and the van would not
  drive under stepped ticks), so the freight evidence stays the recorded
  Cloud-browser run instead of a script that only looks like proof. The same
  commit removes `airCargoHall`'s unused `dock` handle and the crate leg's
  hardcoded coordinates (the scene already publishes them as its `pickup`).
- `8594d56` adds Chapter 7, Maya's room: gated on the saved completion of the
  freight run, played in Studio 808 on the room's own beats, with the
  artist/producer agreement kept as a story flag. 1,572 tests, 0 fail;
  `npm run build` exit 0.
- `tgg-HEAD.bundle` re-cut: sha256
  `21b83741ad8cb4d55fe2bb90cb4300f276e9ea19a460b7592eebf206f587d748`,
  `git bundle verify` → complete history, freight head `8594d56`.

## Update 2026-12-01 — head `bbaeae9`, Maya's invitation plays

Chapter 7's script was written in a shape the dialogue overlay does not read
(`text` lines, `branch.choices`), so the box opened with a speaker and no
words and the artist/producer pick never rendered. `bbaeae9` gives the
invitation the overlay's shape (`speakerId` + `line`, `branch.options` with a
`response`), pins the shape with a test, and gives Chapter 7 its own completion
card so the agreement it names comes from the save.

Played in the Cloud browser on the 3003 dev server, freight already complete:

- 7.1 opens with "Maya Osei / You drove the crate across the city…", pages
  through three lines, then renders both terms choices
- picking "Take the session as the artist" writes `maya-terms-artist` and the
  card reads it back: "Maya sets the tape running. You keep the master…",
  $250 / +6 rep / +140 XP, cash 2000 → 2250
- reload keeps cash 2250, `m7-01-the-room-answers` completed and the flag;
  replaying 7.1 pays nothing ("Replay — cash, reputation and XP were paid on
  your first clear")
- 7.2 builds the loop at the console (10 → 13 pads), Maya approves (41%
  density), Save session takes cash 2250 → 2670, rep 24 → 36, XP 460 → 840 and
  records the release "Room 808 — Take 1" at 92 BPM; reload keeps all of it
- evidence: `artifacts/ch7-01-desktop.png`, `artifacts/ch7-02-desktop.png`,
  `artifacts/ch7-01-mobile.png` (390 × 844, same invitation and choices)
- 1,573 tests pass, 0 fail; `npm run build` exit 0
- `tgg-HEAD.bundle` re-cut: sha256
  `c84909fa59f4c6d8e8a853bc242514f7b33434b081cb3c4dfe0536d257c1031c`,
  `git bundle verify` → complete history, clean bare clone lands on `bbaeae9`

Still open: Maya has no phone thread yet, and Chapter 8 is not started. No push
was attempted — the workspace still holds no Git credential.

## Update 2026-12-01 — head `d2a18cc`, Maya's phone and Chapter 8

- `d2a18cc` adds `src/world/maya-phone.js` (Maya's thread, read off the save and
  idempotent by message id) and `src/world/chapter-eight.js` (Chapter 8, "Name
  on It": the artist's Neon Room bill and the producer's Studio 808 side, one
  mission per Chapter 7 agreement, gated on the saved completion list).
- 1,588 tests, 0 fail; `npm run build` exit 0.
- Browser, 3003 dev server: Maya's thread reads back the artist agreement;
  7.1/7.2 unchanged; 8.1 played to the card ($600 / +12 / +300, `artist-bill-headline`),
  replay paid nothing; 8.2 played with the producer's agreement
  ($750 / +14 / +320, `producer-credit-shared`); reload kept cash, flags and the
  release; 390 px phone thread has no horizontal overflow.
- Evidence: `artifacts/ch8-maya-phone-desktop.png`, `artifacts/ch8-maya-phone-mobile.png`,
  `artifacts/ch8-artist-card-desktop.png`, `artifacts/ch8-producer-card-desktop.png`.
- `tgg-HEAD.bundle` re-cut: sha256
  `b771a5890bd180d3490fad965f5a39a55a0bcd2709f45bdc57a8f225d782371a`,
  complete history, clean bare clone lands on `d2a18cc`.

## Push-size diagnostic and the first GitHub write (2026-12-01)

The oversize theory does not hold: no file in any reachable history is over
50 MB (largest is a 13.1 MB character GLB), zero files exceed GitHub's 100 MB
limit, the pack is 46.93 MiB, the bundle is 41 MiB, and LFS is installed with
nothing tracked by it. `git ls-remote origin` works; `git push --dry-run`
stops at `fatal: could not read Username for 'https://github.com'`. **The push
fails on authentication, not size.**

The connected GitHub app has write access to `tggm803sc/tggm-living-city`, so
the integration branch now exists without a git credential:

- branch `feat/living-city-app` at `aa779f7ad567f3f6b4709e4ceed9b01257770aea`
  (verified through the API, base `main` at `562d8ef`)
- `handoff/SOURCE-IMPORT.md` records the source commit, the diagnostic table and
  the four remaining steps; `handoff/SHA256SUMS` and `handoff/HEAD.sha` carry
  the bundle digests

The application tree itself is not on that branch yet. Committing through the
API streams file content, and 58 MB (5.8 MB of text, 39 MB of assets) does not
fit in one action; it needs either a git credential (one bundle fetch, step 4
of `SOURCE-IMPORT.md`) or many API batches. `main` and `tggm` were not touched.

## Update 2026-12-01 — head `39344af`, the console, and the producer proof

- `d2a18cc` trimmed: `CHAPTER_EIGHT_ENTRY`, `chapterEightNext`,
  `chapterEightMissionFor` and `mayaThread` had no reader in `src` and are gone;
  the tests now use `chapterEightPath` and the phone's own `readPhone` row.
- Chapter 7 replayed as the producer in the browser from a freight-only save:
  the invitation's own choice wrote `maya-terms-producer`, 7.1 and 7.2 completed
  through their normal objectives (console loop, Maya's review, saved take), and
  the menu then offered **8.2 The Credit · Play** with **8.1 Locked**. Clicking
  Play started `m8-02-the-credit` at `m8-cut-the-side` in Studio 808.
- New TGG Studio console (`src/world/studio-console.js` +
  `game/studio-console-ui.js`): import a WAV/MP3/M4A/OGG beat, draw its envelope,
  play it, record a mic take over it, ride a five-preset chain (trim, low, high,
  compressor, room) live, bounce the mix offline to a 16-bit WAV, and save the
  session to Records. Entry: phone → Records → "Open the studio console".
- Browser, 3003: 8s stereo WAV imported and drawn (5,846 lit pixels), transport
  reached 0:01.9 then reset, Glue/Warm presets moved the graph, bounce produced a
  1.3 MB WAV download, "Save session" wrote a `status: 'session'` record with the
  Warm chain and no cash or reputation. The browser caught two real bugs: preset
  compressor thresholds clamped to 0 dB, and Save staying disabled for a
  beat-only session. 390 px has no horizontal overflow.
- Evidence: `artifacts/studio-console-desktop.png`,
  `artifacts/studio-console-mobile.png`.
- 1,597 tests, 0 fail; `npm run build` exit 0.

**Not verified:** microphone capture. The cloud browser has no microphone, so
`getUserMedia` is declined and the console reports it; the import, decode,
waveform and bounce paths are verified, the record path is not.

## Update 2026-12-01 — the record path is exercised

`mountStudioConsole` now takes an injectable `capture` and a `selfTest` flag, and
the console carries a **Self-test recording** button (also reachable as
`__TGG_WORLD__.debugStudioConsole({ selfTest: true })` under `#debug`). The test
feeds a `MediaStreamAudioDestinationNode` — a real `MediaStream` from the
console's own oscillator — through the same `MediaRecorder`, blob, decode, lane,
transport and bounce code a microphone uses; only the source differs.

Cloud browser result (`artifacts/studio-console-selftest.png`), 6/6 stages:

| Stage | Evidence |
| --- | --- |
| audio graph | 44100 Hz |
| capture stream → MediaRecorder | `audio/webm;codecs=opus` |
| chunks → decodeAudioData | 2.04 s take |
| take → vocal lane | 897 loud buckets of 900, waveform drawn |
| lane → transport through the chain | played 0.9 s |
| chain → offline WAV bounce | 351 kB, 2 channels |

"Save session" then wrote `recorded: true`, notes `Dry chain · vocal take
recorded · 2s`, and left cash and reputation untouched. `selfTestSummary` has a
unit test (10 in the file now); suite 1,598 pass / 0 fail; build exit 0.

**Still needs a real microphone on a real machine:** the OS permission prompt
and per-browser microphone picker, the actual device stream and its levels,
latency and echo/noise-suppression behaviour, the browser's real codec choice
(Safari records `audio/mp4`, not Opus), and what a human voice sounds like
through the chain. The synthetic device proves the pipeline, not the hardware.

## Update 2026-12-01 — the record path, simplified and unblocked

The self-test pass exposed two blockers in the normal path, both fixed:

- **Record was disabled until a beat was imported.** The button now starts
  enabled: a take with no beat is a normal thing to cut, and it also means a
  player with no file to hand can still check their microphone.
- **Import was a scripted click into a `pointer-events: none` input.** The
  control is now a `<label>` that owns the file input (real box, native picker,
  same file twice still fires), and a file can also be dropped on the beat lane.

The record path is one function: `recordTake({ getStream, durationMs })` —
stream in, MediaRecorder, encoded blob, decode, lane. The Record button passes
the microphone; the self-test passes a synthetic device. `state.capture`,
`autoStopMs`, `recordResolve` and `state.codec` are gone, and
`__STUDIO_CONSOLE__` only exists on `#debug`.

Browser re-check at 3003: record enabled at open, pressing it on a machine with
no microphone reported "No microphone found" and stayed usable; import drew the
waveform; self-test **5/5** with a beat loaded and no take (bounce 1,378 kB,
2 ch); Save session wrote `recorded: true` with cash unchanged. Suite 1,598
pass / 0 fail.

## Update 2026-12-01 — monitor, mic check, and one chain

- **Check mic** opens the device for four seconds, watches the meter and reports
  `Mic works · peak N% · <device>` or the reason it could not start. The device
  is handed back afterwards unless the monitor needs it.
- **Monitor** routes the same microphone source through the vocal bus, so the
  chain the take will use is the chain you hear. It is off by default and warns
  about headphones, and the device stays open while it is on.
- The microphone is now one owned resource: `openMic` / `closeMic`, with
  `releaseMicIfIdle()` deciding when it goes back to the OS. The record path no
  longer owns a stream at all.
- Simplification: the vocal chain is built once by `buildVocalChain` and used by
  both the live graph and the offline bounce, so the two cannot drift; the
  meter moved under the vocal waveform so the lane head stays on one row.

Verified with a synthetic device installed over `getUserMedia` in the page (the
harness lives in the browser, not in the console): check reported peak 25%,
monitor went on with the meter live at 40%, a 2.6 s take landed while monitoring,
the bounce came out 1.3 MB stereo, and the self-test stayed 5/5. With no device,
all three controls fail with "No microphone found" and reset.

## Update 2026-12-01 — the console releases, and Chapter 9 opens

**A bounce is a record now.** The console's "Save session" is gone, along with
`addStudioSession` and the parallel `releases` log it wrote. In its place the
console has a release sheet: a title, one of five genres, and a royalty path
(keep the master at 100%, or Northside at the signed rate). Confirming writes a
released master straight into `world.music` — the portfolio the phone's Records
tab, the label desk, the follow-up offer and the royalty ledger already read.
Nothing is paid at release time; the record earns from the next city day through
`settleReleaseDay`, so a replayed bounce cannot mint cash. The bounce signature
is the key, so the same take cannot be released twice. Genres carry a small
reach multiplier (0.92–1.12) so the choice means something.

**Chapter 9 — The Headline** (`ch9-the-headline`, two missions):
- `m9-01-the-headline` (artist, Neon Room): read the festival offer, play the
  headline set, then choose Crown's headline, an independent bill, or Keon on
  top (`festival-crown-headline` / `festival-independent-bill` /
  `festival-keon-headline`).
- `m9-02-the-executive-room` (producer, Studio 808): cut the house record, take
  Voss's call, then answer with the Crown desk, a collective, or an invoice
  (`producer-exec-crown` / `producer-collective` / `producer-hired-gun`).

Both are gated on the saved completion of their own Chapter 8 mission, not on a
flag. Chapter 8 and 9 now share one set of studio and venue handlers
(`CHAPTER_TALK_STEPS`, `CHAPTER_STUDIO_BRIEFS`, `CHAPTER_PERFORM_STEPS`) instead
of a second copy, and `onChapterChoice` routes by mission id.

Verified in the browser: a console bounce released as "Late Bus (Console)" —
Midtown rap, independent, 100% — appeared in `world.music` as a released master
with `eligibleFrom` the next day; both `m9-01` and `m9-02` start with their three
objectives and the right room prompt. Unit tests cover the release (8) and the
chapter (6), and the full suite is green.

## Update 2026-12-01 — the console beat actually runs

Two defects found by playing the chapters rather than reading them:

1. Chapter 9's six objectives had no `MISSION_EVENTS` entries, so the first
   beat of both missions could never complete — the mission would stand still
   with the player in the room. Mapped now, with a test that every Chapter 9
   objective answers an event.
2. The studio-console beat was dead: the refactor renamed the helper at its call
   site to `startChapterStudioSide` but the function definition itself was never
   replaced, so every E press threw a `ReferenceError` that the render loop
   swallowed — no dialogue, no sequencer, no console. A silent no-op patch. The
   generic `startChapterStudioSide(step, brief)` now exists, uses the shared
   `chapterTalkBusy` / `chapterBriefed` state, and serves both Chapter 8's and
   Chapter 9's producer missions.

Replayed to their completion cards in the browser: m9-01 (headline set, poster
branch, +900/+18/+380), m9-02 (house record, Voss's call, Crown desk recorded),
m8-02 (console cut, Otis's verdict, producer line) and m8-01 (bill, midnight
set, poster). The console release still paid $34 on the next city day.

Known gap, pre-existing and not fixed: `recordChapterEightChoice` does not stop a
second Chapter 8 decision on the same path, so a replayed chapter can hold two
`artist-bill-*` / `producer-*` flags and the completion card shows the first one
found rather than the door just chosen. Chapter 9 already enforces one door per
path; Chapter 8 should get the same guard.

## Update 2026-12-01 — one Chapter 8 door per path, and beats that cannot vanish

- `recordChapterEightChoice` now replaces the earlier answer on the same path
  instead of adding a second flag. A replayed chapter holds exactly one
  `artist-bill-*` or `producer-*` decision, and the completion card reads the
  door just chosen. Repeating the same answer is still a no-op, and the wrong
  path is still refused.
- The chapter room beats moved out of `session.js` into `src/world/chapter-rooms.js`
  as data (`CHAPTER_TALK_STEPS`, `CHAPTER_STUDIO_BRIEFS`, `CHAPTER_PERFORM_STEPS`,
  resolved by `chapterRoomHandler(beat)`). A test now walks every Chapter 8 and 9
  beat, checks it resolves to a handler whose script returns lines, that each beat
  answers a `MISSION_EVENTS` entry, and that every objective has a beat to open it.
- A second test reads `session.js` and fails if the session calls a
  `startChapter*` / `runChapter*` function it never defines, which is the exact
  shape of the console regression: renamed at the call site, missing at the
  definition, silent at runtime.

Full suite green, build clean.

## Update 2026-12-01 — Chapter 8 replays played to their cards, zips at `75e9cc3`

Both Chapter 8 missions were replayed through the real UI on the 3003 dev server
(`#debug` for the teleport/start hooks only; every beat, dialogue, choice and
card below is the normal handler).

**m8-02 The Credit** — the save already held `producer-fee` *and*
`producer-points` from before the guard. Replay: console brief → pads → "Play it
for Maya" ("Maya nods…") → "Save session" → Otis's verdict → producer line.
Clicking **Share the credit with Maya** left `producer-credit-shared` as the only
producer flag and the card read "The side is finished and Otis played it cold.
Shared credit: Maya's name on the line, and Otis in the room when it plays.",
row "Share the credit with Maya". Both earlier doors were cleared.

**m8-01 The Set That Sticks** — this save's agreement was `maya-terms-producer`,
so the artist door was closed and the poster could not have been answered. It was
reopened through the game's own terms dialogue: replaying 7.1 and choosing
"Take the session as the artist" writes `maya-terms-artist`. (That leaves both
terms flags in the save — `recordMayaTerms` is still first-answer-wins per flag,
a Chapter 7 wart this commit does not touch; `chapterEightPath` reads artist
first, so the artist chapter opens.) Then 8.1: bill → midnight set ("Play to the
room", "Close the set") → poster. The save held `artist-bill-support`; clicking
**Demand the headline and close the night** left `artist-bill-headline` alone and
the card read "The Neon Room stayed past one. Headline: your name on top, Nia
underneath, and a poster that will cost something later.", row "Demand the
headline and close the night". Cash stayed 6762 (replay pays nothing).

Evidence: `artifacts/ch8-producer-replay-card.png`,
`artifacts/ch8-artist-replay-card.png`.

### Packages rebuilt at `75e9cc3`

| Archive | Size | sha256 |
| --- | --- | --- |
| `tgg-world-75e9cc3.zip` | 389,293,591 B (372M) | `b3485da4ef365398be04bee38814b6fd184bd0167320a8e93cd4066d2c831121` |
| `tgg-world-source-75e9cc3.zip` | 117,248,826 B (112M) | `c81aac4daf6709119a8cda4e152af7b01c6a7fd6650092c685e8f5bb7f987e4d` |

Both exclude `node_modules`, `dist`, every `.git`, and the archives themselves;
the source archive also leaves out `artifacts/`, `.github/`, `tools/`,
`builder-server.mjs` and `.gitignore`. This build also drops `*.bundle` and the
nested `artifacts/handoff/living-city-export` repo from the full archive: they are
redundant copies of history (447M) and pushed the archive to 695M.

Checks run: `unzip -t` clean on both; extracting the **full** archive and running
`git diff --name-only 75e9cc3` reports **0** changed files; the **source**
archive differs in exactly its 18 excluded files and nothing else; extracting the
source archive and running `npm run build` exits 0 with the same
`dist/assets/main-Dl7aVhDa.js` as this workspace. The `f1ee213` pair was deleted.

No code changed in this step, so no new engine commit: the tree is still
`75e9cc3`.
