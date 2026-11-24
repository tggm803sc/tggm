# TGG World — Story Bible 1.0

**Status:** master narrative document, first locked draft; Phase 2 (cast, careers, backgrounds) complete.
**Baseline:** `ef145f1` (World Lab 4.1), Story Bible 1.0 at `af1633e`, Phase 2 on top. Phase 2 adds cast records, the career storyline document and background display copy — no save format, mission, career or World Lab changes.
**Runtime canon:** `src/world/data/bible.js` (world, careers, backgrounds), `src/world/data/cast.js` (19 characters after Phase 2), `src/world/data/story.js` (3 chapters, 13 missions, scenes) and `src/world/career-loops.js` (seven career loops). Where this document and the running game disagree, the running game wins until the listed retrofit is approved.

**Deliverable tracker:** 5 of 14 complete. Full status in §9.3.

---

## 0. How to read this document

This is the master narrative source. Missions, screenplays, cinematics, voice lines, assets and chapter builds should be derived from it rather than invented beside it.

Status labels used throughout:

- **PLAYABLE** — exists in the current build; dialogue and objectives are already scripted.
- **SCRIPTED** — screenplay exists in the data, but the mission is not playable end to end.
- **OUTLINED** — new in Story Bible 1.0; no code, scene or asset exists yet.
- **RETROFIT** — existing playable content that needs a line, framing or label change to match this bible; listed in §9.2 and not applied yet.

Canon rules:

1. The player is from Meridian. They grew up here, left, and have come back. They are not a tourist.
2. The player is never forced into music. All seven careers are viable beginnings, middles and endings.
3. The city is contemporary, grounded and warm. It runs on rent, reputation, favours and timing, not on gunplay.
4. Existing saves, careers, missions and World Lab work are preserved. This bible extends the story; it does not restart the game.
5. Every story element must eventually map to a playable scene, a production task or a deliberate cut. Nothing is lore for its own sake.

Naming reconciliation with earlier direction:

- **Harbour Row** is **Harborline** in current canon. This bible uses Harborline.
- **Cypher Plaza** has no location record today. It is adopted here as the public square at the foot of The Current on Studio Row, to be added during the locations pass (§8).
- **Dante** has no character record today. The A&R role is **Deuce Hamilton**. This bible uses Deuce. If Dante is meant to be a separate person, he belongs in the Phase 2 cast pass, not in the spine.

---

## 1. World premise

### 1.1 The city

**Meridian.** Four million people, one river, two banks and a standing argument about what the city sounds like. It exports sound: records, scores, shows, jingles, podcasts and the people who make them. The airport runs all night because the deals do.

Meridian is not a crime sandbox. It is a company town where the company is culture. The power in the city is not a gang; it is a catalog, a radio licence, a lease and a boardroom with a good view of the water.

The districts, as they exist in the game:

| District | Role | Story function |
| --- | --- | --- |
| The Runway | Gateway | Meridian International, cargo, Gate 9, arrivals and departures. Every return starts here. |
| Old Meridian | Roots | Row houses, the community hall, the player's family, the block that is being bought. |
| Studio Row | Creative home | Studio 808, The Current 91.7 FM, rehearsal rooms, the rooms where a name is made. |
| The Vault | Nightlife | The room that decides careers in four-hour blocks. |
| Harborline | Industry | Docks, venues, offices. Capital with a view and a condition attached. |
| Crown Heights | Power | Crown Records, the label that owns three floors and most of the radio. |
| West Depot | Production | Freight annex, rehearsal rooms, gear cages, the crew that does not care who you were last night. |
| The Salt Flats | Escape | Where the road stops being a road. Racing, crews and a different kind of consequence. |

The city is a character with four moods: **arrival** (Runway at night), **belonging** (Old Meridian), **ambition** (Studio Row and Crown Heights) and **escape** (the Flats). Every act moves between them.

### 1.2 The player

The player is **24**, born and raised in Old Meridian, and has been away for **five years**. They left at nineteen with a bag, a promise and something unfinished. They come back with no career, no leverage and no room booked.

They know the city's shortcuts and its history. They do not know who owns what now. That gap — between the city they remember and the city that exists — is the engine of the opening.

The player begins with:

- a place to sleep (their mother's back room, a friend's couch, or a rented room, depending on the opening choice);
- a basic vehicle or transit access;
- a phone, a family, a childhood friend, an old rival and one contact who can get them work;
- limited cash and no professional reputation;
- seven viable directions and no obligation to choose music.

The player speaks. Player lines are authored text; voice-over is not locked. The protagonist is customizable in appearance, gender presentation and background, but the family, the block and the history are fixed canon so the city can remember them.

### 1.3 The central dramatic question

> **When the city hands you the pen, what will you sign?**

Everything in the story is a version of that question:

- Tariq hands the player a clipboard: sign for the crate.
- Maya hands the player a session: sign your name to a record you did not make alone.
- Crown hands the player a contract: sign away the masters.
- Ade hands the player a term sheet: sign for the block.
- Marisol hands the player the keys: sign for the next kid.
- The finale hands the player a pen with the whole city watching.

The answer is not a good/bad toggle. It is a position on four axes: **ownership**, **belonging**, **craft** and **notoriety**. Those axes produce the endings.

### 1.4 Themes

1. **Home versus escape.** Leaving was the only way to become someone; coming back is the only way to find out who.
2. **Ownership versus access.** A door is not the same as a deed. Crown offers access; Maya offers ownership; Ade offers both with a price.
3. **Craft versus content.** A record that lasts and a post that performs are different objects, and the city pays for both.
4. **Community versus ambition.** The block raised you; the industry wants you to leave it behind.
5. **The price of being remembered.** Meridian remembers hits, favours, betrayals and who showed up.

### 1.5 Tone and rating

Grounded, cinematic, warm. Handheld camera language, sodium street light, wet asphalt, diegetic music. Dialogue is fast, specific and funny; sentiment is earned, never announced. Target ESRB T / PEGI 12: language, suggestive themes, simulated gambling references, alcohol. No graphic violence, no gunplay as a story solution.

### 1.6 The seven doors

The seven careers are not classes; they are doors into the same city. Each has its own first opportunity, mentor, rival, venue, progression and ending. The main spine is shared; each act contains a career chapter that changes what the player does inside it.

| Career | First door | Mentor | Rival / pressure | Home room | Ending pole |
| --- | --- | --- | --- | --- | --- |
| Music Artist | Open mic at The Vault | Zara Kade | Nia Bellamy, Keon Mercer | Neon Room / The Vault | The Signature |
| Music Producer | Maya's empty session | Maya Osei | Otis Bram, Deuce Hamilton | Studio 808 | The House Sound |
| DJ | Opening slot at The Vault | Skye Adeyemi | Rome Castellanos | The Vault | The Room Mover |
| Actor & Filmmaker | Lena Park's pick-up shoot | Lena Park | Harlan Voss (financier) | Vega Casting / Harborline | The Final Cut |
| Content Creator | Juno Reyes' collab week | Juno Reyes | The algorithm, the press | The Current | The Signal |
| Entrepreneur | Ade Okonkwo's Harborline pitch | Ade Okonkwo | Rome Castellanos, Voss | Harborline | The Owner |
| Event Promoter | Rome's Friday slot | Rome Castellanos | Ade Okonkwo | Neon Room / The Vault | The Market Maker |

No career is a tutorial for another. A player can finish the spine as a promoter who never records a song, an actor who never plays a set, or a producer who never performs. Cross-career collaboration is always available and always optional.

The full seven storylines — door, loop, Act 3 and Act 4 chapters, finale work, endings and homecoming threads — are written in `docs/TGG-WORLD-CAREER-STORYLINES.md`.

---

## 2. Central storyline

### 2.1 Synopsis

**Act 1 — A New Beginning.** The player comes home. Tariq picks them up at Meridian International because their mother asked him to, not because there is a job. Old Meridian has changed: the salon has a rezoning notice, the community hall is quieter, an old friend stayed and an old rival never left. The player chooses a room, a ride and a direction. On the first night, Tariq calls: Maya Osei needs a crate moved before her session dies.

**Act 2 — The First Opportunity.** The Gate 9 run is the player's first paid night and their first proof that the city still has a use for them. Maya gives them one hour in Studio 808. Zara gives them a dead midnight slot. Rome gives them a stage with Crown watching. By the end of the act the player has a release, a contact list and the label's attention.

