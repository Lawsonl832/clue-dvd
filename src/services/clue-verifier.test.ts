import { describe, expect, it } from "vitest";
import { findCardMentions, inspectClueStyle, verifyClosing, verifyClueText, verifyOpening } from "./clue-verifier";
import type { StorySeed } from "../data/ai-v3-prompts";

const seed = (allowedNames: string[], deliverAs: StorySeed["deliverAs"] = "butler"): StorySeed => ({
  position: 3,
  deliverAs,
  clueNumber: deliverAs === "butler" ? 3 : null,
  brief: "test brief",
  allowedNames,
});

describe("card mention scanning", () => {
  it("finds multi-word and possessive card names exactly", () => {
    const text = "Mrs. Meadow-Brook admired the Crystal Paperweight in the Rose Garden during Tea Time; Miss Scarlet's gloves were elsewhere.";
    const mentions = findCardMentions(text);
    expect(mentions).toContain("Mrs. Meadow-Brook");
    expect(mentions).toContain("Crystal Paperweight");
    expect(mentions).toContain("Rose Garden");
    expect(mentions).toContain("Tea Time");
    expect(mentions).toContain("Miss Scarlet");
  });

  it("does not fire on lowercase ordinary words", () => {
    expect(findCardMentions("They studied the hall clock at night over dinner leftovers.")).toEqual([]);
  });
});

