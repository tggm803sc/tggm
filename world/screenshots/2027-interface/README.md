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
