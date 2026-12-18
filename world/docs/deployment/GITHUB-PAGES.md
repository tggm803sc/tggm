# Hosting — TGG World — Living City on GitHub Pages

Living City is a static, browser-only application: a Vite multi-page build in
`dist/`, no server, no API keys. That makes GitHub Pages the cheapest correct
host for the complete 65.5 MB build — canonical assets included.

## Why not Freebuff Sites

Freebuff Sites serves Workers plus static assets and allows **10 MiB for the
worker modules and every asset combined** (`remaining` in
`common/src/sites/local-files.ts`). This build is 65.5 MiB, and the Living City
page alone needs 39.7 MB of models, textures and HDR skies. Compressing the
assets to fit would change the game; the dedicated Pages site does not ask for
that.

## Site

| | |
|---|---|
| Repository | `tggm803sc/tggm-living-city` (public; Pages on a free account requires it) |
| URL | https://tggm803sc.github.io/tggm-living-city/ |
| Source of truth | this repository — the canonical tree, assets, identity pin and tests |
| Separate from | `tggm803sc.github.io/tggm`, which serves a different application (`tgg-game3d/`) and is untouched |

## Build and deploy

`.github/workflows/pages.yml` runs on every push to `main` and on demand:

1. `actions/checkout` and `actions/setup-node` (Node 20, npm cache on `package-lock.json`).
2. `npm ci` — the lockfile, never a floating install.
3. `npm test` — the complete regression suite (1,475 checks).
4. `npm run build` — Vite production build into `dist/`.
5. **Bundle proof**: all twelve page entries exist and are non-empty; the avatar
   exists and is over 10 MB (the canonical pin, not a shrunk copy); every
   `assets/...` reference in the HTML and JS resolves to a real file; no
   absolute `/assets/` URLs (they would break the `/tggm-living-city/` base
   path); no source maps. It also writes `dist/deploy-manifest.json`.
6. `actions/configure-pages`, `actions/upload-pages-artifact` (path `dist`),
   `actions/deploy-pages`.
7. **Smoke test against the live URL**: the homepage title, `world.html`, the
   manifest, the avatar byte-for-byte against the built size, and the world
   chunk.

Pull requests run steps 1–5 only, so a broken bundle never reaches Pages.

## Routing, paths and caching

- `vite.config.js` sets `base: './'`, so every asset URL is relative and the
  same build works at `/`, `/tggm-living-city/` and any subpath.
- Twelve real `.html` entries (`index`, `world`, `play`, `forge`, `graphics`,
  `identity`, `engineering`, `builder`, `workbench`, `specialists`,
  `projectforge`, `cloud`). Deep links work because each is a file Pages
  serves — no SPA rewrite needed.
- Hashed asset names are immutable; Pages serves them through its CDN. HTML is
  CDN-cached for a few minutes, so a deployment can take a moment to appear at
  the edge.

## Limits and known gaps

- GitHub Pages: 1 GB published site (this build is 65.5 MB), 100 GB/month soft
  bandwidth, 10-minute deploy timeout. The 10-builds-per-hour soft limit does
  not apply to Actions-based publishing.
- No server-side code: `builder-server.mjs` and the `/builder-api` proxy do not
  exist on Pages. The builder's server-backed features are unavailable there —
  the same gap the Workers path had.
- Save data, when it arrives, must stay client-side (IndexedDB/localStorage) or
  move to a separate service; this host has no database.
- MIME types come from file extension. `GLTFLoader` fetches bytes, so `.glb`
  being served as `application/octet-stream` is harmless.

## Updating the site

Push to `main` (or run the workflow manually). The build, tests and smoke test
run before the site changes; a failed job leaves the previous deployment live.
