# TGG World TV watch: Builder links and compiled game capacity

The Website Builder's 512 KiB limit is for editable page documents, not game assets. Its regular publish action renders the saved document to a single HTML page. Do not put a compiled game or a base64-encoded asset into that document. The supplied `tgg-world-tv-watch-project.json` is a Builder page that links to the existing public TV preview, not a second game.

TGG Native Deploy already serves directory artifacts. The #531 compiled browser build measured 56,026,407 bytes across 160 files; its largest model measured 13,051,272 bytes. The complete compiled folder and model were served by TGG Deploy in an isolated loopback test, with a verified artifact digest. That does not establish the capacity or reachability of any production host.

## Stage an approved large game bundle

`node tgg-deploy/stage-game-site.mjs <dist-directory> <existing-approved-staging-root> <approved-sha256>`

Build and test the exact commit first, then take the expected checksum from its reviewed release receipt. Use a server-owned staging root on the intended artifact volume, with no access by public visitors. The staging guard allows up to 128 MiB total, 24 MiB per file and 4,096 entries. It requires the compiled World entry and module, checks for enough space for staging and a second copy plus reserve, and checks the staged checksum against the approved value. It never activates a release.

A failing build or stage does not replace the last working watch build. After staging, verify the manifest and test the exact artifact via a separately authorized preview release, with a distinct HTTPS origin, separate browser storage, and phone pairing off. Keep the existing public TV preview working until the standalone host passes a signed-out browser check and a physical Samsung check. Do not expose the Deploy control plane or modify production network/firewall settings.

`node --test tgg-deploy/test/stage-game-site.test.mjs` tests staging, a 14 MiB asset, capacity rejection and digest failure.
