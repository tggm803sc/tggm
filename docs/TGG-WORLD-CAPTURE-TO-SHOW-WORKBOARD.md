# TGG World · capture-to-show production workboard

Keep a single production workflow in [TGG OS and Headquarters](https://github.com/tggm803sc/tgg-os), with TGG World as the game. The [music-career board](./TGG-WORLD-MUSIC-CAREER-PRODUCTION.md) and [CGI/driving integration board](./TGG-WORLD-CGI-DRIVING-INTEGRATION.md) describe design, not publication or new campaign canon.

## Existing tools to extend for 81–90

| Tool | Existing surface | First acceptable proof |
| --- | --- | --- |
| 81 Night Drive Camera | World camera and vehicle footage | Same route and camera in two lighting states; playable scene only if actually driven. |
| 82 Artist Ride Dispatch | Real World venue and marker data | One reachable verified venue with pickup and drop-off boundaries; fake or unsupported legs fail closed. |
| 83 Crew Van Load-In | Existing cargo and service entrances | Legal space to drive and park a van, load actual props, and return through a valid road link; not a new Gate 9 requirement. |
| 84 Garage Night Shoot | Garage and Film Studio | Same registered car and camera across two reviewed lighting looks; no handling changes. |
| 85 Scan Intake Desk | Creative Universe scan review | Record opt-in and review scope for a synthetic asset; reject a missing consent reference; never record or upload actual scan data by default. |
| 86 Face Performance Lab | Character Studio face rig | Verify synthetic blink, brow and mouth timing; no identity matching. |
| 87 Body Fit Review | Existing rigs and posing | Compare bounding and contacts across walk, seated and stage poses using original characters. |
| 88 Motion Take Library | Animators Supervisor, motion exports | Inspect a real-format baked-movement test take; preserve timing and reject malformed/unsupported data. |
| 89 CGI Plate Match | Graphics and Cinematic Studio | Require same camera/scene inputs before comparing runtime and shot reference. |
| 90 Performance Handoff | Supervisor and Film Studio | Hand approved compatible animation into one exact shot; never capture or release on approval of a different take. |

Do not import raw face or body scans into version control. Start with approved synthetic fixtures; physical capture and protected preview access require separate verification. Use GitHub drafts and CI, without public or save writes.

## Ten more TGG versions (91–100)

91. **Session Split Sheet:** Record a fictional song’s writers, performers and credits before its in-game release.
92. **Setlist Builder:** Order tracks and rehearsal cues, and preview the runtime before soundcheck.
93. **Lighting Cue Stack:** Trigger approved stage-light changes at precise moments in a live set or video take.
94. **Crowd Response Lab:** Compare how an original crowd reacts to pacing and performance without flooding Android with extra models.
95. **Studio Patchbay:** Preview routing from a virtual mic through the booth, headphones and recording bus.
96. **Venue Backstage Map:** Mark green room, load-in, dressing room and stage entrances on an editable venue plan.
97. **Dialogue Take Match:** Compare a line read and its facial animation against an approved shot, without identifying anyone.
98. **Practical Effects Shelf:** Reuse original, game-ready weather, haze, and light effects with performance presets.
99. **Show-Day Save Check:** Verify that Continue restores the same booked show and doesn’t duplicate rewards.
100. **Premiere Review Room:** Watch a cut, compare it to the approved storyboard, and collect release notes without publishing.
