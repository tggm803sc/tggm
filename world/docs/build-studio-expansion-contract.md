# TGG Build Studio 2027 — expansion contract

This extends the official World browser runtime, not a second game. Existing purchased IDs remain valid. The initial release has 120 built-in starter kits (12 finish themes × 10 original procedural furniture forms; two finishes per kit), plus the four original catalog items. It is not 120 independent DLC installers or 240 unique high-poly meshes.

## Current slice
- Catalog search, category and collection filters, expandable eight/24-item pages.
- Mouse/touch pointer drag onto the existing 2B floor-plan grid; select/place remains the keyboard and small-screen fallback.
- Same lease, cash, collision validator, smart seating slots and career save owner as Build/Buy.
- Original mesh forms: chair, stool, side table, sofa, desk, compact bed, bookcase, dresser, planter and bench.
- The bed is placeable furniture; interactive sleeping is not implemented by this catalog patch.

## Next construction layers (not implemented here)
1. Versioned property/lot schema with tile floors, edge walls, height and levels. Door/window openings refer to their host wall; wall collision and render geometry use the same opening intervals. Reject overlaps and disconnected exits.
2. Data-only surface material library: wood, tile, carpet, masonry, paint, wallpaper; authored PBR maps where licensed, procedural fallback otherwise. Apply finishes by floor tile or wall face, with undo/redo and the existing wallet.
3. Owned-lot access and live validation. Keep authored story interiors intact; expand player-controlled areas separately. Add 3D raycast ghost preview, camera orbit, room selection, move/delete, safe route and object slot clearance.
4. Pack manifest installation/enablement with stable IDs, version compatibility, checksums, dependency validation and safe missing-pack placeholders. Reuse existing TGG asset library tooling for authored GLB/material assets; do not permit scripts in imported data.
5. Shared portable catalog IDs and dimensions in metres; Unreal adapter converts to centimetres and maps original meshes/materials to its asset system. No claim of an existing Unreal port.

## Art direction
Readable life-sim building tools, detailed open-world environments, lifelike avatars and original TGG identity. Improve silhouette, bevels, PBR material response, lighting, clothing and skeletal animation; use mobile LODs, instancing/batching, texture atlases and bounded draw calls. The initial procedural forms are placeholders for richer original models, not a claim of GTA or NBA 2K graphical parity.

## Acceptance
Full world tests/build, real browser buy/place/move/rotate/save/reload/sell, invalid placement, keyboard and touch flows, screenshot comparison, and physical Android frame-time measurements. Do not report the draft as a shipped expansion release before acceptance.
