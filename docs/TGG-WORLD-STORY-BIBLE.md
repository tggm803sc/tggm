# TGG WORLD — OFFICIAL STORY BIBLE

**Authority:** Canonical narrative source of truth for the one official TGG World game. Every mission, character, location, cinematic, career progression beat, and ending must connect to this document.
**Status:** Master narrative canon and implementation order. A canon entry is not a claim that its gameplay, art, dialogue, voice, animation, or cinematic is already implemented.
**Data companion:** `game/world/story-canon-v1.json` mirrors the approved five-act order, mission dependencies, character references, career list, and implementation status for tooling and regression checks.
**Scope:** TGG World only. World Lab, TGG Graphics Studio, editor tools, and other prototypes are separate products and must not be mistaken for the game.
**Supersedes:** Earlier three-act continuation drafts and conflicting player-name assumptions in older design documents. Keep those documents as technical/history references until individually reconciled; do not let them silently override this Story Bible.

---

## 1. Core identity

TGG World is one open-world entertainment-industry life and career simulator. The player returns to a familiar city, rebuilds their place in it, discovers opportunities, develops a career, creates a name, and decides what their success means.

The game combines:
- A grounded, believable open city and connected districts.
- A personal life and career progression loop.
- Driving, exploration, jobs, venues, studios, businesses, events, and relationships.
- Seven career paths that can grow independently and intersect.
- A continuing main story with meaningful choices and multiple endings.
- An open world that remains playable after the main story.

The intended experience is a realistic, premium GTA / 2K / Sims-style entertainment-industry world, not a racing game with a music menu and not a collection of disconnected prototypes.

## 2. Protagonist and opening canon

**Protagonist:** Local.

Local returns home. The opening must establish that the city is familiar but has changed while Local was away. Do not replace Local with an invented protagonist name or silently treat the old “The Getta” placeholder as the approved player identity.

### Opening sequence — fixed order

1. **The bus arrives.** The bus pulls in and its doors open.
2. **Local steps onto the curb.** The player arrives on foot; the game gives the player a moment to take in the surroundings.
3. **The familiar street has changed.** Recognizable places remain, but businesses, buildings, people, and the atmosphere show that time has passed.
4. **An old face passes.** Someone from Local's past crosses the scene without stopping. The beat should create recognition and curiosity, not explain the whole backstory.
5. **Tariq approaches.** Tariq recognizes Local and offers the first opportunity: an airport cargo run.

Keep this sequence in this order. The opening should be playable and cinematic, not only a paragraph of exposition. Dialogue, actor identity, exact location dressing, and camera blocking must be approved before being treated as final.

## 3. Five-act campaign — canonical order

### Act I — New Beginning

Local returns home, reconnects with the city, and establishes the starting point for a new life. The player learns the basic world controls, explores the neighborhood, and reaches the first opportunity.

**Act I exit condition:** the opening is complete and Tariq's cargo opportunity is available.

### Act II mission foundation — Deadline at Gate 9

The airport cargo mission is the first major opportunity and must be completed before the Maya storyline is accessible. Its cargo-van pickup, freight loading, airport handoff, and required return are ordered mission beats, not optional checklist decorations.

### Act II — First Opportunity

Tariq offers the airport cargo job. The first major mission is **Deadline at Gate 9**: Local takes the cargo van, completes the airport freight run, and returns the van as required. This is the first substantial job and the bridge from returning home to entering the wider entertainment world.

**Required mission order:**
1. Meet Tariq and receive the cargo offer.
2. Collect the assigned cargo van.
3. Drive to the airport cargo terminal.
4. Load / collect the freight.
5. Deliver the freight to the air-cargo handoff.
6. Return the van to the designated TGG location.
7. Complete the job and unlock the next story gate.
8. Continue to Studio 808 and the next approved story beat.

**Hard dependency:** the airport cargo mission and van return must happen before Maya's story begins. Do not bypass this gate through a direct Maya link, debug route, or alternate mission entry.

