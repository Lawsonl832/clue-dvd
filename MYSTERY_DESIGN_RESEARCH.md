# Mystery Design Research — Where V3.1 Should Go Next

> Research note for the post-scene-packet engine. Read [AI_ENGINE.md](AI_ENGINE.md)
> first for the active architecture and invariants. This document separates
> conclusions that informed the current implementation from experiments that
> should wait for human playtesting.

## Executive conclusion

The next leap is not more occasion adjectives, longer clues, or an AI choosing
from an unstructured pile of 60–80 facts. Strong mystery games make deduction
itself the story: a player connects a statement to a lived scene, an object, or
another person's conduct and experiences one meaningful change in
understanding.

V3.1 now supplies the right foundation:

- deterministic truth and exact printed times;
- answer-blind selection and prose rendering;
- complete fair-play candidate checks;
- evolving-scene packets and recurring story threads;
- comparison of up to five complete, playable world/slate candidates before
  any model call;
- restrained Inspector notes with measured impact limits;
- no forced theme chores or decorative parentheticals.

The current branch should be manually tested before adding another mechanism.
If it still feels flat, the highest-value next phase is **relationship-driven
thought paths**: two or three clues that become more meaningful together, with
the player—not the narration—performing the final inference.

## What the research says

### 1. The player's deduction must be the gameplay

The designers of *The Case of the Golden Idol* describe each scenario as
having to satisfy four things at once: advance the larger story, work as an
individual mystery, provide a satisfying puzzle, and obey real-world logic.
They removed incidental lived-in detail when it overloaded memory, retaining
only information necessary to solve the case or create an interesting
misdirection. They also used a “thought path” to model intermediate
discoveries—one fact opens the way to a second inference—and repeatedly blind
tested because an author who knows the answer cannot judge difficulty
reliably.

**Engine consequence:** schedule connected packages, not ten individually
attractive facts. A clue should often do one of three jobs in a trail:

1. establish a scene, claim, object state, or relationship;
2. complicate or recontextualize it elsewhere;
3. leave a fair implication for the players to draw.

The current scene packet and whole-slate scorer are the first implementation
of this principle. They should be judged in play before expanding the system.

### 2. Character motives and relationships create honest red herrings

*ClueGen* generates character goals, histories, and relationships before the
crime. Characters alter or omit testimony for human reasons, including
loyalty, while innocent histories supply suspicious material unrelated to the
crime. In its playtests, players particularly enjoyed mapping relationships
and reasoning about who would protect whom; repetitive generic dialogue hurt
believability.

**Engine consequence:** the eventual deception upgrade should not add a
generic quota of lies. It should deterministically generate a small
relationship web and let goals produce testimony:

- a favor owed;
- embarrassment someone wants hidden;
- loyalty to another guest;
- rivalry over the occasion;
- an innocent private errand;
- a motive belonging to someone whose physical alibi later clears them.

The same testimony wrapper must still carry truths and falsehoods, and none of
this may be guaranteed to land on the culprit.

### 3. Fragmented clues need visible relationships, not extra wording

The 2025 *ClueCart* study found that people reconstructing fragmented game
stories struggle most with cognitive load and with recalling how clues relate.
Participants organized evidence not only by chronology but by character and
location, and the tool improved reconstruction by exposing links, clusters,
keywords, and related clues. Its clue taxonomy spans character, location,
artifact, environment, text, dialogue, and event/achievement perspectives.

**Engine consequence:** theme repetition is not cohesion. Cohesion comes from
recognizable links across different evidence surfaces:

- testimony ↔ physical object;
- person ↔ recurring room;
- group scene ↔ later departure;
- claimed errand ↔ another witness's observation;
- motive ↔ an alibi that clears the motivated suspect;
- vague label ↔ a later exact-time key.

For future online play, the player's notebook should be able to group clues by
person, place, object, and story thread. The private `sceneThreadKey` and
`activityKey` are useful seeds for that interface, but the UI should never
display a hidden inference or tell the player what conclusion to draw.

### 4. Difficulty is not the same as density

MIT Mystery Hunt puzzle-writing guidance warns that excess information and
unclear relevance produce “guess what the author is thinking,” not satisfying
difficulty. It recommends removing extraneous material, making non-central
steps clear, providing progress checkpoints, and designing around one primary
“aha.” It also treats independent blind testsolving as essential.

