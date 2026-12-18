# TGG World player profile foundation

The FreeBuff/browser game now has a versioned player-identity profile separate from the legacy Act I timed-run record.

## Player creation

The start screen offers:
- Player name (up to 24 characters)
- Seven career paths: recording artist, producer, DJ, actor/filmmaker, content creator, entertainment entrepreneur, event promoter
- Six starting backgrounds
- Four avatar-style presets

The profile is stored under `tgg.world.profile.v1`; the existing `tgg.world.act1.v1` timed-run save is not modified. A future-version profile is read-only and is not overwritten. Storage failures stop the start action and show an actionable message.

## Current boundary

This is a working identity/profile selection and local persistence foundation. The avatar choices are style presets only: there is not yet a 3D character creator, wardrobe inventory, body/face customization, career-specific missions, or cloud profile sync. Those are later game systems. The existing career export/import currently transfers the legacy Act I run record only; profile export/import will be added as a coordinated save-format change.

## Build

The profile panel is a separate small bundle so the player can still select/save their profile if WebGL renderer startup fails. It loads before the game entry and validates/saves the profile in the capture phase before the Start button handler begins the driving session.

## Cargo van vehicle asset

The browser runtime now has a dedicated low-poly/PBR-style TGG cargo van mesh class in `src/cargo-van.js`. It reuses the existing tested driving and collision physics through the `Car` base class while owning a distinct enclosed cargo body, cab glazing, cargo-door seams, side accent stripe, four wheels and headlights. It is a vehicle asset foundation only: it is not yet spawned into the live scene, player-swappable, or tied to cargo loading/mission triggers.
