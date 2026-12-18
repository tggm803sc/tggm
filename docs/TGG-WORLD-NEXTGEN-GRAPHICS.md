# TGG World · Nextgen graphics profiles

The renderer is Three.js WebGL, not RTX hardware ray tracing. The update improves
desktop materials, localized lighting and an opt-in reflection/lens pipeline
without adding textures, render passes or scene dressing to Mobile Low.

- **High / Ultra:** Use the existing quality profiles for sharper masonry,
  painted facades, oak and marble apartment floors, and metallic car clearcoat.
  Repeating procedural detail looks crisp at high output resolutions; the
  bounded tiles are 512px on High and up to 1024px on Ultra, not unique 4K
  files. Authored facade signage and atlas colors are preserved. Shared detail
  tiles are released on downgrade or scene disposal.
- **Wet nights:** Near Studio Row and the existing Uptown clubs, Studio 808,
  and I-77 Exit 78, local emissive strips and soft light streaks highlight the
  environment. Outdoor asphalt responds to the existing weather; Studio 808
  has a polished dry floor, not indoor rain. The separate Exit 78 time trial
  also has a desktop night treatment. No street route or collision changed.
- **Realistic lighting:** Enable in Phone Settings or Display Settings to
  permit selective screen-space reflections on supported desktop WebGL2
  hardware. Only authored wet road or polished-floor receivers get SSR.
  Auxiliary buffers are capped at 384px on the long side and disappear on
  profile downgrade, dry pavement, or rendering pressure. Off-screen objects
  still rely on existing environment probes.
- **Subtle bloom / Cinematic depth of field:** Separate switches under
  Display Settings and the phone. Existing bloom is tuned on desktop for
  restrained halos around bright lenses. Depth of field is off by default;
  it borrows the existing desktop depth buffer on supported cinematic views.
  Reduced Motion, unsupported hardware or a low render budget disables that pass.

The hosted test runs the real World entry on desktop and 390×844 portrait, and
separate real-WebGL scenes compare SSR, depth and bloom pixels. Software
Chromium validates shaders and the game's fallback branches. It does not
certify RTX hardware, physical Android frame rate, or visual quality on every GPU.
