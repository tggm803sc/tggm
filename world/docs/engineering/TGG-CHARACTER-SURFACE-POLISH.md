# Character surface polish (#1071)

This is a targeted pass on the active, approved Casual Man player rig, four
near-distance modular district outfits, and the editable procedural avatar. It
does not replace the household's authored characters or the inexpensive distant
street proxy. The avatar's identity, movement and wardrobe selection keep their
existing paths. No recording, camera, personal likeness or additional service is
needed.

- **Jordan in the active career:** the existing licensed clothing shader adds
  lightly defined face planes, less uniform shine, a jacket seam and a sneaker
  welt in bind space. The shader masks apply only to the known Casual Man fit.
- **Near district cast:** each opted-in GLB material receives a role-specific
  finish for skin, eyes, brows, hair, cloth or shoes. A bounded cheek/jaw
  adjustment and normal smoothing reuse existing vertices. Variants are cached
  per source geometry/material; authored texture references, joints, weights,
  UVs and draw topology are retained. Other figures use their existing paths.
- **Editable avatar:** loc and braid caps and their tone are part of the same
  bounded mesh. The procedural likeness keeps its current sculpt sliders/
  animation and uses the selected footwear palette for the toe and heel panels.

Focused verification:
```
node --test world/test/cast-visual-overhaul.test.js
```

For paired evidence, build both baseline and candidate with
`VITE_TGG_FAMILY_HOUSE_QA=1` and point
`world/scripts/capture-runtime-avatar-polish.mjs <loopback-world.html> <label> <output>`
at each in turn. The harness uses ordinary Continue on a disposable fixture,
stages the same camera/daylight, requires the active licensed rig and near
authored host, and checks that an ordinary-save sentinel does not change.
This is a targeted rendered reference, not a walking/animation soak or a
physical mobile-device test.
