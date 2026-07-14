import { describe, expect, it } from "vitest";
import { ITEMS, LOCATIONS, SUSPECTS, TIME_PERIODS } from "../data/game-elements";
import { OCCASION_FAMILIES } from "../data/occasion-catalog";
import type { Answer } from "./ai-mystery-schemas";
import { factKillsCell, harvestFacts } from "./fact-harvest";
import { SeededRandom } from "./seeded-random";
import { simulateWorld } from "./world-sim";

const TIME_ORDER = new Map(TIME_PERIODS.map((time) => [time.id, time.order]));

function answerFor(seed: number): Answer {
  const rng = new SeededRandom(seed * 7_919 + 13);
  return {
    suspectId: rng.pick(SUSPECTS).id,
    itemId: rng.pick(ITEMS).id,
    locationId: rng.pick(LOCATIONS).id,
    timeId: rng.pick(TIME_PERIODS).id,
  };
}

describe("scene packet composition", () => {
  const cases = Array.from({ length: 32 }, (_, index) => {
    const seed = index + 1;
    const answer = answerFor(seed);
    const world = simulateWorld({
      seed,
      attempt: 1,
      answer,
      occasionFamily: OCCASION_FAMILIES[index % OCCASION_FAMILIES.length],
    });
    return { answer, facts: harvestFacts(world) };
  });

  it("offers chronological multi-fact scenes without changing evidence semantics", () => {
    const packets = cases.flatMap(({ facts }) => facts.filter((fact) =>
      fact.sceneEvidenceMode === "scene_progression"
    ));
    expect(packets.length).toBeGreaterThan(0);
    expect(packets.some((packet) =>
      packet.components?.[0]?.episodeId !== packet.components?.[1]?.episodeId
    )).toBe(true);

    for (const packet of packets) {
      expect(packet.components?.length).toBeGreaterThanOrEqual(2);
      expect(packet.components?.length).toBeLessThanOrEqual(3);
      expect(packet.componentFactIds?.length).toBe(packet.components?.length);
      expect(packet.sceneThreadKey).toBeTruthy();
      const [setup, continuation] = packet.components!;
      const setupStart = Math.min(...setup.timeIds.map((id) => TIME_ORDER.get(id)!));
      const setupEnd = Math.max(...setup.timeIds.map((id) => TIME_ORDER.get(id)!));
      const continuationStart = Math.min(...continuation.timeIds.map((id) => TIME_ORDER.get(id)!));
      const continuationEnd = Math.max(...continuation.timeIds.map((id) => TIME_ORDER.get(id)!));
      expect(continuationStart).toBeGreaterThanOrEqual(setupStart);
      expect(continuationEnd).toBeGreaterThan(setupEnd);

      for (const suspect of SUSPECTS) {
        for (const item of ITEMS) {
          for (const location of LOCATIONS) {
            for (const time of TIME_PERIODS) {
              expect(factKillsCell(packet, suspect.id, item.id, location.id, time.id)).toBe(
                packet.components!.some((component) =>
                  factKillsCell(component, suspect.id, item.id, location.id, time.id)
                )
              );
            }
          }
        }
      }
    }
  });

  it("keeps exact time licenses aligned and never eliminates the hidden answer", () => {
    for (const { answer, facts } of cases) {
      for (const packet of facts.filter((fact) => fact.sceneEvidenceMode === "scene_progression")) {
        for (const timeName of packet.mentions.times) {
          const time = TIME_PERIODS.find((candidate) => candidate.name === timeName);
          expect(time).toBeDefined();
          expect(packet.timeIds).toContain(time!.id);
          expect(packet.writerBrief).toContain(timeName);
        }
        expect(packet.mentions.times.length).toBeGreaterThan(0);
        expect(factKillsCell(packet, answer.suspectId, answer.itemId, answer.locationId, answer.timeId)).toBe(false);
        expect(packet.questionedMovementPairs?.some((pair) => pair.timeId === answer.timeId) ?? false).toBe(false);
      }
    }
  });
});
