# TGG Studio 808 original trim atlas (v1)

Eight reusable architectural bands: warm oak, walnut edge, charcoal felt, perforated absorber, brushed black steel, brass, painted wall trim, sealed concrete. Original procedural design, no external assets or paid services.

Generate from this folder: `python3 generate.py atlas` (NumPy + Pillow). Then `blender -b --python blender.py -- "$(pwd)"` generates the packed Blender material swatch scene and render. Output PNGs: basecolor (sRGB), tangent-space normal (+Y, linear), ORM (R ambient occlusion, G roughness, B metalness; linear); manifest records per-band UV bounds and SHA-256. 1024×1024 maps, 8 px edge bleed and horizontal repeat. For the first release use LOD/mips that stay within the padded bands or bake per-strip crops at distant levels to avoid cross-band bleeding. Three.js ORM channels match standard AO/roughness/metalness conventions; AO requires a suitable UV channel. Blender demo links roughness and metalness; AO stays separate for offline baking or engine lighting. Use UV bounds (bottom-left convention) rather than unrestricted V tiling. Preserve original building collisions and mesh topology when applying to working assets.

Asset authoring only, no runtime switches or career/save changes. Actual runtime visuals, frame performance, PC/Android review remain separate acceptance gates.

## Sectional and matching loveseat: optional lightweight assets

Generate original detail with `blender -b --python sectional.py -- out/sectional` and `blender -b --python rear_loveseat.py -- out/rear`. Repeat each command with `--lod1` to produce a separately saved `LOD1/` child directory, without overwriting the source-detail Blender project. The generated bevels use one segment instead of three; dimensions, all individual pieces, materials, and seat/collider manifests are shared. Use full detail close up and test LOD1 at normal gameplay camera distances before engine integration.

Run `python3 check-lod.py <full.glb> <LOD1.glb> <full-interaction.json> <LOD1-interaction.json>` for either asset. On original exports, Blender render plus GLB inspection measured 5,452 → 1,276 triangles (sectional) and 2,444 → 572 (loveseat), 76.6% fewer combined. All 42 named mesh pieces, four materials each, seven seat anchors and collider metadata remained intact, with zero per-piece bounding-box change and zero degenerate geometry/UV triangles. Solid PBR finishes, not a claim that UV density is matched for new textured materials. No in-game LOD switch or actual FPS claim.
