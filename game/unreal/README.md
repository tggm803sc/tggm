# TGG World — Unreal project foundation

This directory is the separate Unreal game project. It is not the Three.js browser
slice, the React 12-screen playable UI, or TGG Graphics Studio.

## Project entry

- Project: `TggWorld.uproject`
- Engine association: Unreal Engine 5.4
- Targets: `TggWorld` and `TggWorldEditor`
- Runtime modules: `TggWorld` and the existing `MultiplayerFramework`
- Android baseline: API 29 minimum, API 34 target, Vulkan + ES3.1 fallback,
  landscape orientation, package ID `tgg.world`

## Existing Unreal gameplay foundation

The project source already contains more than an empty shell:

- `ATggWorldPlayerCharacter`: third-person camera boom, movement input, a
  temporary blockout body/head, and loading of the local player career profile.
- `ATggWorldPlayerController` and `UTggPlayerCreationWidget`: a native
  Create Player flow with player name, all seven careers, five backgrounds,
  four avatar looks, local SaveGame persistence, and profile-commit handoff.
- `UTggPlayerProfileSaveGame`: local player identity data.
- `ATggWorldGameMode`: spawns the player and runtime Harbor Row blockout.
- `ATggWorldBlockout`: a 1.3 km graybox layout with roads, warehouses,
  TGG HQ, Studio 808 and The Vault landmarks.
- The existing `MultiplayerFramework` module is linked into the game module.

## What this project bootstrap adds

- A real Unreal project descriptor and game/editor targets.
- Engine and Android project settings.
- Module registration and generated-output ignore rules.
- A static verifier that checks project wiring plus the player/profile and
  Harbor Row blockout source contracts.

## Remaining visual and build gates

The Harbor Row layout and avatar are runtime graybox geometry, not final
production art. There is not yet a polished player mesh, final animation set,
vehicle mesh/physics, authored .umap level, finished audio, or cooked game build
proven by this PR. The default map remains Unreal's engine entry map; the
GameMode creates the graybox and player start at runtime.

The static verifier is NOT an UnrealBuildTool compile, cooked build, APK/AAB,
Windows package, or playable device proof. A compatible Unreal Engine 5.4
build runner is still required for those gates.

## Next content milestone

1. Compile the project with Unreal 5.4 and resolve any UBT/compiler issues.
2. Replace the player graybox with a rigged character and connect avatar look
   presets to materials/clothing.
3. Add the coupe vehicle and its driving/interaction loop.
4. Build the airport cargo terminal and van mission before the Maya story.
5. Expand Harbor Row into authored districts while preserving PC and Android
   performance profiles.