**Act 3 — Building a Name.** Crown makes an offer. Harborline makes a counter-offer. The Salt Flats make an invitation. Nia comes back into the room with a record neither label can own alone. Marisol's hall is sold out from under the block. Maya, the label and the neighbourhood all ask for the same signature. The player signs something — a split, a deal, a future — and the city answers.

**Act 4 — The Rise.** The signature buys a season, not a life. Money arrives with conditions: a venue, a festival, a catalog play, a Crown counter-move. The player's family needs help, their crew needs cover, and the Flats offer the only place where the arithmetic is simple. Keon Mercer, who stayed, makes the player prove the homecoming was not a performance. Crown makes the final offer.

**Act 5 — The Legacy.** The block, the festival, the catalog and the family converge on one week. The player makes the last record with the people who are still in the room, then decides what the city gets to keep. Meridian continues afterward: the salon, the hall, the venue, the station, the crews and the next kid all carry the result.

### 2.2 The spine in one line per act

1. **Homecoming:** you come back with nothing and are remembered as someone who left.
2. **First Opportunity:** you are useful before you are good.
3. **Building a Name:** you are offered a pen before you are ready.
4. **The Rise:** you find out what the pen costs.
5. **The Legacy:** you decide who holds it next.

### 2.3 Antagonism

There is no single villain to defeat. Pressure comes from four directions:

- **Harlan Voss / Crown Records** — the system: patient, polite, owns the distribution and the radio. He offers the player the thing they want at the price of the thing they are.
- **Ade Okonkwo / Harborline** — capital: not cruel, not kind, just arithmetic. He will buy the block, the venue and the festival, and he will make the numbers work.
- **Keon Mercer** — resentment: the friend who stayed and watched the player leave. He is not wrong about everything, and he can be redeemed.
- **The player's own choices** — the only antagonist that follows them into Act 5. Every ending is an answer to a question the player asked themselves in Act 1.

### 2.4 The stake engine

Two concrete assets keep the story from floating:

- **The block.** Nadine's salon, Marisol's hall and the row houses around them. Harborline wants the land; the city calls it mixed use. The player can save it, sell it, buy it or lose it.
- **The catalog.** The masters, splits and recordings the player makes. Crown wants to own them; Maya wants to prove they can travel without a major; Ade wants them as collateral; the player decides whether they are property, commons or a gift.

Both are introduced in Act 1, tested in Act 3 and settled in Act 5.

### 2.5 Story motifs

- **Keys and doors.** Rooms, access, who holds the key.
- **Signatures.** Every act ends with a name on a page.
- **The river.** Crossing it changes which side of the city owns you.
- **The last song.** Each act's creative climax is a performance, not a fight.
- **The 6:40.** The train/flight time the player left on, echoed when they return and when they consider leaving again.

---

## 3. The protagonist

### 3.1 Canon

- **Age:** 24.
- **Home:** Old Meridian, two streets from the community hall.
- **Family:** Nadine Rowe (mother), Imani Rowe (younger sister). Father absent from the story; not a mystery box, simply not part of the present.
- **Childhood:** Nia Bellamy (same block, same choir), Dre Whitfield (best friend, stayed), Keon Mercer (rival, stayed, never forgave the leaving).
- **Absence:** five years away. The player left at nineteen. Why they left is a creation choice with three canonical answers (below), and the city remembers the version it prefers.
- **Return:** arrives at Meridian International with one bag, no session and no plan. Tariq picks them up because Nadine asked.

### 3.2 Creation choices that become history flags

The avatar creator already covers appearance and background. Story Bible 1.0 adds three narrative choices, all optional in expression but fixed in consequence tracking:

1. **Why did you leave?**
   - *Ambition* — "I outgrew this block." (bonus: industry doors; cost: family trust)
   - *Family* — "I was running from something here." (bonus: Nadine/Imani trust; cost: Keon respect)
   - *Failure* — "I didn't make it anywhere else." (bonus: empathy/community; cost: starting confidence)
2. **What did you promise?**
   - *To send for Imani.*
   - *To pay Nadine back.*
   - *To put the block on the map.*
   - *Nothing. You knew better.*
3. **Who did you ghost?**
   - Nia (the friendship).
   - Keon (the rivalry).
   - Dre (the band).
   - Nobody (you told everyone the truth).

These flags colour dialogue in Acts 1–3 and determine which relationship fate appears in the epilogue. They do not gate careers or endings.

### 3.3 Backgrounds

The five backgrounds are preserved as playable options. Every one is now a **return**: the player grew up in Meridian, has been away five years, and comes back to a city that changed without them. The `outsider` id is kept for save compatibility; its label is now **The Long Way Back**.

| Background (id) | Home district | The return | Starting effects (unchanged) | Natural first doors |
| --- | --- | --- | --- | --- |
| Hometown Hero (`hometown-hero`) | Old Meridian | Grew up two streets from the hall, left at nineteen, came back with a suitcase and a promise. Canon default. | +8 reputation, +10 energy, free couch | Artist, promoter, entrepreneur |
| Trust Fund Escapee (`trust-fund`) | Crown Heights | The family name is on a building. Left to get out from under it; came back with an allowance still trying to be refused. | +$1,500, −3 reputation, Crown Heights doors | Entrepreneur, producer, actor |
| Third Shift (`graft`) | Harborline | Worked every hourly job in the city, left when the shifts stopped adding up, came back knowing what a night costs. | +15 energy, +$250, +2 reputation, cheaper upkeep | Promoter, DJ, producer |
| Conservatory Dropout (`prodigy`) | Studio Row | Left for the conservatory, came back with ears, debt and no patience for a room that cannot hear the problem. | +2 production, +3 reputation, −$100, free first studio hour | Producer, actor, artist |
| The Long Way Back (`outsider`) | The Runway (arrival, not origin) | Grew up here, left for somewhere that never fit, and came back the long way. The city remembers the kid; the industry does not. | +$400, +20 energy, −5 reputation, +3 contacts | Creator, DJ, actor |

#### 3.3.1 Career entry points

Affinity is dialogue and leverage, never a gate. This table names which background sharpens each career's first door; every background can open every door.

| Career | Background that sharpens it | Why | What the background cannot buy |
| --- | --- | --- | --- |
| Music Artist | Hometown Hero | The block fills the first twenty minutes and Nadine is the first audience. | A slot; Zara still books on the record. |
| Music Producer | Conservatory Dropout | Training Maya can hear before she trusts it; the debt makes session money urgent. | The console; `m1-02` still unlocks it. |
| DJ | Third Shift | Knows every load-in, every close and every room's real hours. | The booth; Rome still counts the door. |
| Actor & Filmmaker | Trust Fund Escapee | Can afford an unpaid read and already knows the Crown Heights rooms. | The part; Marisol still reads the pages. |
| Content Creator | The Long Way Back | An outsider's eye with a local's memory is the channel's whole voice. | An audience; Juno's collab week is still borrowed reach. |
| Entrepreneur | Third Shift | Knows what a shift costs, which is why Cass's counter test lands. | Capital; Ade's term sheet is still the door. |
| Event Promoter | Hometown Hero | The first fifty tickets are people who remember the player's mother. | The room; Rome's Friday is still a favour. |

#### 3.3.2 What a background never changes

- No background grants a mission, venue, career track or decision flag.
- No background moves the Gate 9 prerequisite, the Act 2 order or the `m3-04-signature` act break.
- No background changes the protagonist's canon: age 24, five years away, Nadine and Imani Rowe, Old Meridian, Tariq at the airport.
- Affinity changes one Act 1 line and one Act 5 epilogue line, not the plot.
- Ids, districts and `effects` are unchanged, so existing profiles load and apply the same starting numbers.

### 3.4 Starting conditions

The current career table already gives each career cash, skills, reputation and a first opportunity. Story Bible 1.0 adds the shared starting state:

- **Home:** Nadine's back room (free, family pressure), Dre's couch (free, friendship pressure), or a room above The Vault paid weekly (costly, independence).
- **Ride:** Nadine's old sedan (slow, sentimental), Tariq's spare cargo van (practical, owes him), or transit and lifts (cheap, unreliable).
- **Cash:** career starting cash, minus the first week's rent if the player chose independence.
- **Reputation:** the block knows the player; the industry does not. Local only, whatever the family name is worth.

These choices feed Act 1 dialogue and the Act 5 epilogue, not the difficulty curve.

---

## 4. Character directory

### 4.1 Existing cast (runtime canon)

These twelve already exist in `src/world/data/cast.js`. The "player link" column is new canon for Story Bible 1.0 and does not yet exist in data.

