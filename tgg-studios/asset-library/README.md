# TGG Asset Library 2027

Private, local-first Fab-style asset catalog for the existing TGG Gaming Studio / 3D Builder. This is a read-only component, not a marketplace, file distributor, or replacement for the Fab application. Reuse the existing Game Assets inspector and original game pipelines when a reviewed import adapter is implemented.

## Run

Node 22+; no install or API key. Point at the specific Epic/Fab VaultCache folders the owner authorizes, and a new output directory outside the caches:

```
node tgg-studios/asset-library/catalog.mjs --root "D:\VaultCache" --root "C:\ProgramData\Epic\EpicGamesLauncher\VaultCache" --output "D:\TGG\AssetLibrary-Review"
node --test tgg-studios/asset-library/catalog.test.mjs
```

Open output index.html in the local browser, or portable-review.html for a version without absolute local file locations. Filter by category, search title and format, inspect cache evidence and export a metadata-only import-review request. Output catalog.local.json is private and intentionally not committed. Cache names and local files are not entitlement proof; one listing can have multiple cache entries. Limited scans are explicitly labeled. A manifest-only record is not proof of usable project source. The scanner reads only bounded directory metadata and a whitelist of fields from small Fab metadata files, never mesh/bin contents, entitlement IDs, raw metadata, download URLs or credentials. The local dashboard may show existing cached listing thumbnails (validated JPEG/PNG, ≤512 KiB) only; portable exports strip those images and paths. It never copies, extracts, imports, deletes or uploads an asset.

## License gate

Fab's [official terms](https://www.fab.com/eula?lang=en) distinguish Standard, CC-BY and reference-only rights. Source assets may not be redistributed standalone under the Standard License. All local cache entries remain **UNVERIFIED**, even when present or labeled free. NoAI metadata is preserved; model/asset AI processing remains blocked pending rights. No automated download, public registry, resale or AI processing of source assets. For a game import, verify the specific entitlement/license, project destination, mesh format/version and authorized scope independently. No owner approval is fabricated, and no asset is shipped from this catalog. The existing TGG AI Academy can consume an exported review brief, not source content or automatic commands.

## Status

This standalone offline review component is an isolated development draft; integration into the production TGG OS launcher, thumbnails, actual Unreal imports and physical-device use are separate. All data remains on the owner's computer unless the owner explicitly shares the sanitized review HTML.
