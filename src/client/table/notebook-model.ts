import { ITEMS, LOCATIONS, SUSPECTS, TIMES } from "../../shared/game-elements";

/**
 * The detective's notebook, stored in the player's private `notes` field on the server as the original phone's
 * structured JSON (PhonePlayerPage: { theory, entries: [{ id, text, timestamp, turnNumber, tags }] }), so each entry's
 * tags survive reloads and both phone screens read the same format. Plain text from older tables becomes entries.
 */
export type NoteTags = { suspects: string[]; items: string[]; locations: string[]; times: string[] };
export type NoteEntry = { id: string; text: string; timestamp: number; turnNumber?: number; tags?: NoteTags };
export type Notebook = { theory: string; entries: NoteEntry[] };
export type TagCategory = keyof NoteTags;

export const MAX_NOTES = 8000;
export const tagCategories: { key: TagCategory; label: string; cards: readonly { id: string; name: string }[] }[] = [
  { key: "suspects", label: "Who", cards: SUSPECTS },
  { key: "items", label: "What", cards: ITEMS },
  { key: "locations", label: "Where", cards: LOCATIONS },
  { key: "times", label: "When", cards: TIMES },
];
export const emptyTags = (): NoteTags => ({ suspects: [], items: [], locations: [], times: [] });
const names = new Map([...SUSPECTS, ...ITEMS, ...LOCATIONS, ...TIMES].map(({ id, name }) => [id, name]));
export const nameOf = (id: string) => names.get(id) ?? id;

const stamp = /^\[(?:Turn (\d+)[^\]]*|[^\]]{1,24})\]\s?(.*)$/;

export function parseNotebook(raw: string): Notebook {
  if (!raw?.trim()) return { theory: "", entries: [] };
  try {
    const parsed = JSON.parse(raw) as Partial<Notebook>;
    if (parsed && typeof parsed === "object" && "entries" in parsed && Array.isArray(parsed.entries)) {
      return {
        theory: typeof parsed.theory === "string" ? parsed.theory : "",
        entries: parsed.entries.filter((entry) => entry && typeof entry.text === "string").map((entry, index) => ({
          id: typeof entry.id === "string" ? entry.id : `entry-${index}`,
          text: entry.text, timestamp: Number(entry.timestamp) || 0,
          ...(typeof entry.turnNumber === "number" ? { turnNumber: entry.turnNumber } : {}),
          tags: cleanTags(entry.tags) ?? detectTags(entry.text),
        })),
      };
    }
  } catch { /* Plain text from an older table. */ }
  // Older plain notes: each non-empty line becomes an entry, newest first like the original.
  return {
    theory: "",
    entries: raw.split("\n").map((line) => line.trim()).filter(Boolean).map((line, index) => {
      const match = line.match(stamp);
      const text = match ? match[2] || line : line;
      return { id: `legacy-${index}`, text, timestamp: 0, ...(match?.[1] ? { turnNumber: Number(match[1]) } : {}), tags: detectTags(text) };
    }).reverse(),
  };
}

function cleanTags(tags: unknown): NoteTags | null {
  if (!tags || typeof tags !== "object") return null;
  const source = tags as Partial<Record<TagCategory, unknown>>;
  const list = (value: unknown) => (Array.isArray(value) ? value.filter((id): id is string => typeof id === "string" && names.has(id)) : []);
  return { suspects: list(source.suspects), items: list(source.items), locations: list(source.locations), times: list(source.times) };
}

export const serializeNotebook = (notebook: Notebook) => JSON.stringify(notebook);

// ---------- Tag detection: names, nicknames, common misspellings ----------

export const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();

/** Extra ways players write a card. Whole-phrase matches; short common words (white, green) only with a title. */
const extraAliases: Record<string, string[]> = {
  S01: ["scarlet", "scarlett", "mrs scarlet", "ms scarlet", "miss scarlett", "mrs scarlett", "ms scarlett"],
  S02: ["mustard", "col mustard", "colonel", "the colonel"],
  S03: ["mrs white", "missus white", "ms white"],
  S04: ["mr green", "mister green"],
  S05: ["peacock", "mrs peacock", "ms peacock"],
  S06: ["plum", "prof plum", "professor plum", "the professor"],
  S07: ["meadow brook", "meadowbrook", "mrs meadow brook", "mrs meadowbrook"],
  S08: ["azure", "prince azure", "the prince"],
  S09: ["lavender", "lady lavender"],
  S10: ["rusty"],
  I01: ["spyglass", "spy glass", "telescope"], I02: ["revolver", "pistol", "gun"], I03: ["rare book", "book"],
  I04: ["medal"], I05: ["billfold", "wallet"], I06: ["gold pen", "pen"], I07: ["letter opener", "opener"],
  I08: ["crystal paperweight", "paperweight", "paper weight"], I09: ["pocket watch", "pocketwatch"],
  I10: ["jade hairpin", "hairpin", "hair pin"], I11: ["scarab brooch", "scarab", "brooch", "broach"],
  L03: ["dining room", "dining"], L06: ["conservatory"], L07: ["billiard room", "billiards", "billiard"],
  L10: ["rose garden", "garden"], L11: ["fountain"],
  T02: ["breakfast"], T03: ["late morning", "morning"], T05: ["early afternoon", "afternoon"], T06: ["tea time", "teatime"],
};
/** Words long and distinctive enough to match with one or two typos (Scarlette, Mustrad, Lavendar, Conservatroy). */
const fuzzyKeys: [string, string][] = [];