**Engine consequence:** a ten-clue mystery should usually aim for one central
reconstruction insight, not ten tiny riddles. Parenthetical flavor, repeated
occasion nouns, and vague times without a key all raise reading cost without
creating deduction. A time cipher can be excellent, but only as one explicit,
machine-tracked thought path.

### 5. Ambiguity works when the underlying story is concrete

Sam Barlow describes *Her Story* as relying on subtext, nonlinear discovery,
and the player's imagination to connect fragments. The ambiguity is powerful
because the source testimony is specific and characterful; a later discovery
can make earlier material look different. It is not ambiguity created by
imprecise evidence.

**Engine consequence:** facts should stay exact while their significance can
remain uncertain. “Tea Time” is evidence. Whether a hurried departure was an
innocent costume repair or an opportunity is interpretation. The engine should
withhold the conclusion, not blur the underlying time or movement.

### 6. Clear goals and delayed confirmation preserve player ownership

Lucas Pope's *Return of the Obra Dinn* development archive records player
responses praising its clear goal, self-contained bookends, nonlinear
timeline, logical observations, freedom of pacing, and deductions that unlock
an “avalanche” of later conclusions. Players also valued being able to revisit
evidence and debated the balance between useful progress confirmation and
confirmation that arrives before they have reasoned something through.

**Engine consequence:** Inspector notes should be small cross-checks, not
mini-solutions. The new marginal-impact caps support this. In a future digital
mode, confirmation should occur on a small bundle of deductions or at the end
of the accusation, not after every card elimination.

### 7. A mystery needs a human dramatic engine beyond clue collection

Rian Johnson repeatedly describes the best whodunnits as having a character or
emotional engine beyond the mechanical gathering of clues. The puzzle can be
constructed precisely, but relationships, social tension, and something the
audience cares about carry the middle of the story.

**Engine consequence:** the occasion is a container, not the story. A durable
case needs one social tension that affects several people: a disputed role in
the performance, a donor's broken promise, an inheritance rumor, professional
jealousy, or a threatened disclosure. The tension should generate different
behaviors rather than appear as flavor text in every clue.

## Recommended experiment order

Do not implement all of these together. Each phase should earn its place in a
blind playtest.

### Experiment A — Thought-path bundles (recommended next)

Extend the current scene-thread material into 4–6 answer-blind candidate paths
per simulated world. A path contains two or three compatible facts, such as:

- **setup:** Scarlet, Green, and Plum rehearse in the Lounge at Tea Time;
- **disturbance:** Plum says at Dinner that he left to retrieve a prop;
- **cross-check:** the prop was already in the Lounge at Dinner.

The third fact does not announce that Plum lied or stole anything. It changes
how the player reads the second fact. A different case can use the same
mechanical path with a truthful explanation, preserving anti-meta symmetry.

Selection rules:

- build and validate paths in deterministic code;
- keep exact `factKillsCell` semantics for every component;
- require no particular path shape or clue position;
- score complete slates for one strong path and one or two lighter callbacks;
- cap any single path at three Butler clues;
- let physical cards retain the final distinction;
- never tell the answer-blind renderer which interpretation is correct.

This is a deeper version of the existing `sceneThreadKey`, scene packet, and
portfolio work—not a new prompt layer.

### Experiment B — One keyed-time chain

Restore vague occasion time only as a real two-piece cipher:

- clue A: an event happened “when the pledges were sealed”;
- clue B: independently establishes that pledge sealing happened at Tea Time.

Both facts must be selected together. The alias has one exact `timeId`; the
first clue licenses only the alias and the second licenses the printed time.
The verifier must assert that every public alias has exactly one public key.
Use at most one keyed alias per case so the device produces an “aha” instead of
decoding work.

### Experiment C — Relationship-driven testimony

Add a small deterministic social graph with one central tension and several
private goals. Harvest testimony and omissions from it. Preserve these rules:

- an innocent may lie for another person;
- a culprit may tell the truth about an unrelated thread;
- a motive is suspicion, never proof;
- no mandatory lie/contradiction pair;
- false and true claims share wrappers and prose treatment;
- relationship richness is sampled independently of the answer.

### Experiment D — Reconstruction at accusation

For the later online version, ask one or two optional reconstruction questions
after WHO/WHAT/WHERE/WHEN but before the closing:

- Why did a named guest mislead Ashe?
- Which event created the opportunity?
- Which two clues belong to the same scene?