### Act III — Building a Name

Maya and Dante enter the developing story. Local begins building a reputation and a real career through the entertainment world. The next named story foundation is **The Room**, the Maya / Studio 808 production mission.

The act expands into the approved career activities: music production, recording, auditions, performances, content creation, business opportunities, and rivalries. The seven career paths remain available; choosing one must not erase the others.

**Approved music-story sequence:** after the airport cargo prerequisite, Local has conversations and assignments with Maya; Local then meets Dante as part of the music-career path; the player records through the Studio 808 sequencer; the work goes through review; only then does it proceed to release. Recording, review, and release are separate progression states.

**Implementation rule:** Maya and Dante's exact occupations, histories, relationships, dialogue, and the detailed objectives inside The Room must be sourced from approved character/story material. Do not invent those details to fill a missing scene. The seven careers remain open; the music path must not be forced on players who choose another career.

### Act IV — Rise

Local's work begins to create wider recognition and opportunity. The player can grow fame and income, build businesses, acquire properties, produce and promote events, expand crews and relationships, and make choices that affect the world.

Street racing and vehicle culture can expand here as supporting activities. They must not take over the main entertainment-industry identity or displace the seven careers.

### Act V — Legacy

The player faces the final major conflicts and decides what they leave behind. The campaign should support meaningful milestones, consequential choices, multiple endings, and a post-story open world where careers, businesses, events, relationships, and exploration continue.

Do not collapse the endings into one until the approved outcome branches have been written and reviewed.

## 4. Seven career paths — persistent choices

1. Music Artist
2. Music Producer
3. DJ
4. Actor / Filmmaker
5. Content Creator
6. Entertainment Entrepreneur
7. Event Promoter / Event Manager

Career choice is a starting direction, not a permanent lock. Careers may overlap, support each other, and open different opportunities. Main-story progress and career progress should remain distinct but connected.

## 5. Character canon

- **Local:** protagonist returning home; the player controls Local.
- **Tariq:** approaches Local after the return-to-city opening and offers the first airport cargo opportunity.
- **Maya:** a key character introduced only after the airport cargo / van-return prerequisite.
- **Dante:** a key character in the Building a Name phase alongside Maya.

This section deliberately records only confirmed roles. Do not infer family ties, romance, rivalry, occupations, voice, appearance, or backstory without approved source material.

## 6. Mission, save, and unlock rules

- Story Bible order is authoritative; mission IDs and UI routes must respect it.
- The airport cargo job is a prerequisite for Maya's story, not optional side content.
- The cargo van must be returned to complete the prerequisite.
- The existing save-v3 journal marker `maya:story-unlocked` represents the gate only. It does not mean Maya's story missions, scenes, or studio/review/release arc are implemented.
- A gate must be checked by the same shared campaign state wherever Maya can be reached.
- Mission completion must be persisted safely and idempotently; never grant progression from a decorative button alone.
- Preserve existing Act I run records, saves, and unrelated progress when adding story milestones.
- A mission must not require a verb, system, interior, character interaction, or cinematic that does not exist in the shipped build. Mark it as planned until its dependencies are implemented.

## 7. World and production boundaries

- TGG World is the game.
- TGG Graphics Studio is a separate browser-based graphics/production tool.
- World Lab is a separate development and world-authoring tool.
- The Unreal TGG World project and browser TGG World build remain distinct implementations of the same approved game identity; do not merge their project boundaries or claim parity without evidence.
- Keep PC and mobile in scope. Mobile controls and performance need their own validation; desktop success does not certify a phone build.
- Realistic world quality, enterable interiors, believable traffic/pedestrians, weather, lighting, animation, audio, and responsive NPC behavior are production goals, not completed features until verified.

## 8. Canon conflicts to reconcile

Older repository documents contain a three-act campaign, a different player-name placeholder (“The Getta”), and a generic “Local” open-mic opponent in the draft Acts I–III script. Those references conflict with this five-act canon where Local is the protagonist.