type Matcher = { id: string; category: TagCategory; aliases: string[] };
const matchers: Matcher[] = tagCategories.flatMap(({ key, cards }) => cards.map(({ id, name }) => {
  const aliases = new Set([normalize(name), ...(extraAliases[id] ?? []).map(normalize)]);
  for (const alias of aliases) for (const word of alias.split(" ")) {
    if (word.length >= 7 && !["morning", "afternoon", "colonel", "professor", "prince"].includes(word)) fuzzyKeys.push([word, id]);
  }
  return { id, category: key, aliases: [...aliases] };
}));
const categoryOf = new Map(matchers.map(({ id, category }) => [id, category]));

function distance(a: string, b: string, limit: number) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  let older: number[] = [];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      // Transposed letters (Mustrad) count as one typo.
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], older[j - 2] + 1);
      best = Math.min(best, row[j]);
    }
    if (best > limit) return limit + 1;
    older = previous;
    previous = row;
  }
  return previous[b.length];
}
const typos = (word: string) => (word.length >= 9 ? 2 : 1);

/** The card a single typed word most likely means, allowing typos, or null. */
export function fuzzyCard(word: string): string | null {
  const w = normalize(word).replace(/ /g, "");
  if (w.length < 6) return null;
  let found: string | null = null, bestScore = 99;
  for (const [key, id] of fuzzyKeys) {
    const d = key === w ? 0 : distance(w, key, typos(key));
    if (d <= typos(key) && d < bestScore) { bestScore = d; found = id; }
  }
  return found;
}

export function detectTags(text: string): NoteTags {
  const padded = ` ${normalize(text)} `;
  const found = new Set<string>();
  for (const { id, aliases } of matchers) if (aliases.some((alias) => padded.includes(` ${alias} `))) found.add(id);
  // A night mentioned as part of midnight is midnight only.
  if (found.has("T10") && !/ night /.test(padded.replace(/ midnight /g, " "))) found.delete("T09");
  const words = padded.trim().split(" ");
  for (let index = 0; index < words.length; index++) {
    for (const candidate of [words[index], words[index] + (words[index + 1] ?? "")]) {
      const id = fuzzyCard(candidate);
      if (id) found.add(id);
    }
  }
  const tags = emptyTags();
  for (const id of found) tags[categoryOf.get(id)!].push(id);
  for (const key of Object.keys(tags) as TagCategory[]) tags[key].sort();
  return tags;
}

export const allTagIds = (tags: NoteTags) => [...tags.suspects, ...tags.items, ...tags.locations, ...tags.times];

// ---------- Filters and search ----------

export function filterEntries(entries: NoteEntry[], active: NoteTags, query: string) {
  const want = allTagIds(active);
  const q = normalize(query);
  return entries.filter((entry) => {
    const ids = new Set(allTagIds(entry.tags ?? detectTags(entry.text)));
    if (!want.every((id) => ids.has(id))) return false;
    if (!q) return true;
    const haystack = ` ${normalize(entry.text)} ${[...ids].map((id) => normalize(nameOf(id))).join(" ")} `;
    return q.split(" ").every((word) => haystack.includes(word) || [...ids].includes(fuzzyCard(word) ?? "-"));
  });
}

/** How many entries carry each tag, given the other active filters (original noteTagCounts). */
export function tagCounts(entries: NoteEntry[], active: NoteTags) {
  const counts = new Map<string, number>();
  const want = allTagIds(active);
  for (const entry of entries) {
    const ids = new Set(allTagIds(entry.tags ?? detectTags(entry.text)));
    for (const id of ids) if (want.filter((other) => other !== id).every((other) => ids.has(other))) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

// ---------- Autocomplete while typing a name ----------

/** Full card names for the word being typed before the caret: prefix matches first, then likely misspellings. */
export function completions(text: string, caret: number): { start: number; options: string[] } | null {
  const before = text.slice(0, caret);
  const match = before.match(/([A-Za-z][A-Za-z.\-']*)(?: ([A-Za-z][A-Za-z\-']*))?$/);
  if (!match) return null;
  const fragments = match[2] ? [{ value: `${match[1]} ${match[2]}`, start: caret - match[0].length }, { value: match[2], start: caret - match[2].length }]
    : [{ value: match[1], start: caret - match[1].length }];
  for (const { value, start } of fragments) {
    const q = normalize(value);
    if (q.length < 2) continue;
    const options: string[] = [];
    for (const [, name] of names) {
      const n = normalize(name);
      if (n === q) continue;
      if (n.startsWith(q) || n.split(" ").some((word) => word.startsWith(q) && q.length >= 3)) options.push(name);
    }
    const fuzzy = q.length >= 6 ? fuzzyCard(q) : null;
    if (fuzzy && !options.includes(nameOf(fuzzy)) && normalize(nameOf(fuzzy)) !== q) options.push(nameOf(fuzzy));
    if (options.length) return { start, options: options.slice(0, 4) };
  }
  return null;
}
