# Extended Carolinas cast (#1087)

The authored catalogue in `src/world/game/extended-carolinas-cast.js` contains the exact 36 fictional characters requested for the extended cast: 12 music and nightlife, 12 motorsport and highway, and 12 campus, sports, film and civic. The rows point to 21 existing in-game landmarks and venues across Chester, Rock Hill and Charlotte. They're separate from the core cast.

## Integration contract

- `EXTENDED_CAROLINAS_CAST`, `extendedCastById(id)`, and `extendedCastForScene(sceneId)` expose immutable authored rows. `anchorId` resolves to a declared scene, place ID and label; `station` is a **placement hint**, not a measured spawn. Chester's Second Spin and Studio 808 Annex use their own interior scenes; Charlotte venue interiors use `scene-venue-*`.
- `appearance` references existing body rigs and wardrobe/barber presets, with a unique accent. `idle` is a supported cast clip role; `idleActivity` describes the character's activity, not an already-authored animation.
- Each conversation has an original greeting, one optional offer, and a close choice. The existing world interaction router should use `X` to open dialogue and its modal router should use `B` to close without firing an interaction.
- The unique `extended:<character-id>:<mission-id>` is the persistence/repayment key. A runtime must dispatch `offer` to the appropriate activity and pay only after that activity's authoritative completion, exactly once. Reaching an anchor or hearing an offer never earns the metadata reward.

The catalogue alone is not a gameplay/placement release. Rows outside the pilot below do not spawn until a session integrates them. Each introduced spawn needs pavement and collider verification, protected clearance around the normal interactables, and LOD budgeting on Mobile Low. Dialogue/quests/rig variants still need linked runtime and disposable Chromium testing. The specified fictional characters do not imply any real person, event, or performer credit.

## Two-NPC runtime pilot

In the pilot integration only, two of the 36 are allowlisted in the existing cast actor/dialogue adapter. Other rows remain data-only.

| NPC | Commissioned ground | Existing action that earns the result |
| --- | --- | --- |
| Vickie Vinyl | Second Spin Records `(-1.83, 0, .10)`; left of the central aisle | After accepting the offer, read all three real crate notes. The crate picker supplies each valid distinct ID; no audio audition or purchase is implied. |
| Jalen Buckets | Chester Park paved approach `(55.05, .068, 20.65)` | Finish a fresh Chester 3v3 match with a measured pass and assist. A win, payment, or tournament round is not required. The cast completion and ordinary match receipt share a single save transaction. |

Both have a 1.15 m interaction radius. The actual Mobile Low scene-builder tests include the nearby core actors as collision proxies and trace walkable forward/return paths to Second Spin checkout, crates, practice desk and exit, plus the court tipoff and floor. The nearest existing prompt has a positive gap. The on-screen NPC uses the shared licensed 3D rig and accent/fallback; the row's modeled hair and wardrobe details remain art direction, not claims of a newly modeled hairstyle or real-world likeness.

Neither the offer nor cancellation grants a reward. Each completed encounter awards its configured XP and reputation exactly once without touching cash. Existing core cast progress is a separate save namespace; only one core or extended offer may be active at a time. The shared actor budget stays at four in a scene.
