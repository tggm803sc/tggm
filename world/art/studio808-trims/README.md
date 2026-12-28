# TGG Studio 808 original trim atlas (v1)

Eight reusable architectural bands: warm oak, walnut edge, charcoal felt, perforated absorber, brushed black steel, brass, painted wall trim, sealed concrete. Original procedural design, no external assets or paid services.

Generate from this folder: `python3 generate.py atlas` (NumPy + Pillow). Then `blender -b --python blender.py -- "$(pwd)"` generates the packed Blender material swatch scene and render. Output PNGs: basecolor (sRGB), tangent-space normal (+Y, linear), ORM (R ambient occlusion, G roughness, B metalness; linear); manifest records per-band UV bounds and SHA-256. 1024×1024 maps, 8 px edge bleed and horizontal repeat. For the first release use LOD/mips that stay within the padded bands or bake per-strip crops at distant levels to avoid cross-band bleeding. Three.js ORM channels match standard AO/roughness/metalness conventions; AO requires a suitable UV channel. Blender demo links roughness and metalness; AO stays separate for offline baking or engine lighting. Use UV bounds (bottom-left convention) rather than unrestricted V tiling. Preserve original building collisions and mesh topology when applying to working assets.

Asset authoring only, no runtime switches or career/save changes. Actual runtime visuals, frame performance, PC/Android review remain separate acceptance gates.
