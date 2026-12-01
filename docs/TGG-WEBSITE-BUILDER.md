# TGG Website Builder — Core v0.1

## Purpose

TGG Website Builder is the TGG-owned, mobile-first website authoring surface inside TGG App / Creator OS. It is the intended authoring home for TGG microsites and browser experiences such as TGG World Living City. It is not a replacement for Unreal TGG World or the separate TGG Graphics Studio.

## Current implementation

Route: `/builder` in `tgg-app`.

The first vertical slice provides:
- a Living City starter project with hero, feature, call-to-action and footer sections;
- section selection, addition and deletion;
- live text editing and live preview;
- global accent/background color controls;
- device-local save using browser localStorage;
- import/export of the versioned `tgg.website-project.v1` JSON format;
- standalone HTML export for static preview/hosting;
- responsive editor layout with keyboard focus indicators.

## Honest capability boundary

v0.1 is a front-end authoring prototype. It does **not** yet provide:
- authenticated cloud project persistence or collaboration;
- image/media upload and asset library;
- arbitrary drag-and-drop canvas positioning;
- a visual route/page manager;
- custom domains, DNS or TLS provisioning;
- a secure publish connector to TGG Deploy;
- a FreeBuff API or credentials;
- publication to `tgg-world-living-city-zymq5w.freebuff.site`.

The standalone HTML export is a preview/export artifact, not a production deploy. Do not describe the FreeBuff site as rebuilt or live from this feature alone.

## Next implementation batches

1. **Project persistence:** save/load versioned project documents through TGG Projects with authenticated ownership, optimistic revision and audit events.
2. **Asset library:** upload, inspect and reference images/fonts/media; enforce file-size and MIME limits; record source/license/provenance.
3. **Multi-page editor:** route tree, navigation editor, shared theme tokens, reusable components and responsive preview widths.
4. **Publish pipeline:** package static build, calculate SHA-256, run route/asset checks, publish an immutable release through TGG Deploy, and verify/rollback.
5. **FreeBuff bridge:** only if FreeBuff exposes a supported deployment API or a user-authorized authenticated session. Keep credentials server-side; never scrape browser cookies or store user passwords.
6. **Living City migration:** import the real `39344af` source snapshot, compare existing routes/assets, preserve license manifests, and migrate the complete experience into builder-managed pages without flattening the Three.js runtime into a static landing page.

## Living City target

- Existing reference/deployment URL: `https://tgg-world-living-city-zymq5w.freebuff.site/`
- Existing source archive expected SHA-256: `58cc77aebf578bdff4bef9c7e53cfa411b8bf0d8f2a3bfccaabad36cf933a18b`
- Product ownership: TGG Website Builder authors and manages the website project; Living City remains its own browser-native experience; Unreal TGG World and TGG Graphics Studio remain separate.
- Do not replace the current site until the imported application passes full desktop/mobile smoke tests and a rollback point is recorded.

## Local verification

From `tgg-app`:
```bash
npm ci
npm run check
npm run build
npm test
```

The first v0.1 merge must be gated on the repository's CI results. The builder route itself must be smoke-tested at desktop and 390px mobile widths before being called verified.
