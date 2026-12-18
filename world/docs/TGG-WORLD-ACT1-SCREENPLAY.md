# TGG World — Act 1 Screenplay: *A New Beginning*

**Status:** Phase 3 narrative deliverable. No mission, scene record, flag, save field or career file is changed by this document.
**Baseline:** `a96a674` (Phase 2 closed: 19 cast records, seven career storylines, five backgrounds reconciled).
**Derived from:** `docs/TGG-WORLD-STORY-BIBLE.md` §2.1, §3.3, §6 Act 1, §7.1, §8.3; `docs/TGG-WORLD-CAREER-STORYLINES.md`; `src/world/data/story.js` (`SCENES` format); `src/world/data/cast.js`; `src/world/data/bible.js` (backgrounds, careers, districts).

---

## 0. Scope and format

### 0.1 What this is

Act 1 is the homecoming: arrival, the block, a room and a ride, seven doors, and the call that starts Act 2. It is **25 scenes across five chapters**, written in the same shape as the scenes already in `story.js`, so each can be lifted into `SCENES` when the chapter is built:

| Field | Convention used here |
| --- | --- |
| `id` | `sc-a1-01` … `sc-a1-25` — **PROPOSED**, not reserved |
| `missionId` | `null` in Act 1; no Act 1 mission exists yet |
| `slug` | `INT./EXT. LOCATION — SUB-LOCATION — TIME` |
| `cast` | Cast ids from `src/world/data/cast.js`, plus the player as `null` speaker |
| `action` | Present-tense action lines, one beat per line |
| `dialogue` | `{ speakerId, line, emotion, timing }`; the player is `speakerId: null` |
| `branches` | One prompt per scene at most, options with `id`, `label`, `response`, `effects` |
| `sound` | `{ ambience, music, sfx[] }` — audio ids are PROPOSED |
| `duration` | Authored scene seconds, excluding playable traversal |

Scene headings below are followed by a production card, the action, the dialogue in screenplay order, and any choice. The cards are the contract; the prose is the script.

### 0.2 Act shape

| Chapter | Title | Scenes | Authored time | Purpose |
| --- | --- | --- | --- | --- |
| 1.1 | The 6:40 Home | 5 | 3:30 | Arrival, Tariq, the changed city, Nadine and Imani |
| 1.2 | The Block | 4 | 3:10 | Salon, hall, Dre, Keon, the rezoning threat |
| 1.3 | A Room and a Ride | 4 | 2:50 | Home base, mobility, the cost of independence |
| 1.4 | Seven Doors | 9 | 7:10 | One short first hour per career, plus Otis and Dee |
| 1.5 | First Night | 3 | 2:40 | Nia, Keon's showcase, Deuce, Tariq's call |
| **Total** | | **25** | **19:20** | Ends exactly where `m1-01` begins |

Authored scenes total about 19⅓ minutes; with free roam, the block, the seven doors and the drive, Act 1 plays in roughly **45–60 minutes**.

### 0.3 Cast coverage

All 19 cast records are used except Voss and Rae, who are held back by the bible's own rule (§4.4: "Every principal character except Voss and Rae appears in Act 1 or Act 2"). Both are named in Act 1 dialogue so their absence is felt, not accidental.

| Character | Act 1 scenes | Function |
| --- | --- | --- |
| Tariq Vaughn | 1.1.1–1.1.3, 1.3.4, 1.5.3 | The favour, the van, the call |
| Nadine Rowe | 1.1.4, 1.3.1 | The salon, the lease, the guilt |
| Imani Rowe | 1.1.4, 1.2.4, 1.5.1 | The phones, the poster, the party |
| Marisol Vega | 1.2.2, 1.4.4 | The hall, the casting room |
| Dre Whitfield | 1.2.3, 1.3.2, 1.5.3 (text) | The friend who stayed |
| Keon Mercer | 1.2.4, 1.5.2 | The rivalry, the showcase |
| Nia Bellamy | 1.5.1 | The rooftop, the mirror |
| Maya Osei | 1.4.2 | The studio door, not the session |
| Zara Kade | 1.1.2 (radio), 1.4.1 | The voice, the scout |
| Deuce Hamilton | 1.5.2 | Crown's friendly face |
| Skye Adeyemi | 1.4.3, 1.4.5 | The booth, the station segment |
| Juno Reyes | 1.4.5 | The collab week, the camera |
| Lena Park | 1.4.4 | The pick-up shoot |
| Ade Okonkwo | 1.4.6 | The term sheet |
| Rome Castellanos | 1.3.3, 1.4.1, 1.4.8 | Rent, open mic, Friday |
| Otis Bram | 1.4.3 | The listening room |
| Dee Marchetti | 1.4.7 | Room One, the load-in |
| Harlan Voss | Off-screen; named by Deuce and Nadine | The system, not yet a scene |
| Rae Sloane | Off-screen; named by Keon | The Flats, not yet a scene |

Off-screen ids, never in a `cast` array in Act 1: `harlan-voss`, `rae-sloane`. Every on-screen id appears in the scene table in §6.1.

### 0.4 Boundary with the playable opening

The existing playable mission `m1-01-deadline-gate-9` opens at Terminal B arrivals and reads as a first meeting. Act 1 happens first, so the two need one **dialogue-only retrofit** to sit together. Nothing else about the mission changes: same objectives, ids, rewards, timer, vehicle, zones and unlocks.

**R1 — `sc-air-01`, `d-air-01` (PROPOSED, not applied).** Replace Tariq's "You're the one Maya sent." with two lines:

> **TARIQ:** You came back.
> **PLAYER:** You're still here.
> **TARIQ:** Five years and you still travel light. Crate 808 came off the late freighter. It needs to be at Studio 808 before Maya kills the session.

Everything after that stays as written. The mission is then the **second** airport pass of the same night: Tariq calls in 1.5.3, the player drives back, and the crate run begins. No objective, flag name, payout or unlock changes; if R1 is not applied, Act 1 should be read as the lead-in and `m1-01` as a compressed version of the same night.

**Hard guards.**

- No Studio 808 session before `m1-02`; Maya's door scene (1.4.2) is outside the room and unlocks nothing.
- No cargo job before `m1-01`; Act 1 income is zero, and no Act 1 scene grants cash, XP or reputation that the profile does not already have.
- No Voss or Rae on screen; no Crown contract, no Flats invitation.
- No mission, venue or district unlock is granted by Act 1. The city is walkable; the story doors are not yet open.

### 0.5 Background pass

Phase 2 made every background a return. Act 1 spends that in exactly three places per background: one Tariq line, one Nadine line, and one door that feels easiest.

| Background | Tariq, 1.1.1 | Nadine, 1.1.4 | Door that feels easiest |
| --- | --- | --- | --- |
| Hometown Hero | "Same block, same board, same me. You're the one who changed." | "You came back to this street. Don't make me ask why twice." | Artist — the block already knows the songs |
| Trust Fund Escapee | "Your mother asked. That's the only reason I'm standing here and not your family's driver." | "The allowance stopped? Good. The salon's rent didn't." | Entrepreneur — Ade's paper already makes sense |
| Third Shift | "You worked the dock in this city before you left. Don't pretend the clipboard scares you." | "You look like you've been on your feet since the last time I saw you." | Promoter — the load-in is muscle memory |
| Conservatory Dropout | "You went away to learn the music. City's still tone-deaf in the same places." | "You spent all that money to learn what I could have told you for free." | Producer — the room's problem is audible |
| The Long Way Back | "Nadine says you're staying. I've heard that before." | "You took the long way home. I kept the light on anyway." | Creator — a stranger's eye, a local's memory |

