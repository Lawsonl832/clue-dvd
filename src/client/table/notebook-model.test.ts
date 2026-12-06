import { describe, expect, it } from "vitest";
import { completions, detectTags, filterEntries, parseNotebook, serializeNotebook, tagCounts } from "./notebook-model";

describe("detective notebook tags (item 42)", () => {
  it("tags names, nicknames and misspellings by category", () => {
    expect(detectTags("Miss Scarlett was in the kitchen at tea time with the gold pen")).toEqual({
      suspects: ["S01"], items: ["I06"], locations: ["L04"], times: ["T06"],
    });
    expect(detectTags("Mustrad and Lavendar near the Conservatroy").suspects).toEqual(["S02", "S09"]);
    expect(detectTags("near the Conservatroy").locations).toEqual(["L06"]);
    expect(detectTags("Meadowbrook hid the wallet").suspects).toEqual(["S07"]);
    expect(detectTags("Meadowbrook hid the wallet").items).toEqual(["I05"]);
    expect(detectTags("midnight").times).toEqual(["T10"]);
    expect(detectTags("night and midnight").times).toEqual(["T09", "T10"]);
    // Common words are not names: white wine, a green coat, winner, while.
    expect(detectTags("white wine, a green coat, the winner, while we wait")).toEqual({ suspects: [], items: [], locations: [], times: [] });
  });

  it("filters by every active tag and searches by keyword, typos included", () => {
    const entries = ["Scarlet in the Library", "Scarlet at Dusk", "Plum had the revolver in the Library"]
      .map((text, index) => ({ id: String(index), text, timestamp: 0, tags: detectTags(text) }));
    expect(filterEntries(entries, { suspects: ["S01"], items: [], locations: ["L08"], times: [] }, "").map(({ id }) => id)).toEqual(["0"]);
    expect(filterEntries(entries, { suspects: [], items: [], locations: [], times: [] }, "revolver").map(({ id }) => id)).toEqual(["2"]);
    expect(filterEntries(entries, { suspects: [], items: [], locations: [], times: [] }, "scarlett").map(({ id }) => id)).toEqual(["0", "1"]);
    expect(tagCounts(entries, { suspects: ["S01"], items: [], locations: [], times: [] }).get("L08")).toBe(1);
  });

  it("offers full names while typing", () => {
    expect(completions("Saw Scar", 8)?.options).toContain("Miss Scarlet");
    expect(completions("Saw Mrs. Pea", 12)?.options).toEqual(["Mrs. Peacock"]);
    expect(completions("the Lavendar", 12)?.options).toContain("Lady Lavender");
    expect(completions("the ", 4)).toBeNull();
  });

  it("round-trips the original structured format and migrates plain text", () => {
    const book = { theory: "Rusty", entries: [{ id: "a", text: "Rusty at Dawn", timestamp: 5, turnNumber: 2, tags: detectTags("Rusty at Dawn") }] };
    expect(parseNotebook(serializeNotebook(book))).toEqual(book);
    const legacy = parseNotebook("[Turn 3 · 9:00 PM] Check the Library.\nAsk about Tea Time.");
    expect(legacy.entries.map(({ text, turnNumber }) => [text, turnNumber])).toEqual([["Ask about Tea Time.", undefined], ["Check the Library.", 3]]);
    expect(legacy.entries[1].tags?.locations).toEqual(["L08"]);
  });
});
