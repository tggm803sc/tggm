# TGG World — Seven Career Storylines

**Status:** Phase 2 narrative deliverable. No runtime code, save field, mission, career track or World Lab file is changed by this document.
**Baseline:** `b473db4` (Story Bible 1.0 + Phase 2 cast pass).
**Derived from:** `docs/TGG-WORLD-STORY-BIBLE.md` §1.6, §3.3, §6 (Acts 3–5 career chapters), §7 (ledger, axes, endings); `src/world/career-loops.js` (21 playable gigs); `src/world/data/cast.js` (19 records); `src/world/data/story.js` (13 missions); `src/world/venues.js` (room NPCs).
**Deliverable:** Story Bible tracker item 6, *All seven career storylines*.

This document answers one question for every career: **what is this life about, who is in it, and what does the player actually do in the middle of the story?** It does not add missions, flags or content. Where a proposed mission id, chapter beat or flag appears, it is marked **PROPOSED** and is not implemented, not persisted and not read by the runtime.

---

## 0. How to use this document

### 0.1 Canon contract

1. The player is a Meridian local who returned after five years. Nothing here treats them as a visitor, and no career storyline makes them a newcomer to the city.
2. No career is a tutorial for music. Six of the seven paths can finish the five-act spine without recording a song, playing a set or entering a studio as an artist.
3. The shared spine stays authoritative. Career storylines sit in the Act 3 and Act 4 career chapters plus the Act 5 finale. They never replace a spine chapter or reorder an existing mission.
4. The seven runtime loops in `career-loops.js` are canon. Every storyline below is built on the three gigs that career already has, with their real venues, actions, room NPCs and milestone ladder.
5. The 30 existing decision flags are the only implemented flags. New flags in this document are **proposed narrative design** and must not be written to a save until a chapter build adds them deliberately.
6. Existing ids never change: cast ids, mission ids, venue ids, career ids and gig ids are all stable as written today.

### 0.2 Runtime anchors

Venue NPCs are not decorative. Walking into a room puts the player in front of a specific person, and the storylines must use that person rather than a name from the bible's org chart.

| Venue id | Room | Runtime NPC | Career use |
| --- | --- | --- | --- |
| `neon-room` | The Neon Room | **Nia Bellamy** (`nia-bellamy`) | Artist set, DJ set, creator filming, promoter night |
| `the-current` | 91.7 The Current | **Skye Adeyemi** (`skye-adeyemi`) | Station interview segment for artist, DJ, actor, creator |
| `vega-casting` | Vega Casting | **Marisol Vega** (`marisol-vega`) | Actor audition room |
| `the-vault` | The Vault | **Rome Castellanos** (`rome-castellanos`) | Artist drop, producer pitch, DJ slot, promoter late room, entrepreneur room deal |
| `meridian-diner` | Meridian Diner | **Cass Rowan** (`cass-rowan`) | Entrepreneur counter test |
| `harborline` | Harborline | **Ade Okonkwo** (`ade-okonkwo`) | Actor location brief, creator series pitch, entrepreneur pier lease |
| `west-depot` | West Depot | **Dee Marchetti** (`dee-marchetti`) | Producer rehearsal, promoter load-in |
| `crown-records` | Crown Records | **Otis Bram** (`otis-bram`) | Artist and producer listening sessions |

Two consequences follow, and both are canon from this point:

- **Nia is the Neon Room.** The bible's artist lineup is literally true in the room: the player's midnight set is on Nia's bill, and the person behind the door is the friend who left Studio 808.
- **Skye is the station's interviewer.** Zara Kade owns the late-night show and the station's taste; Skye runs the career interview segment (and still holds the Vault residency). The career-loop copy that puts Skye "live in ten" is Zara's slot, guest-hosted. No code changes; this is the reading future dialogue must use.

### 0.3 Where a career storyline lives

| Spine position | Career content | Existing runtime |
| --- | --- | --- |
| Act 1.4 — Seven Doors | One short "first hour" vignette per career; the door opens, nothing is won | PROPOSED scene; venue and NPC exist |
| Act 2 — First Opportunity | Career-neutral spine; the player is useful before they are good | `m1-01` … `m1-04` PLAYABLE |
| Act 3.6 — The First Name | Career chapter, seven variants | PROPOSED |
| Act 4 — The Second Door | Career chapter, seven variants | PROPOSED |
| Act 5.2 — The Last Session | Career-specific creative climax | PROPOSED |
| Post-game | Three-gig loop, milestones, rank ladder | PLAYABLE (`career-loops.js`) |

**Progression guard.** No career door vignette may open Studio 808's session, Maya's arc or the Gate 9 job early. The order `m1-01-deadline-gate-9` → `m1-02-the-room` stays exactly as built. The producer door is a conversation with Maya at the studio door, not a session; the studio session tool is still unlocked by `m1-02`. Likewise, no career chapter may fire before `m3-04-signature`, which currently remains the act break.

### 0.4 The loop ladder every career shares

Each career has three gigs that unlock in sequence (`unlockAt` 0, 1, 2), then three milestones at one, two and three completed gigs. The storylines below treat that ladder as the career's public timeline:

- **Gig one** — the door. Proves the player can be useful in the room.
- **Gig two** — the second room. Proves the player is not a one-room accident.
- **Gig three** — the room that judges. Proves the work, and unlocks the rank title.
- **Milestones** — the city's paperwork catching up: a first credit, a residency, a series, a lease, a headline gate.

The Act 3 career chapter sits between gig two and gig three; the Act 4 career chapter sits after the third milestone. A player who only plays the loop still gets the story of a career, just without the spine's consequences.

---

## 1. Music Artist — *The Name on the Poster*

| | |
| --- | --- |
| **Door** | Open mic at The Vault; first real slot at The Neon Room |
| **Mentor** | Zara Kade — books the night, plays the record, tells the truth on air |
| **Pressure** | Nia Bellamy (the mirror with a budget), Keon Mercer (the one who stayed), Deuce Hamilton (the friendly contract) |
| **Home room** | The Neon Room (Nia on the bill, Zara holding the door) |
| **Loop** | `artist-neon-set` → `artist-current-interview` → `artist-crown-session` |
| **Ending pole** | **The Signature** |
| **Epilogue poles** | *The Signature* / *The Hit Factory* |
| **Homecoming cast** | Nia (childhood friend and rival), Nadine (mother, first audience), Imani (sister, self-appointed manager), Dre (keys, and the reason the band existed), Keon (the comparison) |

**Storyline in one line:** the player comes home as somebody's support act and has to become the reason the room fills — without becoming the act the city can replace.

### 1.1 The arc

- **Act 1 — the kid on the bill.** The door is not a stage; it is a list. Zara puts the player fourth on a four-act Neon Room night because Nia's name sells the room. The player's first job is to be watchable for twenty minutes.
- **Act 2 — useful, then visible.** The shared spine does the work: `m1-03-play-it-for-the-city` is the first real set at The Neon Room, `m1-04-first-drop` is the first release and Crown's first look. The career storyline does not add a second debut; it changes who is watching.
- **Act 3 — the set that sticks.** The Neon Room headline test. Nia is on the bill, Zara is deciding next season's poster, and the player has to choose between a safe support slot and a room that belongs to them for one night.
- **Act 4 — the headline.** The Meridian Festival: headline the Crown stage, co-headline an independent bill with Nia, or hand the slot to Keon and take the smaller room. Each choice is a different ending axis, none is a failure.
- **Act 5 — the last session.** The final work is a record cut with the people still in the room: Nia, Dre, Maya, and whoever the player did not lose. What happens to it — masters, block, station — is the shared finale.