These are dialogue variants only. No background changes a scene's cast, objective, unlock or flag.

### 0.6 Choices and flags

Every choice below is **PROPOSED narrative design**. The runtime implements none of these flags today, and none may be written to a save until its chapter build adds it. Existing shared-spine flags (`independent`, `crown-*`, `flats-*`, `signature-*`, and the other 25) are untouched and unread by Act 1.

Act 1 writes six flag families from the bible's §7.1 ledger — 17 flags in total — and invents no others. Every one is assigned to a specific line below; none is written to a save until its chapter build adds it.

---

## 1. Chapter 1.1 — The 6:40 Home

### 1.1.1 — INT. MERIDIAN INTERNATIONAL — TERMINAL B — NIGHT

`sc-a1-01` · chapter 1.1 · `runway` · night · 48s
**Cast:** Tariq Vaughn
**Synopsis:** The player lands at 11:48 p.m. with one bag. Tariq is at the barrier because Nadine asked him to be, and he has not decided how he feels about it.

**Action**

- Terminal B at 11:48 p.m. One delayed flight, one cancelled, one arrivals board that has been broken since the player left.
- Tariq stands at the barrier in a hi-vis vest with a clipboard he is not using, watching the wrong gate on purpose.
- He sees the player, checks the board behind him, and decides to be pleased about it.
- He takes the bag without asking. He does not offer a job.

**Dialogue**

**TARIQ** *(flat, warm)*
    You came back.

**PLAYER** *(tired)*
    You're still here.

**TARIQ**
    Five years and you still travel light.

**PLAYER**
    I learned from you.

**TARIQ**
    You learned the suitcase. Not the pension.

**TARIQ** *(background variant — see §0.5)*

**PLAYER**
    Mom sent you.

**TARIQ**
    Your mother asked. I don't do favours for the city. I do them for Nadine.

**TARIQ**
    Van's outside. It's not a limousine, but it starts, which is more than most of this terminal.

**Choice — What do you tell him about why you came back?**

| Option | Flag | Response | Effects |
| --- | --- | --- | --- |
| "I outgrew this block." | `why-left-ambition` | Tariq nods once. "Outgrowing a place and leaving it aren't the same thing. But you're here, so." | Reputation +2, Nadine trust −1 |
| "I was running from something here." | `why-left-family` | Tariq looks at the bag, not the player. "Then put it down before it follows you home." | Nadine trust +2, Keon respect −1 |
| "I didn't make it anywhere else." | `why-left-failure` | "Most people don't. They just don't say it at arrivals." He takes the bag. | Community +2, starting confidence −1 |

**Sound:** ambience `airport-terminal-night`; music `score-homecoming-bed`; sfx `board-flap`, `roller-bag`, `distant-announcement`.
**Playable:** walk, camera, talk. No driving yet.

---

### 1.1.2 — EXT. MERIDIAN INTERNATIONAL — CURBSIDE — CONTINUOUS

`sc-a1-02` · chapter 1.1 · `runway` · night · 36s
**Cast:** Tariq Vaughn, Zara Kade (radio, voice only, no body)
**Synopsis:** The van, the diesel, the radio. Zara is mid-sentence on 91.7 and the city introduces itself before Tariq does.

**Action**

- Curb 3. The cargo van sits between a taxi and a baggage cart, one headlight, a rear door that needs a shoulder.
- Tariq pulls the passenger door, then thinks better of it and opens it himself.
- The radio is already on: 91.7 The Current, Zara Kade, live.
- The player looks back at the terminal once. Nobody is watching them leave.

**Dialogue**

**ZARA** *(radio, warm, unhurried)*
    ...if you're hearing this at midnight, you're either driving or you're avoiding someone. Either way, stay for the next one.

**TARIQ**
    She says that every night. Half the city thinks she's talking to them.

**PLAYER**
    Is she?

**TARIQ**
    Both. That's the trick.

**TARIQ** *(closing the door)*
    Seatbelt. The city's not the problem. The other drivers are.

**Sound:** ambience `airport-curbside`; music `radio-current-live`; sfx `van-door`, `diesel-idle`, `taxi-horn`.

---

### 1.1.3 — INT. CARGO VAN — RIVER CROSSING — NIGHT

`sc-a1-03` · chapter 1.1 · `runway` / river · night · 44s
**Cast:** Tariq Vaughn
**Synopsis:** The bridge into the city. The player counts what changed from the passenger seat while Tariq asks the only question that matters.

**Action**

- The van climbs the bridge ramp. Meridian opens below: Studio Row's low roofs, Crown Heights' glass, Harborline's cranes still working at midnight.
- A new tower where the print works was. The same river, doing the same thing.
- Tariq drives with one hand and lets the silence run until it becomes a question.

**Dialogue**

**TARIQ**
    What's the plan?

**PLAYER**
    I just got here.

**TARIQ**
    That's not a plan. That's a location.

**TARIQ**
    I'm not offering you a job. I'm asking what you're going to do before somebody else decides for you.

**PLAYER**
    I don't know yet.

**TARIQ**
    Good. People who know on the bridge are usually selling something.

**TARIQ** *(after a beat)*
    Your mother's light is on. Has been since nine.

**Choice — What do you want the city to be for you?**

| Option | Response |
| --- | --- |
| Somewhere to build | Tariq: "Then build. But build something the block can stand in." |
| Somewhere to get back on my feet | Tariq: "Feet are a start. Rent's a better one." |
| A place to decide | Tariq: "Decisions cost less at your mother's table. She'll still charge you." |

**Sound:** ambience `river-bridge-night`; music `score-homecoming-bed`; sfx `van-engine-load`, `radio-static`, `bridge-joint-thump`.

---

### 1.1.4 — INT. NADINE'S SALON — OLD MERIDIAN — NIGHT

`sc-a1-04` · chapter 1.1 · `old-meridian` · night · 52s
**Cast:** Nadine Rowe, Imani Rowe
**Synopsis:** The salon light is on and the letter is under the till. Nadine has been rehearsing the first thing she will say for five years.

**Action**

- The salon smells like setting spray and coffee that has been reheated twice.
- Nadine is pretending to close the till. The rezoning letter is under it, folded so the city crest shows.
- Imani comes down the stairs mid-sentence, phone in hand, and stops when she sees who it is.
- The hug happens before anybody agrees to it.

**Dialogue**

**NADINE** *(not turning around)*
    There's soup. It's not good. Eat it anyway.

**PLAYER**
    Hi, Mom.

**NADINE**
    Hi yourself.

**NADINE** *(background variant — see §0.5)*

**NADINE**
    Five years. I aged in the photos you didn't send.

**IMANI** *(from the stairs, fast)*
    Oh my god. Oh my god. You're actually here. I have a spreadsheet.

**PLAYER**
    A spreadsheet of what?

