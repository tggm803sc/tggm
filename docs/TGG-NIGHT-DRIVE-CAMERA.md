# Night Drive Camera · tool #81

This is a read-only QA review tool for the original World, not a new camera mode or a race. It opens the existing Moving Day career with a disposable browser profile, stages the Meridian Horizon at two southbound Richburg approaches, then pairs the real chase-camera output at 13:00 and 22:00 using the same coordinates, light-weather receipt, graphics setting, and camera. The original headlight output is recorded. It is emitter intensity in candela, not a surface-brightness or physical-device reading.

The evidence bundle contains the unchanged PNG frames, a comparison page, and machine-readable individual hashes and poses. Review beam falloff and lane clarity visually; the tool does not certify either automatically. A separate brief night drive uses actual keyboard accelerator input in the original game after the last staged point. No time, position, vehicle or camera is written into a real career. No new runtime dependency, private device, or production changes.

Use the existing free draft job. From an existing built World and loopback preview, the equivalent is `node scripts/browser/review-night-drive.mjs http://127.0.0.1:4173/world.html <evidence-dir>` from the world directory. The verification has no connection to a publicly deployed game.
