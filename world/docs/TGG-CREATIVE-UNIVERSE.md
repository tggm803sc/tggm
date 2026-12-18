# TGG Creative Universe

The Main Menu and the in-game phone are two entrances into the same career.
A launcher entry must either take the player to the existing activity, point to
it with the normal GPS, or indicate that the activity is unavailable. It must
not silently create a different player, clone a career, bypass progression, or
grant ownership or rewards.

## Profile and bonus episode

- Career avatar and fine-tuning, outfit, garage, wallet, discography, and badges
  keep using the active World save. Save or Continue must restore the same
  career after returning from a supported activity.
- The Lost Heir is the exception: its own checkpoint never edits Jordan's
  career or Mystic progress. The bonus episode must also work without an
  existing career.
- Rendering support depends on the character rig. The approved gameplay model
  and the editable sculpted head are different rigs. A stored slider value is
  not proof that both rigs render the same likeness.

## Face scan and export boundaries

- Camera access starts only from a deliberate choice in Character Studio, never
  at startup, with audio off. Photo and camera pixels are used in memory and
  discarded. A failed scan must preserve the previous avatar and allow manual
  fine-tuning. Scanning is avatar customization, not identity verification.
- A player may explicitly download `tgg-universe-profile.json` for Unreal.
  Its numeric face controls, outfit and recognized garage selections are
  portable hints; no media, identity fields, wallet or career ledger are
  necessary. Never write a player's file inside this repository's public
  assets or website build.
- The checked-in Unreal player currently exposes a static head visual and a
  separate save format. A compatible sculpted rig with mapped controls and a
  vehicle asset registry are separate requirements for matching visual
  playback, not a claim made by the download button.

## Acceptance

Test production builds with a synthetic image/camera stream and disposable
browser saves only. Verify cancel/no-scan paths, two launcher entrances,
return/Continue, an explicit private file download, and byte-for-byte isolation
from the bonus episode. A browser test is not a physical camera or Unreal
Engine test.