**IMANI**
    Of what I'm going to do with you. It's four tabs.

**NADINE**
    Imani.

**IMANI**
    It's a *good* spreadsheet.

**NADINE** *(to the player, quieter)*
    She's been running the late phones at The Current. Zara lets her. Don't tell her I'm proud of it, she'll get a big head and I'll have to live with it.

**Choice — What do you promise?**

| Option | Flag | Response | Effects |
| --- | --- | --- | --- |
| "I'll help you with the letter." | `promise-nadine` | Nadine folds it away. "You help by being here. The letter and me have a history." | Nadine trust +2 |
| "I'll make sure Imani's spreadsheet has a happy ending." | `promise-imani` | Imani: "You said that out loud. It's in the notes app now. It's binding." | Imani trust +2 |
| "I'll put this block on the map." | `promise-block` | Nadine laughs once, without humour. "The map's already got us. That's the problem." | Block +2, Nadine trust −1 |
| "I'm not promising anything." | `promise-none` | Nadine: "Good. Promises are how this street got its name on a letter." | Keon respect +1, Nadine trust −1 |

**Sound:** ambience `salon-interior-night`; music `score-family-bed`; sfx `till-drawer`, `kettle`, `phone-vibration`.

---

### 1.1.5 — INT. ROWE BACK ROOM — NIGHT

`sc-a1-05` · chapter 1.1 · `old-meridian` · night · 30s
**Cast:** Imani Rowe (voice note, off-screen)
**Synopsis:** The room is a back room: a bed, a box of the player's old things, a window onto the hall. The phone finally has service.

**Action**

- The back room is smaller than the player remembers and exactly the same size as the bed.
- A box on the chair: school trophies, a broken CD case, a photograph with someone cut out of it.
- The window looks straight at the community hall's dark stage door.
- Three messages arrive at once. The first is Imani's voice note.

**Dialogue**

**IMANI** *(voice note, whispering, delighted)*
    Tab four is the important one. Don't open it without me.

**IMANI** *(second voice note)*
    Also Keon's showcase is tomorrow. I'm not saying go. I'm saying I know where it is.

**TARIQ** *(text on screen)*
    Door's unlocked. Don't make me regret the diesel.

**Action (closing)**

- The player lies down in their jacket. The 6:40 alarm is still set from five years ago.
- Outside, the hall's stage door creaks in the wind.

**Sound:** ambience `row-house-night`; music `score-homecoming-bed`; sfx `phone-vibration`, `window-rattle`, `stage-door-creak`.

---

## 2. Chapter 1.2 — The Block

### 1.2.1 — EXT. OLD MERIDIAN — THE BLOCK — MORNING

`sc-a1-06` · chapter 1.2 · `old-meridian` · morning · 40s
**Cast:** none on the card; ambient NPCs
**Synopsis:** The player walks the block. Two doors from the salon is the hall; across from the hall is a hole in the ground with a sign on it.

**Action**

- Morning. The salon sign is hand-painted and half the letters are older than the player.
- The community hall's marquee reads MERIDIAN COMMUNITY HALL — OPEN — with a handwritten "barely" underneath.
- Across the street, a hoarding: HARBORLINE GROUP — MERIDIAN MIXED USE — COMING 2027.
- A busker is playing the player's old band's song, badly and with feeling.

**Dialogue**

**BUSKER** *(off-screen, singing)*
    ...and the river don't care what you call it...

**PLAYER** *(quiet, to nobody)*
    That's not how the bridge goes.

**Sound:** ambience `old-meridian-morning`; music `busker-cover-diegetic`; sfx `street-sweeper`, `shop-shutter`, `bicycle-bell`.

**Playable:** free walk of the block; salon and hall doors become interactable here.

---

### 1.2.2 — INT. MERIDIAN COMMUNITY HALL — DAY

`sc-a1-07` · chapter 1.2 · `old-meridian` · day · 56s
**Cast:** Marisol Vega
**Synopsis:** Marisol is sweeping a hall that has not been full in a year. The stage is where the player first stood; the radiators are off; the letter is on the piano.

**Action**

- The hall holds two hundred and forty people and currently holds one, sweeping.
- Marisol does not stop sweeping when the player comes in. She hands them the other broom.
- The stage is four feet high and the player has never been able to look at it casually.
- On the piano: a city letter, a rezoning notice with a hearing date, and a coffee ring older than the notice.

**Dialogue**

**MARISOL**
    You're late.

**PLAYER**
    I just got back.

**MARISOL**
    I know. You're still late.

**MARISOL** *(handing over the broom)*
    Sweep the front. The back's done. The back's always done.

**PLAYER**
    What's the letter?

**MARISOL**
    The city wants to call this mixed use. That means the hall becomes storage and the storage becomes somebody's lobby.

**PLAYER**
    Can they do that?

**MARISOL**
    They did it to the print works. They did it to the pool. They're doing it politely, which is worse.

**MARISOL**
    Your mother's salon is on the same letter. Different page, same sentence.

**MARISOL** *(after a beat)*
    I'm not asking you to save it. I'm asking you to sweep the front.

**Choice — What do you say about the hall?**

| Option | Response |
| --- | --- |
| "I'll be at the hearing." | Marisol: "Say that to your mother before you say it to me." |
| "What does the block actually want?" | Marisol: "Ask them. Not me. I'm the broom." |
| "I don't know if I'm staying." | Marisol: "Then don't sign your name to a maybe." |

**Sound:** ambience `hall-empty-day`; music none; sfx `broom-straw`, `radiator-clank`, `paper-on-piano`.

---

### 1.2.3 — EXT. ROW HOUSES — DRE'S STOOP — DAY

`sc-a1-08` · chapter 1.2 · `old-meridian` · day · 48s
**Cast:** Dre Whitfield
**Synopsis:** Dre is on the stoop with his daughter's scooter and a keyboard case he has not opened in a year. He is glad to see the player and will not say so directly.

**Action**

- Dre is fixing a scooter wheel with a butter knife. The keyboard case is behind him, dusty at the latch.
- A kid's drawing is taped to the door: three stick figures and a piano.
- Dre sees the player, looks at the keyboard case, then back at the player, and chooses the joke.

**Dialogue**

**DRE**
    Look what the airport dragged in.

**PLAYER**
    Look what the block kept.

**DRE** *(grinning)*
    Low. Correct, but low.

**DRE**
    Tariq's short a driver this week. I told him you'd show. You don't have to. But he's short a driver.

**PLAYER**
    You still play?

**DRE** *(not looking at the case)*
    I still own a keyboard. That's not the same thing.

**DRE**
    My kid thinks I'm a musician because the case is big. I'd like to keep the lie going a bit longer.

**DRE** *(after a beat, quieter)*
    It's good that you came back. I'm not going to make a thing of it. But it's good.

**Choice — What do you say about the band?**

| Option | Response |
| --- | --- |
| "We should open the case." | Dre laughs. "You first. I've seen your timing." |
| "I'm sorry I didn't call." | Dre: "You're here. That's a call with legwork." |
| Say nothing, fix the scooter | The wheel clicks into place. Dre: "See? Some things still work." |

**Sound:** ambience `row-house-stoop-day`; music none; sfx `scooter-wheel`, `screen-door`, `kids-offscreen`.

