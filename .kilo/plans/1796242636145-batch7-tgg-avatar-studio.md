# Batch 7: TGG Avatar Studio — Authored Humanoid Base + Procedural Customization

## Context

**Current State (Commit `a781436`):**
- Avatar Studio: 24 face rig controls, lidded eyes, sculpted lips, hair cards, skin detail maps (commit `8aa115f`)
- Identity system: 4 options (Casual Man CC0, Quaternius Male/Female, Studio 2026 procedural)
- Airport-to-Studio 808 loop: 5th leg implemented, career identity on phone (commit `a781436`)
- Tests: 1,666 pass, 0 fail, 3 skipped
- Build: PASS
- Bundle verification: PASS (12 GLB, 31 JPG, 3 HDR)
- PR #106: Open, draft, mergeable

**Decision Confirmed:** Option B — Authored humanoid base mesh + procedural customization via 24 control mapping.

---

## Workstream A — TGG Avatar Engine (Authored Humanoid Base)

### Goal
Prototype a production-quality humanoid GLB with UVs, skin materials, facial rig, hair geometry, and body deformation. Map 24 existing face controls to blendshapes/rig controls. Keep procedural Studio 2026 as fallback.

### Tasks

1. **Source/Author Humanoid Base Mesh**
   - Options:
     - License a production humanoid (Metahuman, Reallusion CC4, MakeHuman export, or commissioned)
     - Requirements: ~50-80k tris base, UV unwrapped, 4K→1K texture sets, ARKit-compatible facial rig (52 blendshapes), hair card system, skinned body with proper joint hierarchy
     - LODs: LOD0 (full), LOD1 (~50%), LOD2 (~25%), LOD3 (billboard/impostor)
   - Fallback: Enhanced procedural Studio 2026 (current) remains available

2. **Facial Rig Integration**
   - Map 24 controls → blendshape weights or joint rotations:
     - Jaw width/height → jawOpen, jawLeft/Right
     - Cheek/forehead/chin → cheekPuff, browInnerUp, mouthCornerPull, etc.
     - Eye spacing/size/angle → eyeWide, eyeSquint, eyeLookUp/Down/Left/Right
     - Nose (6 params) → noseSneer, noseWrinkler, etc.
     - Mouth (5 params) → mouthSmile, mouthFrown, mouthPucker, etc.
     - Ears (3 params) → earPull (custom)
     - Hairline → custom blendshape
   - Use ARKit 52 blendshape names as reference; create custom blendshapes where needed

3. **Hair System**
   - Hair cards (geometry strips with alpha) for realistic hair
   - Styles: crop, fade, buzz, crew, pixie, undercut, bob, lob, curls, waves, locs, braids, cornrows, ponytail, long straight/wavy/curly
   - Color via material parameter (not baked texture)
   - Facial hair: stubble, short beard, full beard, goatee, mustache, chin strap as separate card layers

4. **Clothing/Outfit System**
   - Skinned clothing (bound to body skeleton) for proper deformation
   - Outfit swap = GLB swap (like Quaternius) or material/geometry swap on shared rig
   - Categories: street, studio, stage, suit, punk, casual, formal
   - Accessories as separate skinned/parented objects

5. **LOD Pipeline**
   - LOD0: Full detail, 4K textures (PC High)
   - LOD1: 50% tris, 2K textures (PC Medium)
   - LOD2: 25% tris, 1K textures (Mobile High)
   - LOD3: 10% tris, 512px textures (Mobile Low)
   - Impostor for distant crowds

6. **GLB Export & Verification**
   - Export with Draco compression
   - Verify SHA-256, byte count, triangle budget
   - Add to `scripts/lib/asset-floors.json` census
   - Update `verify-pages-bundle.mjs` if new asset type

### Acceptance Criteria
- Authored humanoid GLB loads in Studio and world
- 24 face controls visibly change the authored mesh
- Hair cards render and swap correctly
- Clothing deforms with body
- LODs switch at correct distances
- Procedural fallback still works when authored asset fails
- All existing tests pass

---

## Workstream B — TGG Avatar Studio (UI/UX)

### Goal
Preserve all current controls, add multiple saved characters and wardrobe presets, ensure responsive 3D preview.

### Tasks

1. **Preserve Existing Controls** (from `8aa115f` + `a4fdf5c`)
   - Face: 24 sliders with real-time update
   - Body: 8 body types, height/build scales
   - Hair: 22 styles, 18 colors, facial hair
   - Clothing: outfits + 11 accessories
   - Lighting: 4 presets (studio, dramatic, soft, neon)
   - Animation preview: idle, walk, talk, perform
   - Undo/redo (50 steps), Randomize, Screenshot (1200×1600)
   - Mobile: pinch zoom, drag rotate, touch-friendly

2. **Saved Characters & Wardrobe**
   - Save/load multiple avatar profiles (localStorage key: `tgg-avatar:profiles:v1`)
   - Wardrobe: save multiple outfit combinations per character
   - Profile includes: all 24 face params, body, hair, clothing, accessories, identity
   - Quick-switch between saved characters in Studio

3. **Identity Integration**
   - Keep 4 identity options (Casual Man, Quaternius M/F, Studio 2026 procedural)
   - Authored humanoid = new 5th option or replaces Studio 2026 procedural
   - `applyIdentity` in `studio-sidebar.js` handles switch
   - Career/save data preserved via `applyAvatarToSave`

4. **Preview Enhancements**
   - RoomEnvironment probe (already in `8aa115f`)
   - Portrait framing (FOV 32, dist 3.55)
   - View buttons: front, 3/4, side, back, portrait
   - Real-time lighting preset switching

