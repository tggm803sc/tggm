# TGG World — Act 4 Screenplay: *The Rise*

**Status:** screenplay + production map. **Chapters 4.1, 4.2, 4.3 and 4.4 are runtime.** 4.1.1–4.1.4 are playable as `m4-01-the-price-of-a-name`, `m4-02-the-better-version`, `m4-03-the-letter` and `m4-02-the-second-page`. 4.2.1–4.2.5 are playable as `m4-05-the-four-folders`, `m4-06-the-thursday`, `m4-07-the-room-rate`, `m4-08-three-minutes` and `m4-09-the-block`, with real Harborline, Vault, Studio 808, community hall and block rooms. 4.3 is a real Old Meridian festival venue with nine missions: the site opening, all seven `cc-a4-*` career rooms and the shared last-twenty finale. 4.4 is a four-scene optional chapter — `m4-10-sunday-run`, `m4-11-the-pit`, `m4-12-the-straight` and `m4-13-route-nine` — played in the Meridian Diner and a new Route 9 Salt Flats venue, with Dre's fate stored as `dre-cover` / `dre-exposed`. Chapter 4.5 is runtime: `m4-29-the-envelope`, `m4-30-the-partnership`, `m4-31-the-split`, `m4-32-the-corner-booth` and `m4-33-pier-twelve` play in Voss's office, Harborline, Studio 808, The Vault and a new Pier 12 venue. The finale writes one `catalog-*` flag, and `endingRecord(save)` derives the Act 4 ending card from the decisions actually made, so 4.4 stays optional and no flag is invented for a choice the player never made. See `docs/audit/TGG-WORLD-ACT4-AUDIT-2026-11-24.md`, `docs/acceptance/TGG-WORLD-ACCEPTANCE-ACT4-ROOMS-2026-11-24.json`, `docs/acceptance/TGG-WORLD-ACCEPTANCE-ACT4-LONG-STRAIGHT-2026-11-24.json` and `docs/acceptance/TGG-WORLD-ACCEPTANCE-ACT4-OFFER-2026-11-24.json`.
**Contract:** written against `docs/TGG-WORLD-MISSION-GRAPH.md` §5.3 (entry) and §5.4 (exit), with decisions **D1–D5 accepted** and recorded there.
**Shape:** 5 chapters, 28 scenes, 24m 04s authored.
**Cast:** 19 of 19 records on screen, including Harlan Voss and Rae Sloane — the two the bible held off screen in Act 1 (§4.4) and releases here.
**One line:** the signature from Act 3 buys the player a city; Act 4 sends the bill.

---

## 0. Scope and contracts

### 0.1 What this is

Act 4 as a scene-addressed screenplay in the same field shape as `SCENES` (`slug`, `locationId`, `cast`, `action`, timed `dialogue`, `branches`, `sound`, `duration`), plus the production map a chapter build needs. It is the narrative layer only.

It is **not** an implementation. It adds no mission, no scene row, no NPC placement, no phone contact, no audio asset, no save field and no flag. Every flag named below is PROPOSED and unavailable to the runtime until its chapter build adds it.

### 0.2 Act shape

| Chapter | Title | Scenes | Duration |
| --- | --- | --- | --- |
| 4.1 | The Price of a Name | 4 | 3:36 |
| 4.2 | Rooms of Your Own | 5 | 4:20 |
| 4.3 | The Meridian Festival | 10 | 8:22 |
| 4.4 | The Long Straight (optional) | 4 | 3:16 |
| 4.5 | The Offer | 5 | 4:30 |
| | **Total** | **28** | **24:04** |

Act 4 is longer than Act 1 (19:20) on purpose: it is the act where four threads — the label, the block, the crew and the family — all come due in the same week, and it is the last act before the finale spends them.

### 0.3 Entry contract

Act 4 may assume exactly what the graph's §5.3 allows, and nothing else.

| # | Entry condition | How Act 4 uses it |
| --- | --- | --- |
| 1 | `m3-04-signature` completed | The act opens on the morning after the signature; no scene re-decides it |
| 2 | One of `signature-own` / `signature-share` / `signature-sell` set | Every press, label and block scene branches on which one; a player with none cannot reach Act 4 |
| 3 | `ch-a3-06` has run | Keon's showcase, the salon letter and Deuce's approach are consequences of that chapter, not repeats |
| 4 | A `careerId` exists and may have changed once | Act 4.3 stages the career's own room; it never asks the player to pick a career again |
| 5 | No Act 1 flag is guaranteed | Act 1's 17 flags appear only as **dialogue variants**, never as prerequisites |

**Hard gate.** Act 4 does not start from a menu entry. It requires `m3-04` in `missionsCompleted` and a signature flag; that is the same `missionAvailable` contract D1 establishes (CGL). Until that helper exists, Act 4 must not be shipped as playable content — otherwise it is reachable from a new save (graph CG-01).

### 0.4 Exit contract

Act 4 must hand Act 5 a position it can spend. Every one of these is written by a scene below:

| Hand-off | Written in | Read by |
| --- | --- | --- |
| `festival-crown` / `festival-independent` / `festival-split` | 4.3.10 | Act 5.1 leverage, ending axes |
| `festival-stake` (marker: the player ended the festival holding something) | 4.3.10, with any of the three | Act 5.1, Act 5.3 |
| Career detail flag (one per career) | 4.3.3–4.3.9 (one scene per career) | career epilogue, Act 5.2 |
| `dre-cover` / `dre-exposed` | 4.4.4 (optional chapter) | Dre's Act 5 fate |
| `catalog-crown` / `catalog-collective` / `catalog-ade` / `catalog-masters` | 4.5.5 | Act 5.3 final signature |
| Existing flags read, never rewritten | — | `signature-*`, `crown-*`, `harborline-*`, `flats-*`, `split-*`, `voss-*`, `hall-*`, `depot-*`, `independent` |