---

### 1.2.4 — EXT. STREET — SHOWCASE POSTER — DUSK

`sc-a1-09` · chapter 1.2 · `old-meridian` · dusk · 46s
**Cast:** Keon Mercer, Imani Rowe
**Synopsis:** Keon's face is on a Crown showcase poster three feet wide. He sees the player looking at it and decides to cross the street after all.

**Action**

- A Crown showcase poster: KEON MERCER — ONE NIGHT ONLY — CROWN HEIGHTS. His face is younger than his reputation.
- Imani is photographing the poster for the station's story queue. She sees the player and waves them over too late.
- Keon comes out of the barber's with a fresh cut and no coat. He sees the player. He does not cross the street.
- Then he does, because not crossing would be a statement.

**Dialogue**

**KEON**
    They let anybody back in.

**PLAYER**
    Apparently.

**KEON** *(smiling for the street)*
    Five years. You look like the airport.

**IMANI** *(bright, trying)*
    Keon's doing the Crown showcase. It's sold out. Well. It's *mostly* sold out.

**KEON**
    It's sold out, Imani.

**IMANI**
    It's mostly sold out, Keon.

**KEON** *(to the player, quieter)*
    You should come. See what staying looks like.

**PLAYER**
    Is that an invitation?

**KEON**
    It's a poster. You can read.

**Choice — How do you answer Keon?**

| Option | Flag | Response | Effects |
| --- | --- | --- | --- |
| "I'll be there." | `keon-respect` | Keon nods, surprised into sincerity. "Front. Not the bar." | Keon respect +2 |
| "What does staying cost?" | `keon-rivalry` | "Ask me after the show. Or ask your mother. She cuts my hair." | Keon rivalry +1 |
| Walk past | `keon-rivalry` | Keon watches the player go, then laughs for the poster's benefit. | Keon respect −1 |

**Sound:** ambience `old-meridian-dusk`; music `score-tension-bed`; sfx `clippers-offscreen`, `phone-camera-shutter`, `street-traffic`.

---

## 3. Chapter 1.3 — A Room and a Ride

### 1.3.1 — INT. NADINE'S SALON — EVENING

`sc-a1-10` · chapter 1.3 · `old-meridian` · evening · 50s
**Cast:** Nadine Rowe
**Synopsis:** Nadine offers the back room the way she offers everything: as though the player has already accepted and she is only confirming the terms.

**Action**

- Nadine is doing a walk-in's hair and arguing with the radio at the same time.
- The back room key is already on the counter, next to a plate the player did not ask for.
- Through the window, the hall's lights are off again. The hoarding is lit all night.

**Dialogue**

**NADINE**
    Back room's yours. Rent's nothing. Curfew's not a curfew, it's a suggestion I will enforce.

**PLAYER**
    And if I want my own place?

**NADINE**
    Then you want your own place. I'll still keep the plate.

**NADINE**
    I'm not asking you to stay forever. I'm asking you to sleep somewhere with a door I can knock on.

**PLAYER**
    That's the same thing, Mom.

**NADINE**
    It's the same *roof*. Different thing.

**Choice — Where do you sleep?**

| Option | Flag | Response | Effects |
| --- | --- | --- | --- |
| Nadine's back room | `home-nadine` | Nadine puts the key in the player's hand and closes their fingers around it. | Free rent, family pressure, curfew beats |
| Dre's couch | `home-dre` | Dre texts back in four seconds: "couch is yours. kid wakes at six. bring earplugs." | Free rent, chaos, friendship beats |
| A room above The Vault | `home-vault` | Rome: "Weekly. In advance. The bass stops at two, which is when you'll want to sleep." | Rent cost, independence |

**Sound:** ambience `salon-interior-evening`; music `radio-current-live` low; sfx `clippers`, `till-drawer`, `key-on-counter`.

---

### 1.3.2 — INT. DRE'S APARTMENT — NIGHT

`sc-a1-11` · chapter 1.3 · `old-meridian` · night · 34s
**Cast:** Dre Whitfield
**Synopsis:** If the player takes the couch, this is the tour: the kid's room, the keyboard case, the window that faces the hall.

**Action**

- A two-room apartment with a sleeping kid, a stack of bills held by a magnet, and the keyboard case against the wall.
- Dre clears the couch with one arm and puts a folded sheet on it with the other.
- The case is open two inches. A key is missing.

**Dialogue**

**DRE**
    Rules: don't wake her, don't finish the milk, don't tell my mother I'm letting somebody sleep on the couch.

**PLAYER**
    That's three rules.

**DRE**
    It's two rules and a favour.

**DRE** *(nodding at the case)*
    Don't touch it. It's not a museum. It's just... not tonight.

**Sound:** ambience `apartment-night`; music none; sfx `fridge-hum`, `kid-breathing`, `case-latch`.

**Note:** this scene plays only if `home-dre`; otherwise it becomes a 12-second optional visit.

---

### 1.3.3 — INT. THE VAULT — RENT OFFICE — NIGHT

`sc-a1-12` · chapter 1.3 · `the-vault` · night · 42s
**Cast:** Rome Castellanos
**Synopsis:** Rome rents the room above the club by the week and runs the tour like a pitch, because everything is a pitch.

**Action**

- The office is a converted bank vault with a door that weighs more than the player.
- Rome is counting a door take by hand and does not stop for the tour.
- The room upstairs is small, clean and loud through the floor.
- A poster on the wall: FRIDAY — THE VAULT — DOORS 9 — NO GUEST LIST.

**Dialogue**

**ROME**
    Weekly, in advance. The bass stops at two. If you're a light sleeper, you're a promoter by Thursday.

**PLAYER**
    What's the catch?

**ROME**
    There's no catch. There's a *door*. You'll hear it.

**ROME** *(finally looking up)*
    You're Nadine's kid. She cut my hair for eleven years and never once laughed at my jokes.

**PLAYER**
    She laughs at mine.

**ROME**
    That's because you're free.

**Sound:** ambience `vault-office-night`; music `club-muffled-bass`; sfx `cash-count`, `vault-door`, `bass-through-floor`.

---

### 1.3.4 — EXT. TARIQ'S LOT — NIGHT

`sc-a1-13` · chapter 1.3 · `runway` · night · 44s
**Cast:** Tariq Vaughn
**Synopsis:** Three ways to move: Nadine's sedan, Tariq's spare van, or the bus. Tariq presents the van like a legal document.

**Action**

- A fenced lot behind the cargo office, sodium light, three vehicles and a dog that knows Tariq's footsteps.
- Nadine's sedan is under a tarp, sentimental and slow.
- The spare van is white, practical and has a clipboard hook where the radio should be.
- The bus stop is outside the fence, lit, and reliably late.

**Dialogue**

**TARIQ**
    Sedan's your mother's. It runs. It has opinions about hills.

**TARIQ** *(patting the van)*
    This one's mine. You bring it back with fuel and without a new sound.

**PLAYER**
    And the bus?

**TARIQ**
    The bus is free and it will make you late to the one thing that mattered. Your call.

**Choice — What do you drive?**

