# Chester 29706: Chapter 1 visual reconstruction

## What is geographically sourced

- The Chester road sample under `world/public/geo/chester.json` is a
  December 7, 2026 OpenStreetMap extract. See that file's provenance for
  the source, sampling bounds, license (ODbL 1.0), and Terrarium elevation credits.
  © OpenStreetMap contributors.
- The downtown junction shapes use that source; the transition from the
  fictional Stackhouse block and distance compression to fit the play space
  are authored. The 99 m spacing refers to the starting residential
  junctions (previously 36 m), not a global multiplier on surveyed streets.
- [South Carolina's Chester Historic District inventory](https://nationalregister.sc.gov/chester/S10817712006/index.htm)
  and the [National Register description](https://npgallery.nps.gov/NRHP/GetAsset/NRHP/72001203_text)
  document The Hill, Gadsden Street and the courthouse at 140 Main Street.
  The courthouse and storefront architecture in the game is an original
  interpretation. The courthouse's colonnade is a visual landmark, not an
  interior tour; business names are fictional.
- [South Carolina's road maintenance documentation](https://apps.sceis.sc.gov/SCContractWeb/contractDetail.do?contractNumber=4400024880&solicitNumber=5400014755)
  identifies J.A. Cochran Bypass from Saluda Street to Pinckney Street and
  the SC 9 interchange at I-77 Exit 65. The game preserves its existing
  regional route handoffs; a second Chester city interchange is not
  inferred. The snapshot does not contain a complete, named bypass
  centerline, so frontage scenery isn't a claim that the bypass was
  reproduced as a surveyed drivable route.

## Verification boundaries

Capture full game frames in isolated Chromium, and distinguish staged
cameras from ordinary-input play. The Chapter 1 test traverses the
bedroom–kitchen–front-door route and reloads into the same starter car.
Keep real saves, production deployment and Act II/III content unchanged.
