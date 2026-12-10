# World 2027 — detailed architecture layer

The real-geography city used to be correct and flat: `geo/buildings.js` extrudes
an OpenStreetMap footprint to its tagged height and merges it into three bands.
That is the right massing and the wrong street. This layer adds the buildings a
player can walk up to.

Read `src/world/geo/architecture.js` for the generator, `docs/ARCHITECTURE-2027.md`
in the branch for the full contract. Push test placeholder — replaced by the
local branch document.
