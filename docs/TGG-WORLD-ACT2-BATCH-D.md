# TGG World · Act II Batch D

Batch D builds on the merged Studio 808 dream videos and tour work from #869.
It does not change the opening, public multiplayer, radio, or production-host
configuration.

## Reflection blur

The New Life character preview passed 0.06 radians into Three.js r160's
256-pixel scene PMREM capture. Three requested 30 samples for each direction
of the blur even though the shader supported 20. The preview now uses 0.04
radians, which requests 20. The same budget is used by the designer's room
fallback (previously 0.05) and the World and avatar lighting paths that
already used 0.04. The showroom's lower 0.02 is unchanged. No warning filter
is installed in the app.

The dedicated Chromium proof opens New Life, loads the 3D avatar, and checks
the close-up control. Without the fix it catches two warnings at 0.06; with
the fix it finds no sigmaRadians warnings. This is not a guarantee about
unrelated diagnostics or physical device performance.

## Uptown residencies

Use the existing Chester → I-77 North → Charlotte/721 East → Meridian
road connections. In Uptown's Studio Row district, look for Afterline or
Violet Switch. These are fictional clubs in the existing World, not real
businesses or locations.

| Club | In-game hours | Promoter | VIP room |
| --- | --- | --- | --- |
| Afterline | 10 p.m.–4 a.m. | Lena Cross | Gold Room |
| Violet Switch | 11 p.m.–5 a.m. | Marcus Banks | Switch Lounge |

Talk to the promoter, choose two or three different releases from Jordan's
catalogue, then use the stage and land the cues. A qualifying audition unlocks
the venue's residency and its physical VIP room. Future performances,
payouts, and VIP access are recorded in the existing career save, not a
separate account or wallet. Midnight does not start a second booking night.

This path is optional and requires no external music, geolocation service,
or network account. The crowd uses a bounded, instanced visual; no new
post-processing pass or mobile-default setting is required.

## Verification scope

The Chromium script uses a disposable career with two already-released
test tracks. It checks the Map route from Chester, then stages Jordan just
off each Uptown club approach rather than replaying the entire interstate
drive. Keyboard and emulated Android touch activate the actual doors, DJ
cues, promoters, and backstage access. Continue restores the earned
receipts. The residency tests also cover the once-per-night rule and the
next night's payout. No physical Android performance claim follows from
these checks.
