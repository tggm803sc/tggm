# TGG Creative Universe → Unreal profile handoff, v1

The browser download is named `tgg-universe-profile.json`. It runs only after the user selects the export button, in a temporary browser Blob. No app adds the file to `world/public`, the original career file, a device outside the browser, GitHub, or production. A downloaded file carries the optional face geometry sliders the user chose to apply, so still share it only with the intended recipient. It does not contain a name, account or avatar identity ID, raw photo, photo path, URL, face landmarks, texture, mesh, license plate, wallet, progression, credential, or timestamp.

## Wire format

The exact top-level keys are `format` (string `tgg-universe-profile`), `version` (integer `1`), `appearance`, `outfit`, and `garage`. JSON is UTF-8, at most 16 KiB. Accept no unknown keys. The UA exporter and format validator are `buildUniverseProfile` and `validateUniverseProfile` in `world/src/world/universe-profile-export.js`. The validator is a reference for future import code, not evidence that the Unreal project accepts the file.

| JSON field | Consumer |
| --- | --- |
| `appearance.faceRig` | Existing browser `FACE_RIG_CONTROLS`: finite dimensionless values, clipped to each defined bound and quantized to 0.01. Default is neutral 1.0 except `hairline` (0). These are game parameters, not recorded geometry or universal MetaHuman values. |
| `appearance.styleIds` | Nullable catalog IDs for the intentionally chosen body, face, eyes, brow, facial hair, skin tone/finish, hair and hair color. These are authored cosmetic choices, never raw photo colors, identities or inferred demographic labels. |
| `outfit.presetId`, `modularId`, `accessoryId` | Null or a literal browser catalogue ID. Match through an editor-owned allowlist to cooked wardrobe/data assets; no incoming asset paths. |
| `outfit.equipped` | Equipped `top`, `chain`, `sneakers`, `hat`, `hair`, `hairColor` from the curated Drip catalogue only. |
| `garage.vehicles` | Up to 64 unique known owned model IDs, each with nullable catalog `paintId`, `rimId`, and `tuneId`. Map each known model to a cooked vehicle definition, then resolve its supported cosmetic IDs and tune; the file is not vehicle ownership authority or a tuning script. |
| `garage.activeModelId` | Null or an ID already present in the exported vehicles. This is a suggested preview selection, never a command to spawn or unlock in a production save. |

## Proposed Unreal preview adapter (not installed)

The checked-in `game/unreal/TGGWorldReboot` is a real Unreal project. However, its `ATGGRebootCharacter::HeadVisual` is a `UStaticMeshComponent` with a static sphere in the current native character implementation. It has no skeletal morph targets for these sliders. Existing `TGG.Creator.Preview` consumes a different `TGGGameCreator-v1` document with a `project` object. Do not send this v1 appearance payload to that command or overwrite any Unreal save.

1. Use a separate, manually chosen file in an explicit editor preview tool. Check byte limit, exact format/version, enum IDs and shape first; resolve all asset IDs through editor-owned lookup tables (by slot, not by arbitrary soft paths from JSON). Show unresolved entries rather than guessing or using network fetches.
2. Use a rigged preview head with the following **proposed**, explicitly authored morph target names. For ratios centered at 1, use a negative and positive target: `<stem>_Neg`, `<stem>_Pos`. For `x<1`, use `(1-x)/(1-min)` on Neg and zero on Pos; for `x>1`, use `(x-1)/(max-1)` on Pos and zero on Neg. Reset both for 1.0. Apply hairline directly to its unsigned target `TGG_Hairline` once a fitted scalp rig supports it.
3. Use the preview instance only; inspect both extreme and neutral meshes plus every wardrobe slot and vehicle models before a separately authorized persistence feature. A nonexistent target or unverified vehicle definition should be reported as unavailable. There is no current Windows/UE runtime claim.

| Sliders in `appearance.faceRig` | Proposed target stems in the same order |
| --- | --- |
| jawWidth, cheek, foreheadWidth, foreheadHeight, chinWidth, chinHeight | TGG_JawWidth, TGG_Cheek, TGG_ForeheadWidth, TGG_ForeheadHeight, TGG_ChinWidth, TGG_ChinHeight |
| eyeSpacing, eyeSize, eyeAngle | TGG_EyeSpacing, TGG_EyeSize, TGG_EyeAngle |
| noseLength, noseWidth, noseBridgeWidth, noseTipWidth, noseTipHeight, nostrilWidth | TGG_NoseLength, TGG_NoseWidth, TGG_NoseBridgeWidth, TGG_NoseTipWidth, TGG_NoseTipHeight, TGG_NostrilWidth |
| mouthWidth, lipThickness, upperLipHeight, lowerLipHeight, smileWidth | TGG_MouthWidth, TGG_LipThickness, TGG_UpperLipHeight, TGG_LowerLipHeight, TGG_SmileWidth |
| earSize, earAngle, earProtrusion | TGG_EarSize, TGG_EarAngle, TGG_EarProtrusion |
| hairline | TGG_Hairline (unsigned) |

Run the focused synthetic checks from `world` with `node --test test/world-universe-profile-export.test.js`.