Until a deliberate story-bible revision resolves each conflict:
- Treat this document's five-act order and Local protagonist identity as authoritative.
- Do not silently rename the protagonist or reuse the protagonist label for an unrelated NPC.
- Treat the old three-act campaign tables and unapproved script passages as legacy drafts.
- Audit mission IDs, character references, dialogue labels, launch links, and story gates before promoting old draft material into the official campaign.

## 9. Current implementation checkpoint

The Salt Flats airport cargo work in PR #86 implements the first opportunity route as a separate browser campaign preview. The current route includes the return-to-city beat sequence, cargo van, freight pickup, handoff, HQ return, shared save journal, and a Maya unlock marker.

**The Room (Act III)** is now a separate playable browser route, `the-room.html`. It is gated by the same shared save gate as the cargo route, so it cannot be entered or advanced before the complete airport cargo chain and van return are recorded. Inside the route the approved order is enforced beat by beat: conversation with Maya, the three studio assignment checks, meeting Dante, recording through the Studio 808 sequencer, mix review, then release. Each beat writes its `maya:*` journal event through the shared verified save-v3 writer; a beat whose studio precondition is unmet is refused, and a forged or out-of-order marker fails closed.

The route ships **no character dialogue**. Maya and Dante appear as cast cards and as figures in the room carrying only their confirmed roles from section 5. No occupation, history, relationship, voice, appearance or line has been invented to fill a scene. The Studio 808 console is real gameplay — four tracks, sixteen steps, tempo, arrangement check, take score, review checks and a release record — and the live room is a panel whose lighting and occupants follow the story stage. The room owns no controls of its own: recording stays on RECORD TAKE and leaving stays on the header link, so neither is duplicated. It is still a browser production toy drawn in CSS, not a rendered 3D studio interior. The released take is stored in the campaign save (`studio.release` in save-v3, one record) so it survives a reload; the in-progress four-track, sixteen-step arrangement now autosaves through the same verified save-v3 writer and restores on reload; career export/import and run-record merges preserve it.

It does **not** yet implement:
- A rendered bus arrival / walk-off / old-face cinematic with final character assets and approved dialogue.
- Approved Maya/Dante dialogue, voice, animation or a rendered Studio 808 interior; the route presents only confirmed roles and objectives.
- A released-record catalog (Studio 808 keeps one record) or a career-wide music economy.
- All seven full career gameplay loops.
- Acts IV–V, final conflicts, endings, or the complete post-story world.
- Unreal build parity or physical-device certification.

Keep implementation status honest and update this section only when source, tests, and release evidence support the change.

---

## 10. Separate Story Bible Arc — The Lost Heir: A Princess's Promise

**Status:** Draft canon — original fantasy storyline, separate from the main TGG World five-act campaign.

**Authority:** This arc exists in the Story Bible as an approved narrative concept for future development (e.g., DLC, expansion, or standalone narrative experience). It does not replace, overwrite, or intersect with the canonical five-act campaign (Local, Maya, Dante, Tariq, seven careers). Character names, exact relationships, and the prophecy's wording remain open canon decisions.

### Arc Summary

A royal family is broken by death, a missing child, a prophecy, and a stepmother determined to hold onto the throne. A princess must uncover the truth before the kingdom loses its rightful future.

### Complete Story Arc

**Chapter 1 — The Prophecy**
A king and queen hear a prophecy warning that their royal family will face a terrible betrayal. When a baby disappears during a palace crisis, the kingdom is told the child is dead. The queen is lost, and the king is left with his daughter, the princess.

**Chapter 2 — The Years of Silence**
Seventeen years pass. The princess grows up surrounded by royal expectations, but she senses that the palace is hiding something. Her stepmother becomes increasingly controlling. A loyal soldier still carries a secret about the missing child.

