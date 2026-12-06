import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PublicTable } from "./api";
import { HostMomentStage } from "./HostModals";
import { PublicEvidence, PublicReveal } from "./PublicCards";
import { activeHostMoment } from "./host-view-model";

function makeTable(overrides: Partial<PublicTable> = {}): PublicTable {
  return {
    code: "PASS94",
    status: "active",
    version: 9,
    rules: { minPlayers: 2, maxPlayers: 10, secretPassages: true, wrongAccusation: "surrender" },
    players: [
      { id: "p1", name: "Mustard", suspectId: "S02", retired: false, bot: false },
      { id: "p2", name: "Green", suspectId: "S04", retired: false, bot: false },
    ],
    positions: { S02: "L04", S04: "L01" },
    evidence: [],
    publicCardEvents: [],
    pantryCount: 9,
    butlerAvailable: true,
    inspectorNoteIds: [],
    itemRooms: [],
    turn: { number: 3, playerId: "p1", phase: "action", legalDestinations: [], actions: [] },
    ...overrides,
  } as PublicTable;
}

describe("host secret passage outcomes", () => {
  it("stays hidden while the secret-passage cutscene is playing and renders after it completes", () => {
    const table = makeTable({
      moments: [{
        id: "passage-3",
        kind: "passage",
        outcome: "lost",
        turn: 3,
        title: "Secret Passage",
        message: "Mustard got lost in the dark and their turn ended.",
        playerId: "p1",
        expiresAt: Date.now() + 8_000,
        durationMs: 8_000,
      }],
    });
    const { moment } = activeHostMoment(table);
    expect(moment?.kind).toBe("passage");

    const blockedHtml = renderToStaticMarkup(
      createElement(HostMomentStage, {
        moment,
        code: "PASS94",
        onMusicPauseChange: () => {},
        blocked: true,
        onDismiss: () => {},
      }),
    );
    expect(blockedHtml).toBe("");

    const shownHtml = renderToStaticMarkup(
      createElement(HostMomentStage, {
        moment,
        code: "PASS94",
        onMusicPauseChange: () => {},
        blocked: false,
        onDismiss: () => {},
      }),
    );
    expect(shownHtml).toContain('data-testid="host-passage-outcome"');
    expect(shownHtml).toContain('data-outcome="lost"');
    expect(shownHtml).toContain("Lost in the Dark");
    expect(shownHtml).toContain("A draft blows out your candle");
    expect(shownHtml).toContain("Mustard got lost in the dark and their turn ended.");
    expect(shownHtml).toContain("host-stage-timer");
    expect(shownHtml).not.toContain('data-testid="host-moment-continue"');
  });

  it("renders peek outcome with both detectives and a face-down card back without ever revealing a card", () => {
    const table = makeTable({
      moments: [{
        id: "passage-4",
        kind: "passage",
        outcome: "peek",
        turn: 4,
        title: "Secret Passage",
        message: "Mustard peeked at one of Green’s cards.",
        playerId: "p1",
        targetPlayerId: "p2",
        expiresAt: Date.now() + 8_000,
        durationMs: 8_000,
      }],
    });
    const { moment } = activeHostMoment(table);
    const html = renderToStaticMarkup(
      createElement(HostMomentStage, {
        moment,
        code: "PASS94",
        onMusicPauseChange: () => {},
        blocked: false,
        onDismiss: () => {},
      }),
    );
    expect(html).toContain('data-outcome="peek"');
    expect(html).toContain("Mustard");
    expect(html).toContain("Green");
    expect(html).toContain("Mustard peeked at one of Green’s cards.");
    expect(html).toContain("host-passage-card-peek");
    expect(html).toContain("back");
    expect(html).not.toContain("Spyglass");
    expect(html).not.toContain("I01");
    expect(html).not.toContain('data-testid="host-moment-continue"');
  });

  it("renders found-item and clear passage outcomes with auto-advance timer and no Continue button", () => {
    const foundTable = makeTable({
      moments: [{
        id: "passage-5",
        kind: "passage",
        outcome: "found-item",
        turn: 5,
        title: "Secret Passage",
        message: "Mustard found an item in the passage.",
        playerId: "p1",
        expiresAt: Date.now() + 8_000,
        durationMs: 8_000,
      }],
    });
    const foundHtml = renderToStaticMarkup(
      createElement(HostMomentStage, {
        moment: activeHostMoment(foundTable).moment,
        code: "PASS94",
        onMusicPauseChange: () => {},
        blocked: false,
        onDismiss: () => {},
      }),
    );
    expect(foundHtml).toContain('data-outcome="found-item"');
    expect(foundHtml).toContain("Found in the Passage");
    expect(foundHtml).toContain("host-passage-card-found");
    expect(foundHtml).toContain("host-stage-timer");
    expect(foundHtml).not.toContain('data-testid="host-moment-continue"');

    const clearTable = makeTable({
      moments: [{
        id: "passage-6",
        kind: "passage",
        outcome: "clear",
        turn: 6,
        title: "Secret Passage",
        message: "Mustard found a clear passage.",
        playerId: "p1",
        expiresAt: Date.now() + 8_000,
        durationMs: 8_000,
      }],
    });
    const clearHtml = renderToStaticMarkup(
      createElement(HostMomentStage, {
        moment: activeHostMoment(clearTable).moment,
        code: "PASS94",
        onMusicPauseChange: () => {},
        blocked: false,
        onDismiss: () => {},
      }),
    );
    expect(clearHtml).toContain('data-outcome="clear"');
    expect(clearHtml).toContain("Clear Passage");
    expect(clearHtml).not.toContain('data-testid="host-moment-continue"');
  });

  it("renders dropped-evidence reveal and face-up card arrival in the Evidence Room strip", () => {
    const event = {
      id: "drop-5",
      turn: 5,
      type: "passage-drop" as const,
      cards: [{ cardId: "I01", playerId: "p1" }],
    };
    const table = makeTable({
      evidence: ["I01"],
      publicCardEvents: [event],
    });

    const revealHtml = renderToStaticMarkup(
      createElement(PublicReveal, { table, showing: event, blocked: false, dismiss: () => {} }),
    );
    expect(revealHtml).toContain("Dropped in the secret passage by Mustard");
    expect(revealHtml).toContain("Spyglass");

    const stripHtml = renderToStaticMarkup(
      createElement(PublicEvidence, { table, pending: [] }),
    );
    expect(stripHtml).toContain("1 card");
    expect(stripHtml).toContain("Spyglass");
  });
});
