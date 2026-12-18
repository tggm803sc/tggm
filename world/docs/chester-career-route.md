# Chester Local Set

This optional local-job story stays in the connected Chester terrain. After
collecting the opening gear (or already reaching ordinary free roam), look
for the set kit by the Stackhouse porch apron. The Smartphone **Missions**
page can pin the next stop on the actual map, but a pin never advances the
job, pays, or moves Jordan. Use normal roads and ordinary movement between
stops.

**E**, touchscreen **ACT**, and Xbox **A** use the same native interaction:

1. **Family porch:** collect the community-show kit. This does not replace the
   opening notebook, car keys, porch departure, breakfast, or curb actions.
2. **Second Spin Records:** stay on the existing shop's frontage, start a
   local test, and hit at least three of four count-in cues.
3. **Chester Park Court:** cross the three marked footwork gates in order and
   within the timer. GPS proximity alone and vehicles do not count.
4. **Saluda Street:** put up the fictional event notice and physically reach
   the second sidewalk mark to secure the clip. The stop is placed by the
   authored Saluda road segment, not a new venue or a real-world business.
5. **Courthouse square:** complete the faster soundcheck. Only this finished
   checkpoint pays **$86 and 7 REP**, once per career.
6. **Chester State Park:** the completed local route unlocks the optional
   lakeside walk. Pass the native trail markers in order on foot. It records a
   milestone, not another cash reward.

Beat cues are generated with the normal in-game audio and also visible on the
HUD. A failed, interrupted, or unfinished event may be retried; ordinary
Continue retains finished checkpoints and the single career payment. The
route does not write the main story, kitchen, properties, vehicles, or
recorded music. Studio 808, Meridian Diner, and TGG Motors Yard remain their
existing out-of-town destinations.

The historic area and park are compressed game spaces. See the [City of
Chester's downtown reference](https://www.chestersc.org/219/Downtown) and
[South Carolina State Parks' official Chester
page](https://southcarolinaparks.com/chester) for real-world context; these are
not sources for in-game distances or venue availability.

## Verification

From `world/` run:
`node --test test/chester-career-route.test.js test/chester-state-park-trail.test.js test/foot-physics.test.js`.

Build an isolated QA copy with `VITE_TGG_FAMILY_HOUSE_QA=1 npm run build`, serve
it on loopback, and run:

`node scripts/accept-chester-career-route.mjs 'http://127.0.0.1:4173/world.html?qa=family-house' chester-career-proof.json`

The browser script uses a disposable save and virtual standard Xbox input.
It seeds each station from the preceding real saved receipt to test the
station without replaying the inter-station drives. Footwork and trail gates
are walked via the normal capsule controller. This is not proof on a
physical TV.
