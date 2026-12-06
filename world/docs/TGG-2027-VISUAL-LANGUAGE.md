# TGG 2027 Visual Language — first implementation

Scope: world main menu, character creation, avatar studio, production workspace. This is a UI redesign, **not** an assertion that 2027-quality characters, rigs, textures, animation, environments or lighting have been delivered.

## Direction
- Cinematic indigo, slate-blue and restrained ice-blue, with larger editorial type and a coherent accessible focus ring.
- A visibly dominant 3D avatar showcase, using the **existing** model renderer, identity choices and save contracts.
- High-contrast cards, spacious inputs and large touch targets; simplified dashboard navigation on narrow screens.
- Do not replace gameplay rendering, mission saves, imported production-pack schema, or Unreal/browser separation.
- Children, infant rigs, elders and animal household systems require a *separate* approved rig/data/animation build, and are not represented as complete in this redesign.

## Acceptance
1. Run world build and existing world/game-studio tests.
2. Browser smoke check main menu, Create Avatar, back/forward, randomize (name preserved), three-dimensional turn controls, studio open/save, import/export/reload at 390px and 1280px.
3. Verify no horizontal scrolling, no clipped primary action, no canvas covering input, and reduced-motion focus states.
4. Capture desktop and Pixel 7 screenshots of all major screens before deploy.
5. Deploy only after PR CI is green and live preview manually checked.

CSS is deliberately isolated into `world/src/world/visual-2027.css` and `world/game-studio/visual-2027.css` to allow rollback without perturbing the established gameplay styles.
