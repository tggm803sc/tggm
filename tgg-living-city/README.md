# TGG Living City — production source

An original TGG-owned, multi-page browser experience and deployment target. This is a fresh implementation, not a claim that the unavailable FreeBuff source archive was recovered.

## Pages
- `index.html`: city dashboard, player status, featured mission and navigation
- `world.html`: district map and discoverable locations
- `careers.html`: seven entertainment-industry career paths
- `missions.html`: mission board with claim/complete flow and progression
- `profile.html`: editable player identity and locally saved career profile

## Runtime
- Responsive desktop/mobile interface, keyboard-accessible controls, reduced-motion support
- Local-first player save in browser storage, with JSON export/import for moving a save between devices; no server or API key required for the playable foundation\n- District travel is persisted, so the player can move between Downtown, Arts District, Industrial Quarter and Waterfront
- Cash, reputation, XP, level and mission completion are updated by explicit player actions
- PWA manifest and offline service worker
- No external fonts, image CDNs, trackers or third-party runtime dependencies

## Build and test
```sh
npm ci
npm test
npm run build
```

Output: `dist/`, registered as the independent `tgg-living-city` project in TGG Deploy. This target does not replace the separate Unreal TGG World or TGG Graphics Studio.

## Production boundary
The current implementation is an original playable foundation. Multiplayer, authoritative cloud saves, live economy, real user accounts, moderation and production analytics require server-side services and are intentionally not simulated. Browser local saves are device-local.
