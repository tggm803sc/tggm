# TGG Studio 2027 phases 72–77 — bounded continuation

Child draft of PR #1180 at 96ec23b27386bc144880fdae57f79dd7e31f6ef0.
No production merge, live-save access, paid tool, or automatic Windows execution.

## Observed Blender run
Blender 4.3.2, run b75f1b76b0cc4a5daffca2e762d0a2c9. The two exact
original GLBs from PR #1175 were validated and preserved. Candidate LODs
were exported separately and re-imported, and separate convex collision boxes
were exported to FBX and re-imported. Geometry and texture sidecar evidence:
assets/phase72-evidence/.

| Asset | Original triangles | LOD1 | LOD2 | Mobile budget | Original embedded images | Collision boxes |
|---|---:|---:|---:|---:|---:|---:|
| House | 53176 | 26902 | 13763 | 30000 | 26 | 30 |
| Horizon | 67642 | 34106 | 17345 | 35000 | 4 | 3 |

Source UV requirements checked: zero textured primitive UV bindings missing.
Untextured meshes without UVs were not assigned artificial UVs. Both LODs
retain mesh counts and pass Blender geometry re-import checks; no on-device
performance or visual gameplay result is implied. Mobile limits are
provisional triangle budgets, not device-certification thresholds.

FBX still loses source image bindings (House 26 -> 17; Horizon 4 -> 0).
Every original image is extracted byte-for-byte, and all 185 source material
definitions, factors, stable TGG_MAT_NNN names, texture references, sampler
metadata and UV indices retained in material-sidecar.json. No synthetic
normal/ORM bake or fake fidelity: original GLBs are authoritative and the
sidecar allows explicit material reconnection in UE. AO may use a second
UV channel, so blindly packing it with other maps would change semantics.
No FBX visual material parity is claimed.

House boxes use 28 exact authored wall footprints plus two floor slabs;
wall height and floor slab thickness are provisional. The doorway gaps
remain in the wall footprints. Three vehicle envelope boxes use named
front/cabin/rear source geometry. Separate UCX-named FBX objects do not
automatically bind to Unreal render meshes. Native association, roof/props,
wheel and capsule collision, door clearance, nav and driving remain review gates.

Re-run with Blender installed:
    blender --background --factory-startup --python-exit-code 1 --python scripts/blender/repair_tgg_fbx_and_lods.py -- --manifest assets/manifest.v1.json --asset-id chester-family-house --source /external/chester-family-house.glb --layout /external/chester-family-house-layout.json --qa-root /external/isolated_qa --run-id <fresh-32-lower-hex>
Repeat for meridian-horizon without --layout. Never reuse run identifiers.

## The-Studio native gate (NOT RUN here)
1. Cline must create a new clean linked git worktree named
   qa/tgg-native-import-<unique-id> (hyphens/alphanumeric), not the dirty master
   worktree. Review/integrate the exact PR #1170 startup safety commit
   75e1a51ec02300dd6b6ef001b1e96522d5f34889, #1178 component repair
   1641219b26000ed7c41ece02a37df60ef9b3f00d and #1179 importer
   c5ba25c25d824087bbae8822ee01f65361ff266a with this draft on that
   disposable QA branch only. The importer pin includes the scripted Interchange API correction and the runner checks its reviewed Git tree blob 514c98cdbbb2423b54fa423ecfd85e5fc5ebc32d before any UE execution; a later importer edit requires another reviewed pin. No automatic merging into any shared branch.
   Commit source repairs and verify clean status before launching.
2. Extract the original four pinned inputs from the Phase72 archive's
   native-source folder outside all git worktrees. Root isolated_qa is
   a separate external folder. No existing SaveGames or TGGQA directory
   is allowed in the new worktree. Close running editors voluntarily.
3. Run Windows PowerShell 5.1 from the new worktree with the true controller
   fence (or an explicitly operator-selected QA-only fence). Example:

    $RunId = [Guid]::NewGuid().ToString("N")
    .\scripts\unreal\run_ue58_isolated_qa.ps1 -Worktree "C:\TGG-QA\worktree" -SourceDir "C:\TGG-QA\extracted\native-source" -QaRoot "C:\TGG-QA\extracted\isolated_qa" -RunId $RunId -Fence 1

   Existing PR #1179 wrapper performs UBT before and after enabling Python
   in that isolated .uproject, and imports original GLBs via Interchange.
   It uses its own internal run ID; outer receipt binds that ID and copies
   its fixed-name receipts/logs. The plugin change and imported content are
   intentionally isolated in the new worktree; no reset or production merge.
   The wrapper requests the real TGG.Native.Startup suite, not a fictional
   import commandlet or gameplay test. It records process exit and JSON
   report; Node adapter checks exact two documented startup tests.
   UE may require local operator intervention if the existing importer hangs.
   No automatic process killing, credential use, tool installation or timeout
   bypass. PowerShell CI parses source only, not UE execution.

## Star AI evidence (review only)
    node scripts/star-ai/phase72-receipt-adapter.mjs <external-isolated_qa> <asset-run-id> <native-run-id> <qa-branch> <native-source-commit> <controller-fence>

Use the actual source checkout commit and actual native run context. The CLI
does not claim authority over a fence; an actual controller must provide its
current independently trusted fencing value to reconcilePhase72To77.
The adapter checks receipt files, their hash and byte count, original embedded
image bytes against the pinned GLB, actual LOD triangle and mesh counts,
exact branch/commit/run/fence, independent UBT/import receipts and startup
automation report. It keeps PR #1180 production gate HOLD until all of that
gate's five independent evidence types exist. Hashes are integrity, not proof
of authenticated runner or gameplay. No live recovery-state file is read or
written. Optional publishReview is append-only no-clobber on an existing
disposable QA run, does not advance a fence or change actual controller state.
The actual Star recovery-state API is still unavailable.

Visual material/collision proof, UE V014 disposable save and movement checks,
native Family House -> Moving Day -> Chester -> Exit 65 route, full browser
retest, Resolve Free editorial workflow, actual controller activation and
physical device checks are NOT RUN. No phase is marked PLAY-TESTED.