| Character | Role | Want / wound | Voice | Player link | Story function |
| --- | --- | --- | --- | --- | --- |
| **Maya Osei** (34, she/her) | Producer, owner of Studio 808 | Prove Meridian sound travels without selling the catalog / her best artist left for Crown and stopped calling | Low, precise, dry; instructions as questions | The first person to give the player a room; becomes partner or mirror | Gatekeeper → partner; Act 2 mentor, Act 5 conscience |
| **Tariq Vaughn** (41, he/him) | Night cargo supervisor, Meridian Air Cargo | Get his crew home safe / a loader was hurt on his watch | Warm, fast, practical; calls everyone "boss" | Family friend; picks the player up in Act 1, gives them the Gate 9 job in Act 2 | The city's first hand; loyalty test in Act 4 |
| **Nia Bellamy** (26, she/her) | Artist, Crown Records | Make a record that sounds like her / left Studio 808 and cannot admit it was a mistake | Quick, charming, deflecting; honest only about music | Grew up on the same block; the friend who made it and the mirror who left | Rival → collaborator; Act 3 split record |
| **Harlan Voss** (52, he/him) | President, Crown Records | Consolidate the city's catalog / was an artist nobody remembers | Measured, corporate, never threatens | The system that offers the player everything | Antagonist; Act 4–5 final offer |
| **Lena Park** (31, she/her) | Filmmaker, pick-up director | Direct one feature / her first feature collapsed | Rapid, visual, impatient with indecision | The actor/filmmaker door; shoots the player's first visual | Mentor for film careers; Act 4 festival |
| **Rome Castellanos** (38, he/him) | Promoter, owner of The Vault | Keep the room relevant / his first club closed owing everyone | Big, fast, transactional | The promoter/DJ door; books the player's first stage | Gatekeeper, then partner or obstacle |
| **Skye Adeyemi** (24, they/them) | DJ, The Vault resident | Turn a residency into a catalog / "next" for three years | Quiet, wry, sudden about drum sounds | The DJ door and the first honest feedback | Mentor; Act 4 collaborator |
| **Juno Reyes** (22, she/her) | Content creator, 1.2M followers | Build a media company / afraid the audience is all she has | Bright, fast, narrates in captions | The creator door; childhood-adjacent friend of Imani | Mentor/peer; Act 3 exposure, Act 5 media |
| **Ade Okonkwo** (45, he/him) | Investor, Harborline Group | Own the riverfront / sold his first venue for his father's care | Slow, considered, lets silence negotiate | The entrepreneur door; wants the block | Capital antagonist and possible co-owner |
| **Zara Kade** (29, she/her) | Radio host, 91.7 The Current | Keep one station free of Crown / The Current is one ratings quarter from sale | Cinematic radio voice, normal and funny off air | The artist door; gives the player a dead midnight slot | Champion; Act 3 broadcast, Act 5 platform |
| **Deuce Hamilton** (33, he/him) | A&R, Crown Records | Find the next act before the independents / signed an artist he watched erased | Easy, funny, remembers your last release | Crown's friendly face; recruits the player twice | Friendly obstacle; possible defector |
| **Marisol Vega** (47, she/her) | Community hall director, Old Meridian | Keep the hall free for the next kid / the city keeps rezoning her block | Direct, maternal, ends conversations with a task | The player's "aunt"; the block's conscience | Home base; Act 3 hall crisis, Act 5 keys |

### 4.2 Homecoming cast (new in Story Bible 1.0)

These characters were added to `cast.js` in Phase 2. They are runtime canon now; their ids are stable and must not be renamed.

| Character | Role | Want / wound | Voice | Player link | Story function |
| --- | --- | --- | --- | --- | --- |
| **Nadine Rowe** (51, she/her) | Owner, Nadine's salon, Old Meridian | Keep the salon and her kids close / spent twenty years holding a block together that is being sold | Blunt, funny, guilt as a love language | The player's mother; the reason they came back | Family stake; Act 1 promise, Act 5 lease crisis |
| **Imani Rowe** (20, she/her) | Radio intern at The Current; aspiring manager | Run something real / terrified of being the one who stayed for nothing | Fast, funny, terminally online, braver than she knows | The player's younger sister; wants to manage them | Family stake and comic engine; Act 3 leak, Act 5 partner |
| **Dre Whitfield** (27, he/him) | Cargo loader, Tariq's crew; keys player | Keep his kid and his mother secure / gave up the band and never said why | Warm, tired, dry; talks in half-sentences | The player's oldest friend; got them the Gate 9 shift | Loyalty test; Act 4 injury raises the cost of ambition |
| **Keon Mercer** (28, he/him) | Artist and Crown showcase host; stayed | Be respected without leaving / believes the player abandoned the block | Sharp, performative, wounded; jokes before he cuts | The old rival who never forgot | Antagonist foil; Act 3–4 pressure, possible redemption |
| **Rae Sloane** (30, she/her) | Captain, Salt Flats crew "The 9s" | Win the long straight and keep her crew paid / lost a brother to a bad run | Calm, sparse, amused by danger | The racing door; the only person who does not care about the industry | Racing storyline guide; Act 4 |

### 4.3 Referenced cast promoted in Phase 2

Two names already appeared in career and venue content. They now have full cast records under their existing NPC ids:

- **Otis Bram** (`otis-bram`, 44) — owner of Crown Records, the shop and listening room that share a name with the label. Independent of Voss; hosts the sessions referenced by the artist/producer career loops. Respects only finished work.
- **Dee Marchetti** (`dee-marchetti`, 36) — rehearsal manager at West Depot. Keeps Room One for crews who show up; neutral ally to producers and promoters.

### 4.4 Character-count check

- 19 cast records (12 original + 7 Phase 2), plus the player character.
- Every career has a mentor and a pressure character.
- Every act has at least one family scene and one industry scene.
- Every principal character except Voss and Rae appears in Act 1 or Act 2.

---

## 5. Relationships, factions and rivalries

### 5.1 Core relationship map

- **Player ↔ Nadine:** love, obligation, the salon. Nadine wants the player to stay; the player wants to be worth staying for.
- **Player ↔ Imani:** admiration and protectiveness. Imani wants in; the player wants her safe. She will not stay safe.
- **Player ↔ Dre:** the friendship that did not leave. Dre got the player the first shift; the player gets him involved in a world that can hurt him.
- **Player ↔ Tariq:** the uncle figure. He asks for nothing and remembers everything.
- **Player ↔ Marisol:** the block's conscience. She is impressed by showing up, not by success.
- **Player ↔ Maya:** gatekeeper and mirror. Maya made three artists famous and kept none; the player is the next chance to do it differently.
- **Player ↔ Nia:** childhood friend, rival, collaborator. Both left in different ways; both came back to the same room.
- **Player ↔ Keon:** the one who stayed. He believes the player's homecoming is a press tour. He is not entirely wrong.
- **Player ↔ Voss:** the offer. He never raises his voice and never loses.
- **Player ↔ Ade:** the deal. He will make the player rich and own the thing that made them.
- **Player ↔ Rome:** the room. He likes the player until they cost him a Friday.
- **Player ↔ Zara:** the signal. She plays what she likes and says so on air.
- **Player ↔ Skye:** the craft. The first person to tell the truth about the track.
- **Player ↔ Juno:** the audience. She can make the player trend and cannot make rent.
- **Player ↔ Lena:** the image. She will shoot the first visual for cost if she likes the song.
- **Player ↔ Deuce:** the friendly door. He remembers your name and your last release, and he is paid to.

### 5.2 Factions

| Faction | Stance | Goal | Player relationship |
| --- | --- | --- | --- |
| Studio 808 / Maya's collective | Ally | Ownership without a major | Creative home; can become partner or loss |
| Crown Records | Rival | Own the catalog and the stations | Access with a price; the main structural pressure |
| The Vault | Neutral | Keep the room full and relevant | Stage, income, Rome's ledger |
| Harborline Group | Neutral | Buy the riverfront before it becomes a brand | Capital, property, the block |
| Meridian Air Cargo | Ally | Move freight, protect the crew | First job, Tariq, Dre |
| Salt Flats crews | Dormant → ally/rival | Speed, respect, a reason to leave the city | Racing, Rae, Keon's challenge |
| Old Meridian block | Ally | Keep the hall and the row houses | Family, Marisol, the ending |

### 5.3 Rivalries

