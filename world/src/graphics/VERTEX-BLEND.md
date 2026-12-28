# TGG vertex blend prototype
Original procedural one-material road / sidewalk transition source. No imported assets.
- COLOR_0 RGBA channels: asphalt, concrete, soil, wear; normalized 2–4 layers, fallback R if all zero. Color blends in linear space, roughness linearly, normals normalized. This sample uses world Y-up normal directions; engine shader must transform normals into the correct space.
- World-coordinate seam/brush functions never change collision positions or index topology. Studio wear can use the fourth channel; trim sheet UVs are independent, future combined material should keep one draw and use the same UVs.
- Authoring demo GLB contains raw weights; generic glTF viewers may display channel colors incorrectly as surface colors. TV/mobile fallback GLB contains baked linear RGB and normals with opaque single material and fixed roughness. Do not present fallback as dynamic PBR.
- Source is intentionally not wired into the live game, Three.js shader or native Unreal. Next step: an isolated MeshStandardMaterial/Unreal material graph with normalized VertexColor weights and trim-sheet samples; compare a one-mesh viewport and actual shader performance before integration.
- Run `node --test world/src/graphics/vertex-blend.test.mjs`. Artifact generator exports deterministic GLB bytes, no writes unless explicitly saved.