| Option | Flag | Response | Effects |
| --- | --- | --- | --- |
| Nadine's sedan | `ride-sedan` | Tariq hands over the tarp keys. "She'll ask about the upholstery. Lie." | Slow, sentimental, Nadine beats |
| Tariq's spare van | `ride-van` | Tariq: "Fuel's on you. The favour's on me. Don't mix them up." | Practical, one favour owed |
| Transit | `ride-transit` | Tariq: "Cheap's not free. But it's honest." | Cheap, unreliable, no upkeep |

**Sound:** ambience `cargo-lot-night`; music `score-practical-bed`; sfx `tarp`, `van-door`, `dog-bark`, `bus-air-brake`.

---

## 4. Chapter 1.4 — Seven Doors

**Reconciliation with creation.** The player already chose a career in the avatar creator, and that choice is stored in the profile. Act 1.4 therefore does not re-select it. Each of the seven rooms is a short "first hour" that shows the work; the room matching the created career is staged as *your* door and gets the full vignette, while the other six stay playable as errands. One change of career before Act 3 reuses the existing career state — no new save field, no new flag.

**One rule for the whole chapter:** a door can show the player the work, but it cannot open it. No door grants a gig, a venue, a payout or a mission. The verbs are the reward.

### 1.4.1 — INT. THE VAULT — OPEN MIC — NIGHT

`sc-a1-14` · chapter 1.4 · `the-vault` · night · 52s
**Cast:** Rome Castellanos, Zara Kade
**Synopsis:** Rome's open mic is four acts and a sign-up sheet. Zara is in the back with a drink she is not drinking, scouting for The Neon Room.

**Action**

- The Vault at 8:40: half full, all the way loud. A sign-up sheet with three names and a fourth crossed out.
- Rome works the room like a host and a bouncer at once. He sees the player and taps the sheet.
- Zara is at the end of the bar, coat on, listening to a comedian die with the patience of someone who has heard worse.
- The stage is a foot high. The mic is older than the player's career.

**Dialogue**

**ROME**
    You're on in three. Four songs. Three if the room's honest.

**PLAYER**
    I haven't sung in five years.

**ROME**
    Then sing the five years. People love a reunion. They hate a rehearsal.

**ZARA** *(not looking up)*
    Do the one about the bridge.

**PLAYER**
    You know that song?

**ZARA**
    I played it once. Nobody requested it. I remember the ones nobody requests.

**ROME** *(clapping once, to the room)*
    Next up. Local. Be kind, or be quiet, I'm not picky.

**Choice — What do you play?**

| Option | Response |
| --- | --- |
| The song Zara remembers | Zara puts her drink down. Rome stops counting the door for a verse. |
| Something new | The room talks through the first half and goes quiet for the second. |
| A cover | The room sings it for the player. Rome likes the bar take. |

**Production note:** the performance uses the existing sequencer/vocal input; a failure state is the room resuming its conversations, not a game over.
**Sound:** ambience `vault-open-mic`; music `diegetic-open-mic`; sfx `mic-feedback`, `glassware`, `crowd-murmur`.

---

### 1.4.2 — EXT. STUDIO 808 — THIRD LANDING — NIGHT

`sc-a1-15` · chapter 1.4 · `studio-row` · night · 44s
**Cast:** Maya Osei
**Synopsis:** Maya is outside her own studio with a monitor in her arms and no patience for a homecoming. The door stays closed.

**Action**

- Studio 808's landing: a print-works stairwell, a door with two locks and a hand-lettered sign that says SESSION IN PROGRESS even when it is not.
- Maya is carrying a monitor down the stairs alone. She does not ask for help and does not refuse it.
- The player takes the other side. Maya lets them.
- Through the door, a room with the lights off and the console glowing.

**Dialogue**

**MAYA**
    You're Nadine's kid. That explains the stubbornness.

**PLAYER**
    I'm not here to ask for the room.

**MAYA**
    Everyone's here to ask for the room. Some of them just start with the stairs.

**MAYA** *(setting the monitor down)*
    I've got one hour of session time and a cancelled artist. The hour's already paid for. That doesn't mean it's yours.

**PLAYER**
    What would make it mine?

**MAYA**
    Show up on time and don't call it a comeback.

**MAYA** *(opening the door, not stepping aside)*
    Not tonight. Come back when you've heard something you can't fix.

**Sound:** ambience `studio-stairwell-night`; music `console-hum`; sfx `monitor-case`, `lock`, `stairwell-echo`.
**Guard:** Maya's line references the homecoming without opening `m1-02`; the studio tool remains locked.

---

### 1.4.3 — INT. CROWN RECORDS — SHOP — NIGHT

`sc-a1-16` · chapter 1.4 · `crown-heights` · night · 40s
**Cast:** Otis Bram
**Synopsis:** Rain drives the player into the shop that shares a name with the label. Otis plays a side and does not explain it.

**Action**

- Crown Records the shop: racks, a listening room behind a curtain, a cat asleep on the register.
- Otis is behind the counter with a record already on the turntable, watching the rain.
- The label's logo is nowhere in the shop. The shop's name is older than the label's sign.
- Otis sees the player, lifts the needle, and starts the side again from the top.

**Dialogue**

**OTIS**
    Sit down.

**PLAYER**
    I'm just waiting out the rain.

**OTIS**
    Then wait out the whole side.

**OTIS** *(after a verse)*
    What's wrong with it?

**PLAYER**
    Nothing.

**OTIS**
    Then you're not listening.

**OTIS** *(lifting the needle at the end of the side)*
    Come back when you can tell me what's wrong. I'll play you the next one.

**Choice — What do you say is wrong with it?**

| Option | Response |
| --- | --- |
| "The low end is doing all the feeling." | Otis nods once. "Now you're in the room." |
| "It doesn't sound like the city." | Otis: "Nothing does. That's not a complaint, that's a mix." |
| "I don't know yet." | Otis: "Honest. Come back tomorrow." |

**Sound:** ambience `record-shop-rain`; music `vinyl-side-diegetic`; sfx `needle-drop`, `rain-on-glass`, `cat`.
**Function:** Otis is the craft conscience of Act 1; the scene has no career gate and no payout.

---

### 1.4.4 — INT. THE VAULT — BOOTH — NIGHT

`sc-a1-17` · chapter 1.4 · `the-vault` · night · 46s
**Cast:** Skye Adeyemi
**Synopsis:** Skye has four hours, a full room and no interest in a guest who wants to be seen. They hand over the headphones instead.

**Action**

- The booth is a fishbowl above the floor, one fan, two decks and a shelf of records with handwritten dividers.
- Below, the room is already full and already moving. Rome's door count is winning.
- Skye does not look up from the mixer when the player comes in.
- They push a second pair of headphones across the counter without a word.

**Dialogue**

**SKYE**
    Don't talk for eight bars. Then tell me which one you'd cut.

**PLAYER** *(after the eight)*
    The third.

**SKYE**
    Wrong. But specific. I'll take specific.

**SKYE** *(pointing at the floor)*
    They're not listening to the track. They're listening to each other. Your job is to make the conversation better.

**PLAYER**
    And if I can't mix?

**SKYE**
    Then you'll learn in front of people. That's the only room that teaches.

**Choice — What do you do with the booth?**