describe("clue verification", () => {
  it("accepts a clue that stays inside its mention license", () => {
    const result = verifyClueText(
      "Colonel Mustard and Professor Plum kept to the Billiard Room through Dusk.",
      seed(["Colonel Mustard", "Professor Plum", "Billiard Room", "Dusk"])
    );
    expect(result.problems).toEqual([]);
  });

  it("flags an unlicensed card mention with an actionable message", () => {
    const result = verifyClueText(
      "The Jade Hairpin was much admired that day.",
      seed(["Colonel Mustard"])
    );
    expect(result.problems).toHaveLength(1);
    expect(result.problems[0]).toContain("Jade Hairpin");
    expect(result.problems[0]).toContain("Colonel Mustard");
  });

  it("reports overlong testimony as a nonblocking style warning", () => {
    const result = verifyClueText(
      Array.from({ length: 56 }, (_, index) => `word${index}`).join(" "),
      seed([])
    );
    expect(result.problems).toEqual([]);
    expect(result.warnings.some((warning) => warning.includes("56 words"))).toBe(true);
  });

  it("allows a 49-word testimony when it carries a linked episode", () => {
    const linkedSeed = { ...seed([]), episodeId: "episode-1" };
    const result = verifyClueText(
      Array.from({ length: 49 }, (_, index) => `word${index}`).join(" "),
      linkedSeed
    );
    expect(result.problems).toEqual([]);
  });

  it("allows rich linked scenes and only warns beyond the soft allowance", () => {
    const linkedSeed = { ...seed([]), episodeId: "episode-1" };
    const result = verifyClueText(
      Array.from({ length: 71 }, (_, index) => `word${index}`).join(" "),
      linkedSeed
    );
    expect(result.problems).toEqual([]);
    expect(result.warnings.some((warning) => warning.includes("71 words"))).toBe(true);
  });

  it("keeps the opening free of every card name", () => {
    const clean = verifyOpening("Mr. Boddy welcomed his friends for a quiet celebration, with music and a formal supper planned for the company.");
    expect(clean.problems).toEqual([]);
    const leaky = verifyOpening("Everyone gathered in the Ballroom at Dinner.");
    expect(leaky.problems.length).toBeGreaterThan(0);
    const mysteryLeak = verifyOpening("The celebration ended when something was discovered missing.");
    expect(mysteryLeak.problems.length).toBeGreaterThan(0);
  });

  it("requires the closing to name all four answer cards", () => {
    const answer = { suspectId: "S05", itemId: "I07", locationId: "L07", timeId: "T09" };
    const good = verifyClosing(
      "Mrs. Peacock took the Letter Opener from the Billiard Room at Night — well solved, detectives.",
      answer
    );
    expect(good.problems).toEqual([]);
    const bad = verifyClosing("Mrs. Peacock took something somewhere.", answer);
    expect(bad.problems.length).toBeGreaterThanOrEqual(3);
    const invented = verifyClosing(
      "Mrs. Peacock slipped through a hidden passage, then took the Letter Opener from the Billiard Room at Night.",
      answer
    );
    expect(invented.problems.some((problem) => problem.includes("invents an access"))).toBe(true);
    const motionVerb = verifyClosing(
      "Mrs. Peacock slipped away with the Letter Opener from the Billiard Room at Night.",
      answer
    );
    expect(motionVerb.problems.some((problem) => problem.includes("invents an access"))).toBe(true);
  });

  it("matches answer cards exactly and rejects clearing the true answer", () => {
    const midnightAnswer = { suspectId: "S05", itemId: "I07", locationId: "L07", timeId: "T10" };
    const wrongHour = verifyClosing(
      "Mrs. Peacock took the Letter Opener from the Billiard Room at Night.",
      midnightAnswer
    );
    expect(wrongHour.problems).toContain('The closing must explicitly name "Midnight".');

    const answer = { suspectId: "S05", itemId: "I07", locationId: "L07", timeId: "T09" };
    const reversed = verifyClosing(
      "Though the Billiard Room had been cleared, Mrs. Peacock took the Letter Opener there at Night.",
      answer
    );
    expect(reversed.problems).toContain("The closing describes an answer card as cleared, ruled out, or impossible.");
  });

  it("flags every canned greeting and every repeated first word", () => {
    const advisories = inspectClueStyle([
      "Hello -- Mrs. White remembered the flowers.",
      "Coming -- Rusty crossed the lawn.",
      "Good day -- The guests gathered quietly.",
      "During Tea Time the room was crowded.",
      "During Dinner the room had emptied.",
      "During the final preparations the room filled again.",
    ]);
    expect(advisories.filter((entry) => entry.advisory.includes("canned greeting"))).toHaveLength(3);
    expect(advisories.some((entry) => entry.clueNumber === 5 && entry.advisory.includes("already used in clue 4"))).toBe(true);
    expect(advisories.some((entry) => entry.clueNumber === 6 && entry.advisory.includes("already used in clue 4"))).toBe(true);
  });

  it("rejects filler openers and apologetic padding", () => {
    const filler = verifyClueText("Indeed -- Mrs. White recalled the ribbons.", seed(["Mrs. White"]));
    expect(filler.problems).toEqual([]);
    expect(filler.warnings.some((warning) => warning.includes("filler interjection"))).toBe(true);
    const apology = verifyClueText("Mrs. White and Rusty stayed together -- forgive me -- throughout the rehearsal.", seed(["Mrs. White", "Rusty"]));
    expect(apology.problems).toEqual([]);
    expect(apology.warnings.some((warning) => warning.includes("apologetic aside"))).toBe(true);
    const staff = verifyClueText("The two staff remained with the cue sheets.", seed([]));
    expect(staff.problems).toEqual([]);
    expect(staff.warnings.some((warning) => warning.includes("word 'staff'"))).toBe(true);
    const genericButler = verifyClueText(
      "Per the butler, nothing in the display had moved.",
      { ...seed([]), deliverAs: "note1", clueNumber: null }
    );
    expect(genericButler.problems).toEqual([]);
    expect(genericButler.warnings.some((warning) => warning.includes("generic Butler attribution"))).toBe(true);
  });

  it("accepts ten distinct substantive openings without greetings", () => {
    expect(inspectClueStyle([
      "Colonel Mustard recalled the first exchange.",
      "Rusty crossed the lawn afterward.",
      "Before luncheon, something changed.",
      "While the guests waited, Ashe watched.",
      "Near the windows stood a display.",
      "Later, two voices crossed the hall.",
      "According to Rusty, nothing moved.",
      "Mrs. White recalled the ribbons.",
      "By dusk the room was quiet.",
      "Nobody mentioned the missing paper.",
    ])).toEqual([]);
  });

  it("rejects canned greetings and malformed forced callbacks in one clue", () => {
    const greeting = verifyClueText("Good day -- Mrs. White recalled the ribbons.", seed(["Mrs. White"]));
    expect(greeting.problems).toEqual([]);
    expect(greeting.warnings.some((warning) => warning.includes("canned greeting"))).toBe(true);
    const callback = verifyClueText("That same toasting still glass in hand, Mrs. White gave her answer.", seed(["Mrs. White"]));
    expect(callback.problems).toEqual([]);
    expect(callback.warnings.some((warning) => warning.includes("malformed forced callback"))).toBe(true);
    const bareParticiple = verifyClueText(
      "Mrs. Meadow-Brook stayed beside Prince Azure, he drifting back to the tournament board.",
      seed(["Mrs. Meadow-Brook", "Prince Azure"])
    );
    expect(bareParticiple.problems).toEqual([]);
    expect(bareParticiple.warnings.some((warning) => warning.includes("bare pronoun-plus-participle"))).toBe(true);
  });

  it("enforces the exact questioned actor and continuing witnesses", () => {
    const movementSeed = {
      ...seed(["Lady Lavender", "Miss Scarlet", "Professor Plum", "Library"]),
      questionedNames: ["Lady Lavender"],
      continuationNames: ["Miss Scarlet", "Professor Plum"],
    };
    const wrongActor = verifyClueText(
      "Lady Lavender, Miss Scarlet, and Professor Plum worked in the Library until Miss Scarlet stepped away, leaving the others at the task.",
      movementSeed
    );
    expect(wrongActor.problems.some((problem) => problem.includes("named actor must be Lady Lavender"))).toBe(true);

    const exact = verifyClueText(
      "Lady Lavender, Miss Scarlet, and Professor Plum worked in the Library until Lady Lavender stepped away; Miss Scarlet and Professor Plum remained together and continued the task.",
      movementSeed
    );
    expect(exact.problems).toEqual([]);

    const exactCollective = verifyClueText(
      "Lady Lavender, Miss Scarlet, and Professor Plum worked in the Library until Lady Lavender stepped away; the other two remained together and continued the task.",
      movementSeed
    );
    expect(exactCollective.problems).toEqual([]);

    const wrongCollectiveCount = verifyClueText(
      "Lady Lavender, Miss Scarlet, and Professor Plum worked in the Library until Lady Lavender stepped away; the other three remained together and continued the task.",
      movementSeed
    );
    expect(wrongCollectiveCount.problems.some((problem) => problem.includes("Drops the continuation"))).toBe(true);

    const repeatedDeparture = verifyClueText(
      "Lady Lavender stepped away, then went off again; Miss Scarlet and Professor Plum remained together and continued the task.",
      movementSeed
    );
    expect(repeatedDeparture.problems.some((problem) => problem.includes("multiple departures"))).toBe(true);
  });

  it("checks every departure and does not treat 'without warning' as negation", () => {
    const continuousSeed = { ...seed(["Miss Scarlet"]), mustRemainPresent: true };
    const withoutWarning = verifyClueText(
      "Without warning, Miss Scarlet slipped away from the room.",
      continuousSeed
    );
    expect(withoutWarning.problems.some((problem) => problem.includes("continuous-presence"))).toBe(true);

    const laterDeparture = verifyClueText(
      "No one slipped away at first, but Miss Scarlet later left the room.",
      continuousSeed
    );
    expect(laterDeparture.problems.some((problem) => problem.includes("continuous-presence"))).toBe(true);

    const genuinelyNegated = verifyClueText(
      "No one slipped away from the room during the exchange.",
      continuousSeed
    );
    expect(genuinelyNegated.problems).toEqual([]);
  });

  it("rejects dangling recollection grammar and ambiguous named departures", () => {
    const dangling = verifyClueText(
      "Straightening the dance cards, it was during Night that something first seemed amiss.",
      seed(["Night"])
    );
    expect(dangling.problems).toEqual([]);
    expect(dangling.warnings.some((warning) => warning.includes("dangling action"))).toBe(true);

    const impersonal = verifyClueText(
      "Passing the Dining Room, one found Mr. Green comparing scorecards.",
      seed(["Mr. Green", "Dining Room"])
    );
    expect(impersonal.problems).toEqual([]);
    expect(impersonal.warnings.some((warning) => warning.includes("first-person voice"))).toBe(true);

    const badTimeArticle = verifyClueText(
      "Colonel Mustard crossed the Rose Garden near the Early Afternoon.",
      seed(["Colonel Mustard", "Rose Garden", "Early Afternoon"])
    );
    expect(badTimeArticle.problems).toEqual([]);
    expect(badTimeArticle.warnings.some((warning) => warning.includes("article before a printed time"))).toBe(true);

    const missingThat = verifyClueText(
      "Checking the protective cloths lay straight during Night, my rounds found every display in order.",
      seed(["Night"])
    );
    expect(missingThat.problems).toEqual([]);
    expect(missingThat.warnings.some((warning) => warning.includes("without 'that'"))).toBe(true);

    const ambiguous = verifyClueText(
      "Miss Scarlet, Mrs. Peacock, and Lady Lavender compared masks until she stepped away.",
      {
        ...seed(["Miss Scarlet", "Mrs. Peacock", "Lady Lavender"]),
        questionedNames: ["Lady Lavender"],
      }
    );
    expect(ambiguous.problems.some((problem) => problem.includes("departure actor ambiguous"))).toBe(true);

    const explicit = verifyClueText(
      "Miss Scarlet, Mrs. Peacock, and Lady Lavender compared masks until Lady Lavender stepped away.",
      {
        ...seed(["Miss Scarlet", "Mrs. Peacock", "Lady Lavender"]),
        questionedNames: ["Lady Lavender"],
      }
    );
    expect(explicit.problems).toEqual([]);
  });

  it("requires a fused departure clue to preserve the continuing witnesses", () => {
    const transitionSeed: StorySeed = {
      ...seed(["Miss Scarlet", "Professor Plum", "Lady Lavender", "Library"]),
      questionedNames: ["Miss Scarlet"],
      continuationNames: ["Professor Plum", "Lady Lavender"],
    };
    const dropped = verifyClueText(
      "Miss Scarlet, Professor Plum, and Lady Lavender addressed cards in the Library until Miss Scarlet excused herself; Inspector Brown later found the room untouched.",
      transitionSeed
    );
    expect(dropped.problems.some((problem) => problem.includes("Drops the continuation"))).toBe(true);

    const preserved = verifyClueText(
      "Miss Scarlet, Professor Plum, and Lady Lavender addressed cards in the Library until Miss Scarlet excused herself, leaving Professor Plum and Lady Lavender at the cards.",
      transitionSeed
    );
    expect(preserved.problems).toEqual([]);

    const fourPersonCollective = verifyClueText(
      "During Dusk Miss Scarlet, Mrs. White, Mrs. Peacock, Professor Plum, and Lady Lavender rehearsed in the Ballroom; Mrs. White departed to check the props, and the other four stayed together singing over supper.",
      {
        ...seed(["Miss Scarlet", "Mrs. White", "Mrs. Peacock", "Professor Plum", "Lady Lavender", "Ballroom", "Dusk"]),
        episodeId: "episode-four",
        questionedNames: ["Mrs. White"],
        continuationNames: ["Miss Scarlet", "Mrs. Peacock", "Professor Plum", "Lady Lavender"],
      }
    );
    expect(fourPersonCollective.problems).toEqual([]);
  });

  it("locks rendered presence to the deterministic people scope", () => {
    const named = verifyClueText(
      "The entire company worked in the Library, Colonel Mustard and Professor Plum among them.",
      { ...seed(["Colonel Mustard", "Professor Plum", "Library"]), scopeMode: "named_only" }
    );
    expect(named.problems.some((problem) => problem.includes("Broadens a named-person scene"))).toBe(true);

    const droppedWholeHouse = verifyClueText(
      "Colonel Mustard remained in the Library for the ceremony.",
      { ...seed(["Colonel Mustard", "Library"]), scopeMode: "whole_household" }
    );
    expect(droppedWholeHouse.problems.some((problem) => problem.includes("Drops the event's whole-household scope"))).toBe(true);

    const preserved = verifyClueText(
      "Every guest, Mrs. White, and Rusty remained together for the ceremony.",
      { ...seed(["Mrs. White", "Rusty"]), scopeMode: "whole_household" }
    );
    expect(preserved.problems).toEqual([]);

    const equivalentPhrasings = [
      "First light found the house entirely abed — every bedroom door shut, the halls empty, not a soul stirring, guests and Mrs. White and Rusty alike all still tucked away and none the wiser.",
      "Each guest, along with Mrs. White and Rusty, was still abed.",
      "All the guests, Mrs. White, and Rusty were still abed.",
      "All eight guests, Mrs. White, and Rusty were still abed.",
      "The guests, Mrs. White, and Rusty alike were all still abed.",
      "The entire household was still abed.",
      "Everyone was still abed.",
    ];
    for (const text of equivalentPhrasings) {
      expect(verifyClueText(
        text,
        { ...seed(["Mrs. White", "Rusty"]), scopeMode: "whole_household" }
      ).problems).toEqual([]);
    }

    const incompleteOrIncorrect = [
      "All the guests were still abed.",
      "Several guests, Mrs. White, and Rusty were still abed.",
      "All ten guests, Mrs. White, and Rusty were still abed.",
    ];
    for (const text of incompleteOrIncorrect) {
      expect(verifyClueText(
        text,
        { ...seed(["Mrs. White", "Rusty"]), scopeMode: "whole_household" }
      ).problems.some((problem) => problem.includes("Drops the event's whole-household scope"))).toBe(true);
    }
  });

  it("rejects invented departures from a continuous-presence scene", () => {
    const contradicted = verifyClueText(
      "Mrs. White and Rusty remained in the Rose Garden, though Mrs. White kept slipping off to check the counters.",
      { ...seed(["Mrs. White", "Rusty", "Rose Garden"]), scopeMode: "named_only", mustRemainPresent: true }
    );
    expect(contradicted.problems.some((problem) => problem.includes("continuous-presence"))).toBe(true);

    const genuineDeparture = verifyClueText(
      "Mrs. White said an unnamed guest slipped away from the gathering.",
      seed(["Mrs. White"])
    );
    expect(genuineDeparture.problems).toEqual([]);

    const explicitlyContinuous = verifyClueText(
      "Every guest, Mrs. White, and Rusty stayed together, and not one person broke away.",
      { ...seed(["Mrs. White", "Rusty"]), scopeMode: "whole_household", mustRemainPresent: true }
    );
    expect(explicitlyContinuous.problems).toEqual([]);
  });

  it("keeps outdoor locations out of room language", () => {
    const outdoor = verifyClueText(
      "Colonel Mustard stayed beside the Fountain without once leaving the room.",
      { ...seed(["Colonel Mustard", "Fountain"]), locationSetting: "outdoor" }
    );
    expect(outdoor.problems.some((problem) => problem.includes("outdoor setting"))).toBe(true);

    const natural = verifyClueText(
      "Colonel Mustard stayed beside the Fountain without once leaving that spot.",
      { ...seed(["Colonel Mustard", "Fountain"]), locationSetting: "outdoor" }
    );
    expect(natural.problems).toEqual([]);
  });

  it("flags a repeated five-word sentence fragment across clues", () => {
    const advisories = inspectClueStyle([
      "While collecting pledge cards from the table, Ashe noticed a ribbon.",
      "Later, collecting pledge cards from the table proved unexpectedly useful.",
    ]);
    expect(advisories.some((entry) => entry.clueNumber === 2 && entry.advisory.includes("five-word phrase"))).toBe(true);
  });

  it("does not mistake a repeated suspect group for recycled prose", () => {
    const advisories = inspectClueStyle([
      "Anyone passing found Colonel Mustard, Mrs. Peacock, and Prince Azure running a difficult scene.",
      "From the matinee onward, Colonel Mustard, Mrs. Peacock, and Prince Azure remained occupied with the scenery.",
    ]);
    expect(advisories).toEqual([]);
  });
});
