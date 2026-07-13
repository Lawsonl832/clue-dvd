/**
 * V3 Clue Verifier
 *
 * Deterministic checks on rendered prose. The logic of the mystery was proven
 * before any prose existed, so verification only needs to confirm the text
 * stays inside its lane:
 *
 *  - card-name discipline: a clue may say only the card names its fact
 *    licenses; the opening may name no cards at all;
 *  - vocabulary: any card name found must be a real card name (the 42-card
 *    scan is exact, so hallucinated cards simply don't match and invented
 *    PEOPLE are caught by the cast prompt + audit warnings);
 *  - the closing must name all four answer cards.
 *
 * Failures trigger a surgical single-clue re-render, never a whole-mystery
 * revision.
 */

import { ITEMS, LOCATIONS, SUSPECTS, TIME_PERIODS } from "../data/game-elements";
import type { StorySeed } from "../data/ai-v3-prompts";
import type { Answer } from "./ai-mystery-schemas";
import { requireItem, requireLocation, requireSuspect, requireTime } from "./world-sim";

export type TextVerification = {
  target: string; // "opening" | "clue-3" | "note1" | "note2" | "closing"
  problems: string[];
  warnings: string[];
};

export type ClueStyleAdvisory = {
  clueNumber: number;
  advisory: string;
};

const GREETING_OPENING = /^(?:hello|coming|good\s+day)\s*--/i;
const EMPTY_INTERJECTION_OPENING = /^(?:indeed|quiet|well|yes)\s*(?:--|—|,)/i;
const WHOLE_HOUSEHOLD_COLLECTIVE = /\b(?:everyone|everybody|every\s+(?:single\s+)?(?:person|soul)|all\s+(?:of\s+)?(?:them|those\s+present)|all\s+(?:ten|10)\s+(?:people|suspects)|entire\s+(?:company|household|party)|whole\s+(?:company|household|house|party))\b/i;
const COMPLETE_GUEST_SCOPE = /\b(?:(?:each|every)(?:\s+single)?\s+guest|all(?:\s+of)?(?:\s+the)?(?:\s+eight|\s+8)?\s+guests)\b/i;
const GUEST_ROSTER_SCOPE = /\b(?:the\s+)?guests\b/i;
const UNIVERSAL_ROSTER_SIGNAL = /\b(?:all|alike)\b/i;
const PARTIAL_GUEST_SCOPE = /\b(?:some|several|a\s+few|one|two|three|four|five|six|seven|[1-7])\s+guests?\b/i;
const NUMBERED_GUEST_SCOPE = /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+guests?\b/i;
const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
};

/**
 * A universal household statement may use a collective ("everyone" / "the
 * entire household") or enumerate the actual roster: eight guests plus Mrs.
 * White and Rusty. Keep this semantic instead of requiring one magic phrase;
 * the renderer naturally varies between "each guest", "all eight guests",
 * and "the guests ... all". Explicit guest counts must still be accurate.
 */
function claimsWholeHouseholdScope(text: string): boolean {
  if (WHOLE_HOUSEHOLD_COLLECTIVE.test(text)) return true;

  const numberedGuests = text.match(NUMBERED_GUEST_SCOPE)?.[1]?.toLowerCase();
  if (numberedGuests) {
    const count = /^\d+$/.test(numberedGuests)
      ? Number.parseInt(numberedGuests, 10)
      : NUMBER_WORDS[numberedGuests];
    if (count !== 8) return false;
  }

  const namesBothStaff = /\bMrs\.?\s+White\b/i.test(text) && /\bRusty\b/i.test(text);
  if (!namesBothStaff || PARTIAL_GUEST_SCOPE.test(text)) return false;

  return COMPLETE_GUEST_SCOPE.test(text) ||
    (GUEST_ROSTER_SCOPE.test(text) && UNIVERSAL_ROSTER_SIGNAL.test(text));
}
const DEPARTURE_LANGUAGE = /\b(?:slip(?:ped|ping)?\s+(?:off|away|out)|step(?:ped|ping)?\s+(?:off|out|away)|excus(?:e|ed)\s+(?:himself|herself|themselves)|depart(?:ed|ing)?|left(?=\s+(?:the\s+)?(?:room|gathering|company|scene)\b|\s*[,.;!?]|\s*$)|broke\s+away|wandered\s+(?:off|away)|went\s+(?:off|away))\b/gi;