| Option | Response |
| --- | --- |
| Take the headphones and mix eight bars | Skye watches the floor, not the player. "Again. Softer." |
| Ask Skye to teach the transition | Skye: "It's not a transition. It's a decision." |
| Step back and watch the room | Skye: "Good. Most people never look." |

**Sound:** ambience `vault-booth-night`; music `club-mix-diegetic`; sfx `crossfader`, `headphone-cup`, `crowd-roar`.

---

### 1.4.5 — INT. VEGA CASTING — DAY / EXT. ALLEY — CONTINUOUS

`sc-a1-18` · chapter 1.4 · `studio-row` · day · 58s
**Cast:** Marisol Vega, Lena Park
**Synopsis:** Marisol is reading pages in a casting room with one chair. Outside, Lena is shooting a pick-up with no permit and needs a body.

**Action**

- Vega Casting: a waiting room with eleven chairs and one reader, a camera on a tripod that nobody is using.
- Marisol sits behind the table with pages she has already annotated. She does not say hello; she says the first line of the scene.
- Through the window, Lena is in the alley with a reflector, a smoke machine and two actors in a car that is not running.
- Lena sees the player through the glass and mouths *hold this*, meaning the reflector.

**Dialogue**

**MARISOL** *(reading)*
    "You came back for the funeral." Your line.

**PLAYER**
    "I came back because the city asked me to."

**MARISOL** *(flat)*
    The city didn't ask. Say it like you know that.

**MARISOL**
    Again. Slower. You're not apologising, you're arriving.

**LENA** *(from the alley door, fast)*
    Marisol, I need a body for ninety seconds. Somebody who can stand in rain and not act like it's cold.

**MARISOL**
    Take the kid.

**LENA** *(to the player)*
    Don't act. Just look at the car like you used to own it.

**Choice — What do you do in front of the camera?**

| Option | Response |
| --- | --- |
| Look at the car like you used to own it | Lena: "Cut. Don't touch it. That's the whole movie." |
| Ask what the scene is about | Lena: "It's about a car. That's the scene. Don't make it a metaphor." |
| Read Marisol's pages instead | Marisol, from the door: "Both. You can do both. That's the job." |

**Sound:** ambience `casting-room-day` / `alley-rain`; music none; sfx `pages`, `reflector-frame`, `car-engine-fail`.
**Guard:** this is Marisol's casting room, not a paid audition; no casting access is unlocked.

---

### 1.4.6 — INT. 91.7 THE CURRENT — STUDIO — DAY

`sc-a1-19` · chapter 1.4 · `studio-row` · day · 50s
**Cast:** Juno Reyes, Skye Adeyemi
**Synopsis:** Juno is filming a collab week segment and needs a second person. Skye is at the desk with nine minutes and a clock.

**Action**

- The Current's studio: soundproof glass, a wall of station IDs, a desk with two mics and one working headphone.
- Skye is running the segment and the board at the same time. Juno is filming the room from the doorway.
- Juno's phone is on a gimbal, already recording. She introduces the player before asking.
- The ON AIR light is a real light, and it is on.

**Dialogue**

**JUNO** *(to camera, bright)*
    Day four of the collab. I found a local legend at the airport. Say something legendary.

**PLAYER**
    I just got here.

**JUNO**
    Perfect. That's the whole series.

**SKYE** *(to the mic, professional)*
    You have nine minutes. Say one true thing about the city and don't say "vibrant".

**PLAYER**
    It's smaller than I remembered.

**SKYE**
    Better. Say the next part.

**JUNO** *(lowering the phone, honest for a second)*
    You know this posts in an hour either way, right?

**Choice — What goes on air?**

| Option | Response |
| --- | --- |
| The true thing about coming home | Skye lets the silence sit. Juno stops filming to listen. |
| A plug for the block | Skye: "That's an ad. But it's a good ad." |
| Nothing. Kill the segment. | Juno: "Bold. Stupid. I'll post the silence." |

**Sound:** ambience `radio-studio-day`; music `station-bed-diegetic`; sfx `mic-arm`, `on-air-light`, `phone-notification`.

---

### 1.4.7 — INT. HARBORLINE GROUP — LOBBY — DAY

`sc-a1-20` · chapter 1.4 · `harborline` · day · 48s
**Cast:** Ade Okonkwo
**Synopsis:** Ade gives the player five minutes and a term sheet for a kiosk on the pier. It is the smallest deal he has ever offered and the most instructive.

**Action**

- Harborline's lobby: glass, water, a scale model of a waterfront that does not exist yet, and one kiosk on it marked with a sticker.
- Ade is on his way to a meeting he is early for. He gives the player the five minutes he has.
- The term sheet is one page. The conditions are the second page, which is missing.
- Ade does not sit down. Neither does the player, for the first minute.

**Dialogue**

**ADE**
    You're Nadine's kid. She's on my rezoning letter.

**PLAYER**
    I saw.

**ADE**
    Then you understand this is not personal. It's a page.

**ADE** *(turning the sheet around)*
    The kiosk is empty. The season is twelve weeks. You take the risk, I take the ground.

**PLAYER**
    What do I get?

**ADE**
    A room, a number and a lesson about which one is yours.

**ADE** *(at the lift, not turning)*
    Read the second page before you sign the first. There's always a second page.

**Sound:** ambience `harborline-lobby-day`; music `score-capital-bed`; sfx `lift-chime`, `scale-model-click`, `waterfront-glass`.

---

### 1.4.8 — EXT. WEST DEPOT — LOAD-IN — NIGHT

`sc-a1-21` · chapter 1.4 · `west-depot` · night · 40s
**Cast:** Dee Marchetti
**Synopsis:** Dee is one loader short and does not care whose homecoming it is. The player carries a case, which is the whole audition.

**Action**

- West Depot at load-in: a freight lift, a cage of cases, a crew moving like they have done this every night of their lives.
- Dee stands at the lift with a clipboard and a pen she never uses.
- The crew is one short. Dee looks at the player, then at the case, then at the player.
- The player picks up the case. Dee does not say thank you; she says the room number.

**Dialogue**

**DEE**
    Room One's booked. Room Two's a maybe. The lift's the problem.

**PLAYER**
    I'm not on the crew.

**DEE**
    You're standing in the load-in. That's the crew.

**DEE** *(handing over a case)*
    Up two. Don't stop on the landing, the door swings.

**DEE** *(after the case lands)*
    You've done this before.

**PLAYER**
    A different city.

**DEE**
    Same lift. Same back. Come back Thursday, the crew's short again.

**Sound:** ambience `depot-load-in-night`; music `none`; sfx `freight-lift`, `case-latch`, `crew-callout`.

---

### 1.4.9 — INT. THE VAULT — BAR — NIGHT

`sc-a1-22` · chapter 1.4 · `the-vault` · night · 52s
**Cast:** Rome Castellanos
**Synopsis:** Rome is short a door person on Friday and offers the player the least glamorous door in the city. It is also the only one that pays.

**Action**

- The Vault after close: chairs up, lights half, Rome counting the take at the bar.
- The Friday poster is on the bar, face down, as though it has been argued with.
- Rome slides a cash box across. It is lighter than it looks.
- The room upstairs is quiet. The bass is still in the floor.

**Dialogue**

**ROME**
    Friday. Door. Nine to two. You count, you don't argue, you don't let Keon's people in for free.

