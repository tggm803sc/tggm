# TGG World • Act II, Batch C

This optional free-roam chapter adds a Culture app to Jordan's phone (P on
keyboard; the phone icon on touch). It does not advance or gate a story mission.

## Hollywood Director

Open **Culture → Open Film Director** while on foot. The viewport is the current
game set: stage Jordan, pick Music Video or Film Scene, choose a lens, dolly or
crane move, and light it with the preset rig. **Roll Take**, switch camera and
lighting cues during the take and **Cut / Stop**. **Replay Take** restages the
cues; **Download Replay** saves a versioned `.tgg-replay.json` that can be opened
again from Director. Compatible browsers can also **Export Video** directly from
the rendered canvas; the backing music, if selected, is generated in-game.
The replay describes direction and camera cues, not a saved copy of the whole
game world. This is the shot-list, coverage and review loop in the
[Film Studio Master Playbook](../../../docs/TGG-FILM-STUDIO-MASTER-PLAYBOOK.md).

## TGG Gram

**Culture → Open TGG Gram** brings up fictional fan posts and animated highlights.
Hype reactions are toggled per career. To publish a take to this private
in-game feed, use **Post to TGG Gram** in Director. Shared takes appear as
animated storyboards, not a hosted video or a reconstruction of another scene.
Nothing is uploaded or connected to a social account.

## Live Radio and Street Cyphers

Open **TGG Live Radio** in Culture for Chester **91.7 FM** or Charlotte
**104.5 FM**. Station playback is live in the game, with generated beats and
changing DJ lines; Jordan's eligible releases enter rotation as generated
arrangements with their in-game titles. For battles, walk to **Chester Park
Cypher** near the Chester Park court approach or **Charlotte West End Cypher**
near the West End court approach. Start a battle, time the Flow, Flip and
Finish cues to the beat, then choose a response for each verse. Completed
battle records and reactions persist in the active career. There is no
microphone recording, streaming feed or real-world scoring service.

## Check the branch locally

From `world/`, install the locked dependencies and run:

```sh
npm ci
npm test
VITE_TGG_MASTER_LOCALHOST=1 npm run build
python3 -m http.server 43826 --bind 127.0.0.1 --directory dist
# In another terminal after installing Playwright Chromium:
node scripts/accept-act2-batch-c.mjs http://127.0.0.1:43826/world.html
```

The acceptance script uses a fresh Chromium profile, blocks network traffic
outside the loopback origin, and keeps a fake regular-career sentinel in a
different storage key. Its scene setup stages the test actor near the sites;
walking, camera controls, posting, reactions and battles use the game UI.
