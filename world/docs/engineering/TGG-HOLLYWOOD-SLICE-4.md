# Slice 4: Chester and West End Streetball

This is the isolated Slice 4 feature branch developed from main. It does not
merge past slices or publish to the production Pages site.

- Chester: walk to the park court northeast of the neighborhood's east road.
- West End: the court is across from West End Shops; TGG Boutique is on the shop side.
- Walk up to the marked entry spot and use Interact (E / touch ACT). Match
  controls are shown in the court view. Home attacks the left hoop.
- Career badges and court rep settle after a finished game only. Entering or
  abandoning a game cannot collect a reward. Temporary stamina/agility effects
  apply only to active on-foot free roam, not paused, story or driving time.
- The boutique equips original TGG colors into Jordan's current rig. It uses
  in-game reputation and music releases already available on main, without
  depending on the unmerged Slice 3 branch.

## Build and verify the portable version

Run `npm --prefix world ci`, install Chromium for the pinned Playwright package,
and run `world/scripts/verify-slice4-localhost.sh` on a clean Slice 4 branch.
The verification builds, packages and serves the extracted ZIP on 127.0.0.1.
The package uses a separate career storage key and requires Python 3 only to run
the included local server. On Windows extract into a new folder, launch
`Start Slice 4.cmd`, then open `http://127.0.0.1:43674/world.html`.