**PLAYER**
    That's it?

**ROME**
    That's the whole industry. The rest is posters.

**ROME** *(counting)*
    You bring people, you get a cut. You bring trouble, you get a story. I'd rather have the cut.

**PLAYER**
    What if I want to run a night?

**ROME**
    Then fill mine first. Nobody hands you a room because you came back.

**Choice — Do you take the door?**

| Option | Response |
| --- | --- |
| Take Friday's door | Rome writes the number on a napkin and does not look up. |
| Ask to shadow the night instead | Rome: "Shadow's free. The door pays." |
| Say you'll think about it | Rome: "Everybody thinks about it. The room fills anyway." |

**Sound:** ambience `vault-after-close`; music `none`; sfx `chairs`, `cash-count`, `fridge-hum`.
**Chapter choice resolution:** the door matching the created career is the one the player leaves holding something — a napkin, a page, a case. The others remain repeatable errands. No career is locked, and the one permitted switch before Act 3 uses the existing career state.

---

## 5. Chapter 1.5 — First Night

### 1.5.1 — EXT. THE NEON ROOM — ROOF — NIGHT

`sc-a1-23` · chapter 1.5 · `studio-row` · night · 54s
**Cast:** Nia Bellamy, Imani Rowe
**Synopsis:** Nia's post-release party is on the roof because the room is sold out and the roof is free. She remembers the player better than they would like.

**Action**

- The Neon Room's roof: a string of lights, a speaker on a crate, forty people who all know each other.
- Nia holds court by the ledge with a drink and a phone she keeps checking. Her record is on the speaker, then it is not.
- Imani is filming the party for the station and narrating it in captions under her breath.
- Nia sees the player and does not stop talking to the person beside her. Then she does.

**Dialogue**

**NIA**
    You came to my party. That's either brave or you didn't read the invite.

**PLAYER**
    I didn't get an invite.

**NIA**
    Then it's brave.

**NIA** *(after a beat, honest)*
    You left. I stayed and signed. Now we're both back in the same room and nobody's winning.

**PLAYER**
    Are you winning?

**NIA**
    Ask me after the second album.

**IMANI** *(passing, filming)*
    Don't say anything you'll want cut. I'm live in the story.

**Choice — What do you say to Nia?**

| Option | Flag | Response | Effects |
| --- | --- | --- | --- |
| "I should have called before I left." | `nia-trust` | Nia looks at the city instead of the player. "You should have. But you're here, so." | Nia trust +2 |
| "You signed. That's not staying." | `nia-distance` | Nia laughs, sharp. "No. Staying's what you do when nobody offers you a plane." | Nia distance +1 |

**Sound:** ambience `neon-roof-night`; music `neon-speaker-diegetic`; sfx `roof-gravel`, `phone-camera`, `city-below`.

---

### 1.5.2 — EXT. CROWN HEIGHTS — SHOWCASE — NIGHT

`sc-a1-24` · chapter 1.5 · `crown-heights` · night · 50s
**Cast:** Keon Mercer, Deuce Hamilton
**Synopsis:** The Crown showcase queue wraps the block. Deuce works the line and remembers everybody. Keon is inside, being introduced.

**Action**

- Crown Heights: a converted theatre with a queue around the corner and a step-and-repeat nobody is using yet.
- Deuce works the queue with a stack of cards, remembering names, releases, cousins. He remembers the player's block before their face.
- Keon's voice comes through the doors: the host, warming a room he has not entered.
- Imani is at the barrier with her phone up. She sees the player and waves them in.

**Dialogue**

**DEUCE**
    I know you. Not the face. The block. Nadine's kid, right?

**PLAYER**
    Word travels.

**DEUCE**
    No. Nadine travels. She cuts hair for everybody in this building.

**DEUCE** *(handing over a card)*
    When you've got something to play, call me before you put it out. That's not a threat. It's a head start.

**KEON** *(inside, amplified)*
    This next one's for everybody who stayed.

**IMANI** *(to the player, urgent)*
    He's doing the song about the block. You have to hear this.

**Choice — What do you do at the showcase?**

| Option | Flag | Response | Effects |
| --- | --- | --- | --- |
| Go in and listen | `keon-respect` | Keon finds the player in the crowd from the stage and does not miss a line. | Keon respect +1 |
| Stay outside and talk to Deuce | `keon-rivalry` | Deuce: "You're smart. Smart doesn't get you on the poster." | Crown interest +1, Keon rivalry +1 |
| Help Imani film the queue | none | Imani: "This is the story. The queue's always the story." | Imani trust +1 |

**Sound:** ambience `crown-showcase-queue`; music `showcase-muffled-diegetic`; sfx `queue-murmur`, `barrier`, `door-swing`.

---

### 1.5.3 — INT. ROWE BACK ROOM — LATE

`sc-a1-25` · chapter 1.5 · `old-meridian` · late night · 56s
**Cast:** Tariq Vaughn (phone), Dre Whitfield (text)
**Synopsis:** The city is quiet, the 6:40 alarm is still set, and Tariq calls with a crate, a deadline and a favour he refuses to call a favour.

**Action**

- The back room at 2:10 a.m. The hall's stage door is still creaking. The hoarding is still lit.
- The phone lights the ceiling. TARIQ, twice, then a text from Dre: "say yes. he's short."
- The player answers. Tariq is at the airport; the freight is late; Maya's session is already running out of night.
- Through the window, the city is a set of lights that do not care whether the player sleeps.

**Dialogue**

**TARIQ** *(phone, fast, practical)*
    Boss. Crate 808 came off the late freighter and it needs to be at Studio 808 before Maya kills the session.

**PLAYER**
    It's two in the morning.

**TARIQ**
    That's why it's a favour and not a job.

**TARIQ**
    Van's at the terminal. I'm not asking you to save the night. I'm asking you to drive.

**PLAYER**
    What's it pay?

**TARIQ** *(a beat, then warm)*
    Twelve hundred and a coffee. The coffee's the real money.

**TARIQ**
    Come back to the terminal. Five years and I'll still be here.

**Choice — Do you take the call?**

| Option | Flag | Response | Effects |
| --- | --- | --- | --- |
| Go now | none | The player is already reaching for the jacket. Tariq: "That's the answer I had money on." | Starts `m1-01` immediately |
| Ask what it pays, then go | none | Tariq laughs. "You've been back a day and you're already negotiating. Good." | Tariq respect +1, starts `m1-01` |
| Say not tonight | none | Tariq: "Then sleep. I'll call at six." The mission defers; the crate waits. | Defers `m1-01`, Tariq trust −1 |

**Sound:** ambience `row-house-night`; music `score-call-bed`; sfx `phone-vibrate`, `stage-door-creak`, `distant-freight`.
**Act 1 exit:** the player has a home, a ride, a door and a debt. Cut to black on the arrivals board; title card: **ACT 2 — THE FIRST OPPORTUNITY**. R1 (`sc-air-01`) carries the player back into the existing Gate 9 mission.

---

## 6. Production map

### 6.1 Scene table

