# TGG World 2027 — interface captures

Every `before-*` image is the running build at the branch point before this
pass (`1406462e`); every `after-*` image is the same flow on the finished
branch. They were captured with Playwright against the Vite dev server at
1440×900 (mobile frames at 390×844), not mocked up.

| Flow | Before | After |
| --- | --- | --- |
| Loading / boot | `before-loading.png` | `after-loading.png` |
| Phone | `before-phone.png` | `after-phone.png` |
| Life & World | `before-life-world.png` | `after-life-world.png` |
| Cinematic dialogue | `before-dialogue.png` | `after-dialogue.png` |
| Mission results | `before-mission-complete.png` | `after-mission-complete.png` |
| Pause | `before-pause.png` | `after-pause.png` |

New surfaces with no prior screen: `after-world-map.png`,
`after-inventory.png`, `after-career-select.png`, `after-settings.png`,
`after-world-map-mobile.png`, `after-phone-mobile.png`. The menu, character
creator and showroom are included for a complete view of the pass.

The dialogue and mission-results frames were opened through the HUD's own
public methods (`hud.playDialogue`, `hud.showComplete`) with a real save, so
their content is live data; the mission itself was not replayed for the shot.
Street frames are dark under SwiftShader because the canvas does not finish
its first frame there; the menus sit over a blurred live frame.

## Batch 2 — Studio 808, the Atlas universes and the opening

Every `b2-*` image is the running build on
`feat/world-studio-atlas-cinematics-2027` (cut from `5c0cb838`), captured with
Playwright against the Vite dev server at 1440×900 and 390×844 at DPR 2. No
mock, no static fixture: a real career is created through the character studio
and the showroom before any of these screens exist.

| Screen | Desktop | Mobile |
| --- | --- | --- |
| Main menu | `b2-menu-desktop.png` | `b2-menu-mobile.png` |
| Character studio | `b2-creator-desktop.png` | `b2-creator-mobile.png` |
| Vehicle showroom | `b2-showroom-desktop.png` | `b2-showroom-mobile.png` |
| Gameplay HUD | `b2-hud-desktop.png` | `b2-hud-mobile.png` |
| Pause menu | `b2-pause-desktop.png` | `b2-pause-mobile.png` |
| Opening cinematic (new) | `b2-opening-desktop.png` | `b2-opening-mobile.png` |
| Studio 808 control room (new) | `b2-studio-desktop.png` | `b2-studio-mobile.png` |
| Game Universe selection (new) | `b2-atlas-universes-desktop.png` | `b2-atlas-universes-mobile.png` |
| Atlas realm shelf (redesigned) | `b2-atlas-realms-desktop.png` | `b2-atlas-realms-mobile.png` |

Findings from the inspection that were fixed in the same branch:

- The pause menu on a phone stacked two nested scroll areas, so the nav was
  clipped to one visible row and the session card rode over it. The panel is
  now the single scroll container (`pause-2027.css`, ≤860px).
- The studio console's sticky footer covered the rack on a phone; the footer is
  back in flow.
- The opening's 130px title line was laid out with the right box and colour and
  never reached pixels under a software renderer; the entrance now animates
  opacity only (`opening-2027.css`).
- The Atlas stylesheet initially dropped `position: fixed`, which put the book
  in page flow under the pause overlay. Restored.

Continue story was driven from the redesigned pause menu with the HUD read
before and after: the click reaches `session.phoneAction('continueStory')` and
returns that system's own answer. On a career one minute old the answer is the
guidance line "Keep living your story. Finish Moving Day and set up 2B…", which
is correct — the first story offer needs Moving Day complete and a set-up 2B,
and a new life starts with $1,100 against a $1,720 lease. The success branch
(mission hand-off) was **not** reproduced in the browser; it is covered by
`world-story-journey.test.js`.

## Batch 3 — interactive experience

Batch 3 turns the batch-2 surfaces into working systems. Captured with
`world/scripts/capture-batch3-2027.mjs` against `http://127.0.0.1:5173/world.html`
(Chrome, 1440×900 unless noted), on a fresh career created through the menu.

| Surface | Shot |
| --- | --- |
| Production card through the cinematic engine | `b3-credits-desktop.png` |
| Opening, now a preset on the same engine | `b3-opening-engine-desktop.png` |
| Cinematic timeline editor | `b3-timeline-editor-desktop.png` |
| First Key leasing path in Life & World | `b3-first-key-desktop.png` |
| Universe selector under keyboard/D-pad focus | `b3-universe-keyboard-desktop.png` |
| Enter on the focused Atlas door | `b3-universe-enter-desktop.png` |

