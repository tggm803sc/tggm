# Human Studio population & performance

The seeded population generator produces reproducible original NPC appearance
parameters for Chester, Rock Hill, and Charlotte. A region changes its
wardrobe palette, not facial or body distributions. The seed and row order
remain stable when growing the preview list. The studio previews one group
member at a time; this does not spawn a crowd into the live world or alter a
save.

In Avatar Maker, import `mountHumanPerformance` and `applyHumanPerformanceFrame`
from `panel.js`. Mount with `{ mobile, onPose, onMouth, onAvatar }`; the
`onAvatar` callback swaps the temporary preview only, not the save. The host
passes `{ pose, mouth, time, delta, reducedMotion, expression }` into
`applyHumanPerformanceFrame` **after** its existing procedural figure pose
and face update. Dispose the panel on editor close, or use `stopAudio()` when
hiding it without removing the panel. Unanimated licensed heads are left
unchanged. With the controls on Mobile Low, the metadata roster is capped
at 12, the FFT is 512, and signal sampling is capped at 20 Hz.

Track preview uses a user-selected local audio file and starts only after
**Play local track**. Microphone preview asks permission only after
**Enable microphone preview**; its analyser has zero output gain. Stop,
editor disposal, hiding the tab, or playback ending close and release local
audio resources. No recorder, upload, transcription, camera request, or
save-write is involved. A permission grant arriving after closure is also
released immediately.

Jaw, rounded, and spread cues follow energy and broad frequency balance. They
are approximate movements on the game's studio jaw and lip pivots, not word
recognition, phoneme detection, a new facial blendshape asset, or voice
cloning. A loud instrumental can influence them. Use a Studio 2026 /
generated procedural figure to see them on the current rig.

The existing shared CC0 cast asset does not ship four discipline-specific
clips. Rap reuses the original game performance animator, basketball reuses
Chester Court joint poses, and DJ and sparring are new original procedural
gestures. None is presented as motion capture. No library license changes
are needed.

Synthetic smoke harness: build both `world.html` and
`scripts/fixtures/human-performance.html` as temporary Vite inputs, serve
the output on loopback, then run
`node scripts/accept-human-performance.mjs http://127.0.0.1:4260/scripts/fixtures/human-performance.html`.
The QA track is generated with two synthetic frequencies; Chromium's fake
microphone does not capture real audio. The fixture is not shipped by the
game's production Vite entry list.