These answers should affect score or epilogue detail, not invalidate a correct
physical-card accusation. This tests whether the story was genuinely
reconstructable and gives the player ownership of the narrative solution.

### Experiment E — Player-chosen leads for online play

Once the physical board and cards are digitized, consider replacing the fixed
linear reveal order with a small lead map inspired by *Sherlock Holmes:
Consulting Detective*:

- choose a person, room, or object thread to pursue;
- reveal a validated fragment from that thread;
- let different routes expose the same essential inference;
- preserve a finite investigation budget or scoring cost;
- finish with the same accusation and story reconstruction.

This is a future game mode, not a safe change to the current physical-game
companion flow.

## Directions not recommended yet

- **Do not switch to only alibis, motives, opportunities, and red herrings.**
  Those are useful story roles, but a whole game of labeled suspicion becomes
  another repetitive clue template. Physical observations and continuing
  scenes are what let players test the claims.
- **Do not give the model every harvested fact and ask it to choose.** The
  context would be noisy and expensive, and prose taste cannot certify joint
  deduction semantics. The current deterministic five-slate portfolio obtains
  the benefit without a paid call or answer leakage.
- **Do not add more compulsory clue-kind quotas.** Improve connected material
  and complete-slate scoring; keep type and position flexible.
- **Do not make every clue thematic.** Occasion language should recur only
  when clues genuinely revisit an activity, relationship, or consequence.
- **Do not add an unkeyed vague time.** It is ambiguity in the fact, not in its
  meaning, and it breaks fair timeline reasoning.

## Morning manual test protocol

Use two paid generations first, not a large automated run.

### Test 1 — blind play

Do not inspect `last-ai.json`. Record:

- the first clue number at which one suspect feels dominant;
- which clues you believe belong to the same lived scene;
- whether every used time is a printed time;
- whether the Inspector notes help connect evidence or collapse the field;
- whether you can retell the day's important events before accusing;
- any phrase, prop, or activity that feels repeated as wallpaper.

### Test 2 — diagnostic comparison

After playing or reading normally, inspect `last-ai.json` and compare your
reconstruction with the movement grid and source facts. Specifically check:

- no rendered clue changed who remained after a departure;
- fused scenes preserve every exact time and person;
- the selected clue threads really share their deterministic source events;
- any suspicious interpretation came from the evidence rather than from one
  character receiving uniquely rich prose;
- both Inspector notes stayed under their intended impact limits.

Only run a third paid generation if the first two disagree materially. Two
consistent failures should define the next code experiment more clearly than a
large pile of expensive prose samples.

## Sources

- Andrew Stockdale, [*ClueGen: An Exploration of Procedural Storytelling in
  the Format of Murder Mystery Games*](https://ojs.aaai.org/index.php/AIIDE/article/view/12896), AAAI AIIDE 2016.
- Xiyuan Wang et al., [*ClueCart: Supporting Game Story Interpretation and
  Narrative Inference from Fragmented Clues*](https://arxiv.org/abs/2503.06098), CHI 2025.
- Game Developer, [*Pursuing the “Aha!” moment with deductive reasoning game
  The Case of the Golden Idol*](https://www.gamedeveloper.com/design/case-of-the-golden-idol), interview with Andrejs Klavins.
- David Wilson, [*Introduction to Writing Good Puzzle Hunt
  Puzzles*](https://www.mit.edu/~dwilson/puzzles/puzzlewriting.html), MIT-hosted puzzle-writing guide.
- Lucas Pope, [*Return of the Obra Dinn development
  archive*](https://dukope.com/devlogs/obra-dinn/) and [October 2018 release
  discussion](https://dukope.com/devlogs/obra-dinn/tig-36/).
- Game Developer, [*“Powerful stories require ambiguity”: A story about Her
  Story*](https://www.gamedeveloper.com/design/-powerful-stories-require-ambiguity-a-story-about-i-her-story-i-), reporting Sam Barlow's GDC talk.
- Space Cowboys, [*Sherlock Holmes: Consulting Detective — Carlton House &
  Queen's Park*](https://www.spacecowboys-games.com/game/carlton-house/), official game overview and materials.
- Forbes, [*Why Knives Out Doesn't Simply Follow Benoit
  Blanc*](https://www.forbes.com/sites/jeffewing/2019/11/07/interview-rian-johnson-discusses-knives-out-its-inspiration-and-murder-mysteries/), interview with Rian Johnson.