### Acceptance Criteria
- All current controls functional
- Multiple saved characters work
- Wardrobe presets save/load
- Identity switch preserves career
- Mobile touch works
- Screenshot captures authored mesh

---

## Workstream C — Living City Gameplay (Airport → Studio 808)

### Goal
Complete the Studio 808 handover mission as a playable loop.

### Tasks

1. **Studio 808 Interior Transition**
   - Van drives to loading bay (5th leg, implemented in `a781436`)
   - Hold E to hand over master
   - Interior transition: van → studio handover bay → Maya's room
   - Reuse existing studio interior and Maya's room (no duplicate locations)

2. **Master Delivery & Room Response**
   - Delivered master appears on desk
   - Maya's room reacts (dialogue, mission complete flag)
   - Career progression advances

3. **Playthrough Verification**
   - Full mission playthrough (not just unit tests)
   - Verify dialogue, transitions, save state
   - Test on PC and document Android blockers

### Acceptance Criteria
- Mission completes without console errors
- Save state persists across reload
- Career identity shows on phone
- No duplicate interior assets

---

## Workstream D — Quality & Performance

### Goal
Measure and optimize for PC High and Android Low.

### Targets

| Metric | PC High (1080p) | Mobile Low (720p) |
|--------|-----------------|-------------------|
| FPS | ≥ 60 | ≥ 30 |
| Draw calls | < 200 | < 100 |
| Triangles (player) | < 80k | < 25k |
| Texture memory | < 300 MB | < 150 MB |
| Frame time | < 16.6 ms | < 33.3 ms |

### Tasks
- Profile Studio scene and world scene
- Optimize mesh (decimation), materials (atlasing), textures (compression)
- Verify LOD switching distances
- Test on actual Android device (document device/model/OS)

### Acceptance Criteria
- Performance targets met on reference hardware
- Android test documented with device info
- No regression in visual quality at target settings

---

## Workstream E — Release Discipline

### Rules
- PR #106 stays **draft** until architecture review passes
- No merge without explicit authorization
- No deployment without live URL verification
- No Android claim without real device test (screenshots + device info)
- Reconcile branch head before each edit session
- Preserve JARVIS permissions and project boundaries
- Dante stays bible-only

---

## Technical Architecture

### Save/Load Flow (Unchanged)
```
Avatar Studio → preview object → onSave → applyAvatarToSave(save, avatar)
    → career save updated (cash, reputation, missions, releases preserved)
    → tgg-world:saves:v1 written
```

### Identity Contract (Unchanged)
```javascript
// 4 existing + 1 new (authored humanoid)
{
  id: 'tgg-humanoid-base',
  label: 'TGG Humanoid',
  kind: 'authored',
  faceRig: true,  // blendshapes + joint rig
  outfits: [...],
  file: 'identity/tgg-humanoid-base.glb',
  sha256: '...',
  bytes: ...,
  triangles: 65000, // LOD0
  lodFiles: ['tgg-humanoid-lod1.glb', 'tgg-humanoid-lod2.glb', 'tgg-humanoid-lod3.glb'],
  rig: 'Custom 68-joint + 52 blendshapes',
}
```

### Control Mapping (24 → Blendshapes)
| Control | Blendshape(s) | Notes |
|---------|--------------|-------|
| jawWidth | jawOpen, jawLeft, jawRight | Scale 0.8-1.2 |
| cheek | cheekPuff, cheekSuck | |
| foreheadWidth/Height | browInnerUp, browOuterUp | |
| chinWidth/Height | chinUp, chinDown | |
| eyeSpacing | eyeWide | |
| eyeSize | eyeSquint (inverse) | |
| eyeAngle | eyeLookUp/Down/Left/Right | |
| noseLength | noseSneer | |
| noseWidth | noseWrinkler | |
| noseBridgeWidth | custom | |
| noseTipWidth/Height | custom | |
| nostrilWidth | custom | |
| mouthWidth | mouthSmile, mouthFrown | |
| lipThickness | mouthPucker | |
| upperLipHeight | mouthUpperUp | |
| lowerLipHeight | mouthLowerDown | |
| smileWidth | mouthSmile | |
| earSize/Angle/Protrusion | custom (joint rotation) | |
| hairline | custom blendshape | |

---

## Risks & Mitigations

| Risk | Mitigation |
|------|------------|
| Authored humanoid licensing | Use CC0/royalty-free or commission original; verify license before commit |
| Blendshape mapping complexity | Start with 10 core controls, expand incrementally; procedural fallback always works |
| Hair card performance on mobile | LOD hair: fewer cards, simpler alpha at distance |
| Clothing deformation artifacts | Test each outfit on each body type; author corrective shapes |
| GLB size bloat | Draco compression; texture atlasing; separate LOD files |
| Android device unavailable | Document as blocker; CI runs headless tests only |

---

## Open Questions

1. **Humanoid source**: License existing (Metahuman/Reallusion) vs. commission original vs. enhance procedural to production quality?
2. **Hair system**: Cards (geometry) vs. strands (curves) vs. hybrid?
3. **Clothing**: Skinned swap (per-outfit GLB) vs. shared rig with material/geometry variants?
4. **Facial rig**: Blendshapes only vs. blendshapes + joint-based jaw/eyelids?
5. **Android test device**: Who provides / which cloud service?

---

## Immediate Next Steps

1. **Decision**: Choose humanoid base source (licensed CC0, commissioned, or procedural enhancement)
2. **Prototype**: Import candidate GLB, verify rig/blendshapes, test in Studio
3. **Map**: Implement 24→blendshape mapping for core controls
4. **Test**: Verify procedural fallback still works
5. **Parallel**: Continue Studio 808 playthrough verification

---

*Plan saved. Ready for implementation.*