1. **Player vs. Keon** — the homecoming argument. Keon stayed; the player left. Resolved by respect, money or distance.
2. **Player vs. Nia** — the mirror. Both are talented, both left something, both want the same room. Resolved by a split record or a broken friendship.
3. **Maya vs. Voss** — the old war. Voss took her artist; Maya will not say his name. The player becomes the next battlefield.
4. **Nia vs. Maya** — the apology that has not happened. The split record forces it.
5. **Rome vs. Ade** — the room vs. the block. Ade owns the land under The Vault; Rome owns the night.
6. **Deuce vs. Voss** — the employee who still loves the music. The player can give him a reason to defect.
7. **Dre vs. the player's ambition** — not a villain, a cost. Dre's injury in Act 4 is the bill for the rise.

### 5.4 How the city remembers

Relationship state is tracked in four visible ways:

- **Trust** — small dialogue and favour gates (Tariq, Nadine, Imani, Maya, Marisol, Dre).
- **Respect** — professional standing (Voss, Ade, Rome, Zara, Otis Bram, Keon).
- **Debt** — favours owed and called in (Tariq's van, Ade's terms, Rome's Friday).
- **History flags** — the decisions in §7.1, surfaced in barks, radio segments and epilogue cards.

No relationship is a single meter. A character can respect the player and not trust them; that is the point.

---

## 6. Five-act chapter outline

### 6.0 Structure

- **24 spine chapters** across five acts (Act 2 is mission-scale: one chapter per existing mission).
- **Career chapters** slot into Acts 3 and 4 (seven variants each), so every career gets its own middle without forking the spine.
- Existing chapters map into the spine without deletion:

| Existing chapter | Existing missions | New spine home |
| --- | --- | --- |
| `ch1-arrival` | m1-01 … m1-04 | Act 2, chapters 2.1–2.4 |
| `ch2-signal` | m2-01 … m2-05 | Act 3, chapters 3.1–3.3 |
| `ch3-room-808` | m3-01 … m3-04 | Act 3, chapters 3.4–3.5 |

The existing data keeps its ids. The spine adds acts and chapters around them; no mission is renamed or deleted.

---

### ACT 1 — A NEW BEGINNING

**Purpose:** establish the return, the block, the family, the ride, the career choice and the rules of the city. No industry mission yet. The act ends with the phone call that starts Act 2.

**Act turn:** the player chooses a direction, then the city asks for a favour.

#### Chapter 1.1 — The 6:40 Home (OUTLINED)

- **Purpose:** arrival, reunion, the changed city.
- **Cast:** Tariq, Nadine (phone), Imani (phone).
- **Locations:** Meridian International (Terminal B), river crossing, Old Meridian.
- **Beats:**
  - Opening cinematic: the plane/train arrives; the city from the air; the 6:40 motif.
  - Tariq waits with the cargo van because Nadine asked him to. He does not offer a job.
  - Tutorial: walk, camera, phone, map. The player reads three messages from home.
  - Drive/ride through Old Meridian. Recognisable places, changed places.
- **Decision:** what the player tells Tariq about why they came back (Ambition / Family / Failure flag).
- **Unlocks:** Old Meridian, phone contacts, free roam.
- **Status:** new. Reuses the existing airport geometry and van; the Gate 9 mission itself stays untouched in Act 2.

#### Chapter 1.2 — The Block (OUTLINED)

- **Purpose:** family, community and the first sight of the threat.
- **Cast:** Nadine, Imani, Marisol, Dre (introduced), Keon (seen).
- **Locations:** Nadine's salon, Meridian Community Hall, River Steps.
- **Beats:**
  - Nadine's salon: the rezoning notice; the "real job" conversation.
  - Marisol's hall: the first stage the player ever stood on; the hall is quieter now.
  - Dre: the old friend who stayed; he has a kid, a night shift and a keyboard.
  - Keon: a showcase poster with his name on it; he sees the player and does not cross the street.
- **Decision:** promise to help the block, promise to help Imani, or promise nothing.
- **Unlocks:** salon and hall as locations; Marisol and Dre contacts; the block flag.

#### Chapter 1.3 — A Room and a Ride (OUTLINED)

- **Purpose:** establish the player's base and mobility.
- **Cast:** Nadine, Dre, Tariq.
- **Locations:** Old Meridian, Tariq's lot, The Vault rent office.
- **Beats:**
  - Choose a room: Nadine's back room (free, curfew, family), Dre's couch (free, chaos, friendship), room above The Vault (rent, independence).
  - Choose a ride: Nadine's sedan (slow, sentimental), Tariq's spare van (practical, a favour owed), transit (cheap, unreliable).
  - First drive tutorial; first fuel/condition lesson.
- **Decision:** the room and the ride; both colour dialogue and the epilogue.
- **Unlocks:** home base, vehicle or transit, garage/service access.

#### Chapter 1.4 — Seven Doors (OUTLINED)

- **Purpose:** career selection as story, not menu.
- **Cast:** Zara, Maya, Skye, Lena, Juno, Ade, Rome (one scene each, short).
- **Locations:** Old Meridian, Studio Row, The Vault, Harborline, The Current.
- **Beats:**
  - Seven short "first hour" vignettes, one per career, each showing the work and the person who guards it.
  - The player accepts one first opportunity; the choice sets the career track but can be changed once before Act 3.
  - Each vignette teaches one core verb: perform, produce, mix, audition, publish, negotiate, promote.
- **Decision:** the first career.
- **Unlocks:** career track, first venue work, career-specific contact.

#### Chapter 1.5 — First Night (OUTLINED)

- **Purpose:** free-roam orientation and the inciting call.
- **Cast:** Imani, Dre, Keon (optional), Tariq (phone).
- **Locations:** Old Meridian, Studio Row, The Vault queue, river bridge.
- **Beats:**
  - Explore, earn a little cash, see the city's night economy.
  - Optional: Nia's rooftop post-release party (first Nia scene; she remembers the player).
  - Optional: Keon's showcase queue (first rivalry scene).
  - Tariq calls: a crate, a deadline, a favour. The player can say yes, ask what it pays, or say not tonight.
- **Decision:** take the Gate 9 call or defer it (deferring changes Tariq's opening line, not the mission).
- **Unlocks:** Act 2.
- **Act 1 exit:** the player has a home, a ride, a career direction and a debt to the block.

---

### ACT 2 — THE FIRST OPPORTUNITY

**Purpose:** the existing playable opening. The player becomes useful, then visible. Ends with a release and Crown's first approach.

#### Chapter 2.1 — Deadline at Gate 9 (PLAYABLE: `m1-01-deadline-gate-9`)

- **Purpose:** first paid night; tutorial for driving, loading and delivering.
- **Cast:** Tariq, Maya (loading bay), Zara (radio, voice only).
- **Locations:** Terminal B, Gate 9, cargo shed, river bridge, Studio 808 loading bay.
- **Beats:** the existing six objectives (meet Tariq, van, cargo, load, deliver, unload).
- **Decision:** call Maya, call Tariq back, or call nobody.
- **Reward/unlock:** $1,200, reputation, Studio Row, cargo van, The Room.
- **Retrofit:** Tariq's opening line acknowledges the return ("Five years and you still travel light"). The mission structure does not change.

#### Chapter 2.2 — The Room (PLAYABLE: `m1-02-the-room`)

- **Purpose:** first creative test; the studio as gameplay.
- **Cast:** Maya.
- **Locations:** Studio 808 control room.
- **Beats:** enter, meet Maya, build an eight-bar loop, play it for her, save the session.
- **Decision:** start with drums, melody or a sample.
- **Reward/unlock:** reputation, Studio 808 session tool, Play It for the City.
- **Retrofit:** one Maya line references the block ("You're Nadine's kid. That explains the stubbornness").

#### Chapter 2.3 — Play It for the City (PLAYABLE: `m1-03-play-it-for-the-city`)

- **Purpose:** first live set; Zara as gatekeeper.
- **Cast:** Zara, Neon Room door staff.
- **Locations:** Studio Row, The Neon Room.
- **Beats:** drive, meet Zara, line check, play the set, collect the guarantee.
- **Decision:** pitch the record, pitch the room, or pitch honestly.
- **Reward/unlock:** cash, reputation, Neon Room and The Current landmarks.

#### Chapter 2.4 — First Drop (PLAYABLE: `m1-04-first-drop`)

- **Purpose:** first release; Crown enters the story.
- **Cast:** Rome, Deuce (corner booth), Maya (phone).
- **Locations:** The Vault.
- **Beats:** soundcheck, play the set, handle the aftermath and the envelope.
- **Decision:** take Crown's deal, stay independent, or ask Maya.
- **Reward/unlock:** cash, reputation, Act 3.
- **Act 2 exit:** the city has heard the player; Crown has their name.

---

### ACT 3 — BUILDING A NAME

**Purpose:** contracts, rivals, the block and the first real ownership choice. This act contains the existing chapter-two and chapter-three content plus a new bridge.

#### Chapter 3.1 — Paper (PLAYABLE: `m2-01-crown-offer`, `m2-02-the-vault-set`)

- **Purpose:** the contract and the room that pays for it.
- **Cast:** Rome, Deuce, Maya (phone), Skye.
- **Locations:** The Vault.
- **Beats:** read the contract, call Maya, decide; build the set, hold the room, earn the encore.
- **Decision:** sign / counter / walk; play the encore or bring the lights up.
- **Unlocks:** Harborline Money.

#### Chapter 3.2 — Money and Rooms (PLAYABLE: `m2-03-harborline-money`, `m2-05-depot-session`)

- **Purpose:** capital versus craft; the first crew.
- **Cast:** Skye, Ade, Nia, West Depot crew.
- **Locations:** The Current, West Depot.
- **Beats:** tour the room, negotiate equity versus control, sign or walk; load the room, run the rehearsal, answer the crew.
- **Decision:** take equity / take control / walk; crew / solo / walk.
- **Unlocks:** The Flats invite.

#### Chapter 3.3 — The Flats (PLAYABLE: `m2-04-flats-invite`; OUTLINED extension)

- **Purpose:** racing enters the story as a choice, not a genre swap.
- **Cast:** Nia Bellamy (invite), Rae Sloane, Keon Mercer.
- **Locations:** Studio Row, Salt Flats, Route 9 Diner.
- **Beats:** take the van, meet the crew, run the straight; optional diner scene with Rae and Keon.
- **Decision:** run clean or run for the card; accept Rae's crew offer or stay independent.
- **Reward/unlock:** cash, reputation, Flats card, Rae contact.
- **Note:** the existing mission stays exactly as playable. The extension adds the Rae/Keon scene and the crew flag only in a later content pass.

#### Chapter 3.4 — Room 808 (PLAYABLE: `m3-01-the-split`, `m3-02-live-at-the-current`, `m3-03-meridian-sound`)

- **Purpose:** the three rooms that define the player: the studio, the station, the hall.
- **Cast:** Nia, Zara, Voss (phone), Marisol; Maya referenced.
- **Locations:** Neon Room (benefit for the hall), The Current. The hall itself is the stake, not a playable venue in this chapter.
- **Beats:** hear Nia out, cut the record, sign the split; prep the show, go live, handle Voss's call-in; rally the hall, run the show, save the hall.
- **Decision:** even / major / bought split; name Voss / duck Voss / call him out; fund / press / sell the hall.
- **Unlocks:** Signature.

#### Chapter 3.5 — Signature (PLAYABLE: `m3-04-signature`)

- **Purpose:** the act climax and the current end of playable content.
- **Cast:** Maya; Nia, Voss, Ade and Marisol are referenced in the boardroom.
- **Locations:** Harborline boardroom.
- **Beats:** cut the final record, choose the future, credits.
- **Decision:** own / share / sell the catalog.
- **Reward:** $10,000, reputation, Act 3 break.
- **Canon note:** the existing credits become an **act break**, not the end of the game. Act 4 unlocks after the choice; the player can keep playing the open city.

#### Chapter 3.6 — After the Pen (OUTLINED)

- **Purpose:** consequences of the signature and the bridge to the rise.
- **Cast:** Keon, Deuce, Nadine, Imani.
- **Locations:** Old Meridian, Crown Heights, Studio Row.
- **Beats:**
  - The city reacts to the signature: radio, press, the block, the label.
  - Keon's Crown-backed showcase: he offers the player a slot as a favour or a trap.
  - Nadine's salon gets a Harborline letter; Imani leaks a story or protects one.
  - Deuce makes the first Act 4 approach.
- **Decision:** help Keon / upstage him / skip the showcase; tell Imani the truth / manage her / shut her out.
- **Unlocks:** Act 4, property leads, festival invitation.
- **Career chapter:** *The First Name* (below).

#### Act 3 career chapter — The First Name (OUTLINED, seven variants)

| Career | Chapter title | Core scene | Unlock |
| --- | --- | --- | --- |
| Artist | The Set That Sticks | Neon Room headline test against Nia's bill | Headliner slot |
| Producer | The Credit | Finish a side for a paying artist with Otis Bram listening | Studio credit |
| DJ | Four Hours | Hold The Vault from 2 a.m. to close | Residency offer |
| Actor | The Callback | Lena's pick-up shoot turns into a real read | Casting access |
| Creator | The Series | Juno's collab week becomes the player's own show | Platform deal |
| Entrepreneur | The First Venue | Buy or lease a room with Ade's paper | Venue ownership lead |
| Promoter | The Night With a Name | Build a night that survives a headliner cancellation | Series night |

---

### ACT 4 — THE RISE

**Purpose:** money, property, fame and the cost. The signature from Act 3 creates opportunities and enemies. Act 4 is where the player's career and the block pull in opposite directions.

**Act turn:** the player has enough to buy something; everything they can buy asks for something back.

#### Chapter 4.1 — The Price of a Name (OUTLINED)

- **Purpose:** fame as pressure, not reward.
- **Cast:** Voss, Deuce, Zara, Nadine, Imani.
- **Locations:** Crown Heights, The Current, Old Meridian.
- **Beats:**
  - Press day: the player is a story now; the version the city tells is not theirs.
  - Crown's response to the signature: a better offer, a quieter threat, a radio edit.
  - Nadine's salon: the lease letter; Imani's tuition; the family asks for a decision.
  - Deuce offers a way inside Crown that does not require selling.
- **Decision:** take the Crown meeting / send Deuce away / leak the offer; pay the family's bills / let them ask / refuse.
- **Unlocks:** property leads, festival lineup, Act 4 career chapter.

#### Chapter 4.2 — Rooms of Your Own (OUTLINED)

- **Purpose:** property and institution building.
- **Cast:** Ade, Rome, Maya, Marisol.
- **Locations:** Harborline, The Vault, Studio Row, Old Meridian.
- **Beats:**
  - Choose an asset: a studio room, a venue share, the salon building, or the community hall lease.
  - Ade's term sheet versus Rome's door deal versus Maya's collective model.
  - The block's rezoning hearing; Marisol asks the player to speak.
- **Decision:** buy / lease / community-own / walk; speak at the hearing or send Marisol.
- **Unlocks:** property income, venue management, the block flag for Act 5.

#### Chapter 4.3 — The Meridian Festival (OUTLINED)

- **Purpose:** the cross-career showcase; all seven paths can contribute.
- **Cast:** Zara, Skye, Nia, Lena, Juno, Rome, Ade, Voss, Rae.
- **Locations:** Harborline waterfront, The Current stage, Studio Row.
- **Beats:**
  - Build the lineup: artist, DJ, actor's short film, creator's live stream, producer's stage, promoter's door, entrepreneur's venue.
  - Voss tries to buy the headline; Ade tries to own the gate; Rome tries to oversell.
  - The player's career determines which part of the festival they run and which part they save.
- **Decision:** Crown headline / independent lineup / split the bill; pay the crew / cut corners.
- **Unlocks:** festival flag, Act 4 climax, Act 5 opening.

#### Chapter 4.4 — The Long Straight (OUTLINED; optional but consequential)

- **Purpose:** racing and crews as a pressure valve with real stakes.
- **Cast:** Rae, Keon, Dre (crew), Rome (sponsor).
- **Locations:** Salt Flats, Route 9 Diner, The Pit.
- **Beats:**
  - Rae's crew needs a driver; Keon's crew needs a name; Dre wants in.
  - The long straight: one run, one rival, one condition (car, crew, or a favour to Crown).
  - The run is optional. Skipping it closes the racing epilogue and preserves time for the family/festival threads.
- **Decision:** race for Rae / race for Keon / refuse; let Dre drive / bench him.
- **Unlocks:** Flats crew status, vehicle customization, Dre's Act 5 fate.

#### Chapter 4.5 — The Offer (OUTLINED)

- **Purpose:** the final structural choice before Act 5.
- **Cast:** Voss, Ade, Deuce, Maya, Nia.
- **Locations:** Crown Heights, Harborline boardroom, Studio 808.
- **Beats:**
  - Crown offers the catalog, the station and the festival in one package.
  - Ade offers to buy the block and make the player a partner.
  - Nia's split record is the only asset Crown cannot own alone.
  - Deuce chooses a side; Maya states her terms.
- **Decision:** accept Crown / counter with the collective / take Ade's partnership / walk away with the masters.
- **Unlocks:** Act 5; the final choice inherits this position.

#### Act 4 career chapter — The Second Door (OUTLINED, seven variants)

| Career | Chapter title | Core scene | Unlock |
| --- | --- | --- | --- |
| Artist | The Headline | Festival headline versus Nia's co-headline | Career-defining set |
| Producer | The Executive Room | Produce the record that decides the label's year | Executive credit |
| DJ | The Guest Slot | Another city, a bigger room, a price | Tour route |
| Actor | The Lead | Lena's feature finally shoots; Voss finances it | Lead role |
| Creator | The Platform | Juno's company versus the player's channel | Media ownership |
| Entrepreneur | The Block | Buy the block or let Harborline do it | Property empire |
| Promoter | The Festival | Run the whole festival, not just a night | Market-maker status |

---

### ACT 5 — THE LEGACY

**Purpose:** settle the block, the catalog, the family and the career. The finale is a session and a signature, not a shootout.

#### Chapter 5.1 — What the City Owes (OUTLINED)

- **Purpose:** all debts come due in one week.
- **Cast:** Nadine, Imani, Dre, Marisol, Tariq, Keon, Voss, Ade.
- **Locations:** Old Meridian, Harborline, Crown Heights, Studio Row.
- **Beats:**
  - The rezoning vote; the salon lease; the hall's sale; Dre's injury or near-miss.
  - Each ally calls in a favour; each rival makes an offer.
  - Voss's final move: the catalog, the station or the block — he will take one.
- **Decision:** spend the player's leverage on family / block / career / revenge.
- **Unlocks:** The Last Session.

#### Chapter 5.2 — The Last Session (OUTLINED)

- **Purpose:** the creative climax; everyone who is still in the room.
- **Cast:** Maya, Nia, Skye, Dre, Lena, Juno, Zara (depending on career and relationships).
- **Locations:** Studio 808, The Current, the community hall.
- **Beats:**
  - Gather the collaborators the player kept.
  - Create the final work: a record, a film, a festival, a venue opening, a broadcast — career-specific.
  - The work is judged by the player's craft choices across the game, not a single minigame.
- **Decision:** make it for the city / for the catalog / for the people in the room.
- **Unlocks:** The Signature (final).

#### Chapter 5.3 — The Signature (OUTLINED)

- **Purpose:** the final choice and ending determination.
- **Cast:** Voss, Ade, Maya, Marisol, Nadine, Imani, Keon, Nia.
- **Beats:**
  - The city offers the pen one last time: the catalog, the block, the station, the festival.
  - The player signs, shares, sells, burns or walks.
  - The ending is assembled from the four axes and the relationship fates.
- **Decision:** the final signature.
- **Unlocks:** ending, credits, post-game.

#### Chapter 5.4 — After the City (OUTLINED, post-game)

- **Purpose:** the open world continues.
- **Beats:**
  - Epilogue cards: career, family, block, crew, rivals, romance/friendship.
  - City state changes: mural, venue name, radio rotation, salon open/closed, hall saved/sold, Flats crew status.
  - Post-game activities: career loops, venue nights, festivals, random encounters, property management, racing.
  - New Game+ ("The Return"): keep history flags, replay with the city remembering the previous ending.
- **Unlocks:** free roam, legacy activities.

---

## 7. Choices, consequences and endings

### 7.1 Decision ledger

Existing flags in the build:

| Flag | Source | Effect |
| --- | --- | --- |
| `independent` / `crown-deal` / `crown-pending` | First Drop | Independent leverage, Crown pay penalty, or Crown left waiting |
| `crown-signed` / `crown-countered` / `crown-walked` | Crown Offer | Label stance and career leverage |
| `vault-encore` / `vault-walkoff` | The Vault Set | DJ rank gate and pay leverage |
| `harborline-equity` / `harborline-control` / `harborline-walked` | Harborline Money (terms) | Entrepreneur rank gate and side work |
| `harborline-signed` / `harborline-unsigned` | Harborline Money (answer) | Pier access and reputation |
| `flats-clean` / `flats-card` | Flats Invite | Reputation or cash/crew leverage |
| `depot-crew` / `depot-solo` / `depot-walk` | Depot Session | Producer side work and crew terms |
| `split-even` / `split-major` / `split-bought` | The Split | Pay/XP and Nia relationship |
| `voss-named` / `voss-ducked` / `voss-called-out` | Live at The Current | Press and reputation |
| `hall-funded` / `hall-press` / `hall-sold` | Meridian Sound | Block state and reputation |
| `signature-own` / `signature-share` / `signature-sell` | Signature | Ending axis input |

New flags introduced by this bible (to be implemented with the chapters):

| Flag | Source | Effect |
| --- | --- | --- |
| `why-left-ambition` / `why-left-family` / `why-left-failure` | Act 1 creation | Dialogue, Keon/Nadine trust |
| `promise-imani` / `promise-nadine` / `promise-block` / `promise-none` | Act 1 | Act 5 epilogue |
| `home-nadine` / `home-dre` / `home-vault` | Act 1 | Rent, curfew, independence |
| `ride-sedan` / `ride-van` / `ride-transit` | Act 1 | Mobility, upkeep, sentiment |
| `nia-trust` / `nia-distance` | Act 1 rooftop | Split record path |
| `keon-respect` / `keon-rivalry` | Act 1/3 | Act 4 challenge, redemption |
| `dre-cover` / `dre-exposed` | Act 4 | Dre's fate |
| `festival-crown` / `festival-independent` / `festival-split` + `festival-stake` | Act 4 festival | Who owned the night; `festival-stake` marks that the player still holds something (D5 normalisation of the single flag) |
| `catalog-crown` / `catalog-collective` / `catalog-ade` / `catalog-masters` | Act 4 Offer | Ending axis; replaces the single `catalog-stance` (D5) |
| `legacy-next-kid` | Act 5 | Mentor ending |

### 7.2 Axes

Each is scored 0–5 from decisions, not from a single choice:

- **Ownership** — masters, property, control.
- **Belonging** — family, block, crew, community.
- **Craft** — finished work, mentorship, body of work.
- **Notoriety** — fame, press, reach.

### 7.3 Endings

Six shared endings, layered with a career epilogue and relationship fates:

| Ending | Requires | What it says |
| --- | --- | --- |
| **The Signature** | High ownership + high craft | You kept the work and the name; the city signs with you. |
| **The House That Sound Built** | High ownership + high belonging | You built an institution: a venue, a studio, a festival that outlives you. |
| **The People's Catalog** | High belonging + high craft, lower ownership | You gave the city the record; the block keeps the keys. |
| **Crown's Crown** | High notoriety + high ownership, low belonging | You got everything and the city remembers the hit, not the person. |
| **The Vanishing Act** | Low energy/relationships, any ownership | You leave again. The work remains; the person is a rumour. |
| **The Next Kid** | High belonging + high craft, low ownership | You become the gatekeeper who opens the door Marisol opened for you. |

Career epilogues (one per career) sit on top:

- Artist — *The Signature* / *The Hit Factory*.
- Producer — *The House Sound* / *The Ghost in the Credits*.
- DJ — *The Room Mover* / *The Empty Booth*.
- Actor — *The Final Cut* / *The Background Extra*.
- Creator — *The Signal* / *The Feed*.
- Entrepreneur — *The Owner* / *The Spreadsheet*.
- Promoter — *The Market Maker* / *One Bad Friday*.

Relationship fates to author in Phase 2: Nadine (salon saved/closed/sold), Imani (manager/partner/estranged), Dre (crew/keys/injured), Nia (collaborator/friend/stranger), Keon (respect/rivalry/exile), Maya (partner/creditor/lost), Marisol (hall saved/sold/keys), Tariq (crew/retired/airport), Voss (ally/defeated/irrelevant), Ade (partner/owner/enemy).

### 7.4 No forced career

Every act has a career-neutral spine and a career chapter. The player can finish the story without releasing a record, performing live or setting foot in a studio. Conversely, a music-only player can skip property and racing; the ending changes, the story still completes.

---

## 8. Locations and story geography

### 8.1 Story-critical locations

| Location | District | Acts | Function |
| --- | --- | --- | --- |
| Terminal B / Gate 9 | Runway | 1, 2 | Return, first job, Tariq |
| Nadine's salon | Old Meridian | 1, 4, 5 | Family stake, lease crisis |
| Meridian Community Hall | Old Meridian | 1, 3, 5 | Marisol, first stage, block vote |
| Studio 808 | Studio Row | 2–5 | Maya, sessions, final work |
| The Current 91.7 FM | Studio Row | 2–5 | Zara, broadcast, signal |
| The Neon Room | Studio Row | 2–5 | First live set, headline test |
| The Vault | The Vault | 2–5 | Rome, DJ sets, Crown's envelope |
| Harborline boardroom | Harborline | 3–5 | Ade, terms, the final offer |
| West Depot / Room One | West Depot | 2–5 | Dee Marchetti, crew, rehearsal, producer work |
| Crown Records listening room | Midtown (shop) / Crown Heights (label) | 3–5 | Otis Bram, listening sessions, the label's ear |
| Salt Flats / Route 9 Diner | Salt Flats | 3–5 | Rae, racing, escape |

### 8.2 Proposed additions

- **Cypher Plaza** — the square at the foot of The Current, where the city gathers for releases, protests and festival announcements. Adopt as a Studio Row landmark in the locations pass.
- **Nadine's salon interior** — story set for Acts 1, 4 and 5.
- **The Rowe back room / Dre's apartment** — the two home bases.
- **Crown Records listening room** — a production set, not just a door.
- **Route 9 Diner** — neutral ground for Flats negotiations.

### 8.3 Mission map rules

- Act 1 stays inside Old Meridian, the Runway and the river crossing.
- Act 2 is Runway → Studio Row → Neon Room → The Vault.
- Act 3 moves between Studio Row, Crown Heights, Harborline and the Flats.
- Act 4 opens the waterfront, Crown Heights and the Flats.
- Act 5 returns to Old Meridian and Studio 808. The finale happens in a room, not on a rooftop.

---

## 9. Canon, continuity and production status

### 9.1 What is playable today

- 13 missions across three chapters, all marked implemented in the data.
- Seven career tracks with ranks, venue work, leverage and milestones.
- The avatar creator, backgrounds, phone, venues, weather, traffic, racing intro and World Lab as a separate capability.
- The current game ends after `m3-04-signature`; the city remains explorable.
- Phase 2 adds seven cast records: Nadine Rowe, Imani Rowe, Dre Whitfield, Keon Mercer, Rae Sloane, Otis Bram and Dee Marchetti.

### 9.2 Continuity retrofit list (applied items marked)

1. **Gate 9 opening line.** Change "You're the one Maya sent" to acknowledge the return and Tariq's role as Nadine's favour. Exact replacement text as R1 in `docs/TGG-WORLD-ACT1-SCREENPLAY.md` §0.4; dialogue only.
2. **Maya's first line.** Add one reference to Nadine or the block so the homecoming is present in the first studio scene.
3. **"Out-of-Towner" background.** **APPLIED** in the Phase 2 close-out. Id `outsider` kept; label is now *The Long Way Back*; all five blurbs read as returns. Effects and save shape unchanged.
4. **Signature credits.** Relabel the existing end-of-chapter-three credits as an act break once Act 4 exists. Do not remove the current ending.
5. **Chapter numbering.** Existing `ch1`–`ch3` ids stay; add an act mapping field when the data model is extended.
6. **Cypher Plaza / Harbour Row.** Use Harborline in dialogue; add Cypher Plaza only when the location exists.
7. **Dante.** Keep Deuce as the A&R; add Dante separately only if he has a distinct role.

### 9.3 Storyboard deliverables

| # | Deliverable | Status |
| --- | --- | --- |
| 1 | Complete world premise and central storyline | **COMPLETE** (this document) |
| 2 | Full character directory and biographies | **COMPLETE** — 19 records in `cast.js` |
| 3 | Character relationships and rivalries | **COMPLETE** |
| 4 | Complete five-act chapter outline | **COMPLETE** (24 chapters + career modules) |
| 5 | Main mission screenplay and dialogue | Partial: 13 playable missions scripted; **Act 1 screenplay complete** (`docs/TGG-WORLD-ACT1-SCREENPLAY.md`, 25 scenes); **Act 4 screenplay complete** (`docs/TGG-WORLD-ACT4-SCREENPLAY.md`, 28 scenes); Act 5 unscripted |
| 6 | All seven career storylines | **COMPLETE** — `docs/TGG-WORLD-CAREER-STORYLINES.md` |
| 7 | Street racing storyline and progression | Outlined; needs a dedicated pass |
| 8 | Side missions and random encounters | Not started |
| 9 | Cutscenes and cinematic storyboards | Partial: opening airport scenes boarded |
| 10 | City locations and mission maps | Partial: 8 districts; salon, plaza and listening room pending |
| 11 | Choices, consequences and branching paths | Designed (ledger and axes); implementation pending |
| 12 | Finale, multiple endings and post-game story | Designed; script pending |
| 13 | Mission dependency and unlock chart | **COMPLETE** — `docs/TGG-WORLD-MISSION-GRAPH.md` + `.json`; 13 missions, Act 1 and career handoffs, 14 conflicts |
| 14 | Complete asset, voice and animation requirements | Not started |

**Score: 6 of 14 complete.**

### 9.4 Locked defaults unless changed

- Player origin: local return, five years away, age 24.
- Family surname: **Rowe** (Nadine and Imani).
- Canon default background: Hometown Hero.
- Shared endings: six, plus seven career epilogues.
- Racing: optional Act 4 thread with real consequences, never a requirement.
- The existing playable missions, saves and careers remain the baseline.

### 9.5 Next phases

1. **Phase 2 — characters, careers and backgrounds (COMPLETE).** Seven new records landed in `cast.js`; the seven career storylines are written in `docs/TGG-WORLD-CAREER-STORYLINES.md`; the five backgrounds are reconciled as returns in §3.3. Close-out evidence in §9.9.
2. **Phase 3 — mission screenplays (in progress).** Act 1 is written in the existing `SCENES` shape (`docs/TGG-WORLD-ACT1-SCREENPLAY.md`, 25 scenes, 17 cast, 17 ledger flags). The mission dependency and unlock graph is written (`docs/TGG-WORLD-MISSION-GRAPH.md`, §9.11); decisions D1–D5 are settled (§9.12) and Act 4 is written (`docs/TGG-WORLD-ACT4-SCREENPLAY.md`, 28 scenes, 24m 04s). Next: Act 5, then the progression implementation batch.
3. **Phase 4 — cinematics.** Shot lists, storyboards and transitions for the new chapters.
4. **Phase 5 — systems and assets.** Map every scene to locations, vehicles, props, voice, animation and audio requirements.
5. **Phase 6 — chapter builds.** Implement in playable order: Act 1, Act 4, Act 5, then the career modules, testing each chapter before moving on.

### 9.6 Preservation statement

Story Bible 1.0 changed no runtime file. Phase 2 adds seven records to `src/world/data/cast.js`, the narrative document `docs/TGG-WORLD-CAREER-STORYLINES.md`, and display copy for the five backgrounds in `src/world/data/bible.js` (labels, blurbs and bonus text only; ids, districts and `effects` unchanged). The save format (`SAVE_VERSION` 1), missions, career progression, the open city and the World Lab (commits `3f3b021` and `ef145f1`) are untouched. Existing projects and saves that reference the original twelve cast ids or the `outsider` background remain valid.

### 9.7 Phase 2 canon audit

| Correction | Resolution |
| --- | --- |
| “Otis Grant” had no record; the venue NPC is `otis-bram` | Renamed to **Otis Bram** in the bible; added as a cast record under the existing id |
| “Dee” had no surname; the venue NPC is `dee-marchetti` | Named **Dee Marchetti**; added under the existing id |
| Flats Invite was credited to Juno | Runtime data wins: **Juno Reyes** gives `m2-04-flats-invite`. The earlier note here claiming Nia gives it was wrong; Nia gives **Depot Session** (`m2-05`), where Dee runs the room. Corrected in §9.11. |
| Meridian Sound listed the community hall as a venue | The mission plays at **The Neon Room**; the hall is the stake, not the room |
| The decision ledger used `crown-deal` for Crown Offer | The ledger now lists all 30 flags against their real missions |
| The cast test and project content expected 12 records | Updated to 19; legacy projects with 12 ids still validate and load |

### 9.8 Phase 2 career storyline pass

The seven storylines are written in `docs/TGG-WORLD-CAREER-STORYLINES.md` from the existing gig loops, not invented beside them. The pass recorded three canon facts and one open gap:

| Finding | Resolution |
| --- | --- |
| The Neon Room's runtime NPC is Nia, not Zara | Zara books the night and holds the door; Nia is the bill. Both are in the room. |
| The Current's runtime NPC is Skye, while Zara owns the station | Zara owns the late show and the taste; Skye runs the career interview segment as guest host. |
| Vega Casting's runtime NPC is Marisol | Marisol has cast on the side for years; this explains `actor-vega-audition`'s "Marisol has pages". |
| **Cass Rowan** runs the Meridian Diner but has no `cast.js` record | Open gap, not fixed here. Add a full record under the existing id `cass-rowan` in the next cast pass; until then use only the role and the diner. |

The pass added no mission, scene, flag, NPC placement, phone contact or save field. Career chapter ids in that document are PROPOSED narrative seeds only.

### 9.9 Phase 2 close-out

Phase 2 is complete. It delivered narrative data and display copy, not playable chapters.

| Delivered | Evidence |
| --- | --- |
| Story bible canon-audited against runtime missions, flags and venue identities | §9.7 |
| Seven homecoming cast records, 19 unique ids, all relationship edges resolving | `src/world/data/cast.js`; full suite green |
| Seven career storylines built on the 21 existing gigs | `docs/TGG-WORLD-CAREER-STORYLINES.md` |
| Five backgrounds reconciled as returns; `outsider` relabelled *The Long Way Back* | `src/world/data/bible.js`; §3.3 |
| Legacy 12-cast-id projects and `outsider` profiles still valid | `test/world-production.test.js`; id and effects unchanged |

| Not delivered | Status |
| --- | --- |
| Cass Rowan cast record | Open; separate explicit cast pass |
| New dialogue, scenes, chapters, decisions or flags | Proposed only |
| NPC placements, phone contacts and mission speakers for the new cast | Not started |
| Any save-schema, mission, career or World Lab change | Deliberately untouched |

Phase 3 starts with the Acts 1, 4 and 5 screenplays and the mission dependency graph.

### 9.10 Phase 3 — Act 1 screenplay

`docs/TGG-WORLD-ACT1-SCREENPLAY.md` writes Act 1 as 25 scenes across chapters 1.1–1.5, in the same field shape as `SCENES` (`slug`, `cast`, `action`, timed `dialogue`, `branches`, `sound`, `duration`). It lands exactly on the first frame of `m1-01-deadline-gate-9`.

| Point | Resolution |
| --- | --- |
| Cast | 17 of 19 on screen; Voss and Rae held back per §4.4 and named only |
| Backgrounds | Five Tariq lines, five Nadine lines, one door accent each — dialogue only |
| Career | Creation choice is read, not overwritten; one switch before Act 3 reuses existing state |
| Flags | 17 from the §7.1 ledger across six families; no others invented |
| Guards | No Studio 808 session, no cargo job, no venue or mission unlock, no Voss/Rae scene |
| Playable overlap | One dialogue-only retrofit, R1, restates `sc-air-01` as the return to Terminal B |

No Act 1 scene is in `SCENES` and R1 is not applied. Act 1 remains a screenplay except for one runtime beat: the Act 1.5.3 Gate 9 call (`sc-a1-25`), which now plays before `m1-01` and records the player's answer (D3, §9.12).

### 9.11 Phase 3 — mission dependency and unlock graph

`docs/TGG-WORLD-MISSION-GRAPH.md` and its machine-readable twin `docs/TGG-WORLD-MISSION-GRAPH.json` place the 13 runtime missions, the three runtime chapters, Act 1's five chapters, the seven career ladders and their Act 3/4 chapters, and the proposed 3.6 → Act 5 chain in one graph: 13 missions, 18 chapter nodes, 7 ladders, 14 career chapters, 65 edges, 14 registered conflicts.

The pass separates three things that had been treated as one: what the data **records** (`mission.unlocks` → `progress.missionsUnlocked`), what the game **enforces** (the career ladder and Auto-Route's derived chain), and what the bible and career document **propose**.

| Finding | Evidence | Action |
| --- | --- | --- |
| No mission prerequisite is enforced. `progress.missionsUnlocked` is written and never read, so every implemented mission is playable from a new save. | `save.js:50,168`; `ui/menu.js:103`; `phone.js:343`; `session.js:795` | Decision **D1** |
| `midtown` is not one of the eight districts, `districtsUnlocked` is never read, and `m1-03`'s destination district is granted only by completing `m1-03`. | `main.js:249`; `bible.js` districts; `test/world-district.test.js:181` | Decision **D2** |
| Chapter unlock strings do not mean chapter complete: `m1-04` opens `ch2-signal` without `m2-01`, and `m2-04` opens `ch3-room-808` before `m2-05`. | `story.js` `unlocks` | chapter-build data fix |
| Act 1 exits into `m1-01`, which a new save already has unlocked; the deferral choice at `sc-a1-25` has no flag. | `save.js:50`; Act 1 §0.4 | Decision **D3** |
| The career Act 4 chapters duplicate spine chapter 4.3 for Artist and Promoter, while 4.1 already grants the career chapter. | bible §6 Act 4; career storylines §1.4, §7.4 | Decision **D4** |
| The finale has no flag namespace of its own; `signature-*` is `m3-04`'s act-break record. | bible §7.1; `day4-missions.js` | Decision **D6** |
| Bible §9.7 said Nia gives Flats Invite. Runtime gives it to Juno Reyes. | `story.js` `m2-04` `giverId` | corrected in §9.7 |

No mission, scene, save field, career or flag was edited; `SAVE_VERSION` stays 1 and `docs/TGG-WORLD-MISSION-GRAPH.json` is imported by nothing. D1–D4 were settled at the start of §9.12; D6 remains open for Act 5.

### 9.12 Phase 3 — decisions and the Act 4 screenplay

Five architecture decisions were accepted from the mission graph's recommendations. D1 and D3 are now implemented in the runtime (progression gates, Act 1.5.3 call); D2, D4 and D5 remain records and screenplay.

| # | Choice | What it settles | Still needs |
| --- | --- | --- | --- |
| D1 | **B** — one derived `missionAvailable` helper | Prerequisites derive from `missionsCompleted` + chapter/order and are enforced in the **mission-start path**, not only hidden in the UI | implemented: `missionAvailable` in `src/world/progression.js`, used by the menu, phone and session start path; rejection covered by `test/world-mission-start.test.js` |
| D2 | **B** — Midtown removed as a district | The Neon Room is `studio-row` (already canon, §8.1); the eight-district registry stands; `m1-03` stops granting its own destination | `main.js` grant and `test/world-district.test.js` |
| D3 | **A** — `gate9-called` handoff flag | Act 1.5.3 writes `gate9-called` (and `gate9-deferred` on the deferral); `m1-01` reads it | implemented 2026-11-24: `src/world/gate9-call.js` plays the call before `m1-01`; accept writes `gate9-called`, defer writes `gate9-called` + `gate9-deferred`; the mission intro reads the deferral; both branches browser-verified |
| D4 | **B** — 4.3 is the festival container | Artist and promoter Act 4 chapters are variants inside the festival; the other five decide there too | the Act 4 chapter build |
| D5 | **spine + career detail** | `festival-crown` / `-independent` / `-split` + `festival-stake`; four `catalog-*` flags replace `catalog-stance` | the ledger change below is the record |

`docs/TGG-WORLD-ACT4-SCREENPLAY.md` writes Act 4 against those decisions and against the graph's entry and exit contracts.

| Point | Resolution |
| --- | --- |
| Shape | 5 chapters, 28 scenes, 24m 04s authored; chapters 4.1–4.5 in the existing `SCENES` field shape |
| Entry | `m3-04-signature` complete, one `signature-*` flag set, `ch-a3-06` run, a `careerId`, and no dependency on any of Act 1's 17 unimplemented flags |
| Cast | 19 of 19 on screen, including Harlan Voss (4 scenes) and Rae Sloane (4), both held off screen in Act 1 per §4.4 |
| Career rooms | 4.3.3 artist headline, 4.3.4 promoter gate, 4.3.5–4.3.9 one short scene for each other career; one scene per playthrough |
| Flags | 10 spine flags (`festival-*`, `catalog-*`, `dre-*`) plus one career-detail family per career; no new trust flags |
| Exit | `festival-*`, `festival-stake`, `catalog-*`, `dre-cover`/`dre-exposed`; Act 5.3 inherits `catalog-*` |
| Guards | No re-deciding the signature, no Act 5 ending, no new save field, no career switch, no Cass Rowan cast record |

Act 4 is a screenplay, not a build: it adds no `SCENES` row, mission, NPC placement, phone contact, audio asset or flag. The progression implementation batch (D1's helper, D2's district fix, D3's handoff, the Act 4 flags) is the next engineering milestone; Act 5 is the next narrative one.
