# Night Drive Camera · tool #81

This is a read-only QA review tool for the original World, not a new camera mode or a race. It opens the existing Moving Day career with a disposable browser profile, stages the original Meridian Cargo Van at two southbound Richburg approaches, then pairs the real chase-camera output at 13:00 and 22:00 using the same coordinates, dry weather class and road wetness, graphics setting, and camera. The dry pair may use separate disposable dates because the original weather schedule changes across time blocks. The original headlight output is recorded. It is emitter intensity in candela, not a surface-brightness or physical-device reading.

Camera mode, aim, lens, horizontal eye, car position and heading must agree exactly in the reported values. The existing observation hook rounds eye height to centimetres, so a one-centimetre **reported vertical difference only** is accepted (about 0.07 degrees at the 8.4-metre Richburg chase reach). The comparison and receipt disclose its actual difference; this is not a claim of pixel-identical framing.

The evidence bundle contains the unchanged PNG frames, a comparison page, and machine-readable individual hashes and poses. Review beam falloff and lane clarity visually; the tool does not certify either automatically. A separate brief night drive uses actual keyboard accelerator input in the original game after the last staged point. No time, position, vehicle or camera is written into a real career. No new runtime dependency, private device, or production changes.

The default is the original Cargo Van. The Horizon attempt found a pre-existing blocker (zero emitted headlight output); this proof does not clear the Horizon. The optional `family-sedan` fixture keeps the same requirements for a separately tested fix, not a waiver.

Use the existing free draft job. From an existing built World and loopback preview, the equivalent is `node scripts/browser/review-night-drive.mjs http://127.0.0.1:4173/world.html <evidence-dir>` from the world directory. The verification has no connection to a publicly deployed game.
