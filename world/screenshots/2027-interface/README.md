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
