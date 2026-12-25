# Chester-first milestone: passenger depot pedestrian continuity

## Concrete existing gap
The original passenger platform's north step/apron and track stub extended into the already-authored Gadsden freight shed footprint. The existing Springsteen / Saluda sidewalk did not have a marked, surfaced west entrance to the Chester passenger platform. This patch fixes those two physical gaps without moving the established Chester boarding pad or touching any city beyond Chester.

- Keep Chester platform and boarding coordinates, passenger ride/timetable, other stations, main roads, existing Walnut crossing/freight depot and saves intact.
- Remove the Chester-only erroneous north approach; trim the platform north edge and local track stub so the passenger platform is physically clear of the freight building.
- Add a 2.4m wide, step-free game-space walkway from the existing Springsteen / Saluda sidewalk to the west passenger entrance, with bounded paving joints and original wayfinding signs. The route never crosses the passenger/freight tracks.
- Chester is the existing fictional compressed World map, not a new city, surveyed real-world routing or actual rail operation.

## Next Chester sequence (not completion claims)

1. Verify the existing Chester Main Street / Saluda / Pine / East 7th / School Road / West End street loop with a normal-input fresh disposable start from Family House, including marked intersections, parking and return. Existing #957-derived geometry is present; a broad continuous current-head route still needs review.
2. Link existing Chester Local bus stops to the Gadsden / Springsteen / passenger plaza pedestrian network where physically permitted. The current local bus services Main Street; a direct station-area transfer must be deliberately authored/tested, not assumed.
3. Complete Chester downtown/building audit: City Hall/courthouse, Second Spin and Studio 808 Annex, Dreamland, civic library/post/fire/medical, Market, school, and Springsteen exhibit already exist as game modules. Confirm each accessible entrance, actual visible building/facade, pedestrian curb/collision, and safe return; distinguish scenery-only buildings from playable interiors. No total-city coverage percentage.
4. Final Chester-only save/continue, rail crossing/train, bus, roads and pedestrian certification on keyboard/touch/controller, then actual Android and native Unreal port tests. Leave Rock Hill/Charlotte/new districts until Chester's agreed gate passes.

## Verification
`node --test test/chester-passenger-plaza.test.js test/passenger-rail.test.js test/chester-gadsden-depot.test.js` in `world/`. Hosted actual Chromium replay uses ordinary synthetic Xbox inputs from an isolated Springsteen sidewalk Continue checkpoint, boards the existing train, cancels before departure, returns to the same Chester sidewalk without debug teleporting during the walk, and checks the ordinary save sentinel. Actual browser proof is not a physical Xbox or phone certification.
