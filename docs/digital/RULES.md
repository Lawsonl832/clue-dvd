# Clue DVD Game (2006) — Official Rules & Board Layout Reference

> **Purpose:** Authoritative rules and spatial board-layout specification for building the **digital table** mode of the 2006 *Clue DVD Game* (Parker Brothers / Hasbro, product code `42789`, designed by Rob Daviau; UK release Oct 2005 as *Cluedo DVD Game*, US release 2006).
> **Sources:**
> - **[Hasbro Manual]** Official 2006 *Clue DVD Game* Instruction Booklet PDF (`42789-I`, © 2006 Hasbro): `https://www.hasbro.com/common/instruct/Clue_DVD.pdf` (pages 1–19, including Figures 1A & 1B and Inspector's Notebook).
> - **[Repo Docs]** `GAME_REFERENCE.md`, `CARD_SYMBOLS.md`, `src/data/game-elements.ts`, `src/data/game-constants.ts` (all 42 card names and 252 card symbols verified from physical cards, Jan 2026).
> - **[Secondary Reviews]** Cluedofan (`https://www.cluedofan.com/cmerch/advanced.html`), Tom Vasel RPGnet review (`https://www.rpg.net/reviews/archive/12/12107.phtml`), Cluepedia Wiki (`https://cluepedia.fandom.com/wiki/Clue_DVD_Game/Rules`), and BoardGameGeek (`https://boardgamegeek.com/boardgame/23263/clue-dvd-game`).
>
> Anything not directly verified from the official Hasbro manual or physical components is explicitly marked **`[UNVERIFIED]`** or **`[DIGITAL ADAPTATION NOTE]`**.

---

## 1. Core Concept & Card Deck (42 Cards)

Unlike classic *Clue* (murder, 3 categories, dice movement), the 2006 *Clue DVD Game* is a **theft** mystery across **4 categories** (**WHO**, **WHAT**, **WHERE**, **WHEN**) set at Tudor Mansion (September 1925 – May 1926) for **3–5 players** (ages 10+) [Hasbro Manual pp. 1–3].

- **Solution Space:** `10 × 11 × 11 × 10 = 12,100` combinations.
- **Total Cards:** **42** (all names verified against physical cards in `src/data/game-elements.ts` and Hasbro Manual Figure 1B, p. 5):

| Category | Count | Official Grouping (Hasbro Manual Fig. 1B, p. 5) | Cards |
|---|---:|---|---|
| **Suspects (WHO)** | 10 | **Men (5):** Colonel Mustard, Mr. Green, Professor Plum, Prince Azure, Rusty<br>**Women (5):** Mrs. White, Miss Scarlet, Mrs. Peacock, Mrs. Meadow-Brook, Lady Lavender | `S01`–`S10` *(UK: Reverend Green)* |
| **Items (WHAT)** | 11 | **Antiques (3):** Spyglass, Revolver, Rare Book<br>**Desk Items (4):** Billfold, Gold Pen, Letter Opener, Crystal Paperweight<br>**Jewelry (4):** Medal, Pocket Watch, Jade Hairpin, Scarab Brooch | `I01`–`I11` *(UK: Telescope, Wallet)* |
| **Locations (WHERE)** | 11 | **Indoor (9):** Study, Hall, Lounge, Library, Billiard Room, Dining Room, Conservatory, Ballroom, Kitchen<br>**Outdoor (2):** Fountain, Rose Garden | `L01`–`L11` *(Evidence Room is NOT a location card)* |
| **Times (WHEN)** | 10 | **Transitional (2):** Dawn, Dusk *(neither light nor dark outside)*<br>**Light / Daylight (5):** Breakfast, Late Morning, Lunch, Early Afternoon, Tea Time<br>**Dark (3):** Dinner, Night, Midnight *(after Dusk is dark)* | `T01`–`T10` |

> **Repo Discrepancy Note (`Medal` category):** On the official Hasbro Cluepad (Manual Fig. 1B, p. 5) and in the Sample Case (Manual p. 15, where "one of the Antiques" narrows What to *Revolver, Spyglass, or Rare Book*), **Medal is categorized under Jewelry** (3 Antiques, 4 Desk Items, 4 Jewelry). In `src/data/game-elements.ts`, `I04 Medal` currently has `category: "antique"` (4 Antiques, 4 Desk, 3 Jewelry). Do not alter existing V3 mystery clues' assumptions without checking `fact-harvest.ts`, but be aware of the printed Cluepad grouping if rendering category dividers.
>
> **Repo Discrepancy Note (`Dinner` light condition):** Manual Fig. 1B (p. 5) explicitly states: *"It is light outside during the times between Dawn and Dusk. After Dusk it is dark out. It is neither light nor dark outside during Dawn and Dusk."* That matches `src/data/game-elements.ts` (`Dinner = "dark"`, though `README.md` line 547 still says `Transitional`).

---

## 2. Setup & Dealing Rules

Per [Hasbro Manual pp. 4–5 (Setting Up & Fig. 1A)], [Cluedofan], and [RPGnet review]:

1. **Case File Envelope (Solution — 4 cards):**
   - Secretly remove **1 Suspect, 1 Item, 1 Location, and 1 Time** card and seal them in the Case File Envelope.
   - In the physical game, the DVD uses the Red Reader symbol system on card backs so the DVD knows the solution while players do not. In digital table mode, the server holds the 4-card solution secretly.
2. **Butler's Pantry (Remaining Item Cards — 10 cards):**
   - **Item cards are NOT dealt to players at setup.**
   - Place the remaining **10 Item cards** facedown in a shuffled stack on the **Butler's Pantry** space (SW corner of the board) [Hasbro Manual p. 4 Fig. 1A; Cluedofan].
   - Players start with **0 Item cards** in hand; Item cards enter play during the game via *Summon the Butler* (drawn into a player's hand) and *DVD Events* (placed facedown in Locations for *Look at an Item Card*).
3. **Player Hands & Evidence Room Leftovers (Remaining 28 cards):**
   - Shuffle the remaining **28 non-item cards** (`9 Suspects + 10 Locations + 9 Times`) together into a single deck and deal them **evenly** to all players [Hasbro Manual p. 4 Fig. 1A: *"Your hand could have a Suspect, a Location, or a Time."*; RPGnet review].
   - Any **leftover cards** that cannot be dealt evenly are placed **face-up in the Evidence Room** (center of the board), where they are public knowledge visible to all players at any time [Hasbro Manual p. 5; RPGnet review; `GAME_REFERENCE.md`].

| Players | Cards per Player | Leftover Cards (Face-Up in Evidence Room) | Notes |
|---:|---:|---:|---|
| 3 | 9 | 1 | Official supported count (`9×3 + 1 = 28`) |
| 4 | 7 | 0 | Official supported count (`7×4 + 0 = 28`) |
| 5 | 5 | 3 | Official supported count (`5×5 + 3 = 28`; confirmed by Sample Case p. 12 dealing 5 cards) |
| 2 *(extension)* | 11 *(or 14)* | 6 *(or 0)* | `[DIGITAL ADAPTATION NOTE]` Not officially supported on DVD; community 2-player variant places 6 cards face-up in Evidence Room and deals 11 each (or deals 14 each). |
| 6 *(extension)* | 4 | 4 | `[DIGITAL ADAPTATION NOTE]` Not officially supported on DVD (`4×6 + 4 = 28`). |

4. **Starting Pawn Placement & Turn Order:**
   - All active player pawns start inside the **Evidence Room** (center of board) [Hasbro Manual p. 4 Fig. 1A, p. 5].
   - On the original DVD, the DVD assigns which suspect pawns are used and selects the starting player; play then proceeds **clockwise** [Hasbro Manual p. 6]. In digital table mode, players choose their suspect in the lobby and turn order proceeds clockwise around the seat list.
5. **Initial Padlocks (Optional Case Setup):**
   - Up to **4 plastic padlocks** may be placed on specific doors/walkways or Secret Passages during setup as directed by the case (e.g., locking the 3 exits to the outdoor grounds in Case 1) [Hasbro Manual p. 6; Cluedofan].
   - Locked paths cannot be crossed until Inspector Brown announces they are unlocked.

---

## 3. Turn Structure

On every turn, a player performs **exactly two steps** in order [Hasbro Manual p. 6]:

1. **Step 1 — Move to an adjacent Location** *(mandatory)*
2. **Step 2 — Take ONE action:**
   - **2A. Make a Suggestion** *(any Location except Evidence Room)*
   - **2B. Summon the Butler** *(any Location except Evidence Room, once Ashe is on duty)*
   - **2C. Look at an Item Card** *(only in a Location that currently has a facedown Item card)*
   - **2D. Read an Inspector's Note** *(any Location except Evidence Room, once at least one note is available)*
   - **2E. Make an Accusation** *(ONLY in the Evidence Room — and MANDATORY if you moved into the Evidence Room on your turn)*

At the start of a case, not all Step 2 actions are available immediately; options unlock as the game progresses (e.g., once Ashe comes on duty, Inspector Brown posts notes, or Item cards are placed in rooms) [Hasbro Manual p. 6].

---

## 4. Movement Rules

Per [Hasbro Manual p. 6]:

- **No dice.** Movement is strictly **room-to-room** (1 hop per turn).
- **Mandatory movement:** The first thing you **must** do on your turn is move your pawn to an adjacent Location. You may **not** stay in your current Location and take a Step 2 action without moving.
- **What counts as adjacent:**
  1. Two Locations connected directly by an **unlocked walkway** (interior bridge or exterior stone path).
  2. Two corner Rooms connected by an **unlocked Secret Passage**:
     - **Study ↔ Kitchen** (NW ↔ SE)
     - **Lounge ↔ Conservatory** (NE ↔ SW)
- **Pawn occupancy:** Multiple pawns may occupy the same Location simultaneously (all pawns begin together in the Evidence Room; there is no per-room pawn limit).
- **Locked doors & passages:** If a walkway or Secret Passage has a **Padlock**, no player may move through it until unlocked by an Inspector Brown announcement [Hasbro Manual p. 6].
- **Entering the Evidence Room:**
  - If you **voluntarily move** into the Evidence Room on your turn, your **only** allowed Step 2 action is **2E. Make an Accusation** [Hasbro Manual p. 9].
  - **Exception (forced movement):** *"If you don't move into the Evidence Room but are instead moved there by instruction from the DVD, you do not have to make an Accusation. On your next turn, simply move out, move to an adjacent Location, and continue your turn."* [Hasbro Manual p. 10].
  - At the very start of the game, all pawns begin in the Evidence Room and move out to any adjacent Location on their first turn.
- **No pawn pulling on suggestions:** Unlike classic *Clue*, naming a suspect in a Suggestion does **NOT** move that suspect's pawn to your Location [Hasbro Manual p. 7].
- **Secret Passage DVD Event:** On the physical DVD, taking a Secret Passage requires selecting `TAKE A SECRET PASSAGE` on the DVD [Hasbro Manual p. 6]. Secondary reviews [RPGnet; BGG] confirm the DVD resolves whether the passage traversal succeeds cleanly or triggers a hazard/event (such as encountering a locked passage, getting redirected, or being sent to the Evidence Room).
  - `[UNVERIFIED]` The exact catalog and probability table of all DVD Secret Passage outcomes is stored on the disc and not printed in the manual.
  - `[DIGITAL ADAPTATION NOTE]` For digital table v1, Secret Passages can either move deterministically between corner pairs (Study ↔ Kitchen, Lounge ↔ Conservatory) unless padlocked, or optionally trigger an atmospheric cutscene/event.

---

## 5. Suggestions & Disproof Order (Action 2A)

Per [Hasbro Manual pp. 6–7]:

- **Where allowed:** Any of the 11 playable Locations (**never** in the Evidence Room).
- **What you name:** Name **THREE (not four)** categories that you think might be in the Case File Envelope. **You choose which 3 of the 4 categories to name** (omitting 1):
  - Suspect + Item + Location *(omit Time)*
  - Suspect + Item + Time *(omit Location)*
  - Item + Location + Time *(omit Suspect)*
  - Suspect + Location + Time *(omit Item)*
- **Location restriction (the ONLY restriction):** **If** you choose to include a Location in your 3-card suggestion, it **must be the Location your pawn is currently in** [Hasbro Manual p. 7]. If you omit Location (naming Suspect + Item + Time), you may still make that suggestion from any non-Evidence-Room location.
- **No pawn teleportation:** Naming a Suspect does NOT move their pawn [Hasbro Manual p. 7].
- **Disproof order — CLOCKWISE (immediate left first):**
  1. Checking begins with the player to the suggester's **immediate left** (next player in clockwise turn order) [Hasbro Manual p. 7]. *(Note: Tom Vasel's RPGnet review erroneously wrote "right"; the official Hasbro manual explicitly specifies "immediate left" and "passes to the next player on your left".)*
  2. That player inspects their private hand (which may include Suspect, Location, Time, and any Item cards acquired from Ashe) for any of the 3 named cards.
  3. **If they have 1 matching card:** They **must** show it privately to the suggester **and only the suggester**.
  4. **If they have 2 or 3 matching cards:** They **choose ONE (and only one)** matching card to show privately to the suggester.
  5. **If they have 0 matching cards:** They pass (publicly declaring they cannot disprove), and the opportunity passes to the **next player to the left**, continuing clockwise around the table.
  6. **Stop on first disproof:** As soon as **one** player shows 1 card, no other players check or show cards, and the suggester's **turn ends** [Hasbro Manual p. 7].
  7. **No one can disprove:** If every other player passes without showing a card, no card is shown and the suggester's **turn ends**.
- **Public vs. private information:**
  - **Public:** Who suggested which 3 cards, which players passed (could not disprove), and **which player** showed a card.
  - **Private (suggester + disprover only):** **Which specific card** was shown.
- **Edge cases `[UNVERIFIED / DIGITAL ADAPTATION NOTE]`:**
  - The manual does not explicitly forbid naming a card already in your own hand or face-up in the Evidence Room (bluffing is a standard Clue tactic and is permitted).
  - Can an **eliminated player** (who ran out of cards) still disprove? No — an eliminated player had to turn in **all** cards in their hand face-up into the Evidence Room [Hasbro Manual p. 10], so they hold 0 cards and can never disprove.

---

## 6. Ashe the Butler, Item Cards, Inspector's Notes & Observation Moments

### 6.1 Summon the Butler — Ashe (Action 2B)
Per [Hasbro Manual p. 8]:
- **Where/When allowed:** Any Location except the Evidence Room, once Ashe has come on duty.
- **Public testimony:** Ashe delivers a clue he has seen or heard. **ALL players** hear/see Ashe's clue. **All Butler clues are 100% true** (though some only become clear when combined with other clues; clues are not necessarily in chronological order) [Hasbro Manual pp. 8, 10].
- **Private Item card reward:** In exchange for summoning Ashe, the active player draws the **top facedown Item card from the Butler's Pantry** and adds it **privately to their hand** (do not show anyone) [Hasbro Manual p. 8].
- **Finite supply `[UNVERIFIED / DIGITAL ADAPTATION NOTE]`:** There are 10 Item cards in the Butler's Pantry at setup, and some may be placed into Locations by Inspector Brown during DVD Events. The printed manual does not state whether summoning Ashe is still allowed after the Butler's Pantry runs out of cards (or whether each case has a fixed number of Butler clues matching or fewer than the Pantry cards). In this app's V3 engine, a case generates **10 Butler clues** (`src/services/clue-scheduler.ts`). In digital table mode, handle empty Butler's Pantry cleanly (e.g., if Butler clues remain when Pantry is empty, deliver clue with no item card draw — or ensure Pantry draws + room placements stay bounded by the 10 cards).

### 6.2 Look at an Item Card & Observation Challenge (Action 2C)
Per [Hasbro Manual p. 8]:
- **How Item cards reach Locations:** Periodically, a DVD Event announces that Inspector Brown found a missing Item at a specific Location. Take the top facedown Item card from the **Butler's Pantry** and place it **facedown** in that Location on the board.
  - *Important rule note:* Where an Item card is placed during the game has **no bearing** on where the crime occurred [Hasbro Manual p. 10].
- **Triggering the action:** On your turn, if you move into a Location containing a facedown Item card, you may choose **2C. Look at an Item Card** (instead of suggesting/summoning/reading).
- **Inspector's Challenge (Observation Moment):** The DVD presents a short detective challenge — secondary sources [RPGnet; BGG 2026] confirm these are brief **visual observation / memory tests** (e.g., viewing a room scene briefly and answering a detail question).
  - **Success:** The player **privately views** the facedown Item card in that Location, marks it off on their Cluepad, and **replaces it facedown in that Location** (**do NOT add it to your hand!**) [Hasbro Manual p. 8]. Other players may visit that Location on later turns and also attempt to view the same card. (The circles next to Locations on the printed Cluepad exist specifically to track which rooms' facedown Item cards you have already inspected [Manual p. 5 Fig. 1B].)
  - **Failure:** The player does **not** get to see the card, and their **turn ends** immediately [Hasbro Manual p. 8].
  - `[UNVERIFIED]` Exact set of observation mini-game templates on the 2006 DVD disc is not documented in the manual.
  - `[DIGITAL ADAPTATION NOTE]` If digital table mode uses V3's 10 Butler clues + 2 Inspector Notes without mini-game video assets, Inspector's Observation Challenges can either be lightweight text/visual spot-the-detail challenges or optional/skipped in v1 while keeping all 10 Item cards in the Butler's Pantry for Ashe summons.

### 6.3 Read an Inspector's Note (Action 2D)
Per [Hasbro Manual p. 9]:
- **Where/When allowed:** Any Location except the Evidence Room, once Inspector Brown announces that one or more notes are available.
- **Private reveal:** The active player selects which available note to read (if more than one has been unlocked) and reads it **privately** (originally by decoding the note's key number with the Red Reader and looking it up in the 50-entry Inspector's Notebook on Manual pp. 16–18).
- **Re-reading:** Once you have read a note, you may take notes and return to view it again later [Hasbro Manual p. 9]. Other players do **not** automatically see the note; they must spend their own turn's action to read it (or deduce without it).
- **Truthfulness:** All Inspector's Notes are **100% true** [Hasbro Manual p. 10].

### 6.4 DVD Events / Interruptions
Per [Hasbro Manual p. 10] and [Cluedofan; RPGnet; BGG]:
- **Timing rule:** When an interruption/event triggers, **always finish the current player's turn first**, then resolve the event **between turns** (never mid-turn) [Hasbro Manual p. 10].
- **Verified event effects from Manual & Reviews:**
  1. **Unlocking doors/passages:** Inspector Brown announces padlocked doors or Secret Passages are now unlocked [Manual p. 6].
  2. **Ashe comes on duty / Inspector writes a Note:** Unlocks actions `2B` and `2D` [Manual pp. 6, 8, 9].
  3. **Item placed in a room:** Moves top Item card from Butler's Pantry facedown into a named Location [Manual p. 8].
  4. **Forced card surrender (escalation clock):** Players are instructed to turn a card from their hand face-up into the **Evidence Room** (public), increasing information speed as the game progresses [Manual p. 5; Cluedofan; BGG 2026].
  5. **Forced pawn relocation:** Moves a pawn to the Evidence Room (does NOT force an accusation on arrival) [Manual p. 10].
- `[UNVERIFIED]` Exact turn/timer intervals for DVD Event interruptions are controlled by the disc's internal timer and are not listed in the manual.

---

## 7. Accusations, Penalties & Winning (Action 2E)

Per [Hasbro Manual pp. 9–10]:

1. **Location requirement:** You may **only** make an Accusation in the **Evidence Room**, and if you voluntarily move into the Evidence Room on your turn, you **must** make an Accusation.
2. **Secret 4-part submission:** Privately submit all **4** selections (**WHO**, **WHAT**, **WHERE**, **WHEN**) so other players cannot see what you guessed (originally via Red Reader letter-cursor on TV; in digital mode, submitted privately on the player's phone).
3. **Inspector Brown's feedback:** Inspector Brown announces **how many of the 4 selections are correct** (`0`, `1`, `2`, `3`, or `4`) — **NOT** which specific ones [Hasbro Manual p. 10].
   - `[UNVERIFIED]` Whether Inspector Brown announces the exact count (`"2 of 4 correct"`) **publicly** to all players or only to the accuser: the DVD plays Inspector Brown's voice/screen aloud on the TV, so all players hear how many were right (and also see how many penalty cards are surrendered), while **none** of the other players know *which* 4 cards were guessed.
4. **If all 4 are correct (Winning):**
   - The accuser **wins immediately**!
   - Inspector Brown summarizes the solution and players verify the Case File Envelope [Hasbro Manual p. 10].
5. **If fewer than 4 are correct (Penalty — NOT instant elimination!):**
   - You stay in the game, **but** you must turn in **1 card face-up into the Evidence Room for each selection you got wrong** (`1` wrong = 1 card, `2` wrong = 2 cards, `3` wrong = 3 cards, `4` wrong = 4 cards). Those cards become permanent public knowledge [Hasbro Manual pp. 5, 10].
   - **Important Manual Wording Discrepancy (`Item card` vs. `any card in hand`):**
     - Manual p. 10 sentence 1 reads verbatim: *"If you missed some, you are still in the game but you must turn in **one Item card** into the Evidence Room for each selection you got wrong. Be very careful when making accusations; losing some of your cards will help the other players."*
     - The immediately following paragraph (**Running Out of Cards**) reads verbatim: *"If, at any time, you have to turn in **more cards then [sic] you have in your hand**, you are out of the game. You must turn in **all of the cards in your hand**."*
     - Because players start with **0 Item cards** and rarely hold 3–4 Item cards, the word "Item" in sentence 1 conflicts with the next two sentences and with player reports (e.g., RPGnet: *"surrender some cards to the evidence room"*).
     - `[DIGITAL ADAPTATION NOTE]` For digital table mode, **allow the accuser to surrender any card(s) from their hand** (1 card per wrong category), matching the "more cards than you have in your hand" rule and preventing accidental instant elimination when a player has 0 Item cards.
6. **Running Out of Cards (Elimination):**
   - If any penalty (wrong accusation or event) requires turning in **more cards than you currently hold in your hand**, you must turn in **all cards remaining in your hand** face-up into the Evidence Room and you are **out of the game** [Hasbro Manual p. 10].
   - *Exact boundary wording:* Strictly `"more cards than you have in your hand"` — e.g., holding 2 cards and owing 3 eliminates you (all 2 turned in); holding 2 cards and owing 2 leaves you with 0 cards and still in until you owe another card. (If all players are eliminated, the thief escapes and nobody wins.)

### Note on "The General Case" Mode (Manual p. 11)
The original DVD also included a randomized **General Case** mode where the DVD didn't know the solution: Item cards were unused (stolen item known), Ashe was off-duty, and wrong accusations caused classic instant elimination after peeking in the envelope. Because our web app's AI engine **knows the solution** for every mystery (including unlimited AI cases and the Developer Test Case), **all digital-table games follow the full 4-category Case File rules** above, not the stripped-down General Case rules.

---

## 8. Board Layout & Adjacency Graph (Verified from Official 2006 Board)

> **Verification:** Directly verified from **Figure 1A** of the official 2006 Hasbro Instruction Manual (`Clue_DVD.pdf`, page 4, inspected at high resolution) and cross-checked with **Figure 1B** wing text (page 5) and Cluedofan's "3 exits to the outside of the house" note.
> **Copyright note:** Use the topology, relative positions, wings, and connections below to draw an **original** Tudor Mansion floor plan — do **not** copy Hasbro artwork.

### 8.1 Compass & Overall Spatial Arrangement

- **Compass Rose** sits in the **NW (top-left)** corner of the board: **North = Top**, **South = Bottom**, **West = Left**, **East = Right**.
- The **mansion building** forms a rectangular perimeter of **9 indoor rooms** arranged around a central **Evidence Room**, surrounded by green estate grounds.
- **2 outdoor locations** sit on the exterior perimeter grounds: **Fountain** on the **East** lawn and **Rose Garden** on the **South** lawn, linked by a continuous exterior stone garden path.
- The **Butler's Pantry** (stack of 10 facedown Item cards — NOT a walkable location) sits in the **SW (bottom-left)** corner of the grounds beside the Conservatory.
- Note on asymmetry of the West vs. East wings:
  - The **West wing** has **4 indoor rooms** stacked top-to-bottom (`Study`, `Library`, `Billiard Room`, `Conservatory`), so `Library` and `Billiard Room` split the middle-west edge.
  - The **East wing** has **3 indoor rooms** stacked top-to-bottom (`Lounge`, `Dining Room`, `Kitchen`), so `Dining Room` is a larger single room spanning the middle-east edge.

### 8.2 Relative Grid Map (Schematic Topology — North at Top)

```text
    [Compass: N=Up]          (Front Steps — Outdoor Path east to Fountain)
                                        │
       ┌──────────────┐     ┌───────────┴──────────┐     ┌──────────────┐
       │    STUDY     │─────│         HALL         │─────│    LOUNGE    │──┐
       │  (NW corner) │     │      (N center)      │     │  (NE corner) │  │ (Outdoor
       │  [SP→Kitchen]│     └──────────┬───────────┘     │[SP→Conserv.] │  │  stone
       └──────┬───────┘                │                 └──────┬───────┘  │  path)
              │                        │                        │          │
       ┌──────┴───────┐                │                        │          ▼
       │   LIBRARY    │────────┐       │                        │     ╭──────────╮
       │ (Upper West) │        ▼       ▼                        │     │ FOUNTAIN │
       └──────┬───────┘    ┌───────────────┐             ┌──────┴───────┐ (East  │
              │            │ EVIDENCE ROOM │─────────────│ DINING ROOM  │──out)  │
       ┌──────┴───────┐    │ (Center Hub)  │             │   (East)     │  │     │
       │ BILLIARD RM  │────┤  Start & Acc. │             └──────┬───────┘  ╰──┬──╯
       │ (Lower West) │    └───────┬───────┘                    │             │ (Outdoor
       └──────┬───────┘            │                            │             │  stone
              │                    │                            │             │  path)
       ┌──────┴───────┐     ┌──────┴───────┐             ┌──────┴───────┐     │
       │ CONSERVATORY │─────│   BALLROOM   │─────────────│   KITCHEN    │     │
       │  (SW corner) │     │  (S center)  │             │  (SE corner) │     │
       │ [SP→Lounge]  │     └──────────────┘             │  [SP→Study]  │     │
       └──────┬───────┘                                  └──────────────┘     │
   [Butler's  │                                                               │
    Pantry]   │ (Outdoor stone path)    ╭─────────────╮ (Outdoor stone path)  │
              └─────────────────────────│ ROSE GARDEN │───────────────────────┘
                                        │ (South out) │
                                        ╰─────────────╯
```

### 8.3 Exact Room Coordinates (Normalized `0.0–1.0` Reference Grid for Original Board Art)

Suggested normalized `(x, y)` center coordinates (`x: 0 = West → 1 = East`, `y: 0 = North → 1 = South`) matching the relative proportions of the 2006 floor plan (suitable for a 16:9 Apple TV canvas or responsive web view):

| ID | Name | Type | Wing(s) (Official Fig. 1B) | Approx. Position `(x, y)` | Relative Size | Secret Passage |
|---|---|---|---|---|---|---|
| `L09` | **Study** | Indoor | North, West | `(0.22, 0.20)` | Corner medium | ↔ Kitchen (`L04`) |
| `L01` | **Hall** | Indoor | North | `(0.48, 0.20)` | Center-N medium | — |
| `L02` | **Lounge** | Indoor | North, East | `(0.74, 0.20)` | Corner medium | ↔ Conservatory (`L06`) |
| `L08` | **Library** | Indoor | West | `(0.22, 0.40)` | Mid-W compact | — |
| `L07` | **Billiard Room** | Indoor | West | `(0.22, 0.60)` | Mid-W compact | — |
| `SPECIAL01` | **Evidence Room** | Special (Center) | Center *(not a theft loc.)* | `(0.48, 0.50)` | Central hub | — |
| `L03` | **Dining Room** | Indoor | East | `(0.74, 0.50)` | Mid-E large | — |
| `L06` | **Conservatory** | Indoor | South, West | `(0.22, 0.80)` | Corner medium | ↔ Lounge (`L02`) |
| `L05` | **Ballroom** | Indoor | South | `(0.48, 0.80)` | Center-S wide | — |
| `L04` | **Kitchen** | Indoor | South, East | `(0.74, 0.80)` | Corner medium | ↔ Study (`L09`) |
| `L11` | **Fountain** | Outdoor | Outside *(East grounds)* | `(0.91, 0.46)` | Circular garden node | — |
| `L10` | **Rose Garden** | Outdoor | Outside *(South grounds)* | `(0.56, 0.93)` | Circular garden node | — |
| *(prop)* | **Butler's Pantry** | Card stack *(not a room)* | Outside *(SW corner)* | `(0.08, 0.88)` | Card deck area | — |

### 8.4 Complete Verified Adjacency List (18 Walkways + 2 Secret Passages)

Every undirected connection verified directly from Figure 1A (Hasbro Manual p. 4):

| Location (`ID`) | Walkway-Adjacent Locations | Secret Passage | Total Neighbors |
|---|---|---|---|
| **Evidence Room** (`SPECIAL01`) | Hall, Dining Room, Ballroom, Billiard Room, Library | — | 5 |
| **Study** (`L09`) | Hall, Library | **Kitchen** | 2 + 1 SP |
| **Hall** (`L01`) | Study, Lounge, Evidence Room, **Fountain** *(exterior north path)* | — | 4 |
| **Lounge** (`L02`) | Hall, Dining Room | **Conservatory** | 2 + 1 SP |
| **Library** (`L08`) | Study, Evidence Room, Billiard Room | — | 3 |
| **Billiard Room** (`L07`) | Library, Evidence Room, Conservatory | — | 3 |
| **Dining Room** (`L03`) | Lounge, Evidence Room, Kitchen, **Fountain** *(exterior east exit)* | — | 4 |
| **Conservatory** (`L06`) | Billiard Room, Ballroom, **Rose Garden** *(exterior south path)* | **Lounge** | 3 + 1 SP |
| **Ballroom** (`L05`) | Conservatory, Evidence Room, Kitchen | — | 3 |
| **Kitchen** (`L04`) | Dining Room, Ballroom | **Study** | 2 + 1 SP |
| **Fountain** (`L11`) | **Hall** *(north path)*, **Dining Room** *(west exit)*, **Rose Garden** *(SE path)* | — | 3 |
| **Rose Garden** (`L10`) | **Conservatory** *(SW path)*, **Fountain** *(SE path)* | — | 2 |

#### Verification Summary of the 3 Mansion Exits to Outside
1. **Hall ↔ Fountain:** Grand north front steps exit onto the exterior stone path curving east around the Lounge directly to the Fountain.
2. **Dining Room ↔ Fountain:** Upper-east exterior door exits directly across the grass onto the west side of the Fountain.
3. **Conservatory ↔ Rose Garden:** South exterior door exits onto the exterior stone path curving east into the Rose Garden.
*(Ballroom, Kitchen, Lounge, Study, Library, and Billiard Room all have exterior windows only — no direct exterior doors.)*

> **Important Repo Note:** The `adjacentRooms` arrays in `src/data/game-elements.ts` (lines 248–359) are explicitly marked in that file's header as `INFERRED FOR AI GENERATION (not from physical cards)`. They differ from the real 2006 board in several places (e.g., they omit the Evidence Room, connect Fountain to Kitchen instead of Hall & Dining Room, and connect Hall directly to Library and Dining Room). **The digital table engine should use the verified adjacency table in §8.4 above**, not the inferred `adjacentRooms` in `game-elements.ts`.

### 8.5 Wing Membership Reference (for Clues Mentioning Wings)

Per [Hasbro Manual p. 5 Fig. 1B] (*"Some rooms are in two wings, such as the Study, which is in both the North and West wings"*) and [Sample Case p. 15]:

- **North Wing (3):** Study, Hall, Lounge
- **East Wing (3):** Lounge, Dining Room, Kitchen
- **South Wing (3):** Conservatory, Ballroom, Kitchen
- **West Wing (4):** Study, Library, Billiard Room, Conservatory
- **Outside (2):** Fountain, Rose Garden
- **Indoor (9):** All 9 rooms above (excluding Evidence Room, which is never the theft location)

---

## 9. Summary of Unverified / Open Engine Decisions

| Topic | Official Manual Status | Recommendation for Digital Table |
|---|---|---|
| Wrong accusation penalty card type | Manual p. 10 says `"one Item card"` in sentence 1, then `"more cards than you have in your hand"` in sentence 3 | Allow surrendering **any card from hand** (1 per wrong category) so players with 0 Item cards aren't unfairly eliminated. |
| Secret Passage random events | Manual p. 6 says press `TAKE A SECRET PASSAGE` on DVD; exact outcome table `[UNVERIFIED]` | Allow clean traversal (blocked only if padlocked); optionally add flavor cutscene/hazard toggle later. |
| Observation Challenge mini-games | Manual p. 8 describes Inspector's Challenge for facedown room Item cards; exact disc puzzles `[UNVERIFIED]` | For v1 digital table, either deal Item cards via Ashe summons only, or add a lightweight digital observation prompt when items are placed in rooms. |
| Butler summon when Pantry is empty | Not stated in manual `[UNVERIFIED]` | Allow summoning Ashe as long as unread Butler clues remain; grant an Item card only while Pantry has cards left. |
| Forced Evidence Room card turns (DVD Events) | Confirmed in Manual p. 5 & reviews; exact cadence `[UNVERIFIED]` | Optional timed/turn-based escalation event if desired; not required for core turn loop. |
| 2-player / 6-player dealing | Official box is 3–5 players | Follow §2 table (`28` non-item cards dealt evenly, remainder face-up in Evidence Room; optional 6 public cards for 2 players). |