| Scene | Location id | Cast ids (`cast` array) | Verb | Duration |
| --- | --- | --- | --- | --- |
| 1.1.1 `sc-a1-01` | `runway` | `tariq-vaughn` | talk | 48s |
| 1.1.2 `sc-a1-02` | `runway` | `tariq-vaughn`, `zara-kade` (radio) | walk | 36s |
| 1.1.3 `sc-a1-03` | `runway` | `tariq-vaughn` | ride | 44s |
| 1.1.4 `sc-a1-04` | `old-meridian` | `nadine-rowe`, `imani-rowe` | talk | 52s |
| 1.1.5 `sc-a1-05` | `old-meridian` | `imani-rowe` (voice) | rest | 30s |
| 1.2.1 `sc-a1-06` | `old-meridian` | none | walk | 40s |
| 1.2.2 `sc-a1-07` | `old-meridian` | `marisol-vega` | talk | 56s |
| 1.2.3 `sc-a1-08` | `old-meridian` | `dre-whitfield` | talk | 48s |
| 1.2.4 `sc-a1-09` | `old-meridian` | `keon-mercer`, `imani-rowe` | talk | 46s |
| 1.3.1 `sc-a1-10` | `old-meridian` | `nadine-rowe` | choose | 50s |
| 1.3.2 `sc-a1-11` | `old-meridian` | `dre-whitfield` | talk | 34s |
| 1.3.3 `sc-a1-12` | `the-vault` | `rome-castellanos` | talk | 42s |
| 1.3.4 `sc-a1-13` | `runway` | `tariq-vaughn` | choose | 44s |
| 1.4.1 `sc-a1-14` | `the-vault` | `rome-castellanos`, `zara-kade` | perform | 52s |
| 1.4.2 `sc-a1-15` | `studio-row` | `maya-osei` | talk | 44s |
| 1.4.3 `sc-a1-16` | `crown-heights` | `otis-bram` | listen | 40s |
| 1.4.4 `sc-a1-17` | `the-vault` | `skye-adeyemi` | mix | 46s |
| 1.4.5 `sc-a1-18` | `studio-row` | `marisol-vega`, `lena-park` | read | 58s |
| 1.4.6 `sc-a1-19` | `studio-row` | `juno-reyes`, `skye-adeyemi` | publish | 50s |
| 1.4.7 `sc-a1-20` | `harborline` | `ade-okonkwo` | negotiate | 48s |
| 1.4.8 `sc-a1-21` | `west-depot` | `dee-marchetti` | load | 40s |
| 1.4.9 `sc-a1-22` | `the-vault` | `rome-castellanos` | promote | 52s |
| 1.5.1 `sc-a1-23` | `studio-row` | `nia-bellamy`, `imani-rowe` | talk | 54s |
| 1.5.2 `sc-a1-24` | `crown-heights` | `keon-mercer`, `deuce-hamilton` | talk | 50s |
| 1.5.3 `sc-a1-25` | `old-meridian` | `tariq-vaughn` (phone) | choose | 56s |

Total authored: **19m 20s** across 25 scenes. The player is always `speakerId: null`; no scene has more than two cast ids.

### 6.2 New locations and sets

| Set | District | Reuse |
| --- | --- | --- |
| Terminal B barrier and curb | `runway` | Existing airport geometry |
| Nadine's salon interior | `old-meridian` | New set (bible §8.2) |
| Meridian Community Hall interior | `old-meridian` | New set (existing exterior) |
| Row house stoop and Rowe back room | `old-meridian` | New set |
| Crown Records shop and listening room | `crown-heights` | New set (bible §8.2) |
| Vega Casting room and alley | `studio-row` | Existing venue exterior plus new interior |
| The Current studio floor | `studio-row` | Existing venue |
| West Depot load-in | `west-depot` | Existing venue |
| Neon Room roof | `studio-row` | New rooftop set |
| Crown showcase theatre frontage | `crown-heights` | New exterior |

No new district is required. Every Act 1 scene sits inside the eight existing districts, and the Flats stay off the act entirely.

### 6.3 Voice and audio

- **Speaking cast:** Tariq, Nadine, Imani, Marisol, Dre, Keon, Nia, Maya, Zara, Deuce, Skye, Juno, Lena, Ade, Rome, Otis, Dee — 17 of 19 records.
- **Radio-only:** Zara in 1.1.2; Skye in 1.4.6 runs the desk in person.
- **Ambience ids are PROPOSED.** Existing ids `airport-terminal-night`, `airport-curbside`, `river-bridge-night`, `hall-empty-day`, `vault-office-night` can be reused; the salon, stoop, shop, casting room, lobby, load-in and rooftop beds are new work.
- **Music:** one new homecoming bed, one family bed, one tension bed, one capital bed, one call bed. Everything on screen in a venue stays diegetic.

### 6.4 Flags written by Act 1

Seventeen flags across six families, all from the bible's §7.1 ledger. None is implemented today; none may be written to a save before its chapter build. No Act 1 flag gates a mission, a career or an ending on its own.

| Family | Flags | Source scenes |
| --- | --- | --- |
| Why you left | `why-left-ambition`, `why-left-family`, `why-left-failure` | 1.1.1 |
| What you promised | `promise-imani`, `promise-nadine`, `promise-block`, `promise-none` | 1.1.4 |
| Where you sleep | `home-nadine`, `home-dre`, `home-vault` | 1.3.1 |
| What you drive | `ride-sedan`, `ride-van`, `ride-transit` | 1.3.4 |
| Nia | `nia-trust`, `nia-distance` | 1.5.1 |
| Keon | `keon-respect`, `keon-rivalry` | 1.2.4, 1.5.2 |

Act 1 does **not** write `festival-stake`, `catalog-stance`, `dre-cover` / `dre-exposed` or `legacy-next-kid`; those belong to Acts 4–5.

---

## 7. Continuity guards

1. **Gate 9 first.** No Act 1 scene gives the player a paid job, a crate or a reason to enter Studio 808's room. `m1-01` remains the first paid night in every career.
2. **Maya's story stays closed.** Her only Act 1 appearance is the landing outside Studio 808; the session tool, her arc and `m1-02` are untouched.
3. **No career re-selection.** The created career is read, not overwritten. The single permitted switch before Act 3 reuses the existing career state.
4. **Backgrounds are dialogue only.** Five Tariq lines, five Nadine lines, one door accent each; no cast, objective, unlock or flag changes.
5. **Voss and Rae stay off screen,** named only, per bible §4.4.
6. **R1 is a dialogue retrofit, not a mission edit.** Until it is approved and applied, `sc-air-01` still plays as built; Act 1.5's call is the lead-in.
7. **No new save fields.** Home, ride, promise and history choices use flags in `world.story.flags`, the existing flag store, once a chapter build adds them. `SAVE_VERSION` stays 1.
8. **No content is active.** This document adds no `SCENES` entry, no mission, no NPC placement, no phone contact and no audio asset.

---

## 8. What this document does not do

It does not add Act 1 to the game. It does not change `src/world/data/story.js`, the 13 missions, the seven career tracks, the career loops, the avatar creator, the save format or the World Lab. It does not implement any of the 17 flags, and it does not apply R1.

What it does is give the chapter build a complete, scene-addressed Act 1 that matches the existing `SCENES` shape, uses all 17 available cast members, spends the reconciled backgrounds in dialogue only, and lands exactly on the first frame of the playable Gate 9 mission.
