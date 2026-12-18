# Chester street-network continuity
This is a Chester scene patch, not a remap of Interstate approaches or Charlotte.
The imported historic street excerpt keeps its original source and projection;
the signed connecting pieces added here are shorter gameplay adapters, not claims
about the location of real streets or traffic controls.

* Main Street's west end turns down Saluda / West End into the neighborhood loop.
  Pine, East 7th and School Road now meet the southern collector. The Woods Ferry
  driveway keeps its pedestrian entrance but now also returns to the collector.
* The clipped Gadsden, Pinckney, York/Saluda and Hudson arms join the downtown
  network. Existing courthouse roads and story entrances are not relocated.
* Both Cochran Bypass end junctions close the loop and keep the existing
  Lancaster Highway lanes and Palmetto businesses fixed. The town-facing
  pedestrian shoulder reaches the bypass without putting raised concrete across
  the SC-9 travel lanes.
* The connected world still instantiates downtown, the courthouse, and the bypass
  with ordinary Free Roam. Chester alone gets the longer visibility envelope.
  Brick, stone, clapboard, roof and bounded glazing batches also dress the
  distant geographic silhouettes; Mobile Low doesn't allocate individual
  render objects for each window.

Run `node --test test/chester-connected-streets.test.js test/chester-horizon-materials.test.js`
from `world/` to sample the new swept lane centers and verify texture/visibility
budgets. For the real-input route, start the local QA build with
`VITE_TGG_FAMILY_HOUSE_QA=1` and run
`node scripts/verify-chester-drive.mjs http://127.0.0.1:4173/world.html /tmp/chester-proof`.
The route starts from a disposable garage-seat Continue checkpoint only. It has
no production address or regular career dependency.
