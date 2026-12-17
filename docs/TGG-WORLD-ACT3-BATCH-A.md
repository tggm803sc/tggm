# TGG World · Act III Batch A
## Hollywood, distribution and the Crownlight Music Awards

Open **Phone → Hollywood** in free roam while on foot. These are optional additions
to the existing career. Everything runs in the game and uses the existing save slot
and career wallet. No real distribution, travel or purchase takes place.

### Hollywood Hills estate

Review and confirm the $12,000 career-credit deed. It purchases the house once.
Use the existing CLT tour to Los Angeles; at the LA hub, take the private transfer
from the estate kiosk or the Hollywood phone app. The house and pool terrace are
part of the same walkable scene. Open their separate Build/Buy Pro editors at the
layout stations or in the phone. Edits use the existing layout validation,
doorway clearance, swatches and wallet checks.

The Platinum Wall lists up to six of the career’s released A/S masters with a
score of at least 90% and at least $250 gross royalties. The phone also lists the
earned plaque titles when inside. At the marked helipad, take the return transfer
to the same tour stop without advancing or restarting the itinerary. Continue
restores a saved estate position only for a valid deed and an active LA tour.

### Executive boardroom

Atlas House Distribution negotiates up to three counteroffers once the career
has a finished master scored 60% or higher. Adjust the artist's royalty share,
creative approval and the fictional advance; read the counterparty’s written
response and review the exact agreement before signing. Staying 100% independent
under Tru Go Getta Records is also a deliberate, confirmed choice.

Atlas House is a distribution license, not a transfer of master ownership. A
signed advance is credited once and recouped only from new Atlas House royalties;
old releases and Northside terms remain unchanged. Release a master from the
boardroom, the release desk or the studio console. Creative approval constrains
which masters can be distributed through Atlas House; it does not block independent
releases.

### Crownlight Music Awards

A career with a charting release from the current in-game year can enter. Walk the
three stops of the red carpet, choose a real released master from your chart,
perform six live cues with Enter or touch, and give a short live acceptance.

Best New Artist uses a top-five chart rank and at least 85 chart points and can be
won only once. Album of the Year uses a top-three lead and at least 90 points on
average across three charting releases from the current year. TGG World does not
have a separate album-object model, so the gala uses those three real masters as
the player's collection. At least three headline cues must land for an eligible
nomination to win. The receipt is saved once per 365-game-day career year. Leaving
before acceptance does not settle the ceremony.

### Verification

From `world`:

- `npm test` runs the complete World suite.
- `VITE_TGG_ACT2_QA=1 npm run build` makes a disposable career QA build.
- Serve that build on loopback and run
  `node scripts/check-act3-hollywood.mjs http://127.0.0.1:43671/world.html evidence`.
  The test uses desktop and emulated portrait Chromium, isolated career profiles,
  and no public services. It is not a physical Android performance certification.