If 4.4 is skipped, `dre-cover` / `dre-exposed` are both absent and Act 5 reads "Dre was never asked", which is its own position (bible §7.3, *Dre's fate*).

### 0.5 Decisions this screenplay implements

| Decision | Effect on the script |
| --- | --- |
| **D1** — one derived `missionAvailable` helper | 4.1 opens on the assumption that Act 4 was *earned*. No scene explains access; the UI does. |
| **D2** — Midtown removed as a district | Every location below uses one of the eight district ids. The Neon Room is `studio-row`; Crown Records the shop is `crown-heights`. |
| **D3** — `gate9-called` | Referenced once, in 4.1.3, as the night the player came back for the crate. No scene depends on it. |
| **D4** — 4.3 is the festival container | Artist and promoter headline choices are 4.3.3 and 4.3.4, inside the festival. The other five careers each get one short scene of their own (4.3.5–4.3.9) in the same week. |
| **D5** — spine + detail festival flags | 4.3.10 writes the spine choice; 4.3.3–4.3.9 write the career detail. No scene writes both for the same question. |

**Consequence of D4 the chapter build must know:** each non-headline career now gets its own short scene (4.3.5–4.3.9) inside an interior the act already builds — Studio 808's live room, the Vault booth, the casting room above the Meridian hall, the Current's control room, Harborline's boardroom. The decisions stay in the festival's week; no extra stage or venue is constructed for them. The artist and promoter keep the two headline variants (4.3.3, 4.3.4), and the spine decision stays in 4.3.10.

### 0.6 Cast coverage

| Character | Scenes | Function in Act 4 |
| --- | --- | --- |
| Maya Osei | 4.2.3, 4.3.5, 4.5.3, 4.5.5 | Her terms; the collective model; the conscience |
| Tariq Vaughn | 4.4.4 | The loyalty test: he asks for nothing and the player still has to answer |
| Nia Bellamy | 4.2.5, 4.3.3, 4.3.10, 4.5.3 | The only asset Crown cannot own alone |
| Harlan Voss | 4.1.2, 4.3.2, 4.5.1, 4.5.5 | The offer, at three prices |
| Lena Park | 4.3.1 | The festival screen; the short nobody scheduled |
| Rome Castellanos | 4.2.2, 4.1.4, 4.3.6, 4.5.4 | The room, the ledger, the corner booth |
| Skye Adeyemi | 4.3.6 | The changeover; the only honest read of the night |
| Juno Reyes | 4.3.1 | The stream; the audience as a stake |
| Ade Okonkwo | 4.2.1, 4.3.9, 4.5.2 | Capital, arithmetic, the block as a project |
| Zara Kade | 4.1.1, 4.3.2, 4.3.8 | The version the city tells; the station's price |
| Deuce Hamilton | 4.1.2, 4.1.4, 4.5.1, 4.5.4 | The friendly door chooses a side |
| Marisol Vega | 4.2.4, 4.3.7, 4.5.2 | The hearing; the keys |
| Nadine Rowe | 4.1.3, 4.2.4, 4.3.9 | The lease; the bill |
| Imani Rowe | 4.1.1, 4.1.3, 4.3.8, 4.3.10 | The story she can leak or protect |
| Dre Whitfield | 4.4.2, 4.4.4 | The cost of the rise, on the long straight |
| Keon Mercer | 4.2.5, 4.3.3, 4.3.7, 4.4.1, 4.4.3 | Resentment with a poster and a crew |
| Rae Sloane | 4.3.4, 4.4.1, 4.4.2, 4.4.3 | The Flats; the run; the condition |
| Otis Bram | 4.3.5 | The ear; the only person who listens to the work |
| Dee Marchetti | 4.3.4 | The load-in; the crew's bill |

19 of 19 records on screen. No scene has more than two cast ids, matching Act 1's rule. **Cass Rowan is not cast:** the Meridian Diner appears in 4.4.1 without a cast record, because `cass-rowan` still has none (bible §9.8).

### 0.7 Flags written by Act 4

Ten spine flags plus one career-detail flag per career. All PROPOSED; none writeable to a save until its chapter build adds it.

| Family | Flags | Written in | Question it answers |
| --- | --- | --- | --- |
| Festival spine | `festival-crown`, `festival-independent`, `festival-split` | 4.3.10 | Who owned the night |
| Festival marker | `festival-stake` | 4.3.10 (with any of the three) | Does the player still hold something after it |
| Career detail | artist `festival-crown-headline` / `-independent-bill` / `-keon-headline` | 4.3.3 | What the player did with their own slot |
| Career detail | promoter `festival-voss-headline` / `festival-independent-bill` / `festival-local-closer` | 4.3.4 | Who ran the gate |
| Career detail | producer `producer-exec-crown` / `-collective` / `-hired-gun`; dj `dj-residency` / `-crown-tour` / `-flats-drive`; actor `actor-lead-voss` / `actor-lead-refuse` / `actor-lead-keon`; creator `creator-post-dre` / `-hold-dre` / `-crown-show`; entrepreneur `owner-ade-partnership` / `-community-plan` / `-sell-block` | 4.3.5–4.3.9 | What the player's own room cost |
| Dre | `dre-cover`, `dre-exposed` | 4.4.4 | Whether Dre is protected or spent |
| Catalog | `catalog-crown`, `catalog-collective`, `catalog-ade`, `catalog-masters` | 4.5.5 | Which position Act 5 inherits |

`festival-stake` and `catalog-stance` were each written as a **single** flag in bible §7.1. A boolean flag cannot hold three or four positions, so D5 normalises both into families (recorded in the bible ledger). `catalog-stance` is replaced by the four `catalog-*` flags above; no scene writes `catalog-stance`.

**Act 4 writes no new trust flags.** 4.1 and 4.2 are consequence chapters: their choices move existing values (cash, reputation, relationships) and set up the decisions that *do* have flags, but they invent none.

### 0.8 Guards

1. **No re-deciding Act 3.** No scene re-opens the split, the broadcast, the hall or the signature. They are read, quoted and paid for.
2. **No Act 5 choice.** 4.5.5 sets the player's *position*, not the ending. The final signature, the epilogue and the city state belong to Act 5.
3. **No new save fields.** Every flag above lands in `world.story.flags`. `SAVE_VERSION` stays 1.
4. **No career re-selection.** 4.3 reads `careerId`; the one permitted switch happened before Act 3 and Act 4 does not offer another.
5. **No forced Crown.** `catalog-masters` and `festival-independent` are reachable without a Crown deal; the independent path is not a failure state.
6. **4.4 is optional.** Skipping it closes the racing thread and changes only Dre's Act 5 fate.
7. **Act 1 flags are texture.** `why-left-*`, `promise-*`, `home-*`, `ride-*`, `nia-*`, `keon-*` colour lines; they never gate a scene, because none is implemented.

---

## 1. Chapter 4.1 — The Price of a Name

### 4.1.1 — INT. 91.7 THE CURRENT — GREEN ROOM — MORNING

`sc-a4-01` · chapter 4.1 · `studio-row` · morning · 52s
**Cast:** Zara Kade, Imani Rowe
**Synopsis:** The player is a story now. Zara has the version the station will tell, Imani has the version she can sell, and neither of them is the player's.

**Action**

- The Current's green room: a couch with a broken spring, a wall of station awards from a decade nobody here worked.
- Zara is reading the press release out loud in her broadcast voice, then again in her normal one, and liking the second one less.
- Imani is on the arm of the couch with three drafts of the same post open, deleting and retyping the first line.
- Through the glass, Skye is finishing the morning show and does not look up.

**Dialogue**

**ZARA**
    "Meridian's own returns to sign the sound she left behind." That's the line they gave me.

**PLAYER**
    It's not wrong.

**ZARA**
    It's not true either. You didn't sign the sound. You signed a piece of paper that says who owns it.

**IMANI** *(not looking up)*
    I can fix the post. I just need to know which part you want to be true.

**PLAYER**
    Which part would you pick?

**IMANI**
    The part where you came back for us. It's the only one that doesn't need a lawyer.

**ZARA**
    Careful. The city loves a return story right up until the second act, and then it wants to know what you're charging.

**ZARA** *(putting the release down)*
    I'll give you the late show either way. But I'm not reading that line. Bring me a sentence you'd say with your mother in the room.

**Choice — What do you give Zara to read?**

| Option | Response |
| --- | --- |
| "I came back to finish something." | Zara writes it down. "Boring. True. I can work with boring." |
| "I signed so the city could hear it." | Zara: "That's the line a label writes. Say it anyway and I'll make it sound like you." |
| "Read the release. It's easier." | Zara: "Easy is what they're counting on." |

**Sound:** ambience `current-green-room-morning`; music `station-bed-low`; sfx `coffee-machine`, `release-paper`, `phone-keyboard`.

---

### 4.1.2 — INT. CROWN HEIGHTS — VOSS'S OFFICE — DAY

`sc-a4-02` · chapter 4.1 · `crown-heights` · day · 56s
**Cast:** Harlan Voss, Deuce Hamilton
**Synopsis:** Voss has read the signature and is not angry, which is worse. He offers a better version of the same deal and one quiet consequence.

**Action**

- The office is on the eleventh floor: glass, river, a record plant's worth of framed covers, none of them his.
- Voss does not stand up. Deuce stands by the door with his hands behind his back, which is a new posture for him.
- There is one chair. It is on the far side of the desk, and it is lower than his.
- A radio edit of the player's record plays quietly from a speaker, already shorter, already cleaner.

**Dialogue**

**VOSS**
    You signed well. I want that on the record before we say anything else.

**PLAYER**
    I didn't sign with you.

**VOSS**
    No. You signed with yourself, which is more expensive. I'm offering to make it cheaper.

**VOSS** *(turning a page)*
    Distribution, the station's rotation, the festival's top slot. In exchange: the next two records, first refusal, and a line about the catalog that Deuce will explain in words you like better.

**DEUCE**
    It's not a buyout. It's a window.

**PLAYER**
    Whose window?

**DEUCE** *(after a beat)*
    His.

**VOSS** *(without looking at Deuce)*
    Deuce is honest in rooms where honesty is free. It's why I keep him in this one.

**VOSS**
    Take the week. The festival needs a headline. So does your career. They can be the same sentence, or two different ones, and only one of those is interesting to me.

**Choice — How do you answer the offer?**

| Option | Response |
| --- | --- |
| "Put it in writing." | Voss: "It's already in writing. That's what a contract is." Deuce does not meet your eye. |
| "I'll headline without you." | Voss smiles for the first time. "Then you'll need a bigger gate than mine. Good luck with the weather." |
| "What happens if I say nothing?" | Voss: "Nothing. That's the offer. Silence is a very affordable option." |

**Sound:** ambience `crown-office-day`; music `radio-edit-diegetic`; sfx `page-turn`, `lift-chime`, `river-wind-glass`.

**Guard:** the radio edit is the same record from `m3-04`; no new release is created here.

---

### 4.1.3 — INT. NADINE'S SALON — EVENING

`sc-a4-03` · chapter 4.1 · `old-meridian` · evening · 58s
**Cast:** Nadine Rowe, Imani Rowe
**Synopsis:** Harborline's letter is on the counter where the key used to be. Nadine has done the arithmetic and Imani has done the version with a future in it.

**Action**

- The salon at closing: two chairs still up, one down, the radio arguing with itself.
- The letter is on the counter, opened, flattened, with a coffee ring on the page that matters.
- Imani's laptop is open to a tuition page she has not mentioned.
- Nadine is not doing hair. She is sitting in her own chair, which she never does.

**Dialogue**

**NADINE**
    They offered me the building. Not the lease. The building.

**PLAYER**
    That's good.

**NADINE**
    It's good for eleven months. Then the rent is theirs to set and the salon is theirs to like or not like.

**IMANI**
    Mom.

**NADINE**
    I'm not asking you to fix it. I'm telling you what it says, because you'll hear the version with the word "opportunity" in it from somebody in a better coat.

**PLAYER**
    What do you want to do?

**NADINE** *(finally looking up)*
    I want to cut hair in a room that's mine until I'm done cutting hair.

**IMANI** *(quietly)*
    There's a tuition page open on my laptop and I've been closing it every time you walk in.

**NADINE**
    I know. You close it loud.

**IMANI**
    I can defer a year.

**NADINE**
    You can. You won't. And I'm not going to be the reason you don't.

**Choice — What do you say about the money?**

| Option | Response |
| --- | --- |
| "I'll cover the tuition." | Imani: "You just signed a deal. Don't turn it into a loan with a sister attached." |
| "We'll read the letter together." | Nadine: "That's the first sensible thing anyone's said in this room since the airport." |
| "Take the building. It's leverage." | Nadine: "It's a hand on my shoulder. Leverage is what you call it when it's not yours." |

**Sound:** ambience `salon-evening`; music `radio-current-low`; sfx `till-drawer`, `letter-unfold`, `chair-hydraulic`.

---

### 4.1.4 — INT. THE VAULT — BAR — NIGHT

`sc-a4-04` · chapter 4.1 · `the-vault` · night · 50s
**Cast:** Deuce Hamilton, Rome Castellanos
**Synopsis:** Deuce offers a way inside Crown that does not require selling, and Rome counts the door while he does it.

**Action**

- The Vault before opening: chairs down, lights half, Rome behind the bar doing the count on paper because the till software lies.
- Deuce has come in through the staff door and is standing where the staff stand.
- A bottle is on the bar between them that neither man poured.
- Upstairs, someone is soundchecking a bass line that will not survive the night.

**Dialogue**

**DEUCE**
    He's going to offer you the festival. Say yes to the festival. Say no to the rest.

**PLAYER**
    That's not an answer. That's a split.

**DEUCE**
    It's what I did. It's why I still have a job and a record collection.

**ROME** *(not looking up from the count)*
    It's why he has a job. The collection he bought himself.

**DEUCE**
    Rome.

**ROME**
    He's right, though. Take the slot. Just don't take the paper with it.

**PLAYER**
    And if I want the paper?

**ROME** *(putting the pen down)*
    Then come back when the room's empty and tell me what you're paying for it with. Because it won't be money. It's never money.

**DEUCE** *(quieter, at the door)*
    There's a version of this where you get the catalog and I get to work for someone who likes records. I've been carrying that version around for six years. Don't make me put it down.

**Choice — What do you tell Deuce?**

| Option | Response |
| --- | --- |
| "Show me the second page." | Deuce: "Thursday. Bring a pen you don't mind losing." |
| "Stay where you are. Keep the job." | Deuce: "That's the safe answer. Safe is how the page gets signed." |
| "I'm taking the deal." | Deuce puts his card on the bar. "Then you'll need this more than I do." |

**Sound:** ambience `vault-empty-night`; music `bass-through-floor`; sfx `bottle-glass`, `pen-scratch`, `staff-door`.

---

## 2. Chapter 4.2 — Rooms of Your Own

### 4.2.1 — INT. HARBORLINE GROUP — BOARDROOM — DAY

`sc-a4-05` · chapter 4.2 · `harborline` · day · 54s
**Cast:** Ade Okonkwo
**Synopsis:** Ade spreads four offers on the table: buy a room, lease a share, community-own the hall, or walk. He is not trying to be cruel; he is trying to be accurate.

**Action**

- The boardroom: a long table, four folders, a model of the waterfront with the block marked in a different colour from the rest.
- Ade has already signed two of the folders. He does not hide which two.
- Water moves against the pilings below the window, loud enough to time the conversation.
- There is no chair at the head of the table. Ade sits at the side, which is its own kind of pressure.

**Dialogue**

**ADE**
    You signed with yourself, so you can afford one of these. Not two.

**PLAYER**
    Which one would you take?

**ADE**
    I'd take the lease and keep my money. But I've been poor in a way you haven't, so discount that.

**ADE** *(tapping the folders)*
    Buy the studio room: yours, taxed, a roof with opinions. Lease the venue share: mine, workable, a hand on your shoulder. Community-own the hall: slow, real, no return for four years.

**PLAYER**
    And the fourth?

**ADE**
    The fourth is the one where you walk out of this room and I buy the block anyway. I'm not threatening you. I'm reading the page to you.

**PLAYER**
    You said there's always a second page.

**ADE** *(sliding the last folder across)*
    This time I brought it.

**Choice — Which folder do you open?**

| Option | Response |
| --- | --- |
| The studio room | Ade: "Good. Expensive. You'll learn what a roof costs by February." |
| The venue share | Ade: "You'll have a room and a partner. One of those will keep you up." |
| The community plan | Ade: "Four years. No return. I'll still be here, and so will the interest." |
| None of them | Ade closes all four folders. "Then we'll meet at the hearing." |

**Sound:** ambience `harborline-boardroom-day`; music none; sfx `folder-slide`, `water-pilings`, `pen-click`.

---

### 4.2.2 — INT. THE VAULT — RENT OFFICE — NIGHT

`sc-a4-06` · chapter 4.2 · `the-vault` · night · 48s
**Cast:** Rome Castellanos
**Synopsis:** Rome's door deal is the cheapest room in the city and the most expensive favour. He explains the difference while the queue forms outside.

**Action**

- The rent office is a converted vault with a desk in it and no window. Rome does his real business here.
- The door count from last night is on a whiteboard, corrected in three colours.
- Rome writes the offer on the back of a flyer because the printer is out of paper and he likes it that way.
- Outside, the queue is already three deep at 10:40.

**Dialogue**

**ROME**
    I'll give you the room Thursdays. No rent. Twenty per cent of the door, and you bring the people.

**PLAYER**
    That's not a deal. That's a bet.

**ROME**
    It's the same thing with better lighting.

**ROME** *(circling a number)*
    Here's the part you'll pretend not to hear: if the room empties, I still own Thursday. You'll have spent a year learning that a room you don't own can still be taken away from you.

**PLAYER**
    And if it fills?

**ROME**
    Then we renegotiate, and you'll find out what my friendship costs. It's not free. Nothing in this building is free. I sleep here.

**PLAYER**
    You sleep here?

**ROME**
    I own a club. I sleep where the money is.

**Choice — Do you take the Thursday?**

| Option | Response |
| --- | --- |
| "Thursdays are mine." | Rome shakes on it. "Twenty per cent and the door. Bring people who pay." |
| "I want a piece of the room." | Rome: "Then buy one. Ade's selling. I'm not." |
| "Not yet." | Rome: "Not yet is how I lost the first club. Come back when the queue's shorter." |

**Sound:** ambience `vault-office-night`; music `queue-murmur-muffled`; sfx `marker-squeak`, `flyer-tear`, `door-count-click`.

---

### 4.2.3 — INT. STUDIO 808 — CONTROL ROOM — NIGHT

`sc-a4-07` · chapter 4.2 · `studio-row` · night · 52s
**Cast:** Maya Osei
**Synopsis:** Maya will not sell a room she built, and she will not let the player buy one either without hearing what it is for.

**Action**

- Studio 808 at midnight: the console lit, the room warm, the empty frame still on the wall with no glass in it.
- Maya has a session running with nobody playing. She leaves it running.
- The gold records are turned slightly, as if somebody has been checking the names on them.
- A coffee cup has been refilled and abandoned twice.

**Dialogue**

**MAYA**
    You can buy a room. You can't buy this one. I'm telling you now so you don't waste a folder on it.

**PLAYER**
    I wasn't going to.

**MAYA**
    You were going to ask. Asking is how it starts.

**MAYA** *(turning a fader down)*
    Here's what I'll do. You bring the work here, you pay the room rate, and the room stays a room. No equity, no silent partner, no logo on the door.

**PLAYER**
    That's not a partnership.

**MAYA**
    No. It's a studio. Partnerships are what people call it when they want the keys.

**MAYA**
    I made three artists. Two are rich and one still calls me at Christmas. I'm not looking for a fourth. I'm looking for work that's worth the electricity.

**PLAYER**
    What if the work needs a label?

**MAYA**
    Then the work needs a label, and you'll find out which one of us was right. Bring it here either way.

**Choice — What do you offer Maya?**

| Option | Response |
| --- | --- |
| "Room rate. No strings." | Maya: "Good. I'll put the rate on the wall so you can't pretend you forgot it." |
| "Partner with me on the record." | Maya: "One record. If it sells, we talk about the second one. If it doesn't, we don't." |
| "I need the room exclusive." | Maya: "Then you need a different room. This one has other people in it." |

**Sound:** ambience `studio-room-tone`; music `open-session-hum`; sfx `fader-slide`, `chair-roll`, `coffee-set-down`.

---

### 4.2.4 — INT. MERIDIAN COMMUNITY HALL — NIGHT

`sc-a4-08` · chapter 4.2 · `old-meridian` · night · 60s
**Cast:** Marisol Vega, Nadine Rowe
**Synopsis:** The rezoning hearing is forty people, three council members and a projector that will not stay on. Marisol asks the player to speak, and Nadine asks them not to lie.

**Action**

- The hall is full for the first time in a year, which is the worst possible reason for it to be full.
- Folding chairs, a card table for the council, a projector showing the block as a coloured rectangle.
- Marisol is at the front with the sign-in sheet, doing the work of six people.
- Nadine sits in the third row with her coat still on, because she is not staying.

**Dialogue**

**MARISOL**
    You've got three minutes. So does everybody. The difference is people will listen to yours.

**PLAYER**
    I'm not a resident anymore. I've been back a month.

**MARISOL**
    You're on the letter. That's the only residency the city recognises.

**COUNCIL** *(off, amplified)*
    ...and the applicant proposes a mixed-use development with community space on the ground floor...

**NADINE** *(from the third row, not turning)*
    Don't say "community space." Say the hall. It has a name. They keep taking the name off it.

**MARISOL**
    She's right. Say the hall.

**PLAYER**
    And if I say the wrong thing?

**MARISOL**
    Then you'll have said something. That's more than the last three speakers.

**Choice — What do you say at the hearing?**

| Option | Response |
| --- | --- |
| Speak for the hall | The room goes quiet in the way rooms do when someone says the obvious thing first. Marisol writes something down and does not show you. |
| Speak for the block's owners | Nadine looks at the floor. A man in the second row writes down your name. |
| Pass the three minutes to Marisol | Marisol: "No. You're on the letter. Stand up." |

**Sound:** ambience `hall-hearing-night`; music none; sfx `folding-chairs`, `projector-fan`, `gavel-tap`.

**Guard:** the hearing is a scene, not a vote. The vote is Act 5.1.

---

### 4.2.5 — EXT. OLD MERIDIAN — THE BLOCK — NIGHT

`sc-a4-09` · chapter 4.2 · `old-meridian` · night · 46s
**Cast:** Keon Mercer, Nia Bellamy
**Synopsis:** Keon has heard what the player is buying. Nia has heard what it costs. Neither of them is wrong, and both of them are enjoying it slightly.

**Action**

- The block after the hearing: the hoarding lit, the hall dark, two people outside the diner that closed an hour ago.
- Keon is on the hood of a car that is not his. Nia is on the kerb with a cup she is not drinking.
- The poster from Act 1 is still up, weathered at the corner.
- Somebody's radio is playing the player's record from an open window, low.

**Dialogue**

**KEON**
    So you're buying the block.

**PLAYER**
    I'm looking at a room.

**KEON**
    That's what Ade says. He says it very well.

**NIA**
    He does. He said it to my mother about the shop.

**KEON** *(to Nia)*
    Whose side are you on?

**NIA**
    The one with the lease.

**NIA** *(to the player, evenly)*
    I'll tell you what nobody at that hearing told you. The block doesn't need a saviour. It needs a tenant who pays on time and doesn't put their name on the sign.

**KEON**
    And it needs somebody who stayed.

**NIA**
    It needs both. That's the annoying part.

**Choice — Who do you answer?**

| Option | Response |
| --- | --- |
| Keon: "You stayed. I'm paying for it." | Keon: "Finally. Something true." He gets off the car. |
| Nia: "I'll keep my name off the sign." | Nia: "Then we might get through this." |
| Neither. Walk home. | The radio in the window changes track. Neither of them calls after you. |

**Sound:** ambience `old-meridian-night`; music `record-through-window`; sfx `car-hood`, `kerb-step`, `distant-tram`.

---
## 3. Chapter 4.3 — The Meridian Festival

**Runtime:** `meridian-festival` is an enterable Old Meridian yard at `(-48, 158)`, with stage, screen, gate, bar, merch, FOH and eleven NPCs. `m4-04-meridian-festival` opens it; `m4-21`–`m4-27` are the seven career rooms; `m4-28-last-twenty` is the shared finale. Career missions are alternatives, gated by `world.career.careerId`.

The festival is the container for every career's Act 4 room. **D4:** the artist and the promoter decide the headline inside it (4.3.3, 4.3.4); the other five careers make their own Act 4 decision in one short scene each (4.3.5–4.3.9). The spine decision belongs to 4.3.10 and belongs to nobody's career.

### 4.3.1 — EXT. HARBORLINE — FESTIVAL SITE — DAY

`sc-a4-10` · chapter 4.3 · `harborline` · day · 50s
**Cast:** Juno Reyes, Lena Park
**Synopsis:** Two days before the gates, the site is scaffolding, cable and a screen facing the wrong way. Juno is streaming it; Lena is the only person who has read the schedule.

**Action**

- The waterfront site: two stages half-built, a crane that will be gone by Thursday, the river doing its impression of a backdrop.
- Juno is walking the site with her phone up, narrating the build to a number that is bigger than the town.
- Lena is on the ground with a printed schedule and a marker, crossing out half of it.
- A Crown-branded barrier is already up on the north side. Nobody has explained it.

**Dialogue**

**JUNO**
    ...and this is the stage that doesn't exist yet, which is honestly the most honest stage I've ever shown you.

**PLAYER**
    Does it help? Showing them the scaffolding?

**JUNO**
    It helps them feel like they were here before it was good. That's the whole job.

**LENA** *(not looking up)*
    Tell your audience the film starts at nine whether the stage is ready or not. I'm not waiting for a crane.

**PLAYER**
    What film?

**LENA**
    The one nobody scheduled. Forty minutes of Meridian people talking about the block, cut with the record. If the label doesn't want it, it plays on the fence.

**JUNO**
    The fence is my shot. I've already framed it.

**LENA** *(finally looking up)*
    Then we'll both be there, and one of us will be in the way.

**Choice — What do you do with the screen?**

| Option | Response |
| --- | --- |
| Give Lena the nine o'clock slot | Lena writes it down before you finish the sentence. "Good. Now I need a fence and a projector." |
| Give Juno the stream exclusive | Juno: "Exclusive is a big word for a phone on a stick, but I'll take it." |
| Split it — film on the screen, stream on the fence | Lena: "Two versions of the same night. One of them will be true." |

**Sound:** ambience `waterfront-site-day`; music `site-radio-diegetic`; sfx `scaffold-clank`, `crane-warning`, `phone-notification`.

---

### 4.3.2 — INT. HARBORLINE — SITE OFFICE — DAY

`sc-a4-11` · chapter 4.3 · `harborline` · day · 52s
**Cast:** Harlan Voss, Zara Kade
**Synopsis:** Voss has bought the top of the bill without asking. Zara has the station's simulcast and a condition he did not read.

**Action**

- A portacabin with a window unit and a printed lineup taped to the wall, already out of date.
- Voss is standing in a site office in a coat that cost more than the cabin.
- Zara has the contract on the table with one clause circled twice.
- Outside, somebody is testing the PA with the player's record at a volume that makes the cabin hum.

**Dialogue**

**VOSS**
    Top of the bill. Simulcast. The station gets the interview after, not before. I've been generous.

**ZARA**
    You've been early. There's a difference, and it's on page four.

**VOSS**
    Page four is a formality.

**ZARA**
    Page four says the station can pull the simulcast if the headline act's catalog position changes during the broadcast. That's not a formality. That's a leash.

**VOSS**
    It's a protection. For both of us.

**ZARA** *(to the player, not to Voss)*
    It's a leash. If you take this slot, he owns the sound of the night, and I have to say so on air while it's happening.

**PLAYER**
    And if I don't take it?

**VOSS**
    Then the north barrier stays up and the stage faces the river. You'll still have a festival. It will just be a smaller one than the posters say.

**Choice — Who do you back in the room?**

| Option | Response |
| --- | --- |
| Zara: "Read page four out loud." | Voss waits, unbothered, while Zara reads it. The room gets smaller. |
| Voss: "Leave the clause." | Zara folds the contract and leaves it on the table. "Then it's your broadcast now." |
| Neither: "The lineup isn't decided in this cabin." | Voss: "No. It's decided in mine. This is where we pretend otherwise." |

**Sound:** ambience `site-office-day`; music `pa-test-record-muffled`; sfx `window-unit`, `paper-fold`, `cabin-step`.

---

### 4.3.3 — EXT. HARBORLINE — CROWN STAGE — NIGHT — *Artist variant*

`sc-a4-12` · chapter 4.3 · `harborline` · night · 54s
**Cast:** Nia Bellamy, Keon Mercer
**Synopsis:** Two hours before the headline, Nia offers a co-bill and Keon asks for a favour without asking. The player's own slot is the only thing on the table.

**Action**

- Backstage at the Crown stage: flight cases, a monitor wedge with somebody's name on it in tape, rain threatening.
- Nia is in her stage clothes with a jacket over them, holding two setlists.
- Keon is in the doorway with a laminate that says GUEST and the posture of a man who has been told he is one.
- On the stage, a tech is line-checking a microphone nobody is using yet.

**Dialogue**

**NIA**
    Two lists. One's mine, one's ours. The ours one is shorter and better.

**PLAYER**
    What's the catch?

**NIA**
    You'd have to be on stage when I'm on stage. In front of Voss. In front of the station.

**KEON** *(from the doorway)*
    In front of everybody who stayed.

**NIA**
    Keon.

**KEON**
    I'm not doing anything. I'm standing in a doorway.

**KEON** *(to the player)*
    They offered me the opening slot. Forty minutes, no soundcheck, my name under yours on the poster. I said I'd think about it. I've been thinking about it for a week.

**PLAYER**
    And?

**KEON**
    And I'd rather you gave it to me than they did. That's not the same as asking.

**NIA** *(quietly)*
    It's exactly the same as asking.

**Choice — What do you do with the headline?**

| Option | Flag | Response | Effects |
| --- | --- | --- | --- |
| Take the Crown headline alone | `festival-crown-headline` | Voss's stage, Voss's simulcast, the player's name at the top. Keon watches from the wing. | Notoriety and ownership; Keon distance |
| Co-headline with Nia, independent | `festival-independent-bill` | Two setlists become one. The station has to say both names. | Craft and belonging; Voss retaliates through the station |
| Give the headline to Keon | `festival-keon-headline` | Keon does not thank you in front of anyone. He thanks you at the barrier, once. | Belonging and Keon respect; press calls it a retreat |

**Sound:** ambience `festival-backstage-night`; music `line-check-diegetic`; sfx `flight-case`, `tape-rip`, `rain-on-canvas`.

---

### 4.3.4 — EXT. HARBORLINE — FESTIVAL GATE — NIGHT — *Promoter variant*

`sc-a4-13` · chapter 4.3 · `harborline` · night · 52s
**Cast:** Rae Sloane, Dee Marchetti
**Synopsis:** The gate is short-staffed, the crew has not been paid, and Voss's money is on the table with a condition. Dee does the arithmetic out loud.

**Action**

- The gate at 19:40: two turnstiles, a scanner that eats tickets, a queue that has started to sing.
- Rae is running the lot with a radio and no patience, Flats crew on the barriers.
- Dee is at the crew table with a clipboard and a bill that has not been settled.
- Behind them, the Crown barrier has a man on it in a suit, counting.

**Dialogue**

**DEE**
    Crew's been here since six. I've got fourteen people and one invoice. You can guess which one I brought.

**PLAYER**
    What does it say?

**DEE**
    It says the gate money clears after the headline. Which means Voss's stage pays my crew tonight and yours pays them Thursday.

**RAE** *(into the radio, then off it)*
    Or we open both gates and take the cash at the turnstile like it's a real show.

**DEE**
    That's not how the licence works.

**RAE**
    It's how the queue works.

**PLAYER**
    Whose money are we taking?

**DEE**
    That's the whole question, and you've got about ten minutes before the queue decides for you.

**Choice — How is the gate run?**

| Option | Flag | Response | Effects |
| --- | --- | --- | --- |
| Take Voss's gate money | `festival-voss-headline` | The crew is paid before the first act. The Crown barrier opens and the north side fills with people in branded lanyards. | Cash and notoriety; the block's stage becomes a brand activation |
| Book the independent bill | `festival-independent-bill` | Rae opens both turnstiles. The queue comes in singing. Dee pays the crew out of the tin. | Craft and belonging; budget short, night real |
| Close with Keon's showcase | `festival-local-closer` | Keon's crew takes the last slot and the gate stays local. Voss pulls the stream at 22:10. | Keon respect and belonging; the stream goes dark |

**Sound:** ambience `festival-gate-night`; music `queue-singing-diegetic`; sfx `turnstile`, `scanner-beep`, `radio-squelch`.

---

### 4.3.5 — INT. STUDIO 808 — LIVE ROOM — DAY — *Producer*

`sc-a4-14` · chapter 4.3 · `studio-row` · day · 46s
**Cast:** Maya Osei, Otis Bram
**Synopsis:** The room the player has been finishing all year is finally quiet enough to hear the offer in it. Maya brings Voss's desk; Otis brings the arithmetic nobody at Crown wants done out loud. The producer decides what the room is for.

**Action**

- The live room at eleven in the morning: the desk lamp on, the monitors off, a mug ring on the console nobody has wiped.
- Maya's folder is already open on the console. Three tabs, one of them signed.
- Otis is in the doorway with a receipt spike, working through the week's invoices while he talks.
- Through the glass, the station's mics are live and nobody is using them.

**Dialogue**

**MAYA**
    The desk is real. Eleventh floor, your name on the door, a say in what gets finished.

**OTIS**
    A say. Not a key.

**PLAYER**
    What's the catch?

**MAYA**
    Crown finishes what Crown owns. You'd own this room.

**OTIS**
    He'd own the room. You'd own the hours.

**PLAYER**
    And the collective?

**MAYA**
    Costs you the desk. Keeps the room.

**OTIS**
    Keeps the room and the debt. I've done the math twice this week.

**MAYA**
    Voss wants an answer before the festival closes. Hired hand is still an answer.

**OTIS**
    So is no.

**Choice — the producer's room (only for a producer playthrough)**

| Option | Flag | Response |
| --- | --- | --- |
| Take the executive chair | `producer-exec-crown` | A desk upstairs and a say in what gets finished. Maya hears about it before the festival set ends. |
| Build the collective | `producer-collective` | Otis's invoices become the room's books. Crown freezes the station relationship by Monday. |
| Produce Crown's record as a hired hand | `producer-hired-gun` | The biggest credit of the year and no position anywhere. |

**Sound:** ambience `studio-live-room-day`; music `monitor-mix-diegetic`; sfx `desk-phone-buzz`, `receipt-spike`, `reel-stop`.

**Note:** one row per playthrough. The other four career scenes are not played in this save.

---

### 4.3.6 — INT. THE VAULT — DJ BOOTH — NIGHT — *DJ*

`sc-a4-15` · chapter 4.3 · `the-vault` · night · 48s
**Cast:** Rome Castellanos, Skye Adeyemi
**Synopsis:** Rome has the residency paperwork under the turntable and Skye has read the tour contract more carefully than the player has. Between them, the DJ chooses between one room, twelve cities, or a lot with no poster at all.

**Action**

- The booth at 01:20: the club below is half-full, the lights on the last cue, Rome's towel over the monitor.
- Two contracts on the turntable cover: the residency, one page; the tour, eleven.
- Skye is in the corner with the tour's back page folded to the masters clause.
- The last record is still spinning with the needle up.

**Dialogue**

**ROME**
    Fridays. One room, your name on the flyer, and I keep the lights on.

**SKYE**
    Twelve cities is the other flyer. Masters clause on the back.

**PLAYER**
    You've read it?

**SKYE**
    I read everything Voss sends you. Someone has to.

**ROME**
    The residency doesn't travel. That's the point of it.

**SKYE**
    Rae called the lot. Cash, no poster, no press. Three months of nobody knowing your name.

**PLAYER**
    Maybe nobody knowing is the offer.

**ROME**
    Nobody knowing doesn't pay the room.

**SKYE**
    It pays you. The room's a separate negotiation.

**Choice — the DJ's room (only for a DJ playthrough)**

| Option | Flag | Response |
| --- | --- | --- |
| Take the residency | `dj-residency` | One room, every Friday, the player's name on the flyer. Imani gets a night to run. |
| Take the Crown tour | `dj-crown-tour` | Twelve cities, a masters clause, and Skye stops taking the calls. |
| Take the Flats drive | `dj-flats-drive` | Rae's lot, cash in hand, the press forgets the player for a season. |

**Sound:** ambience `vault-booth-night`; music `last-cue-diegetic`; sfx `needle-lift`, `paper-fold`, `club-bleed-under-door`.

**Note:** one row per playthrough.

---

### 4.3.7 — INT. OLD MERIDIAN — VEGA CASTING, UPSTAIRS ROOM — DAY — *Actor*

`sc-a4-16` · chapter 4.3 · `old-meridian` · day · 46s
**Cast:** Marisol Vega, Keon Mercer
**Synopsis:** A rented room above the hall, two chairs and a call sheet. Marisol has Voss's money on one side of the table and Keon's read on the other, and the actor decides which film gets made.

**Action**

- The room above the community hall: a folding table, a coffee urn, the call sheet pinned to the wall with one corner curling.
- Voss's envelope sits under the call sheet. The hall scene is highlighted in yellow.
- Keon is off-book already, script face-down on his knee.
- Marisol's phone keeps lighting up with the line producer's name.

**Dialogue**

**MARISOL**
    Voss's money comes with the hall scene put back. Keon's read is at four.

**KEON**
    I've had the scene six weeks. I know it better than the man who wrote it.

**MARISOL**
    You'd carry the film. He'd carry the crew.

**KEON**
    Say it plainly.

**MARISOL**
    Refuse the hall scene and the money leaves. We shoot smaller, truer, and nobody's poster says Voss.

**PLAYER**
    And if I give it to him?

**KEON**
    Then I owe you a film and you owe me nothing. I'd rather owe you.

**MARISOL**
    Four o'clock. Whatever you decide, decide it before he reads.

**Choice — the actor's room (only for an actor playthrough)**

| Option | Flag | Response |
| --- | --- | --- |
| Take the lead, Voss's conditions | `actor-lead-voss` | The role, the poster, and a hall scene rewritten by a man who has never been in the hall. |
| Take the lead, refuse the hall scene | `actor-lead-refuse` | Voss pulls the money. Lena shoots it smaller and truer. |
| Give the lead to Keon | `actor-lead-keon` | Keon carries the film. The player carries the crew. |

**Sound:** ambience `casting-room-day`; music none; sfx `coffee-urn`, `phone-buzz-table`, `script-pages`.

**Note:** one row per playthrough.

---

### 4.3.8 — INT. 91.7 THE CURRENT — CONTROL ROOM — DAY — *Creator*

`sc-a4-17` · chapter 4.3 · `studio-row` · day · 46s
**Cast:** Zara Kade, Imani Rowe
**Synopsis:** The station has the Dre clip cued and a Crown show offer open in another window. Imani has the smaller, truer story. The creator decides what the city is allowed to see and who it costs.

**Action**

- The control room at 15:00: two screens, one of them the Dre clip paused on a frame that ends a career.
- The Crown show offer is open in the other window, cursor already on the signature field.
- Imani's story is on paper, three pages, no headline.
- Zara is standing because sitting would make it a negotiation.

**Dialogue**

**ZARA**
    The clip is the biggest thing this station has held all year. It runs at six.

**IMANI**
    It also ends him. You know what's on it.

**ZARA**
    I know what it's worth.

**IMANI**
    My story's smaller. It's also true, and it doesn't cost a friendship.

**ZARA**
    Crown will run the show either way. Sign it and you keep the edit.

**PLAYER**
    Keep the edit of what?

**ZARA**
    Of whatever they let you keep.

**IMANI**
    Post the clip and I'll still be here. Just not for the next one.

**Choice — the creator's room (only for a creator playthrough)**

| Option | Flag | Response |
| --- | --- | --- |
| Post the Dre footage | `creator-post-dre` | The clip is everywhere by morning. Dre stops answering. |
| Hold it and run Imani's story | `creator-hold-dre` | Smaller reach, one friendship intact, one story that is actually true. |
| Sign the Crown show | `creator-crown-show` | Voss owns the edit. Zara stops calling. |

**Sound:** ambience `current-control-day`; music none; sfx `server-fan`, `mouse-click`, `printer-feed`.

**Note:** one row per playthrough.

---

### 4.3.9 — INT. HARBORLINE — BOARDROOM — DAY — *Entrepreneur*

`sc-a4-18` · chapter 4.3 · `harborline` · day · 48s
**Cast:** Nadine Rowe, Ade Okonkwo
**Synopsis:** Ade has the block on a slide and the family's name on the community wing. Nadine has the lease, the bill and the version where nobody sells anything. The entrepreneur decides what the block is worth and who owns it afterwards.

**Action**

- The Harborline boardroom at 10:00: one slide, four numbers, the block rendered in white with a community wing labelled in the family's name.
- Nadine's lease is on the table beside it, older paper, a coffee ring on the corner.
- Ade's pen is already uncapped.
- Outside the window, the block is exactly as it looks from here: small, and worth more than the room.

**Dialogue**

**ADE**
    The block as a project. Capital, timeline, your family's name on the community wing.

**NADINE**
    And the hall becomes a line item.

**ADE**
    The hall becomes a hall. With a roof that doesn't leak.

**PLAYER**
    What do you want in return?

**ADE**
    The partnership. You run the work, I run the money.

**NADINE**
    Or we do it in years instead of months and nobody owns the name.

**ADE**
    Crown has an offer for the land too. I'd rather it was you.

**NADINE**
    Sell it and keep the room. That's the version where we eat.

**Choice — the entrepreneur's room (only for an entrepreneur playthrough)**

| Option | Flag | Response |
| --- | --- | --- |
| Take Ade's partnership | `owner-ade-partnership` | Capital, a plan, and the block on a slide. Nadine stops asking about the salon. |
| Counter with a community plan | `owner-community-plan` | Years of work, no partner, and a hall that stays a hall. |
| Sell the block and keep the room | `owner-sell-block` | Cash, a clean exit, and a first name on a building nobody in the family will enter. |

**Sound:** ambience `harborline-boardroom-day`; music none; sfx `pen-cap`, `slide-click`, `street-through-glass`.

**Note:** one row per playthrough.

---

### 4.3.10 — EXT. HARBORLINE — WATERFRONT — LATE

`sc-a4-19` · chapter 4.3 · `harborline` · late night · 60s
**Cast:** Nia Bellamy, Imani Rowe
**Synopsis:** Rain, a delayed changeover and twenty minutes left. The player decides who the night belonged to, and finds out whether they still hold anything afterwards.

**Action**

- The waterfront at 23:40: the stage lights on the water, the queue now a crowd, rain coming in sideways under the canopy.
- The changeover has stalled: one stage is dark and the other is playing somebody else's record to keep the field warm.
- Imani is at the barrier with her phone down for the first time all night.
- Nia is in the wing with a towel over her shoulders, watching the crowd instead of the stage.

**Dialogue**

**IMANI**
    The stream's at ninety-one thousand. It was forty an hour ago.

**PLAYER**
    Is that good?

**IMANI**
    It's good for the stream.

**NIA**
    The field's getting wet and the north side's already leaving. Voss's people left first, which tells you what his gate money bought.

**PLAYER**
    What's left?

**NIA**
    Twenty minutes, one working stage, and about four thousand people who came for something.

**IMANI**
    Say the word and I'll tell the stream it's the last song.

**NIA**
    Don't tell them it's the last song. Tell them the truth. They can hear the difference.

**PLAYER**
    The truth is the stage is half-broken.

**NIA**
    Then say that. Then play.

**Choice — Who owns the last twenty minutes?**

| Option | Flag | Response | Effects |
| --- | --- | --- | --- |
| Give the night to Crown | `festival-crown` + `festival-stake` | The Crown stage comes up, the simulcast returns, and the field turns toward the lights that paid for it. | Notoriety; the night is a product; the block watches from the fence |
| Keep it independent | `festival-independent` + `festival-stake` | One stage, one generator, every act still standing. The stream stays up on a phone. | Craft and belonging; the press calls it a shambles and the field stays |
| Split the last twenty | `festival-split` + `festival-stake` | Crown takes ten, the independents take ten, and nobody gets the song they came for. | Compromise; both sides leave owed a favour |

**Sound:** ambience `waterfront-rain-late`; music `crowd-bed`, `generator-hum`; sfx `rain-on-canopy`, `stage-relay`, `phone-battery-warning`.

**Exit:** the festival ends here. `festival-stake` is written with whichever of the three the player chose; Act 5.1 reads all four.

---

## 4. Chapter 4.4 — The Long Straight (optional)

Optional chapter. Skipping it leaves `dre-cover` and `dre-exposed` unset and closes the racing thread; nothing else in Act 4 or Act 5 requires it.

### 4.4.1 — INT. MERIDIAN DINER — NIGHT

`sc-a4-20` · chapter 4.4 · `salt-flats` · night · 46s
**Cast:** Rae Sloane, Keon Mercer
**Synopsis:** The diner is neutral ground and the coffee is terrible. Rae needs a driver; Keon needs a name; both of them have heard the player is free on Sunday.

**Action**

- The Meridian Diner at 1 a.m.: six booths, one waitress, a jukebox that only plays the B-sides.
- Rae has the whole back booth and a folder of route times.
- Keon is at the counter with his back to the room, which fools nobody.
- Outside, four cars are parked in a way that is not an accident.

**Dialogue**

**RAE**
    Sunday. One run. The straight, not the loop. No traffic, no cameras, one condition.

**PLAYER**
    What's the condition?

**RAE**
    Depends who you run for. My crew: you drive my car. Keon's crew: you wear his name. Crown: you don't run at all, you escort.

**KEON** *(from the counter, not turning)*
    I didn't say that.

**RAE**
    You didn't have to. Your lot's been asking about the slot all week.

**PLAYER**
    And if I don't run?

**RAE**
    Then you don't run. The Flats don't care. That's the nicest thing about them.

**KEON** *(turning)*
    The Flats don't care because nobody's watching. That's not a virtue. That's a car park.

**Choice — Whose car do you take?**

| Option | Response |
| --- | --- |
| Rae's crew | Rae slides the folder across. "Sunday. Bring nothing you can't walk away from." |
| Keon's name | Keon: "You'll be on the poster. Under mine. That's the deal." |
| Nobody's | The waitress refills the coffee. Rae takes the folder back. |

**Sound:** ambience `diner-night`; music `jukebox-b-side-diegetic`; sfx `coffee-pot`, `booth-vinyl`, `cars-idling-outside`.

---

### 4.4.2 — EXT. SALT FLATS — THE PIT — NIGHT

`sc-a4-21` · chapter 4.4 · `salt-flats` · night · 44s
**Cast:** Dre Whitfield, Rae Sloane
**Synopsis:** Dre has brought the keyboard case and a helmet, and he is asking for the one thing the player can actually refuse.

**Action**

- The Pit: a floodlit bowl of salt and tyre marks, forty people and a generator, no stands.
- Dre's keyboard case is in the boot of somebody else's car, which is how he says he is serious.
- Rae is checking the route board and pretending not to listen.
- The helmet is the wrong size and Dre knows it.

**Dialogue**

**DRE**
    I'm driving.

**PLAYER**
    You haven't driven this since school.

**DRE**
    I haven't driven anything since school. That's not the same as can't.

**RAE** *(without turning)*
    He's been here every Sunday for a month. He knows the surface better than you do.

**PLAYER**
    And if it goes wrong?

**DRE**
    Then it goes wrong with me in it. That's the first time in five years I'd be the one taking the risk instead of watching you take it.

**PLAYER**
    Your kid.

**DRE**
    Is asleep at her grandmother's, and I'll be back before she wakes up, because that's the deal I made with myself, not with you.

**Choice — Do you let Dre drive?**

| Option | Response |
| --- | --- |
| Let him drive | Rae hands over the keys without a word. Dre puts the helmet on before the player can argue. |
| Bench him and drive yourself | Dre puts the helmet back in the case slowly. "Right. Of course." |
| Ride with him and call the route | Dre: "Passenger seat. No commentary after the first corner." |

**Sound:** ambience `salt-flats-pit-night`; music `generator-and-crowd`; sfx `helmet-clip`, `boot-latch`, `salt-under-boots`.

---

### 4.4.3 — EXT. SALT FLATS — THE STRAIGHT — NIGHT

`sc-a4-22` · chapter 4.4 · `salt-flats` · night · 56s
**Cast:** Rae Sloane, Keon Mercer
**Synopsis:** One run, one rival, one condition. The straight is a mile of salt with no room for a second decision.

**Action**

- The straight: two headlights and a mile of white, the horizon doing something the city never does.
- Rae's radio is in the player's ear, Keon's car is in the mirror, and the route marker is a folding chair with a torch on it.
- No spectators, no camera, no stream. The one event all week that nobody is watching.
- At the bay marker, somebody has already parked a car with its hazards on.

**Dialogue**

**RAE** *(radio)*
    Marker in four hundred. Don't lift. If you lift, you lose the surface and the surface is the whole run.

**KEON** *(radio, overlapping)*
    You're early on the corner. You're always early on the corner.

**PLAYER**
    Get off the channel.

**KEON**
    It's my channel. I paid for it.

**RAE**
    Both of you shut up and drive.

**KEON** *(quieter)*
    For what it's worth, I hope you make it. I'd rather lose to you than win against nobody.

**RAE**
    Marker in two hundred. Now.

**Choice — How do you finish?**

| Option | Response |
| --- | --- |
| Run clean, no contact | The run ends with daylight between the cars and no story in it. Rae nods once. |
| Run for the card, take the inside | Contact at the marker. Both cars finish. Keon's door will not open. |
| Back off and let Keon take it | Keon crosses first and does not celebrate, which is worse than if he had. |

**Sound:** ambience `salt-flats-straight-night`; music `engine-and-wind`; sfx `radio-clip`, `tyre-salt`, `hazard-lights`.

---

### 4.4.4 — EXT. ROUTE 9 — DAWN

`sc-a4-23` · chapter 4.4 · `salt-flats` · dawn · 50s
**Cast:** Dre Whitfield, Tariq Vaughn
**Synopsis:** Dawn at the diner, a car with a bent door and a decision about who gets told what. Tariq has driven out with the tow truck and no questions, which is its own question.

**Action**

- Route 9 at first light: the diner sign off, the tow truck idling, salt on everything.
- Dre is sitting on the tailgate with his wrist strapped by somebody who is not a medic.
- Tariq is hooking the car up and has not said a word since he arrived.
- The diner's cook is putting coffee on the counter for people who have not paid.

**Dialogue**

**TARIQ**
    I'm not asking what happened. I'm asking what you're going to say happened.

**PLAYER**
    It was a run.

**TARIQ**
    It was a run. Fine. Then it was a run with a driver who has a kid, and the kid's grandmother is going to hear a version of it before noon.

**DRE**
    Tariq.

**TARIQ**
    I'm not lecturing. I'm telling you what a story costs when it leaves this car park.

**TARIQ** *(to the player, quietly)*
    I've covered for you twice since you got back. Once on the runway, once with the crate. I'll cover this too. I just want to know which one of you I'm covering for.

**DRE** *(to the player)*
    Say it's me. They'll believe it. I'm the one with the wrist.

**Choice — What do you tell people?**

| Option | Flag | Response | Effects |
| --- | --- | --- | --- |
| Cover Dre — it was your run | `dre-cover` | Tariq nods and says nothing. Dre's name stays out of it. Dre does not thank you; he just looks at the salt. | Dre protected; the crew knows anyway |
| Tell the truth — Dre drove | `dre-exposed` | Tariq writes something on the tow sheet. By noon the block knows, and so does Nadine. | Honesty; Dre's Act 5 is his own |
| Say nothing at all | `dre-cover` | Tariq hooks the car and drives. The quiet does the covering for you. | Dre protected; Tariq remembers the silence |

**Sound:** ambience `route-9-dawn`; music `engine-cooling`; sfx `tow-hook`, `coffee-pour`, `salt-wind`.

---
## 5. Chapter 4.5 — The Offer

### 4.5.1 — INT. CROWN HEIGHTS — VOSS'S OFFICE — DAY

`sc-a4-24` · chapter 4.5 · `crown-heights` · day · 54s
**Cast:** Harlan Voss, Deuce Hamilton
**Synopsis:** Voss puts the catalog, the station and the festival in one envelope. Deuce is in the room because Voss wants the player to see who wrote the friendly part.

**Action**

- Same office, different week: the framed covers are the same, the river is the same, the chair is still lower than his.
- One envelope, unsealed, with three tabs sticking out of it: CATALOG, STATION, FESTIVAL.
- Deuce is standing where he stood before, but his hands are not behind his back this time.
- The record playing is not the player's. It is the one Voss signed the year Maya left.

**Dialogue**

**VOSS**
    Three things. You can take one, two or all three, and each one has a different price, which is the most honest thing I will say today.

**PLAYER**
    Read them.

**VOSS**
    Catalog: yours in name, mine in distribution, forty years. Station: the late show, Zara's seat, her conditions removed. Festival: the headline for three years, the gate, the stream, the poster.

**PLAYER**
    And the price?

**VOSS**
    The price is the same for all three. You stop being independent. Not the word. The thing.

**DEUCE**
    Harlan.

**VOSS**
    You wanted to be in the room, Deuce. Be in the room.

**DEUCE** *(to the player)*
    He's not lying. That's what makes it hard. If he were lying you could just leave.

**VOSS**
    I'll be at the pier at seven. Bring an answer or bring the envelope back unopened. Both are answers.

**Choice — What do you take from the envelope?**

| Option | Response |
| --- | --- |
| All three | Voss: "Ambitious. Sign here and here and we'll discuss the third one in a year when you've stopped sleeping." |
| The station only | Voss: "You're buying the thing that talks about you. That's either clever or vain. I've never been sure which." |
| Nothing — leave it sealed | Voss puts it in a drawer. "Then we'll do this at the pier, and you'll have less to hold." |

**Sound:** ambience `crown-office-day`; music `crown-back-catalogue-diegetic`; sfx `envelope-paper`, `drawer`, `river-wind-glass`.

---

### 4.5.2 — INT. HARBORLINE — BOARDROOM — DAY

`sc-a4-25` · chapter 4.5 · `harborline` · day · 52s
**Cast:** Ade Okonkwo, Marisol Vega
**Synopsis:** Ade offers to buy the block and make the player a partner. Marisol has brought the hall keys to the meeting, which is not a negotiating tactic.

**Action**

- The boardroom again, but the model has changed: the block is green now, labelled COMMUNITY MIXED USE.
- Ade has two chairs at the table. He has never offered a chair before.
- Marisol is in the doorway with the hall keys in her hand and no intention of sitting down.
- The waterfront below is loud enough that nobody has to fill a silence.

**Dialogue**

**ADE**
    Partner. Not tenant, not tenant-with-a-sign. Partner. You bring the name and the block's trust; I bring the ground and the patience.

**PLAYER**
    And the hall?

**ADE**
    The hall becomes a room in a building that has a hall in it. That's more than it has now.

**MARISOL**
    It has a hall now. It's just cold.

**ADE** *(to Marisol, evenly)*
    It's cold because the roof is failing and the city won't fix it. I'll fix the roof. I'll also decide what happens under it.

**MARISOL**
    Then say that in the room. Say "I'll decide." Not "we'll see."

**ADE**
    I'll decide. That's the offer. It's the only honest version of it.

**MARISOL** *(to the player)*
    I'm not telling you to refuse. I'm telling you what the keys weigh. You've held them.

**PLAYER**
    And if I take the partnership?

**MARISOL**
    Then you'll be the one who decides, and you'll find out it's not the same as being the one who's there.

**Choice — Where do you stand on the block?**

| Option | Response |
| --- | --- |
| "I'll take the partnership." | Ade: "Good. We'll start Monday and you'll hate me by March." Marisol puts the keys back in her pocket. |
| "The hall stays a hall, or I'm out." | Ade: "Then we'll write that in. Words cost more than roofs. I'll need it in the second page." |
| "Ask the block, not me." | Marisol: "Finally. Somebody said it in a boardroom." Ade closes the folder. |

**Sound:** ambience `harborline-boardroom-day`; music none; sfx `keys-on-table`, `model-click`, `water-pilings`.

---

### 4.5.3 — INT. STUDIO 808 — CONTROL ROOM — NIGHT

`sc-a4-26` · chapter 4.5 · `studio-row` · night · 56s
**Cast:** Maya Osei, Nia Bellamy
**Synopsis:** Maya states her terms and Nia brings the one asset Crown cannot own alone: the split record. The room is the last thing in the city that is nobody's leverage.

**Action**

- Studio 808 at night, the console warm, the empty frame still empty.
- Nia has the split paperwork from `m3-01` on the desk. It has two signatures on it and one blank line.
- Maya has a room rate written on the back of a session sheet, in pencil, so it can be argued with.
- Through the window, Studio Row is dark except for The Current's tower light.

**Dialogue**

**MAYA**
    Here are my terms, and then I'm going to say something that isn't a term. The room rate is on the sheet. I'll take the work either way.

**PLAYER**
    And the something else?

**MAYA**
    If you sign with him, don't do it in this room. I've had one artist sign at that console. I don't want a second.

**NIA** *(sliding the paperwork across)*
    She means it. She cried after the first one, which she'll deny.

**MAYA**
    I'll deny it.

**NIA**
    This is the split. Half of it is mine, half is yours, and neither of us can sell it without the other. Which means Crown can't buy it. Which means it's the only thing on the table that isn't his.

**PLAYER**
    Unless I sell my half.

**NIA**
    Then you sell it to me first. That's what the blank line is for.

**MAYA**
    Sign it or don't. But if you're going to hold something, hold that. It's the only thing in this city that gets more valuable when it's shared.

**Choice — What do you do with the split?**

| Option | Response |
| --- | --- |
| Sign the split, keep the record shared | Nia signs above the line. Maya turns the console light down, which is her version of approval. |
| Leave the line blank | Nia takes the paper back without a word. Maya does not look up. |
| Offer your half to Maya instead | Maya: "No. I don't want your half. I want you to stop selling pieces of yourself to stay in the room." |

**Sound:** ambience `studio-room-tone`; music `open-session-hum`; sfx `paper-slide`, `pencil-scratch`, `console-relay`.

---

### 4.5.4 — INT. THE VAULT — CORNER BOOTH — NIGHT

`sc-a4-27` · chapter 4.5 · `the-vault` · night · 48s
**Cast:** Deuce Hamilton, Rome Castellanos
**Synopsis:** Deuce chooses a side out loud. Rome writes the ledger entry while he does it, because somebody in this room should.

**Action**

- The corner booth, the one Crown used in Act 2. It is a different week and the same table.
- Deuce has brought a folder with his own name on it, which nobody has ever seen him do.
- Rome is at the end of the booth with the ledger, not drinking.
- The Vault is full and the bass is doing what bass does.

**Dialogue**

**ROME**
    Say it once, say it clearly, and I'll write it down. That's how this room works.

**DEUCE**
    I'm not doing the Crown offer. I'll hand in the laminate Monday.

**PLAYER**
    Because of me?

**DEUCE**
    Because of the clause. Because I've watched three artists sign that page four and I've been the one who told them it was a formality.

**ROME** *(writing)*
    And what do you want from the player?

**DEUCE**
    A job. Not a favour. A job, and a record collection that stays mine.

**ROME**
    That's the first honest ask I've heard in this booth since February.

**DEUCE** *(to the player)*
    I know how the label works. I know where the bodies are and which ones are paperwork. If you're going to fight him, you need somebody who's read the second page.

**ROME** *(closing the ledger)*
    And if you're not going to fight him, tell him now. He's got a kid and a laminate and I've got a door to run.

**Choice — Do you take Deuce?**

| Option | Response |
| --- | --- |
| "You're in. Bring the paperwork." | Deuce puts the folder on the table and finally sits down. |
| "Stay where you are. Feed me from inside." | Deuce: "That's the answer I was afraid of. It's also the smart one." |
| "I'm not fighting him." | Deuce takes the folder back. Rome writes nothing, which is worse. |

**Sound:** ambience `vault-corner-booth-night`; music `club-bass-diegetic`; sfx `ledger-pen`, `booth-leather`, `glass-down`.

---

### 4.5.5 — EXT. HARBORLINE — PIER 12 — NIGHT

`sc-a4-28` · chapter 4.5 · `harborline` · night · 60s
**Cast:** Harlan Voss, Maya Osei
**Synopsis:** Seven o'clock on the pier. Voss has the envelope, Maya has the room rate, and the player has one sentence to say about what happens next.

**Action**

- Pier 12 at seven: the water black, the cranes off, one lamp working, the festival barriers already being stacked for collection.
- Voss is standing at the end of the pier with the envelope in his coat and no umbrella, in rain he does not acknowledge.
- Maya has come because somebody had to witness it, and she is standing ten feet back with her hands in her pockets.
- Behind them, the city is doing its evening: trams, a radio, somebody's bass through concrete.

**Dialogue**

**VOSS**
    You've had a week. I've had the same week. Say the sentence.

**PLAYER**
    Which sentence?

**VOSS**
    The one that tells me what you are. Everything else is a negotiation and I've been in more of those than you've been in rooms.

**MAYA** *(from behind, not moving)*
    Don't answer the question he asked. Answer the one you came here with.

**VOSS** *(still not turning)*
    Maya. You look well. You always looked well when you were losing.

**MAYA**
    I look well when I'm not signing.

**VOSS** *(to the player)*
    The envelope is still sealed, which is either discipline or cowardice. I'll accept either. What I won't accept is a maybe.

**PLAYER**
    Then here's the sentence.

**Choice — What is the player's position going into Act 5?**

| Option | Flag | Response | Effects |
| --- | --- | --- | --- |
| Accept Crown — the catalog is his | `catalog-crown` | Voss takes the envelope back and writes a date on it. Maya walks to the end of the pier and stands there. | Money, reach, the catalog gone; Act 5 opens with everything and no room |
| Counter with the collective | `catalog-collective` | Voss listens to the whole sentence without interrupting. Then he says: "No." Maya finally takes her hands out of her pockets. | Ownership and craft; Crown freezes the station; Act 5 opens with a war |
| Take Ade's partnership | `catalog-ade` | Voss: "Ade. Of course. He'll make the numbers work and you'll be a line in them." Maya does not come any closer. | Capital and property; the block becomes a project; Act 5 opens with a partner |
| Walk with the masters | `catalog-masters` | The envelope goes into the water, which is childish, and Voss watches it go with something that is almost respect. | Independence; no distribution; Act 5 opens with the work and no machine |

**Sound:** ambience `pier-rain-night`; music `score-final-bed`; sfx `water-under-pier`, `envelope`, `distant-tram`.

**Exit:** Act 4 ends here. `catalog-*` is the position Act 5.3 inherits; `festival-*` and `dre-*` are the leverage it spends.

---

## 6. Production map

### 6.1 Scene table

| # | Scene | Chapter | Location id | Cast ids | Verb | Duration |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 4.1.1 `sc-a4-01` | 4.1 | `studio-row` | `zara-kade`, `imani-rowe` | read | 52s |
| 2 | 4.1.2 `sc-a4-02` | 4.1 | `crown-heights` | `harlan-voss`, `deuce-hamilton` | negotiate | 56s |
| 3 | 4.1.3 `sc-a4-03` | 4.1 | `old-meridian` | `nadine-rowe`, `imani-rowe` | talk | 58s |
| 4 | 4.1.4 `sc-a4-04` | 4.1 | `the-vault` | `deuce-hamilton`, `rome-castellanos` | talk | 50s |
| 5 | 4.2.1 `sc-a4-05` | 4.2 | `harborline` | `ade-okonkwo` | choose | 54s |
| 6 | 4.2.2 `sc-a4-06` | 4.2 | `the-vault` | `rome-castellanos` | negotiate | 48s |
| 7 | 4.2.3 `sc-a4-07` | 4.2 | `studio-row` | `maya-osei` | talk | 52s |
| 8 | 4.2.4 `sc-a4-08` | 4.2 | `old-meridian` | `marisol-vega`, `nadine-rowe` | speak | 60s |
| 9 | 4.2.5 `sc-a4-09` | 4.2 | `old-meridian` | `keon-mercer`, `nia-bellamy` | talk | 46s |
| 10 | 4.3.1 `sc-a4-10` | 4.3 | `harborline` | `juno-reyes`, `lena-park` | build | 50s |
| 11 | 4.3.2 `sc-a4-11` | 4.3 | `harborline` | `harlan-voss`, `zara-kade` | read | 52s |
| 12 | 4.3.3 `sc-a4-12` | 4.3 | `harborline` | `nia-bellamy`, `keon-mercer` | choose | 54s |
| 13 | 4.3.4 `sc-a4-13` | 4.3 | `harborline` | `rae-sloane`, `dee-marchetti` | choose | 52s |
| 14 | 4.3.5 `sc-a4-14` | 4.3 | `studio-row` | `maya-osei`, `otis-bram` | choose | 46s |
| 15 | 4.3.6 `sc-a4-15` | 4.3 | `the-vault` | `rome-castellanos`, `skye-adeyemi` | choose | 48s |
| 16 | 4.3.7 `sc-a4-16` | 4.3 | `old-meridian` | `marisol-vega`, `keon-mercer` | choose | 46s |
| 17 | 4.3.8 `sc-a4-17` | 4.3 | `studio-row` | `zara-kade`, `imani-rowe` | choose | 46s |
| 18 | 4.3.9 `sc-a4-18` | 4.3 | `harborline` | `nadine-rowe`, `ade-okonkwo` | choose | 48s |
| 19 | 4.3.10 `sc-a4-19` | 4.3 | `harborline` | `nia-bellamy`, `imani-rowe` | perform | 60s |
| 20 | 4.4.1 `sc-a4-20` | 4.4 | `salt-flats` | `rae-sloane`, `keon-mercer` | negotiate | 46s |
| 21 | 4.4.2 `sc-a4-21` | 4.4 | `salt-flats` | `dre-whitfield`, `rae-sloane` | choose | 44s |
| 22 | 4.4.3 `sc-a4-22` | 4.4 | `salt-flats` | `rae-sloane`, `keon-mercer` | drive | 56s |
| 23 | 4.4.4 `sc-a4-23` | 4.4 | `salt-flats` | `dre-whitfield`, `tariq-vaughn` | choose | 50s |
| 24 | 4.5.1 `sc-a4-24` | 4.5 | `crown-heights` | `harlan-voss`, `deuce-hamilton` | negotiate | 54s |
| 25 | 4.5.2 `sc-a4-25` | 4.5 | `harborline` | `ade-okonkwo`, `marisol-vega` | negotiate | 52s |
| 26 | 4.5.3 `sc-a4-26` | 4.5 | `studio-row` | `maya-osei`, `nia-bellamy` | choose | 56s |
| 27 | 4.5.4 `sc-a4-27` | 4.5 | `the-vault` | `deuce-hamilton`, `rome-castellanos` | talk | 48s |
| 28 | 4.5.5 `sc-a4-28` | 4.5 | `harborline` | `harlan-voss`, `maya-osei` | choose | 60s |

Total authored: **24m 04s** across 28 scenes. Every location id is one of the eight districts (D2); no scene has more than two cast ids; the player is always `speakerId: null`.

### 6.2 New locations and sets

| Set | District | Reuse |
| --- | --- | --- |
| The Current green room | `studio-row` | New interior, existing station exterior |
| Voss's office, eleventh floor | `crown-heights` | New set |
| Salon at closing | `old-meridian` | Existing Act 1 interior, evening dressing |
| The Vault bar / corner booth / rent office | `the-vault` | Existing interior |
| Harborline boardroom and Pier 12 | `harborline` | Existing lobby plus new boardroom and pier |
| Community hall hearing dressing | `old-meridian` | Existing hall, hearing set |
| Festival site: two stages, gate, fence screen | `harborline` | New build, largest new set in the act |
| Meridian Diner, Route 9 | `salt-flats` | Existing venue exterior; no cast record for Cass Rowan |
| Flats Pit and the straight | `salt-flats` | Existing racing geometry |
| Studio 808 control room, session dressing | `studio-row` | Existing interior |
| Studio 808 live room, day dressing | `studio-row` | Existing interior |
| The Vault DJ booth | `the-vault` | Existing interior |
| Vega Casting, upstairs room above the hall | `old-meridian` | Existing hall interior, day dressing |

No new district. Midtown is not used anywhere (D2); Crown Records' shop is not a set in Act 4, and the label is always `crown-heights`.

### 6.3 Voice and audio

- **Speaking cast:** all 19 records. Newly voiced in this act: Harlan Voss (4 scenes) and Rae Sloane (5 scenes), both silent in Act 1.
- **Ambience:** new beds for the green room, Crown office, site office, festival site, festival gate, Studio 808 live room, Vault booth, casting room, Current control room, Harborline boardroom and waterfront rain; the diner and salt dawn reuse existing beds.
- **Music:** one press bed, one capital bed, one festival bed, one rain bed, one finale bed. Everything on a stage stays diegetic; no score over the festival crowd.
- **Radio edit:** 4.1.2 uses the Act 3 record, shortened. It is a mix variant, not a new cue.

### 6.4 Props and vehicles

- The envelope (three tabs), the split paperwork with one blank line, the hall keys, the ledger, the festival laminate, the tow hook.
- Vehicles: the player's chosen ride (from `ride-*`), Rae's car, Keon's car, Tariq's tow truck. No new vehicle id is required.

---

## 7. Continuity guards

1. **The signature is read, never re-opened.** Every reference to `m3-04` is a quotation or a consequence. No scene offers the choice again.
2. **Act 5 is not pre-empted.** 4.5.5 sets a position; the ending, the epilogue and the city state remain Act 5's.
3. **No new save fields.** Ten spine flags plus one career-detail flag per career, all in `world.story.flags`; `SAVE_VERSION` stays 1.
4. **No career switch.** `careerId` is read in 4.3.3–4.3.9. The single permitted change happened before Act 3.
5. **One career scene per playthrough.** 4.3.3–4.3.9 each stage one career; a save plays only its own and the other six stay unplayed rather than being offered.
6. **No festival flag is written twice.** 4.3.3–4.3.9 write career detail; 4.3.10 writes the spine family and the marker. No scene writes both.
7. **4.4 is optional and isolated.** Its only outputs are `dre-cover` / `dre-exposed`; skipping it leaves both unset.
8. **Cass Rowan is not cast.** 4.4.1 is set in the diner with no cast record, because `cass-rowan` has none (bible §9.8). Do not add a placeholder id.

---

## 8. Deviations and open items

### 8.1 Where this screenplay departs from earlier documents

| Item | Earlier document | Act 4 | Why |
| --- | --- | --- | --- |
| Career Act 4 rooms | Career storylines stage five careers in their own rooms (executive floor, guest slot, film set, platform office, the block) | Each room is one short scene (4.3.5–4.3.9) inside an interior the act already builds, not a new set | D4 makes 4.3 the container; the decision needs a room, the room does not need a build |
| `festival-stake` | Bible §7.1: one Act 4 flag | Replaced by `festival-crown` / `-independent` / `-split` plus `festival-stake` as a marker | A boolean cannot hold three positions (D5) |
| `catalog-stance` | Bible §7.1: one Act 4/5 flag | Replaced by `catalog-crown` / `-collective` / `-ade` / `-masters` | Four positions (D5) |
| Voss and Rae | Bible §4.4: off screen in Act 1, named only | On screen from 4.1.2 and 4.3.1 | Act 4 is their act |
| Flats Invite giver | `m2-04` is given by Juno in runtime; bible §9.7 corrected | Rae runs the Flats thread; Juno is not in Act 4 | Juno's Act 4 work is the stream; Rae owns the crews |

### 8.2 Open items for the Act 5 screenplay

| Item | Needs |
| --- | --- |
| Finale flags (D6) | A `final-*` namespace; `signature-*` stays the Act 3 record |
| Ending assembly | Which axes read `festival-*`, `catalog-*`, `dre-*` and the relationship fates |
| 5.2 location variants | Six careers finish somewhere other than Studio 808 (graph CG-14) |
| Epilogue lines | `promise-*`, `home-*`, `ride-*`, `nia-*`, `keon-*` are still unimplemented; Act 5 may reference, not require, them |

### 8.3 What the chapter build must add before this is playable

1. The D1 `missionAvailable` helper, enforced in the mission-start path, with the new-save rejection test.
2. `gate9-called` / `gate9-deferred` in Act 1.5.3, and the `m1-01` read (D3).
3. The midtown removal and the `m1-03` destination correction (D2).
4. The ten Act 4 flags plus the career-detail flags, in `world.story.flags`.
5. The festival and pier sets, and Voss/Rae voice sessions.
6. Act 4's node in the mission graph as `ch-a4-01`…`ch-a4-05`, marked `implemented` only when each is playable.

---

## 9. What this document does not do

It does not add Act 4 to the game. It adds no `SCENES` row, mission, NPC placement, phone contact, audio asset or save field. It does not change `src/world/data/story.js`, the 13 missions, the seven careers, the 21 gigs, the save format or the World Lab. It does not implement any flag, and it does not settle D6.

What it does is give the chapter build a complete, scene-addressed Act 4 that starts from exactly the state the graph says Act 4 may start from, ends in exactly the position Act 5 needs, stages every career's Act 4 decision once, and puts Voss and Rae on screen without inventing a new district, a new save field or a new career.