### 1.2 The nine-room path

| Stage | Room | Scene | Proves |
| --- | --- | --- | --- |
| Door | The Vault | Open mic, three songs, Rome counting the door | The player can finish a set |
| Gig 1 | The Neon Room | `artist-neon-set` — two originals, one cover, Nia on the bill | The player can hold a room that came for someone else |
| Gig 2 | The Current | `artist-current-interview` — the late segment with Skye | The player can say something true in nine minutes |
| Gig 3 | Crown Records | `artist-crown-session` — one side in Otis's listening room | The work survives a room that does not clap |
| Act 3 chapter | The Neon Room | *The Set That Sticks* — headline test against Nia's bill | The player can be the reason, not the support |
| Act 4 chapter | Harborline waterfront | *The Headline* — festival bill | The player can carry a crowd they did not build |
| Act 5 | Studio 808 / the hall | *The Last Session* — the final record | What the player is willing to sign |
| Post-game | Loop + milestones | Rank ladder to headliner gate | The city keeps calling |

### 1.3 Act 3 chapter — *The Set That Sticks* (PROPOSED)

**Location:** The Neon Room. **Cast:** Nia, Zara, Keon (in the room, not on the bill), Imani (working the door for Zara).

**Beats.**

1. Zara posts the bill: Nia's name at the top, the player's underneath, and a note that the room is being recorded for the station. Imani has already screenshotted it.
2. Nia is friendly, late and unprepared in a way that is its own statement. She asks the player to open with the song they wrote at nineteen. It is a test and a kindness at once.
3. Keon arrives with his Crown showcase crew, not to perform but to be seen. He asks the player, pleasantly, how long they are in town for.
4. The set. The room is Nia's until the third song; the player can play the single, play the new one, or play the one nobody has heard.
5. Zara decides the poster for next season in the ninety seconds after the last song. Nia decides whether to come back out for the encore.

**Decision (PROPOSED flags, not implemented).**

| Choice | Flag | Consequence |
| --- | --- | --- |
| Open for Nia, take the support slot | `artist-bill-support` | Zara's respect, Nia trust, smaller Act 5 stage |
| Split the bill and share the encore | `artist-bill-split` | Nia collaboration opens; Act 5 duet available |
| Demand the headline and close the night | `artist-bill-headline` | Zara respect, Nia distance, Act 4 headline leverage |

**What it is really about:** the difference between being billed and being wanted. Nia is not the obstacle; the poster is.

### 1.4 Act 4 chapter — *The Headline* (PROPOSED)

**Location:** Harborline waterfront, Crown stage and independent stage. **Cast:** Voss, Deuce, Nia, Zara, Keon, Rae (backstage, with the Flats crew running the lot), Imani.

**Beats.**

1. Voss offers the Crown headline: top of the bill, the station simulcast, a radio edit of the single, and a line in the contract about the next two records.
2. Nia offers the co-headline on the independent stage: less money, the full set, her band, and a split that neither label can own alone.
3. Keon has been offered the Crown opening slot and does not know the player knows. He asks for a favour without asking.
4. The player's family is in the crowd. Nadine has closed the salon early for the first time in years; Imani is live-posting from the side of the stage.
5. Rain, a delayed changeover, and a decision about who gets the last twenty minutes.

**Decision (PROPOSED).**

| Choice | Flag | Consequence |
| --- | --- | --- |
| Take the Crown headline | `festival-crown-headline` | Notoriety and ownership; Keon's slot shrinks; Nadine watches from the VIP pen |
| Co-headline with Nia, independent | `festival-independent-bill` | Craft and belonging; Voss retaliates through the station |
| Give the headline to Keon, play the small stage | `festival-keon-headline` | Belonging and Keon respect; the press calls it a retreat |

### 1.5 Act 5 — the last session

The final record is cut in Studio 808 with Maya engineering and Dre on keys. Nia comes in for the second verse if the player kept her; Keon comes in for the ad-lib if the player gave him the stage. Zara agrees to play it once, live, before the signature. The artist ending is decided by what the player does with the master, not by the size of the set.

- **The Signature** — the master stays with the player, the record travels, and the city signs with them.
- **The Hit Factory** — the master goes to Crown, the record is everywhere, and the player's name is a catalogue number.

### 1.6 The homecoming threads

- **Nadine** has heard every version of the player's music through a wall. She is the only person who liked the first song better, and she says so at the worst possible moment.
- **Imani** wants the management job before she has managed anything. Letting her book the Neon Room night is either the best decision in the storyline or the one that gets her fired from The Current.
- **Dre** plays keys on the record for free and asks for a credit in writing, because he has been burned by friends before. The player can give it, forget it, or make it a joke until it is not funny.
- **Keon** is the measure the player pretends not to use. The Act 4 choice to give him the headline is the only way to make him an ally without buying him.
- **Nia** is the only person who remembers the nineteen-year-old. She is also the only one who can tell the player whether the new songs are better or just louder.

### 1.7 What the artist storyline never requires

It never requires the player to produce, DJ, act, run a business or promote a night. It never requires a deal with Crown. The player can finish the spine as an independent artist with one record, no label and the block intact — which is the *People's Catalog* ending, not a consolation prize.

---

## 2. Music Producer — *The Credit*

