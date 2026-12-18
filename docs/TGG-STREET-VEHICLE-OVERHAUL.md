# TGG World street vehicle overhaul

- **Keyboard:** drive as usual. Hold **Space** while applying throttle and turning at road speed to drift. Space still brakes straight ahead or at low speed. Hold **Shift** while accelerating for nitrous; release and slow down to recover charge. The bracket keys toggle indicators and backslash toggles hazards.
- **Controller:** left stick and RT as before, **LB** handbrake, **RB** boost. **Touch:** steer with the stick; the **BOOST** pedal also requests throttle, so it does not require a third finger.
- **Garage:** the in-game phone’s **Garage → Street styling** saves a rim finish and optional neon per owned vehicle. Paint and cosmetics do not affect handling or another vehicle's appearance.
- Tire smoke, road-sampled skids, exhaust visuals and shake are budgeted and omitted on Mobile Low or with Reduced Motion. RPM and tire audio use driving state. Player mesh measurements, wheel pivots and collision envelopes stay independent of the new exterior trim. The production desktop renderer can fall back to HDR lighting if SSR is unavailable.

Run the street vehicle browser script on a private localhost checkout to exercise real keyboard and touch input from an isolated I-77 save. The Opening Chapter, Studio 808, and Chester workflows are separate route checks; the staging used by the short control check does not replace them.