What the run actually measured, not what it was meant to do:

- The engine player built `2 shots · 4.6s` for the production card and `5 shots`
  for the opening; the editor listed the same `2 shots · 4.6s` and edited the
  timeline the player plays (`world-cinematics.test.js` covers the model).
- ArrowRight moved focus from `Universe 01 · the living` to
  `Universe 02 · the mythic`, and Enter opened the Atlas (`.w-mystic-grid`
  present, header read `0 of 17 Realm Seals carried`).
- The First Key panel is visible where the player leases, with the measured CTA
  `Sign 2B under First Key · $0 at signing`; the paid lease buttons are unchanged.

Limitations recorded for the next batch:

- The phone-viewport capture of the new player and editor did not complete: the
  mobile career hand-off stops before the showroom with this harness, so the
  script records `captured: false` rather than claiming a mobile pass. The batch-2
  opening shot (`b2-opening-mobile.png`) still covers the previous player.
- Voice-over is opt-in `speechSynthesis` (no recorded VO assets exist) and was not
  exercised in the browser.
- Mission intro and completion timelines exist as engine presets (validated by
  test) but are not auto-played, because the scene card and results card already
  present those beats; playing both would double the cards.

## Batch 4 — mobile hand-off and the studio desk

The phone career hand-off was **not** a broken flow. A DOM probe at every step
(`world/scripts/probe-mobile-handoff.mjs`) showed the creator footer holding a
working, enabled `Continue`: the career cards are step five of six and a confirm
step follows, so a harness that waited for `Start career` after the cards timed
out on a button that was never on screen. The capture harness now advances through
the footer's own primary CTA until the showroom appears, and the phone run reaches
the world the same way the desktop run does.

| Surface | Desktop | Phone (390×844) |
| --- | --- | --- |
| Production card through the engine | `b3-credits-desktop.png` | `b3-credits-mobile.png` |
| Cinematic timeline editor | `b3-timeline-editor-desktop.png` | `b3-timeline-editor-mobile.png` |
| Studio 808 console | `b4-studio-console-desktop.png` | not captured |
| 432 Hz selected on the desk | `b4-studio-tuning-desktop.png` | not captured |
| Session saved to the desk book | `b4-studio-session-desktop.png` | not captured |

Measured, not assumed:

- The phone editor opened at 390 px with the same `2 shots · 4.6s` timeline the
  desktop run showed.
- The desk's tuning control reported `440 Hz` before the click and `432 Hz` after,
  with the line "A softer A: 1.8% slower and lower across the whole desk."
- `Save session` wrote one session and the desk list grew from the placeholder to
  two entries: "Saved “Studio 808 — Session” · 92 BPM · 432 Hz."

Defect found by the run and fixed here: with the Atlas still open behind it, the
console was painted on top but a real pointer hit the Atlas card
(`document.elementFromPoint` at the tuning button returned `w-mystic-card`). The
console now closes any cinematic, Atlas or timeline editor left open when it
mounts; the same hit test then returned `BUTTON.w-console-tune` and a real mouse
click selected 432 Hz (`world/scripts/probe-studio-stack.mjs`).

Studio 808 work in this batch:

- **Tuning** — 440 Hz or 432 Hz, applied as a real varispeed to the beat and the
  vocal, with the offline bounce rendering a longer buffer so the tail survives.
  The panel states what it costs in time instead of pretending a sample retunes
  for free.
- **Session book** — `Save session` writes title, tempo, tuning, chain, notes and
  duration to `world.studio.sessions` (cap 8, newest first, same id replaces). The
  console reopens onto the newest session's desk and `Open session…` restores any
  kept one. No audio is stored: a career file holds no samples, and the panel says
  so.
- Release and royalties already existed (`publishConsoleMaster` → release ledger →
  `settleReleaseDay` → career rewards) and are unchanged.

Not done, and not claimed: a phone capture of the studio console itself (the phone
capture stops after the editor), and a phone skip-tap on a cutscene driven by the
harness. The suite after this batch: **2245 tests, 2242 pass, 0 fail, 3 skipped**;
`npm --prefix world run build` exits 0.
