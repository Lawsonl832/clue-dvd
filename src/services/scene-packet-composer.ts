/**
 * Scene Packet Composer
 *
 * Harvesting intentionally exposes small, independently truthful facts. A
 * renderer should not have to turn two nearly identical alibi atoms into two
 * nearly identical clues, however. This answer-blind composer offers richer
 * alternatives by joining compatible facts from one simulated episode.
 *
 * Packets never invent truth and never replace their sources. They merely
 * compete with the source facts in scheduling; flattened source IDs ensure a
 * packet and one of its ingredients can never both be dealt.
 */

import type { Fact, MentionLicense } from "./fact-harvest";
import { TIME_PERIODS } from "../data/game-elements";

const TIME_ORDER = new Map(TIME_PERIODS.map((time) => [time.id, time.order]));

export function composeScenePackets(facts: Fact[]): Fact[] {
  const packets: Fact[] = [];
  const sceneThreads = [...new Set(
    facts.map(storyLinkId).filter((id): id is string => Boolean(id))
  )].sort();

  for (const sceneThreadKey of sceneThreads) {
    const episodeFacts = facts.filter((fact) => storyLinkId(fact) === sceneThreadKey && !fact.components);
    const setups = episodeFacts.filter((fact) =>
      fact.kind === "group_presence" &&
      (fact.episodeRole === "setup" || fact.episodeRole === "fused") &&
      fact.locationIds.length === 1
    );
    const continuations = episodeFacts.filter((fact) =>
      fact.kind === "scene_continuation" && fact.locationIds.length === 1
    );

    const candidates = setups.flatMap((setup) => continuations
      .filter((continuation) => continuation.locationIds[0] === setup.locationIds[0])
      .map((continuation) => ({
        setup,
        continuation,
        continuousIds: continuation.suspectIds.filter((id) => setup.suspectIds.includes(id)),
      }))
      .filter(({ setup, continuation, continuousIds }) => {
        if (continuousIds.length < 2) return false;
        if (new Set([...setup.suspectIds, ...continuation.suspectIds]).size > 6) return false;
        const setupStart = Math.min(...setup.timeIds.map(timeOrder));
        const setupEnd = Math.max(...setup.timeIds.map(timeOrder));
        const continuationStart = Math.min(...continuation.timeIds.map(timeOrder));
        const continuationEnd = Math.max(...continuation.timeIds.map(timeOrder));
        // "Later continuation" must actually advance the clock. An episode
        // may also expose a broad continuation spanning both before and after
        // a narrow setup fact; joining those would create breakfast-after-
        // lunch prose even though both ingredients are individually true.
        if (continuationStart < setupStart || continuationEnd <= setupEnd) return false;
        const setupCoverage = presenceCoverage(setup);
        const continuationCoverage = presenceCoverage(continuation);
        return setupCoverage !== continuationCoverage;
      })
      .map((candidate) => ({
        ...candidate,
        score:
          candidate.continuousIds.length * 20 +
          candidate.continuation.timeIds.filter((timeId) => !candidate.setup.timeIds.includes(timeId)).length * 12 +
          candidate.setup.timeIds.length + candidate.continuation.timeIds.length,
      }))
    );

    // One maximal progression packet per episode is enough supply. Producing
    // every pair would add many semantic duplicates and make scheduler search
    // slower without creating a genuinely different story choice.
    const best = candidates.sort((left, right) =>
      right.score - left.score || left.setup.id.localeCompare(right.setup.id)
    )[0];
    if (!best) continue;

    const { setup, continuation, continuousIds } = best;
    const initialOnlyIds = setup.suspectIds.filter((id) => !continuousIds.includes(id));
    const nameById = suspectNameMap([setup, continuation]);
    const continuousNames = continuousIds.map((id) => nameById.get(id) ?? id);
    const initialOnlyNames = initialOnlyIds.map((id) => nameById.get(id) ?? id);
    const progressionInstruction = initialOnlyNames.length > 0
      ? `The first group is covered only for the opening stretch; later, ${listNames(continuousNames)} are the people still witnessed together. Do not say where ${listNames(initialOnlyNames)} went, why ${listNames(initialOnlyNames)} ceased to be covered, or whether ${listNames(initialOnlyNames)} returned.`
      : `${listNames(continuousNames)} remained the continuing company across both observations; tell the span once instead of repeating their names and activity.`;
    const sourceIds = flattenedSourceIds([setup, continuation]);

    const packet: Fact = {
      id: `SP-${setup.episodeId ?? "SCENE"}-${continuation.episodeId ?? "CONT"}-${sourceIds.join("-")}`,
      kind: "scene_evidence",
      primaryAxis: "suspect",
      suspectIds: unique([...setup.suspectIds, ...continuation.suspectIds]),
      itemIds: unique([...setup.itemIds, ...continuation.itemIds]),
      locationIds: unique([...setup.locationIds, ...continuation.locationIds]),
      timeIds: unique([...setup.timeIds, ...continuation.timeIds]),
      mentions: mergeLicenses(setup.mentions, continuation.mentions),
      writerBrief: `Render this as ONE evolving occasion scene, not two alibi reports. Opening observation: ${setup.writerBrief} Later continuation: ${continuation.writerBrief} ${progressionInstruction}`,
      noteSuitable: false,
      threadId: setup.threadId ?? continuation.threadId,
      episodeId: setup.episodeId ?? continuation.episodeId,
      sceneThreadKey: setup.sceneThreadKey ?? continuation.sceneThreadKey,
      episodeRole: "fused",
      sceneTexture: setup.sceneTexture ?? continuation.sceneTexture,
      sceneEvidenceMode: "scene_progression",
      activityKey: setup.activityKey ?? continuation.activityKey,
      questionedSuspectIds: setup.questionedSuspectIds ? [...setup.questionedSuspectIds] : undefined,
      questionedMovementPairs: setup.questionedMovementPairs
        ? setup.questionedMovementPairs.map((pair) => ({ ...pair }))
        : undefined,
      continuousSuspectIds: [...continuousIds],
      components: [setup, continuation],
      componentFactIds: sourceIds,
    };
    packets.push(packet);

    // The scheduler often chooses an existing scene + physical-evidence
    // fusion because that clue does useful deduction work. Offer an exact
    // enriched packet that preserves that physical coda while adding the
    // later social observation. A post-selection substitution can then gain
    // story progression without discarding evidence or perturbing the normal
    // fair-slate search.
    const setupComposite = facts.find((fact) =>
      fact.kind === "scene_evidence" &&
      fact.sceneEvidenceMode !== "scene_progression" &&
      fact.componentFactIds?.includes(setup.id) &&
      fact.components?.length === 2
    );
    const physicalEvidence = setupComposite?.components?.find((component) => component.id !== setup.id);
    if (physicalEvidence) {
      const enrichedSourceIds = flattenedSourceIds([setup, continuation, physicalEvidence]);
      packets.push({
        ...packet,
        id: `${packet.id}-E-${physicalEvidence.id}`,
        suspectIds: unique([...packet.suspectIds, ...physicalEvidence.suspectIds]),
        itemIds: unique([...packet.itemIds, ...physicalEvidence.itemIds]),
        locationIds: unique([...packet.locationIds, ...physicalEvidence.locationIds]),
        timeIds: unique([...packet.timeIds, ...physicalEvidence.timeIds]),
        mentions: mergeLicenses(packet.mentions, physicalEvidence.mentions),
        writerBrief: `${packet.writerBrief} End with this short physical coda from the same scene: ${physicalEvidence.writerBrief}`,
        components: [setup, continuation, physicalEvidence],
        componentFactIds: enrichedSourceIds,
      });
    }
  }

  return packets;
}

