# Tool 60 — Asset Packager

This is a review step on the existing **TGG Graphics Studio** page, not a new game, importer or generation service. It works with the existing validated World handoff format for vehicles, street pieces, buildings, terrain, characters and props.

1. Load a GLB into Graphics Studio. Frame the model in the viewport.
2. In **World handoff**, build both profile chains and choose **Validate & mark ready**.
3. In **Asset Packager**, enter category, creator, source and license/reuse terms. **Download review pack** captures a small PNG from the live viewport and packages it with the original `.tggworld.json` handoff (immutable source, optimized model, and the packaged PC/Android chains), declared provenance and hashes.
4. **Inspect a review pack without importing** recalculates envelope, handoff, and thumbnail checksums, validates the file inventory and existing World handoff, then displays the thumbnail, declared provenance, import checks and warnings. Inspection never records a World import or rewrites a save.
5. Only after reviewing those details, check the review box and download the unchanged verified handoff. Import it separately using the existing World handoff flow if the asset is approved. Packaging and checksum verification do not establish asset ownership, distribution rights, scene collision, placement, or physical-device performance.

Review packs are bounded to 64 MiB and thumbnail PNGs to 640×640 and 768 KiB. This browser workflow works on assets the author supplies; it does not discover or package every asset in an installed World scene. One platform level is not evidence of a separately optimized Android LOD chain. No paid provider, network upload of the selected model, or production release is part of the tool.