const ALL_CARD_NAMES: Array<{ name: string; category: string }> = [
  ...SUSPECTS.map((suspect) => ({ name: suspect.displayName, category: "suspect" })),
  ...ITEMS.map((item) => ({ name: item.nameUS, category: "item" })),
  ...LOCATIONS.map((location) => ({ name: location.name, category: "location" })),
  ...TIME_PERIODS.map((time) => ({ name: time.name, category: "time" })),
];

// Longest names first so "Rose Garden" wins over a hypothetical "Rose".
const CARD_MATCHERS = ALL_CARD_NAMES
  .slice()
  .sort((a, b) => b.name.length - a.name.length)
  .map((card) => ({
    ...card,
    regex: new RegExp(`(?<![A-Za-z])${escapeRegex(card.name)}(?![A-Za-z])`, "g"),
  }));

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function departureMatches(text: string): Array<{ index: number; end: number }> {
  return [...text.matchAll(new RegExp(DEPARTURE_LANGUAGE.source, DEPARTURE_LANGUAGE.flags))]
    .map((match) => ({ index: match.index, end: match.index + match[0].length }));
}

function isExplicitlyNegatedDeparture(text: string, departureIndex: number): boolean {
  const prefix = text.slice(Math.max(0, departureIndex - 90), departureIndex);
  return /\b(?:no one|nobody|not one(?:\s+of\s+them|\s+person)?|none(?:\s+of\s+them)?|neither(?:\s+of\s+them)?)\b[^.!?;,]{0,28}$/i.test(prefix) ||
    /\bwithout\s+(?:anyone|anybody|someone|a\s+(?:single\s+)?person|one\s+of\s+them)\b[^.!?;,]{0,20}$/i.test(prefix) ||
    /\b(?:he|she|they)\s+(?:had\s+)?never\b[^.!?;,]{0,16}$/i.test(prefix);
}

function namesAppearIn(text: string, names: string[]): boolean {
  const lower = text.toLowerCase();
  return names.every((name) => lower.includes(name.toLowerCase()));
}

function hasContinuationAction(text: string): boolean {
  return /\b(?:leaving|remained|stayed|kept|continued|carry(?:ing)?\s+on|carried\s+on|lingered|were\s+still)\b/i.test(text);
}

/**
 * Once the complete company and one named departure have been established,
 * phrases such as "the other four" and "those four" are exact references,
 * not lost scope. Accept only an explicit matching count or a clear
 * others/rest construction; a bare "they" remains too ambiguous.
 */
function hasUnambiguousCollectiveContinuation(text: string, expectedCount: number): boolean {
  const numberWord = Object.entries(NUMBER_WORDS)
    .find(([, value]) => value === expectedCount)?.[0];
  const count = numberWord
    ? new RegExp(`\\b(?:(?:the\\s+)?(?:other|remaining)\\s+|those\\s+|all\\s+|the\\s+)(?:${numberWord}|${expectedCount})\\b`, "i")
    : null;
  return Boolean(count?.test(text)) ||
    /\b(?:the\s+others|the\s+rest(?:\s+of\s+them)?|the\s+remaining\s+(?:company|group|guests))\b/i.test(text);
}

/** Returns every real card name mentioned in a text. */
export function findCardMentions(text: string): string[] {
  const found = new Set<string>();
  let scrubbed = text;
  for (const matcher of CARD_MATCHERS) {
    if (matcher.regex.test(scrubbed)) {
      found.add(matcher.name);
      // Remove matched spans so "Rose Garden" doesn't later also match "Garden"-like fragments.
      scrubbed = scrubbed.replace(matcher.regex, "▮");
    }
    matcher.regex.lastIndex = 0;
  }
  return [...found];
}

/**
 * Card names are evidence vocabulary, not prose style. Two clues can
 * legitimately need to repeat the same three-person group, so remove every
 * licensed card phrase before looking for recycled sentence fragments.
 */
function proseSegmentsForStyle(text: string): string[] {
  let scrubbed = text;
  for (const matcher of CARD_MATCHERS) {
    scrubbed = scrubbed.replace(matcher.regex, "\u0000");
    matcher.regex.lastIndex = 0;
  }
  return scrubbed.split("\u0000").filter(Boolean);
}

/** The opening may name no card at all. */
export function verifyOpening(opening: string): TextVerification {
  const problems: string[] = [];
  const warnings: string[] = [];
  if (opening.trim().length === 0) problems.push("The opening is empty.");
  const mentions = findCardMentions(opening);
  if (mentions.length > 0) {
    problems.push(`The opening must not name any card, but names: ${mentions.join(", ")}.`);
  }
  if (/\b(?:theft|stolen|missing|disappeared|crime|investigation|mystery|amiss)\b/i.test(opening)) {
    problems.push("The opening must only establish the occasion and mood; do not mention a theft, anything missing, or an investigation.");
  }
  return { target: "opening", problems, warnings };
}

