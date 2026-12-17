# TGG Merger, pinned compatibility pilot

This read-only checker is separate from Ship. It never approves, labels, rebases,
updates refs, merges, publishes or authorizes a release. It accepts only the
four exact inputs in `pins.json`: main, the #753 Stack checker and the #817
passenger/Continue + #837 Richburg signs drafts. The combination preserves the
candidate source blobs. It does not import their workflows.

The loopback CI verifies the live source refs before and after verification,
checks ancestry and disjoint path ownership, re-reads the original exact input
checks and validates the integrated build plus focused in-browser evidence.
A tracked compiled bundle smoke is separate from the source-mode passenger
test (which intentionally delays the real avatar callback). All targeted
scenarios share the same combined source; they use separate disposable careers,
not a continuous journey. Sign probes verify rendered face and glyph pixels;
screenshots are available to review legibility directly.

`node cli.mjs --json < snapshot.json` returns 0 for compatibility of that
exact combination, 2 for blocked/stale/missing/ambiguous or conflict evidence,
1 for invalid input. Snapshot inputs must be observed from trusted checks;
refresh the verifier instead of replaying an old artifact as current.
Independent review and release protection remain required and separate.