**Chapter 3 — The Broken Letter**
A mysterious letter and an old promise reveal that the baby might have survived. A spy discovers the princess is investigating. The stepmother tries to stop the truth from reaching the king.

**Chapter 4 — The King's Grief**
The king's health and judgment deteriorate under the weight of grief. The princess tries to reach him, but he refuses to accept that his family could have betrayed him. The kingdom begins to fracture.

**Chapter 5 — The Funeral**
A devastating death shakes the royal family. The princess cries, and her heart breaks. The king cannot bear the loss. He turns to drinking, eventually collapsing on the floor. The princess realizes that she may be the only person left who can protect the kingdom.

**Chapter 6 — The Soldier's Promise**
The soldier finally reveals what happened to the missing baby. The young man believed dead is alive. He has been kept away from the palace to protect him. The soldier's promise, the prophecy, and the broken letter are connected.

**Chapter 7 — The Stepmother's Secret**
The princess discovers that the stepmother and her spy have manipulated the royal household. The princess and the returned heir must decide whether to expose the truth publicly, even if it destroys what remains of their family.

**Chapter 8 — The Lost Heir**
The truth reaches the kingdom. The stepmother's deception is exposed, and the rightful heir returns. The princess refuses to let revenge define the future. She chooses to stand beside her family and help rebuild the kingdom.

**Final Scene — A Promise Kept**
The princess returns to the place where she once cried alone. The soldier gives her the final piece of the old promise. She looks toward the restored kingdom.

The story ends with her words:

> "We were tied together by a promise. We were separated by lies. But we will not be separated by fear again."

### Integration Notes

- This arc preserves the recovered narration: the prophecy, a baby believed dead, years passing, a funeral, a king refusing to lose his daughter, and his grief leading to drinking.
- The connecting events and ending above are new story development; the recovered narration remains the source material.
- This arc must not overwrite Maya, Dante, Tariq, Local, the seven careers, or the five-act campaign structure.
- Implementation (if pursued) would be as a separate narrative layer — DLC, expansion, or standalone mode — with its own characters, locations, and progression systems.

---

## 11. Cinematic production slate and Moving Day staging

**Status:** Proposed development companion. No act order, character history, screenplay dialogue, unlock, or canon data is changed here.

Use the [150-idea cinematic production slate](TGG-WORLD-CINEMATIC-100.md) for the batches, scene card, and verification checklist; use the [master 150 tracker](TGG-WORLD-REALITY-150-TRACKER.md) for scoped implementation and release evidence. On the live game branch, prioritize a continuous, playable Moving Day staging pass: stable garage placement for a new career, load belongings, clear doorway and driveway, drive onto Main Street, reach 721 East, then return home. Preserve the recorded position for existing saves. This sequence is **not** a ruling on placement relative to the five-act opening in §2. The canonical bus, Local, Tariq, Gate 9 and van return before Maya, and seven career paths are unchanged.

When writing a scene, start from this Bible and record the script/source passage, what the player actually does, when control returns, the state saved, and the evidence needed before release. Keep dialogue and conflict decisions marked proposed until approved. Use the browser/physical-device distinction in §7. The Lost Heir remains separate.

### Opening reconciliation for production

- **Main campaign:** preserve the canonical bus arrival and subsequent Local/Tariq order in §2. Apply cinematic upgrades to it only against approved story beats.
- **Fresh New Life / Moving Day:** preserve the shipped family-home start, garage departure and first-apartment progression as the playable New Life opening. Treat this as a separate entry flow until a screenplay explicitly approves its chronological placement. Do not convert an existing save from one path to the other.
- **Airport arrival in the Act I screenplay and older three-act opening:** retain those pages as working/legacy material. They are not alternate production canon and must not replace the bus beat or unlock Maya early. Audit and promote only approved passages with a named state transition and normal-controls proof.

This is a production routing rule, not a new narrative event or a claim that the game already exposes all paths as separate buttons. Track any integration decision here and in the corresponding playable screenplay before changing either entry flow.