/** A clue/note may say only the card names its fact licenses. */
export function verifyClueText(text: string, seed: StorySeed): TextVerification {
  const target = seed.deliverAs === "butler" ? `clue-${seed.clueNumber}` : seed.deliverAs;
  const problems: string[] = [];
  const warnings: string[] = [];
  if (text.trim().length === 0) {
    problems.push("The text is empty.");
    return { target, problems, warnings };
  }
  const allowed = new Set(seed.allowedNames);
  for (const mention of findCardMentions(text)) {
    if (!allowed.has(mention)) {
      problems.push(`Names the card "${mention}", which this testimony is not allowed to mention. Allowed: ${seed.allowedNames.length > 0 ? seed.allowedNames.join(", ") : "no card names"}.`);
    }
  }
  const wordCount = text.trim().split(/\s+/).filter(Boolean).length;
  const complexScene = Boolean(seed.episodeId) || /^Render these as ONE connected lived recollection/i.test(seed.brief);
  const wordLimit = complexScene ? 70 : 55;
  if (seed.deliverAs === "butler" && wordCount > wordLimit) {
    warnings.push(`Runs to ${wordCount} words. Prefer about ${wordLimit} or fewer when the exact fact and scope can still be stated naturally.`);
  }
  if (seed.deliverAs === "butler" && EMPTY_INTERJECTION_OPENING.test(text.trim())) {
    warnings.push("Begins with an empty filler interjection. Start directly with a person, action, object, place, or time from the event.");
  }
  if (seed.deliverAs === "butler" && GREETING_OPENING.test(text.trim())) {
    warnings.push("Begins with a canned greeting. Start directly inside the remembered event.");
  }
  if (seed.deliverAs === "butler" && /\bthat same\s+[a-z]+ing\s+still\b/i.test(text)) {
    warnings.push("Contains a malformed forced callback (for example, 'that same toasting still'). Make the person, question, or observation the grammatical subject.");
  }
  if (seed.deliverAs === "butler" && /\b(?:he|she|they)\s+[a-z]+ing\b/i.test(text)) {
    warnings.push("Contains a bare pronoun-plus-participle fragment (for example, 'he drifting back'). Give the action a finite verb or attach the participle grammatically without changing the fact.");
  }
  if (seed.deliverAs === "butler" && /^[A-Z][A-Za-z'-]+ing\b[^.!?]{0,100},\s+(?:it|there)\s+(?:was|were|is|are)\b/i.test(text.trim())) {
    warnings.push("Opens with a dangling action attached to impersonal 'it' or 'there'. Make Ashe the person doing the opening action or begin from the observed fact.");
  }
  if (seed.deliverAs === "butler" && /^Checking\b(?!\s+(?:that|whether|to see)\b)[^,]{0,100}\b(?:lay|sat|stood|hung|was|were)\b[^,]*,/i.test(text.trim())) {
    warnings.push("Uses 'Checking [object] was/sat/lay...' without 'that'. Write 'Checking that...' or make Ashe's action and observation separate clauses.");
  }
  if (seed.deliverAs === "butler" && /\bone\s+(?:found|saw|noticed|observed|heard)\b|\banyone\s+(?:passing|looking)\b/i.test(text)) {
    warnings.push("Uses an impersonal 'one found' or 'anyone passing' construction for Ashe's testimony. State the observation directly in Ashe's first-person voice.");
  }
  if (seed.deliverAs === "butler" && /\b(?:the|that)\s+(?:Late Morning|Early Afternoon|Tea Time)\b/.test(text)) {
    warnings.push("Places an article before a printed time-period name. Use Late Morning, Early Afternoon, or Tea Time directly (for example, 'during Early Afternoon').");
  }
  const licensedSuspects = seed.allowedNames.filter((name) =>
    SUSPECTS.some((suspect) => suspect.displayName === name)
  );
  const departures = departureMatches(text);
  if (
    seed.deliverAs === "butler" &&
    seed.questionedNames?.length &&
    licensedSuspects.length > 1 &&
    /\b(?:until|when|while|before|after|and|but|then)\s+(?:he|she|they)\s+(?:step(?:ped)?\s+(?:off|out|away)|slip(?:ped)?\s+(?:off|out|away)|excus(?:e|ed)\s+(?:himself|herself|themselves)|left|broke\s+away|went\s+(?:off|away))\b/i.test(text)
  ) {
    problems.push(`Makes the questioned departure actor ambiguous. Name ${seed.questionedNames.join(" and ")} explicitly at the action.`);
  }
  if (seed.deliverAs === "butler" && seed.questionedNames?.length && departures.length > 0) {
    const questioned = new Set(seed.questionedNames.map((name) => name.toLowerCase()));
    const wrongActors = new Set<string>();
    for (const departure of departures) {
      const prefix = text.slice(Math.max(0, departure.index - 100), departure.index).toLowerCase();
      const nearestActor = licensedSuspects
        .map((name) => ({ name, index: prefix.lastIndexOf(name.toLowerCase()) }))
        .filter((entry) => entry.index >= 0)
        .sort((left, right) => right.index - left.index)[0];
      if (nearestActor && !questioned.has(nearestActor.name.toLowerCase())) wrongActors.add(nearestActor.name);
    }
    if (wrongActors.size > 0) {
      problems.push(`Assigns the questioned departure to ${[...wrongActors].join(" and ")}. The named actor must be ${seed.questionedNames.join(" and ")}.`);
    }
    if (departures.length > 1) {
      problems.push(`Invents multiple departures for one questioned movement. Describe only ${seed.questionedNames.join(" and ")}'s licensed departure.`);
    }
  }
  if (seed.deliverAs === "butler" && seed.continuationNames?.length) {
    const namedDeparture = departures[0];
    const beforeDeparture = namedDeparture === undefined
      ? ""
      : text.slice(0, namedDeparture.index);
    const afterDeparture = namedDeparture === undefined
      ? ""
      : text.slice(namedDeparture.end);
    const exactNamesContinue = namesAppearIn(afterDeparture, seed.continuationNames);
    const fullRosterEstablished = namesAppearIn(beforeDeparture, seed.continuationNames);
    const collectiveContinues = fullRosterEstablished &&
      hasUnambiguousCollectiveContinuation(afterDeparture, seed.continuationNames.length);
    const explicitContinuation = hasContinuationAction(afterDeparture) &&
      (exactNamesContinue || collectiveContinues);
    if (!namedDeparture || !explicitContinuation) {
      problems.push(`Drops the continuation after the departure. State that ${seed.continuationNames.join(" and ")} remained together and continued the scene's activity.`);
    }
  }
  if (seed.deliverAs === "butler" && /\b(?:forgive me|pardon me)\b/i.test(text)) {
    warnings.push("Contains an apologetic aside that adds no evidence. Remove it and state the recollection directly.");
  }
  if (/\bstaff\b/i.test(text)) {
    warnings.push("Uses the word 'staff'. Name Mrs. White and Rusty directly or say 'the household'.");
  }
  if (seed.deliverAs !== "butler" && /\b(?:(?:the|per\s+the)\s+butler|butler\s+(?:reports|records|notes|recalls))\b/i.test(text)) {
    warnings.push("Uses a stilted generic Butler attribution. Name Ashe directly or state the case-file fact without an attribution.");
  }
  const claimsWholeHousehold = claimsWholeHouseholdScope(text);
  if (seed.scopeMode === "named_only" && claimsWholeHousehold) {
    problems.push("Broadens a named-person scene into the whole company. Preserve only the people covered by the deterministic event.");
  }
  if (seed.scopeMode === "whole_household" && !claimsWholeHousehold) {
    problems.push("Drops the event's whole-household scope. Make clear that everyone was covered: all eight guests plus Mrs. White and Rusty.");
  }
  if (seed.mustRemainPresent && departures.some((departure) => !isExplicitlyNegatedDeparture(text, departure.index))) {
    problems.push("Contradicts a continuous-presence scene by implying that a covered person left. Keep every named person within the stated scene for the full span.");
  }
  if (seed.locationSetting === "outdoor" && /\b(?:the|that|this|same)\s+room\b|\bindoors?\b/i.test(text)) {
    problems.push("Calls an outdoor setting a room or indoors. Use garden, grounds, place, fountain, or scene language instead.");
  }
  const sentences = text.split(/[.!?]+/).filter((part) => part.trim().length > 0).length;
  if (seed.deliverAs === "butler" && sentences > 4) {
    warnings.push(`Runs to ${sentences} sentences; the original testimonies stay within 1-3.`);
  }
  if (seed.deliverAs !== "butler" && sentences > 2) {
    warnings.push(`Inspector notes are single dry sentences in the original; this has ${sentences}.`);
  }
  return { target, problems, warnings };
}

/**
 * Cross-clue style diagnostics need the complete Butler package. They are
 * advisory: unlike card leakage or changed evidence scope, a repeated opener
 * or phrase must never prevent an otherwise valid mystery from starting.
 * Inspector notes are intentionally excluded.
 */
export function inspectClueStyle(clues: string[]): ClueStyleAdvisory[] {
  const advisories: ClueStyleAdvisory[] = [];
  const firstWordOwner = new Map<string, number>();
  clues.forEach((clue, index) => {
    const clueNumber = index + 1;
    const trimmed = clue.trim();
    const firstWord = trimmed.match(/[A-Za-z]+(?:'[A-Za-z]+)?/)?.[0]?.toLowerCase();
    if (firstWord) {
      const owners = firstWordOwner.get(firstWord);
      if (owners !== undefined) {
        advisories.push({
          clueNumber,
          advisory: `Opens with "${firstWord}", already used in clue ${owners}. Start with a different first word and sentence shape.`,
        });
      }
      if (owners === undefined) firstWordOwner.set(firstWord, clueNumber);
    }

    if (GREETING_OPENING.test(trimmed)) {
      advisories.push({
        clueNumber,
        advisory: "Uses a canned greeting-style opener. Begin directly with the remembered event.",
      });
    }
  });

  // Repeated five-word runs catch the subtler template problem seen in real
  // generations. Card names split prose into separate segments so removing a
  // name cannot manufacture a phrase that never existed in either clue.
  const phraseOwner = new Map<string, number>();
  clues.forEach((clue, index) => {
    const clueNumber = index + 1;
    const phrases = new Set<string>();
    for (const segment of proseSegmentsForStyle(clue)) {
      const words = segment.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) ?? [];
      for (let start = 0; start <= words.length - 5; start += 1) {
        phrases.add(words.slice(start, start + 5).join(" "));
      }
    }
    for (const phrase of phrases) {
      const owner = phraseOwner.get(phrase);
      if (owner !== undefined) {
        advisories.push({
          clueNumber,
          advisory: `Repeats the five-word phrase "${phrase}" from clue ${owner}. Keep the fact, but rebuild the sentence and occasion detail from a different angle.`,
        });
        break;
      }
    }
    for (const phrase of phrases) if (!phraseOwner.has(phrase)) phraseOwner.set(phrase, clueNumber);
  });

  return advisories;
}

/** The closing must name all four answer cards. */
export function verifyClosing(closing: string, answer: Answer): TextVerification {
  const problems: string[] = [];
  const names = [
    requireSuspect(answer.suspectId).displayName,
    requireItem(answer.itemId).nameUS,
    requireLocation(answer.locationId).name,
    requireTime(answer.timeId).name,
  ];
  const mentions = new Set(findCardMentions(closing));
  for (const name of names) {
    if (!mentions.has(name)) {
      problems.push(`The closing must explicitly name "${name}".`);
    }
  }
  const answerEliminationPattern = /\b(cleared|ruled out|eliminated|impossible|could not have|couldn't have|not have been)\b/i;
  for (const sentence of closing.split(/[.!?]+/)) {
    if (answerEliminationPattern.test(sentence) && names.some((name) => sentence.toLowerCase().includes(name.toLowerCase()))) {
      problems.push("The closing describes an answer card as cleared, ruled out, or impossible.");
      break;
    }
  }
  const inventedAccess = [
    /\bbehind\s+(?:a|the|that)\b[^.!?]{0,35}\bdoor\b/i,
    /\bthrough\s+(?:a|the)\s+(?:door|window|passage)\b/i,
    /\b(?:using|used)\s+(?:a|the)\s+(?:key|passage)\b/i,
    /\bslipped\s+(?:into|through|out\s+of)\b/i,
    /\bslipped\s+away\b/i,
    /\bmade\s+off\b/i,
    /\b(?:hid|hidden|concealed|tucked|pocketed|smuggled)\b/i,
  ].find((pattern) => pattern.test(closing));
  if (inventedAccess) {
    problems.push("The closing invents an access, route, or concealment detail that was not supplied. State only the supplied unwitnessed opportunity at the answer location and hour.");
  }
  if (closing.trim().length === 0) problems.push("The closing is empty.");
  return { target: "closing", problems, warnings: [] };
}