| | |
| --- | --- |
| **Door** | Maya Osei's empty session at Studio 808 |
| **Mentor** | Maya Osei — the room, the ears, the standard |
| **Pressure** | Otis Bram (the room that judges the work), Deuce Hamilton (the A&R chair), Voss (the masters) |
| **Home room** | Studio 808; Room One at West Depot with Dee |
| **Loop** | `producer-vault-pitch` → `producer-depot-rehearse` → `producer-crown-side` |
| **Ending pole** | **The House Sound** |
| **Epilogue poles** | *The House Sound* / *The Ghost in the Credits* |
| **Homecoming cast** | Maya (partner and mirror), Dee (the crew that makes the room work), Nia (the artist who left), Dre (the player's first real session musician), Otis (the verdict) |

**Storyline in one line:** the player makes the sound other people become famous inside, and has to decide whether a credit is worth more than a cheque.

### 2.1 The arc

- **Act 1 — the empty hour.** Maya has a cancelled session and an hour she cannot refund. The player's door is not "be a producer"; it is "sit in the chair and do not waste the hour". The producer door does not unlock the studio tool: that is still `m1-02-the-room`.
- **Act 2 — the first side.** The shared spine gives the player the room and a release. The career storyline adds the thing the spine cannot: someone else's song, someone else's name, and the question of where the player's name goes.
- **Act 3 — the credit.** A paying artist, a finished side, Otis listening, and a fee that can be taken as cash, points or a shared credit. The three options are all survivable and all change Act 5.
- **Act 4 — the executive room.** Deuce offers the A&R chair; Maya offers the collective; Voss offers the catalogue. Producing Crown's record of the year is the fastest route to owning nothing.
- **Act 5 — the house sound.** The last session is not one record; it is a room full of the artists the player developed, playing the sound the player built.

### 2.2 The nine-room path

| Stage | Room | Scene | Proves |
| --- | --- | --- | --- |
| Door | Studio 808 | Maya's cancelled hour; the player fixes a drum bus | The player hears the problem |
| Gig 1 | The Vault | `producer-vault-pitch` — Rome's artist, a budget, no producer | The player can price the work |
| Gig 2 | West Depot | `producer-depot-rehearse` — Room One, a crew, stage volume | The arrangement survives the room |
| Gig 3 | Crown Records | `producer-crown-side` — Otis plays the side cold | The work needs no explanation |
| Act 3 chapter | Studio 808 | *The Credit* — a paying artist's side | The player's name belongs on it |
| Act 4 chapter | Crown Heights | *The Executive Room* — the label's year | What the chair costs |
| Act 5 | Studio 808 | *The Last Session* — the house sound | What the player built |
| Post-game | Loop + milestones | Executive rank | The player picks the artists |

### 2.3 Act 3 chapter — *The Credit* (PROPOSED)

**Location:** Studio 808, then Otis's listening room. **Cast:** Maya, Otis, Nia, the paying artist (a Crown-signed act Deuce sends), Dee (loading the session in).

**Beats.**

1. Deuce books a session through Maya's room because the artist wants "the Studio 808 sound" and Crown will not pay for Maya's name. The player is the compromise.
2. The artist is talented, frightened and on a deadline. Nia drops by because she still has a key and still cannot say why.
3. The side comes together at 3 a.m. Maya says nothing, which is her loudest possible reaction.
4. Otis plays it in the listening room with six people who do not work for the label. The room is silent for the whole side, which has never happened to the player before.
5. The paperwork arrives: a flat fee, or two points, or a co-credit that splits the producer line three ways.

**Decision (PROPOSED).**

| Choice | Flag | Consequence |
| --- | --- | --- |
| Take the fee | `producer-fee` | Cash now, no catalogue position; Voss notes the player is affordable |
| Take the points | `producer-points` | Ownership and leverage; the artist's team resents it |
| Share the credit with Maya | `producer-credit-shared` | Maya trust and Otis respect; slower personal name |

### 2.4 Act 4 chapter — *The Executive Room* (PROPOSED)

**Location:** Crown Heights, Studio 808, West Depot. **Cast:** Voss, Deuce, Maya, Otis, Dee, Dre, Imani.

**Beats.**

1. Voss offers the executive producer chair for the record that decides Crown's year. The budget is real, the room is Crown's, and the masters are not part of the conversation.
2. Deuce is honest for once: he wants the player in the building so he is not the only person there who still likes records.
3. Maya counters with the collective: three artists, one room, shared ownership, no advance. It is smaller, slower and hers.
4. The player's decision splits the room. Dee keeps the depot neutral; Otis refuses to say what he would do, which is an answer.
5. Dre asks to play on the record. If the player says yes at Crown, Dre is on a session that will be mixed by someone else.

**Decision (PROPOSED).**

| Choice | Flag | Consequence |
| --- | --- | --- |
| Take the executive chair | `producer-exec-crown` | Ownership of process, not masters; notoriety; Maya distance |
| Build the collective | `producer-collective` | Ownership and craft; Crown freezes the station relationship |
| Produce Crown's record as a hired hand | `producer-hired-gun` | Big money, big credit, no position — the Ghost ending |

### 2.5 Act 5 — the last session

The finale is a room, not a record: the player assembles the artists they developed, the room they kept, and one last side that proves the sound is a house style rather than a hit. Maya either hands over the console or takes it back, depending on the Act 4 choice.

- **The House Sound** — the studio, the collective and the catalogue outlive the player's name on the door.
- **The Ghost in the Credits** — the records are everywhere, the player is a line in the liner notes, and the city cannot put a face to the sound.

### 2.6 The homecoming threads

- **Maya** is the only mentor who can fire the player and the only one whose approval is not for sale. Her arc completes when she lets someone else own a record she produced.
- **Dee** gives the player Room One when nobody else will and asks for the crew to be paid before the artist. A producer who skips that is a producer who loses the depot.
- **Nia** and Maya have an apology outstanding. The player can force the session, facilitate it, or let it stay broken; the split record in `m3-01-the-split` is the spine's version of the same wound.
- **Otis** is the only character who can tell the player the work is finished without being polite. His listening room is the career's real boss fight.
- **Dre** is the player's first session musician and the person who makes the record feel like Meridian rather than like a plugin.

### 2.7 What the producer storyline never requires

The player never has to perform, DJ, act or run a venue. They can finish the spine as a producer who never releases a solo record and never plays a live set. The Act 5 work can be entirely other people's songs.

---

## 3. DJ — *Four Hours*

| | |
| --- | --- |
| **Door** | Opening slot at The Vault; the late room after the headliner |
| **Mentor** | Skye Adeyemi — the residency, the honest note, the booth |
| **Pressure** | Rome Castellanos (the door split), Crown (the tour support clause), the clock |
| **Home room** | The Vault (Rome's room, Skye's booth) |
| **Loop** | `dj-vault-slot` → `dj-neon-set` → `dj-current-mix` |
| **Ending pole** | **The Room Mover** |
| **Epilogue poles** | *The Room Mover* / *The Empty Booth* |
| **Homecoming cast** | Skye (mentor and co-writer), Rae (the only person who does not care about the industry), Keon (the headliner who cancels), Imani (the sister who wants the booth next) |

**Storyline in one line:** the player has four hours to prove they can read a room, and a career to prove they are more than the room's last good night.

### 3.1 The arc

- **Act 1 — the gap after the headliner.** Rome has ninety minutes nobody wants and a door split he can afford. The DJ door is a shift, not a stage.
- **Act 2 — the room that pays.** `m2-02-the-vault-set` is the spine's version of holding The Vault, and `vault-encore` / `vault-walkoff` already decide whether the room asks for more. The career storyline reads that flag rather than duplicating it.
- **Act 3 — four hours.** The headliner cancels, the room is full, and the player has to hold it from two until close without a name on the poster.
- **Act 4 — the guest slot.** Another city, a bigger room and a price: Crown tour support with a masters clause, or a monthly at The Vault with a smaller split, or the Flats run with Rae and no industry at all.
- **Act 5 — the room mover.** The last set is not the player's biggest; it is the one where they hand the booth to someone else and the room stays.

### 3.2 The nine-room path

| Stage | Room | Scene | Proves |
| --- | --- | --- | --- |
| Door | The Vault | The gap after the headliner; ninety minutes | The player can start a room |
| Gig 1 | The Vault | `dj-vault-slot` — Rome's late slot and door split | The player can negotiate the room |
| Gig 2 | The Neon Room | `dj-neon-set` — four tracks, no repeats, somebody else's crowd | The player can move a room that did not come for them |
| Gig 3 | The Current | `dj-current-mix` — a nine-minute mix and one sentence | The player can explain the work |
| Act 3 chapter | The Vault | *Four Hours* — 2 a.m. to close | The player can hold a room alone |
| Act 4 chapter | Another city / The Vault | *The Guest Slot* — the bigger room and its price | The player can leave without disappearing |
| Act 5 | The Vault / Neon Room | *The Last Session* — the handover set | The player can make a resident, not a moment |
| Post-game | Loop + milestones | Room mover rank | The room arrives when the player does |

### 3.3 Act 3 chapter — *Four Hours* (PROPOSED)

**Location:** The Vault. **Cast:** Skye, Rome, Keon (the cancelled headliner), Rae (in the back with the 9s), Juno (filming), Imani.

**Beats.**

1. Keon's Crown showcase runs long and then cancels the Vault afterparty; Rome has a full room, a paid bar and no headliner.
2. Skye hands the player the booth at 1:55 a.m. with one instruction: "Do not play the set you planned."
3. The room is a mix of Crown's crowd, the block and the Flats. Three audiences, one floor, four hours.
4. Rae asks for one track for the crew before they drive back. Juno is filming and will post whichever part makes the player look most like a story.
5. At 4:40, Rome puts the lights up early to sell one more round. The player can play through it, cut the sound, or hand the booth to Skye and let the room decide.

**Decision (PROPOSED).**

| Choice | Flag | Consequence |
| --- | --- | --- |
| Play the safe set, keep the room | `dj-safe-set` | Rome respect, no story, lower Act 4 leverage |
| Play the room, change lanes all night | `dj-room-read` | Craft and crowd; Skye's co-sign |
| Play the record nobody asked for and trust the floor | `dj-risk-set` | Rae and Keon respect, Rome furious, the clip travels |

### 3.4 Act 4 chapter — *The Guest Slot* (PROPOSED)

**Location:** The Vault, then a bigger room out of town (PROPOSED location), the Flats as the road there. **Cast:** Skye, Rome, Voss (by phone), Rae, Keon, Imani.

**Beats.**

1. Rome offers a monthly residency: the room, a door split, and the player's name on the wall.
2. Crown offers tour support for Nia's next run: eight cities, a per-show fee, and a clause that makes any recording of the set Crown's.
3. Rae offers the drive instead: the crew needs a second driver and a soundtrack, and the Flats pays in cash and respect.
4. Skye says the thing nobody else will: a tour support slot is not a career, it is a photo of one.
5. The player can take all three conversations to the end and still refuse two of them.

**Decision (PROPOSED).**

| Choice | Flag | Consequence |
| --- | --- | --- |
| Take the residency | `dj-residency` | Ownership of a room; slower reach; Imani gets a night to run |
| Take the Crown tour | `dj-crown-tour` | Notoriety; masters clause; Skye distance |
| Take the Flats drive | `dj-flats-drive` | Crew, Rae, cash; the press forgets the player for a season |

### 3.5 Act 5 — the last session

The finale set is built as a handover. The player opens, Skye plays the middle, and Imani closes the last hour if the player has been training her. The work is judged by whether the room stays after the player leaves the booth.

- **The Room Mover** — the residency becomes an institution, the booth has a next name, and the city's floor trusts the player's ear.
- **The Empty Booth** — the biggest rooms were played, the clips are everywhere, and nobody is in the booth when the lights come up.

### 3.6 The homecoming threads

- **Skye** is the only person who tells the player the truth about a set without wanting something. Their arc completes when the player gives them a co-write rather than a support slot.
- **Rae** is the escape valve. She does not care about labels, posters or the station, and she is the only person who asks the player what the music is for.
- **Keon** cancels the Vault and gives the player the night by accident. He knows it, and it makes the rivalry worse before it makes it better.
- **Imani** wants the booth. Teaching her is a belonging choice; hiding it from her is a notoriety choice.
- **Rome** is not a villain in this storyline. He is a man with a room, a mortgage and a door count, and the player is a line in it until they are not.

### 3.7 What the DJ storyline never requires

The player never has to sing, write a song, produce a record or sign to a label. A DJ career can finish with no original recordings at all — the *Room Mover* ending explicitly does not need a catalogue.

---

## 4. Actor & Filmmaker — *The Final Cut*

| | |
| --- | --- |
| **Door** | Lena Park's pick-up shoot; the read at Vega Casting |
| **Mentor** | Lena Park — the frame, the schedule, the cut |
| **Pressure** | Harlan Voss (the financier), the city's appetite for a story about itself |
| **Home room** | Vega Casting (Marisol reads the pages); Harborline pier as the location |
| **Loop** | `actor-vega-audition` → `actor-current-interview` → `actor-harborline-scout` |
| **Ending pole** | **The Final Cut** |
| **Epilogue poles** | *The Final Cut* / *The Background Extra* |
| **Homecoming cast** | Marisol (the reader, the aunt, the casting room), Lena (director), Keon (reads for the same part), Nadine (the salon as a set), Dre (crew and soundtrack), Imani (the audience) |

**Storyline in one line:** the city is a set and everybody in it is already performing — the player has to decide whether to be cast in somebody else's Meridian or shoot their own.

### 4.1 The arc

- **Act 1 — the read.** Marisol has pages for a driver who has not slept and a room at Vega Casting. The actor door is a favour from an aunt who has been casting on the side for years, not a discovery.
- **Act 2 — the pick-up shoot.** Lena is shooting a music video in one day with no permits and a cast of two; the player is the second. The spine's release (`m1-04-first-drop`) is the thing the video is for, which keeps film inside the music economy rather than beside it.
- **Act 3 — the callback.** The pick-up becomes a real read for a real part. The player can take the part, negotiate the rate, or walk because the script treats the block as scenery.
- **Act 4 — the lead.** Lena's feature finally shoots, financed by Voss, who wants the block as a location and a condition attached. Keon reads for the same lead. The part is the player's if they want it badly enough to sign for it.
- **Act 5 — the final cut.** The last work is a short shot in Old Meridian with the people who stayed: Nadine's salon, Marisol's hall, Dre's keys, Lena's camera. The signature decides who owns the negative.

### 4.2 The nine-room path

| Stage | Room | Scene | Proves |
| --- | --- | --- | --- |
| Door | Vega Casting | Marisol's pages; a flat read for a driver who has not slept | The player can be still on camera |
| Gig 1 | Vega Casting | `actor-vega-audition` — the paid part | The player can take direction |
| Gig 2 | The Current | `actor-current-interview` — sell the film in nine minutes | The player can talk about the work without lying |
| Gig 3 | Harborline | `actor-harborline-scout` — the pier, the permits, the number | The player can make a location work on paper |
| Act 3 chapter | Vega Casting / the hall | *The Callback* — a pick-up becomes a read | The player can carry a scene |
| Act 4 chapter | Harborline / Old Meridian | *The Lead* — Lena's feature, Voss's money | What the part costs |
| Act 5 | Old Meridian / Studio 808 | *The Last Session* — the short | Whose story it is |
| Post-game | Loop + milestones | Lead rank | The poster is mostly the player's face |

### 4.3 Act 3 chapter — *The Callback* (PROPOSED)

**Location:** Vega Casting, Marisol's hall, a night shoot on Studio Row. **Cast:** Marisol, Lena, Keon, Imani, Nadine (costume and continuity, unpaid and enjoying it).

**Beats.**

1. Marisol reads the player for a supporting part in a Meridian-set series shooting out of town. The pages are good until the third scene, where the block is written as a problem to escape.
2. Lena shoots the callback on her phone in the hall because the casting office will not pay for a reader. Imani reads opposite the player and is better than she expected.
3. Keon is also called back. He is gracious in the room and sharp in the parking lot: "You came back for this?"
4. The producer offers the part on the condition that the player's character has no accent and no family. It is the same trade Crown offers, in a different medium.
5. The scene plays at 2 a.m. with the hall lights off and Marisol watching from the back. That take is the one that matters, whether or not the part is taken.

**Decision (PROPOSED).**

| Choice | Flag | Consequence |
| --- | --- | --- |
| Take the part as written | `actor-take-part` | Notoriety and money; Marisol's silence; the block sees the version |
| Negotiate the accent and the family | `actor-negotiate-part` | Craft and belonging; the producer stalls; Lena backs the player |
| Walk and shoot it with Lena | `actor-walk-part` | Ownership; no money; the short becomes the calling card |

### 4.4 Act 4 chapter — *The Lead* (PROPOSED)

**Location:** Harborline pier, Nadine's salon, the community hall. **Cast:** Lena, Voss, Keon, Ade (the pier), Nadine, Marisol, Dre.

**Beats.**

1. Lena's feature is greenlit with Voss's money and a schedule that starts in nine days. The lead is between the player and Keon, and the studio prefers Keon because he is already on Crown's poster.
2. Voss's condition: the climactic scene shoots in the hall, the hall gets "restored" on camera, and the restoration is the rezoning argument with better lighting.
3. Keon asks the player to read against him honestly, because he would rather lose to a real take than win a favour.
4. Nadine's salon becomes the dressing room. She charges the production full rate and gives the player the back room for free, which is the most Nadine thing possible.
5. The read. Lena shoots both actors and cuts them together that night; the choice of lead is the choice of which Meridian the film believes in.

**Decision (PROPOSED).**

| Choice | Flag | Consequence |
| --- | --- | --- |
| Take the lead, Voss's conditions included | `actor-lead-voss` | Notoriety and ownership of the role, not the film; Marisol distance |
| Take the lead, refuse the hall scene | `actor-lead-refuse` | Craft and belonging; Voss pulls the money; Lena shoots smaller |
| Give the lead to Keon and take the crew | `actor-lead-keon` | Belonging and Keon respect; the film is his, the craft is shared |

### 4.5 Act 5 — the last session

The final work is a short, shot in one day, in the salon and the hall, with Lena behind the camera and whoever the player kept in front of it. The premiere is the hall's last free night or the festival's smallest screen, depending on Act 4. The signature is about the negative: who can screen it, who can cut it, and who gets to keep the version of the block it shows.

- **The Final Cut** — the player owns the work, the block is in the frame as itself, and the film travels without a studio's permission.
- **The Background Extra** — the player is in the biggest thing Meridian ever shot, for four minutes, and the city remembers the poster.

### 4.6 The homecoming threads

- **Marisol** is the reason the door exists and the person who will say the script is wrong. Her casting room is where the player first has to choose between being cast and being seen.
- **Keon** is the rival who is also the better-trained actor. Reading honestly against him is the only way either of them gets a real scene.
- **Nadine** treats the production like a family wedding: catering, opinions, and a full-rate invoice. The player can pay it, argue it or let Imani handle it.
- **Dre** scores the short for a credit and a pizza. The film sounds like the block because he is in it.
- **Imani** discovers she can act and immediately wants to be in everything. Managing that ambition is a family decision, not a career one.

### 4.7 What the actor storyline never requires

The player never has to release music, DJ, produce or promote. The film can be silent, scoreless and unreleased; the *Final Cut* ending needs a finished work, not a distribution deal.

---

## 5. Content Creator — *The Signal*

| | |
| --- | --- |
| **Door** | Juno Reyes' collab week; one segment, one take, one upload |
| **Mentor** | Juno Reyes — the audience, the pace, the honesty |
| **Pressure** | The algorithm, the press, Crown's radio edit |
| **Home room** | The Current (Skye's segment); the Neon Room for filming |
| **Loop** | `creator-current-segment` → `creator-neon-film` → `creator-harborline-series` |
| **Ending pole** | **The Signal** |
| **Epilogue poles** | *The Signal* / *The Feed* |
| **Homecoming cast** | Juno (peer and competitor), Imani (the person who knows the internet better), Nadine (unwilling star), Dre (the clip that should not be posted), Keon (the rival who understands the camera) |

**Storyline in one line:** the player can make the city look at anything for a day, and has to build something that survives being looked at.

### 5.1 The arc

- **Act 1 — the collab.** Juno needs a second person for a week of posts and the player needs a reason to be in a room with a camera. The door is a shoot, not a channel.
- **Act 2 — the segment.** `m1-03` and `m1-04` give the player a set and a release; the creator storyline films them. The player's first audience is Juno's, borrowed.
- **Act 3 — the series.** The collab week ends and Juno offers a permanent slot in her company. The player can take it, build their own channel, or pitch Zara a station show.
- **Act 4 — the platform.** Juno's company versus the player's channel; Imani's leak; the clip that would make the player famous for the worst night of someone else's year.
- **Act 5 — the signal.** The last work is a live broadcast of the final session, unedited, on the station and the channel at once. The signature is about who owns the footage.

### 5.2 The nine-room path

| Stage | Room | Scene | Proves |
| --- | --- | --- | --- |
| Door | The Current | Juno's collab week; one take before the hour ends | The player can ship |
| Gig 1 | The Current | `creator-current-segment` — Skye is live in ten | The player can work to a clock |
| Gig 2 | The Neon Room | `creator-neon-film` — make the room look full on camera | The player can shoot a room honestly |
| Gig 3 | Harborline | `creator-harborline-series` — the doc pitch, the shape, the number | The player can sell a series, not a mood |
| Act 3 chapter | The Current / Studio Row | *The Series* — the collab becomes a show | The player can carry a format |
| Act 4 chapter | The Current / Harborline | *The Platform* — Juno's company or the player's channel | What the audience is for |
| Act 5 | Studio 808 / the hall | *The Last Session* — the live broadcast | Whether the player shows the truth |
| Post-game | Loop + milestones | Platform rank | The channel is the distribution |

### 5.3 Act 3 chapter — *The Series* (PROPOSED)

**Location:** The Current, Studio Row rooftops, Juno's apartment (PROPOSED set). **Cast:** Juno, Skye, Zara, Imani, Nadine (episode two, reluctantly).

**Beats.**

1. Juno's collab week outperforms her own channel for the first time. She is genuinely happy for the player and visibly calculating, which is the most honest either of them has been.
2. Zara offers a fifteen-minute station segment on the late show: real broadcast, no algorithm, no clip economy, no growth.
3. The player's channel has an audience that arrived for Juno. The player can keep borrowing it, convert it with a format, or refuse it and start clean.
4. Imani pitches a segment about the block's rezoning that is better than anything the player has written. Hiring her is a family decision with a camera in it.
5. The pilot films in one night: the station, the rooftop, Nadine's salon closing. The edit is due at noon.

**Decision (PROPOSED).**

| Choice | Flag | Consequence |
| --- | --- | --- |
| Join Juno's company | `creator-juno-company` | Reach and speed; ownership is Juno's; the *Feed* ending gets closer |
| Build the player's own channel | `creator-own-channel` | Ownership and craft; slower growth; Juno distance |
| Take the station show | `creator-station-show` | Craft and belonging; Zara as boss; small audience, real signal |

### 5.4 Act 4 chapter — *The Platform* (PROPOSED)

**Location:** The Current, Harborline, the hall. **Cast:** Juno, Imani, Voss, Ade, Dre, Nadine, Keon.

**Beats.**

1. Juno's company gets a brand deal that requires the player to sign a five-year content exclusivity clause. The number is real money for the first time in either of their lives.
2. Crown's station offer arrives through Voss: a weekly show, a clip licence and a radio edit of the player's voice.
3. Dre is hurt on a shoot the player organised — a fall, a cable, a night in the hospital — and the footage exists. It would be the biggest post of the player's life.
4. Imani has the rezoning story, the documents and a source. She will publish it with or without the player.
5. The player has to decide what the audience is allowed to see, and what it costs to be trusted by the people who are in the frame.

**Decision (PROPOSED).**

| Choice | Flag | Consequence |
| --- | --- | --- |
| Post the Dre footage | `creator-post-dre` | Notoriety; Dre distance; the clip is everywhere and the friendship is not |
| Hold it and run Imani's story instead | `creator-hold-dre` | Belonging and craft; smaller reach; Dre stays |
| Sign the Crown show | `creator-crown-show` | Notoriety and money; Voss owns the edit; Zara stops calling |

### 5.5 Act 5 — the last session

The final work is a broadcast: the last session, live, on the station and the channel, with no cuts and no music bed over the mistakes. The count of viewers is not the point; the point is whether the player leaves the camera running when the room is uncomfortable.

- **The Signal** — the broadcast is the work, the audience trusts the player, and the channel survives the algorithm.
- **The Feed** — the numbers are enormous, the work is content, and the player cannot remember the last thing they made that was not a post.

### 5.6 The homecoming threads

- **Juno** is the only peer who is also competition, and the only one who says the frightening thing out loud: the audience might be all either of them has.
- **Imani** is better at the internet, the story and the ethics. The player can hire her, compete with her, or protect her, and only one of those is fair.
- **Dre** gets hurt because the player put a camera in a room that was not safe. The footage is the test of what the player is.
- **Nadine** becomes a character in the series against her will and steals it. She charges the production in haircuts.
- **Keon** understands the camera better than the player admits. He is the one who tells them when a post is a performance.

### 5.7 What the creator storyline never requires

The player never has to record, DJ, act or promote. The channel can be about other people's work — the hall, the crews, the block — and the *Signal* ending is stronger for it.

---

## 6. Entertainment Entrepreneur — *The Owner*

| | |
| --- | --- |
| **Door** | Ade Okonkwo's Harborline pitch; a room with a number on it |
| **Mentor** | Ade Okonkwo — capital, patience, the term sheet |
| **Pressure** | Rome Castellanos (the room), Voss (the catalogue), the arithmetic |
| **Home room** | Harborline boardroom; The Vault; the Meridian Diner counter |
| **Loop** | `entrepreneur-vault-deal` → `entrepreneur-harborline-lease` → `entrepreneur-diner-counter` |
| **Ending pole** | **The House That Sound Built** |
| **Epilogue poles** | *The Owner* / *The Spreadsheet* |
| **Homecoming cast** | Ade (mentor and counterparty), Cass Rowan (the counter proves the numbers), Nadine (the salon building), Marisol (the hall), Rome (the tenant), Imani (the operator) |

**Storyline in one line:** the player learns to sign for rooms instead of songs, and finds out that a lease is a story about who gets to stay.

### 6.1 The arc

- **Act 1 — the pitch.** Ade gives the player a term sheet for a room they cannot afford and a lesson they did not ask for. The door is a meeting, and the meeting is the gameplay.
- **Act 2 — the first number.** The spine's cash (`m1-01`, `m1-04`) is the first capital the player has ever had. The entrepreneur storyline is the only one where the money is the mechanic.
- **Act 3 — the first venue.** Buy or lease a room with Ade's paper. The choice is between owning a small thing and renting a big one.
- **Act 4 — the block.** Ade offers to buy the block and make the player a partner. Nadine's lease, Marisol's hall and the rezoning vote are all on the same page as the player's first real balance sheet.
- **Act 5 — the owner.** The last session is an opening night: the room the player signed for, full, with the crew paid first. The signature decides whether the block is an asset or a home.

### 6.2 The nine-room path

| Stage | Room | Scene | Proves |
| --- | --- | --- | --- |
| Door | Harborline | Ade's pitch; a room, a number, a condition | The player can sit in the meeting |
| Gig 1 | The Vault | `entrepreneur-vault-deal` — Rome's room and the player's plan | The player can close a small deal |
| Gig 2 | Harborline | `entrepreneur-harborline-lease` — the pier season | The player can carry a season |
| Gig 3 | Meridian Diner | `entrepreneur-diner-counter` — Cass's lunch rush | The numbers work at street level |
| Act 3 chapter | The Vault / Harborline | *The First Venue* — buy or lease | What kind of owner the player is |
| Act 4 chapter | Old Meridian / Harborline | *The Block* — the rezoning and the offer | Whether the block is a line item |
| Act 5 | The room the player signed for | *The Last Session* — opening night | Who gets paid first |
| Post-game | Loop + milestones | Owner rank | The room answers to the player |

### 6.3 Act 3 chapter — *The First Venue* (PROPOSED)

**Location:** The Vault, Harborline, Nadine's salon. **Cast:** Ade, Rome, Nadine, Marisol, Cass (the counter reference), Imani.

**Beats.**

1. Rome will sell a minority share of The Vault for a number that is almost exactly the player's savings. Ade will lend the difference at a rate that makes the room a job rather than an asset.
2. Nadine's building is quietly for sale. The salon is a tenant, the lease is short, and the owner has not told her yet.
3. Marisol needs a signature on the hall's operating agreement before the city will hear the rezoning case.
4. Ade teaches the only lesson he has: "You are not buying a room. You are buying the people who will be angry when you change it."
5. Cass lets the player run the lunch rush as a proof of concept. If the counter clears, the player can run a room; if it does not, the spreadsheet is a fantasy.

**Decision (PROPOSED).**

| Choice | Flag | Consequence |
| --- | --- | --- |
| Buy into The Vault | `owner-vault-share` | Ownership and Rome as partner; the block waits |
| Buy Nadine's building | `owner-salon-building` | Belonging and property; no operating cash; Voss notices |
| Community-own the hall | `owner-hall-community` | Belonging and craft; small money; Marisol hands over the keys |

### 6.4 Act 4 chapter — *The Block* (PROPOSED)

**Location:** Harborline boardroom, the community hall hearing, the salon. **Cast:** Ade, Voss, Nadine, Marisol, Rome, Imani, Cass.

**Beats.**

1. Harborline's offer: the whole block, market rate, the player as a named partner with a small equity slice and a big title.
2. Voss's counter: Crown will take the corner building for a "creative campus" and leave the salon alone for five years, in writing.
3. The rezoning hearing. Marisol asks the player to speak for the block; Nadine asks them not to, because she has seen what happens to people who speak.
4. Imani has the operating numbers the player needs and the argument they do not want to hear: the block cannot survive on sentiment.
5. Ade is not the villain of the meeting. He is the only person in the room who says the true number out loud.

**Decision (PROPOSED).**

| Choice | Flag | Consequence |
| --- | --- | --- |
| Take Ade's partnership | `owner-ade-partnership` | Ownership and capital; the block becomes a project; Nadine distance |
| Counter with a community ownership plan | `owner-community-plan` | Belonging and craft; years of work; Voss and Ade both walk |
| Sell the block and keep the room | `owner-sell-block` | Cash and independence; the *Spreadsheet* ending gets closer |

### 6.5 Act 5 — the last session

The finale is an opening night in a room the player owns, with the block in the audience and the crew paid before the doors open. The creative work is the programme: whoever the player books is the argument about what the room is for. The signature is the deed, the lease or the community trust.

- **The House That Sound Built** — the venue, the studio or the hall outlives the player's involvement and the block stays.
- **The Spreadsheet** — the portfolio is impressive, the rooms are profitable, and the player has not been in one of them for a year.

### 6.6 The homecoming threads

- **Nadine** is a tenant before she is a mother, and the player has to learn the difference. Buying her building without telling her is the worst thing the storyline allows.
- **Marisol** has been running an institution on favours for twenty years. The player can fund it, formalise it or franchise it, and only one of those is what she asked for.
- **Cass Rowan** is the reality check: a counter, a margin and a lunch rush do not care about the player's reputation.
- **Rome** is the first person to treat the player as a peer and the first to treat them as a competitor. Both are respect.
- **Imani** can run the operation better than the player by Act 5. Giving her the job is the *Next Kid* ending wearing a business suit.

### 6.7 What the entrepreneur storyline never requires

The player never has to perform, record, DJ or act. The room can open with somebody else's bill every night. The *Owner* ending needs a signed lease and a paid crew, not a stage credit.

---

## 7. Event Promoter — *The Market Maker*

| | |
| --- | --- |
| **Door** | Rome Castellanos' Friday slot; somebody else's cancelled night |
| **Mentor** | Rome Castellanos — the door, the list, the guarantee |
| **Pressure** | Ade Okonkwo (the land under the room), Voss (the buyout), the no-show |
| **Home room** | The Neon Room (Zara's door), West Depot (Dee's crew), The Vault (Rome's late room) |
| **Loop** | `promoter-neon-night` → `promoter-depot-loadin` → `promoter-vault-late` |
| **Ending pole** | **The Market Maker** |
| **Epilogue poles** | *The Market Maker* / *One Bad Friday* |
| **Homecoming cast** | Rome (mentor and landlord), Zara (the door and the taste), Dee (the crew), Keon (the headliner who cancels), Nia (the favour that saves the night), Ade (the ground under it), Imani (the list) |

**Storyline in one line:** the player sells a night before it exists, and finds out that the room is a promise made to a crew, a crowd and a block at the same time.

### 7.1 The arc

- **Act 1 — the Friday.** Rome has a Friday he cannot staff and a guarantee he cannot refund. The promoter door is a night somebody else dropped.
- **Act 2 — the door.** The spine's first release and first set give the player something to sell. The promoter storyline sells the room around it.
- **Act 3 — the night with a name.** The headliner cancels four hours before doors. Refund, replace with a local bill, or oversell and hope. The night gets a name either way.
- **Act 4 — the festival.** Run the whole festival, not one night: the gate is Ade's, the headline is Voss's, the oversell is Rome's, and the crew is Dee's.
- **Act 5 — the market maker.** The last session is a night that pays the crew first, the bill second, and the player last. The signature decides who owns the night's name.

### 7.2 The nine-room path

| Stage | Room | Scene | Proves |
| --- | --- | --- | --- |
| Door | The Vault | Rome's Friday; a guarantee, a list, a door | The player can sell a room |
| Gig 1 | The Neon Room | `promoter-neon-night` — Zara's door, one midnight slot | The player can fill a room that is not theirs |
| Gig 2 | West Depot | `promoter-depot-loadin` — Dee's crew, no lost hour | The player can run a crew |
| Gig 3 | The Vault | `promoter-vault-late` — the late room and a sellable split | The player can build a night with a margin |
| Act 3 chapter | The Neon Room | *The Night With a Name* — the headliner cancels | The player can keep a promise |
| Act 4 chapter | Harborline waterfront | *The Festival* — the whole site | The player can run a city-scale night |
| Act 5 | The Vault / the hall | *The Last Session* — the crew-paid night | What the night is for |
| Post-game | Loop + milestones | Market-maker rank | The player decides what the city hears |

### 7.3 Act 3 chapter — *The Night With a Name* (PROPOSED)

**Location:** The Neon Room. **Cast:** Zara, Rome, Keon, Nia, Dee, Juno, Imani.

**Beats.**

1. Keon is the headliner. Four hours before doors, Crown pulls him for a station taping and his management offers "a credit on the poster" instead of an appearance.
2. Zara will not refund the room. Rome will not cover the loss. The guarantee is the player's problem, and the crew is already loading in.
3. Nia is in the building, not on the bill, and owes the player a favour or a grudge depending on Act 1 and `m3-01-the-split`.
4. Dee's crew can turn the room around in ninety minutes if the bill changes once and only once.
5. The door opens at nine whether or not there is a name on the poster.

**Decision (PROPOSED).**

| Choice | Flag | Consequence |
| --- | --- | --- |
| Refund and cancel | `promoter-refund` | Trust and no debt; the room remembers the empty Friday |
| Build a local bill in ninety minutes | `promoter-local-bill` | Belonging and craft; Nia or Keon as the save; the night gets its name |
| Oversell and run the night thin | `promoter-oversell` | Cash and notoriety; Dee's crew pays the cost; the *One Bad Friday* ending gets closer |

### 7.4 Act 4 chapter — *The Festival* (PROPOSED)

**Location:** Harborline waterfront, the Current stage, the load-in lot. **Cast:** Ade, Voss, Rome, Dee, Zara, Nia, Keon, Rae (the lot), Juno (the stream), Imani (the list).

**Beats.**

1. The player is offered the festival's operations, not its stage: the gate, the schedule, the crew and the settlement. Ade owns the land, Voss owns the headline, and neither will move a date.
2. Rome sells a sponsorship the player did not approve. The money is already spent on the main-stage build.
3. Dee's crew is one loader short and the freight lift is booked for six. Dre can work it or the player can hire outside and lose the depot's loyalty.
4. The headline slot: Voss's act, Nia's independent bill, or Keon's showcase as the local closer.
5. Rain at 4 p.m. The site holds or it does not, and the decision is the player's, not the weather's.

**Decision (PROPOSED).**

| Choice | Flag | Consequence |
| --- | --- | --- |
| Take Voss's headline and his gate money | `festival-voss-headline` | Cash and notoriety; the block's stage is a brand activation |
| Book the independent bill | `festival-independent-bill` | Craft and belonging; the budget is short and the night is real |
| Close with Keon's showcase | `festival-local-closer` | Keon respect and belonging; Voss pulls the stream |

### 7.5 Act 5 — the last session

The final night is built backwards from the settlement: crew paid, bill paid, venue paid, player last. The creative work is the running order — who opens, who closes, who gets the twenty minutes that changes their year. The signature is the night's name and who is allowed to use it.

- **The Market Maker** — the night is an institution, the crew works for the player by choice, and the city's calendar has the player's name on it.
- **One Bad Friday** — the biggest night in Meridian's year, one unpaid crew, one refunded room and a promoter nobody will front again.

### 7.6 The homecoming threads

- **Rome** taught the player the door and will take it back the moment the player costs him a Friday. Their partnership is real and conditional.
- **Zara** books on taste and will not be oversold. She is the only gatekeeper who can make a local bill legitimate in one post.
- **Dee** and the depot crew are the difference between a night and a disaster. Paying them first is the whole moral argument of the career.
- **Nia** saves the night if the player kept her, and knows exactly what the favour is worth.
- **Keon** cancels the headliner slot and later asks to close the festival. Both are tests of whether the player treats him as a peer.
- **Imani** runs the list better than anyone and wants credit for it in public. The player can give her the door or keep her on the phones.

### 7.7 What the promoter storyline never requires

The player never has to perform, record, DJ, act or own property. A promoter can finish the spine having never been on a stage, with the *Market Maker* ending earned entirely by other people's sets.

---

## 8. Cross-career contract

### 8.1 No career is a gate for another

| Career | Can finish the spine without… | The proof in the design |
| --- | --- | --- |
| Artist | producing, DJing, acting, owning, promoting | Act 3/4 chapters are a bill and a festival slot |
| Producer | performing, releasing, DJing, acting | Act 5 work is other people's songs |
| DJ | writing, recording, releasing, acting | *Room Mover* needs no catalogue |
| Actor | music, DJing, producing, promoting | The short can be silent and self-screened |
| Creator | performing, DJing, producing, acting | The channel can document other people's work |
| Entrepreneur | any creative credit | The room opens with somebody else's bill |
| Promoter | any stage credit | The night is other people's sets |

### 8.2 Collaboration is optional and always available

| Pairing | What it adds | What it never does |
| --- | --- | --- |
| Artist + Producer | The record sounds like Meridian; the credit is shared | Does not make the artist produce or the producer perform |
| Artist + DJ | A remix, a late set, a crowd that stays | Does not require an original from the DJ |
| Actor + Creator | The short and the documentary of the short | Does not turn the actor into a channel |
| Entrepreneur + Promoter | The room and the night that fills it | Does not merge the two careers |
| Promoter + DJ | The residency and the door | Does not make the promoter a performer |
| Producer + Actor | Score and picture | Does not require a release |
| Any + Rae | The Flats run, cash, crew, a reason to leave the city | Never required for any ending |

### 8.3 Shared spine reads

Every career storyline reads the existing flags rather than inventing parallel ones:

- `independent` / `crown-deal` / `crown-pending` — who has leverage in Act 3.
- `crown-signed` / `crown-countered` / `crown-walked` — the label's posture in Act 4.
- `vault-encore` / `vault-walkoff` — the DJ room's verdict, and the artist's first live read.
- `harborline-equity` / `harborline-control` / `harborline-walked`, `harborline-signed` / `harborline-unsigned` — the entrepreneur's starting position.
- `flats-clean` / `flats-card` — Rae's read on the player in every career.
- `depot-crew` / `depot-solo` / `depot-walk` — Dee's crew, relevant to producer and promoter.
- `split-even` / `split-major` / `split-bought` — Nia's Act 5 availability.
- `voss-named` / `voss-ducked` / `voss-called-out` — the press posture in Act 4.
- `hall-funded` / `hall-press` / `hall-sold` — the block's state in Act 5.
- `signature-own` / `signature-share` / `signature-sell` — the ending axis already in the build.

### 8.4 Proposed career flags (design only, not implemented)

These are the chapter decisions described above. They are listed here so a later chapter build can implement them deliberately; none of them is read by the runtime today, and none may be written to a save until its chapter exists.

| Career | Flags |
| --- | --- |
| Artist | `artist-bill-support` / `artist-bill-split` / `artist-bill-headline`; `festival-crown-headline` / `festival-independent-bill` / `festival-keon-headline` |
| Producer | `producer-fee` / `producer-points` / `producer-credit-shared`; `producer-exec-crown` / `producer-collective` / `producer-hired-gun` |
| DJ | `dj-safe-set` / `dj-room-read` / `dj-risk-set`; `dj-residency` / `dj-crown-tour` / `dj-flats-drive` |
| Actor | `actor-take-part` / `actor-negotiate-part` / `actor-walk-part`; `actor-lead-voss` / `actor-lead-refuse` / `actor-lead-keon` |
| Creator | `creator-juno-company` / `creator-own-channel` / `creator-station-show`; `creator-post-dre` / `creator-hold-dre` / `creator-crown-show` |
| Entrepreneur | `owner-vault-share` / `owner-salon-building` / `owner-hall-community`; `owner-ade-partnership` / `owner-community-plan` / `owner-sell-block` |
| Promoter | `promoter-refund` / `promoter-local-bill` / `promoter-oversell`; `festival-voss-headline` / `festival-independent-bill` / `festival-local-closer` |

`festival-independent-bill` is deliberately shared by artist and promoter: it is the same choice made from two sides of the same gate.

---

## 9. Production map

### 9.1 Career chapters against the bible

| Career | Act 3 chapter | Act 4 chapter | Act 5 work | Epilogue poles |
| --- | --- | --- | --- | --- |
| Artist | The Set That Sticks | The Headline | The final record | *The Signature* / *The Hit Factory* |
| Producer | The Credit | The Executive Room | The house sound | *The House Sound* / *The Ghost in the Credits* |
| DJ | Four Hours | The Guest Slot | The handover set | *The Room Mover* / *The Empty Booth* |
| Actor | The Callback | The Lead | The short | *The Final Cut* / *The Background Extra* |
| Creator | The Series | The Platform | The live broadcast | *The Signal* / *The Feed* |
| Entrepreneur | The First Venue | The Block | Opening night | *The Owner* / *The Spreadsheet* |
| Promoter | The Night With a Name | The Festival | The crew-paid night | *The Market Maker* / *One Bad Friday* |

### 9.2 Proposed mission seeds

Narrative seeds only. No ids are reserved in `story.js`, and none may be added before the mission graph and Act 1 exist.

| Career | Act 3 seed | Act 4 seed |
| --- | --- | --- |
| Artist | `c3-artist-set-that-sticks` | `c4-artist-headline` |
| Producer | `c3-producer-credit` | `c4-producer-executive-room` |
| DJ | `c3-dj-four-hours` | `c4-dj-guest-slot` |
| Actor | `c3-actor-callback` | `c4-actor-lead` |
| Creator | `c3-creator-series` | `c4-creator-platform` |
| Entrepreneur | `c3-owner-first-venue` | `c4-owner-block` |
| Promoter | `c3-promoter-night-with-a-name` | `c4-promoter-festival` |

### 9.3 Ordering constraints for any future build

1. `m1-01-deadline-gate-9` before `m1-02-the-room` before any Studio 808 career scene. The producer door is outside the studio until `m1-02` completes.
2. No career chapter before `m3-04-signature`; the existing credits remain the act break until Act 4 exists.
3. The Gate 9 job is the player's first paid night in every career. No career storyline may provide earlier income or an earlier venue unlock.
4. Career loop gigs stay in their existing venues and actions; a chapter scene may reference a gig but may not consume it, so the loop stays replayable per career.
5. Maya's storyline is not activated by the producer door, the Creator series or the Actor callback. Nothing in this document opens her act.

---

## 10. Continuity notes raised by this pass

| Finding | Resolution |
| --- | --- |
| The Neon Room's runtime NPC is Nia, not Zara | Canon: Zara books the night and holds the door; Nia is the bill. Both are in the room. |
| The Current's runtime NPC is Skye, while Zara owns the station | Canon: Zara owns the late show and the taste; Skye runs the career interview segment as guest host. |
| Vega Casting's runtime NPC is Marisol | Canon: Marisol has cast on the side for years; the player's aunt reads them in. This also explains `actor-vega-audition`'s "Marisol has pages". |
| **Cass Rowan** runs the Meridian Diner in `venues.js` and `entrepreneur-diner-counter`, but has no record in `cast.js` | **Open gap.** Not fixed here. Cass should get a full cast record in the next cast pass, under the existing id `cass-rowan`; until then, dialogue should use only the role and the diner. |
| Career-loop copy gives station interviews to Skye in four careers | Consistent with the guest-host reading above; no copy change needed. |
| The bible's artist mentor is Zara and the Neon Room NPC is Nia | Consistent if Zara is the booker and Nia the bill; no contradiction, but dialogue must not put Zara physically in the Neon Room without a reason. |

---

## 11. Preservation statement

This pass adds one document and changes no runtime file. `SAVE_VERSION` remains 1; `src/world/career-loops.js`, `src/world/data/cast.js`, `src/world/data/story.js`, `src/world/careers.js`, `src/world/venues.js` and the World Lab are untouched. The 21 existing gigs, three milestones per career, 13 missions and 30 decision flags are unchanged and remain the only implemented career behaviour.

What this document does not do, and must not be reported as done: it does not add missions, scenes, NPC placements, phone contacts, dialogue, flags, persistence or career progression. It defines the seven storylines those builds will be derived from.