function storyLinkId(fact: Fact): string | undefined {
  return fact.sceneThreadKey ?? fact.episodeId;
}

function presenceCoverage(fact: Fact): string {
  const pairs = fact.suspectTimePairs ?? fact.suspectIds.flatMap((suspectId) =>
    fact.timeIds.map((timeId) => ({ suspectId, timeId }))
  );
  return pairs.map((pair) => `${pair.suspectId}@${pair.timeId}`).sort().join("+");
}

function timeOrder(timeId: string): number {
  return TIME_ORDER.get(timeId) ?? Number.POSITIVE_INFINITY;
}

function suspectNameMap(facts: Fact[]): Map<string, string> {
  const names = new Map<string, string>();
  for (const fact of facts) {
    fact.suspectIds.forEach((id, index) => {
      const name = fact.mentions.suspects[index];
      if (name) names.set(id, name);
    });
  }
  return names;
}

function mergeLicenses(...licenses: MentionLicense[]): MentionLicense {
  return {
    suspects: unique(licenses.flatMap((license) => license.suspects)),
    items: unique(licenses.flatMap((license) => license.items)),
    locations: unique(licenses.flatMap((license) => license.locations)),
    times: unique(licenses.flatMap((license) => license.times)),
  };
}

function flattenedSourceIds(facts: Fact[]): string[] {
  return unique(facts.flatMap((fact) => fact.componentFactIds ?? [fact.id])).sort();
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

function listNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}
