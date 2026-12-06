import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { PlayerView } from "./api";
import { pawnColors } from "./data";
import { Icon } from "./icons";
import {
  allTagIds, completions, detectTags, emptyTags, filterEntries, MAX_NOTES, nameOf, parseNotebook, serializeNotebook, tagCategories,
  tagCounts, type NoteEntry, type Notebook, type NoteTags, type TagCategory,
} from "./notebook-model";

const AUTOSAVE_MS = 900;

type SaveState = "idle" | "saving" | "saved" | "error";

/** Saves the notes in the background, one write at a time, latest text wins. Never blocks a turn action. */
function useAutosave(saved: string, save: (notes: string) => Promise<boolean>) {
  const [text, setText] = useState(saved);
  const [state, setState] = useState<SaveState>("idle");
  const stored = useRef(saved);
  const inFlight = useRef<Promise<void> | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef(text);
  latest.current = text;

  // Another device or a reconnect brought newer notes: take them unless this page has unsaved typing.
  useEffect(() => {
    if (latest.current === stored.current && saved !== stored.current) { stored.current = saved; setText(saved); }
  }, [saved]);

  function flush() {
    window.clearTimeout(timer.current);
    if (latest.current === stored.current) return;
    const run = async () => {
      while (latest.current !== stored.current) {
        const value = latest.current;
        setState("saving");
        if (!(await save(value))) { setState("error"); return; }
        stored.current = value;
      }
      setState("saved");
    };
    inFlight.current = (inFlight.current ?? Promise.resolve()).then(run);
  }

  function update(value: string) {
    const next = value;
    setText(next);
    latest.current = next;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, AUTOSAVE_MS);
  }

  // Leaving the tab saves at once.
  useEffect(() => () => { flush(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (state !== "saved") return;
    const fade = window.setTimeout(() => setState("idle"), 2200);
    return () => window.clearTimeout(fade);
  }, [state]);

  return { text, update, flush, state };
}

function SaveBadge({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  if (state === "error") return <button type="button" className="nb-save nb-save-error" onClick={onRetry}>Not saved · Retry</button>;
  return <span className={`nb-save nb-save-${state}`} role="status" aria-live="polite">
    {state === "saving" ? "Saving…" : state === "saved" ? <><Icon name="check" size={12} /> Saved</> : <><Icon name="check" size={12} /> Saved</>}
  </span>;
}



function TagChips({ tags, onTag }: { tags: NoteTags; onTag?: (category: TagCategory, id: string) => void }) {
  const list = tagCategories.flatMap(({ key }) => tags[key].map((id) => ({ key, id })));
  if (!list.length) return null;
  return <span className="nb-tags">
    {list.map(({ key, id }) => onTag
      ? <button type="button" key={id} className={`nb-tag nb-tag-${key}`} aria-label={`Show notes about ${nameOf(id)}`}
        style={key === "suspects" ? { "--who": pawnColors[id] } as CSSProperties : undefined}
        onClick={(event) => { event.stopPropagation(); onTag(key, id); }}>{nameOf(id)}</button>
      : <span key={id} className={`nb-tag nb-tag-${key}`}
        style={key === "suspects" ? { "--who": pawnColors[id] } as CSSProperties : undefined}>{nameOf(id)}</span>)}
  </span>;
}

/**
 * The private notebook (items 26 and 42): a ruled page of stamped entries. Each entry is tagged with the suspects,
 * items, rooms and times it names, misspellings included, and the tags are saved with it on the server. Filter by
 * tag, search by keyword, and get the full name offered while typing. Everything saves on its own.
 */
export function PrivateNotes({ me, turn, onSave }: {
  me: PlayerView; turn?: number; onSave: (notes: string) => Promise<boolean>;
}) {
  const { text, update, flush, state } = useAutosave(me.notes, onSave);
  const notebook = useMemo(() => parseNotebook(text), [text]);
  const [entry, setEntry] = useState("");
  const [caret, setCaret] = useState(0);
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterTab, setFilterTab] = useState(0);
  const [filters, setFilters] = useState<NoteTags>(emptyTags);
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [theoryDraft, setTheoryDraft] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ entry: NoteEntry; index: number } | null>(null);
  const [full, setFull] = useState(false);
  const composer = useRef<HTMLTextAreaElement>(null);

  const commit = (next: Notebook) => {
    const serialized = serializeNotebook(next);
    if (serialized.length > MAX_NOTES) { setFull(true); return false; }
    setFull(false);
    update(serialized);
    window.setTimeout(flush, 0);
    return true;
  };

  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), 5000);
    return () => window.clearTimeout(timer);
  }, [undo]);

  const filterCount = allTagIds(filters).length;
  const active = filterCount > 0 || !!query.trim();
  const shown = filterEntries(notebook.entries, filters, query).slice().reverse();
  const counts = tagCounts(notebook.entries, filters);
  const preview = detectTags(entry);
  const suggest = completions(entry, caret);

  function setComposer(value: string, nextCaret: number) {
    setEntry(value);
    setCaret(nextCaret);
    requestAnimationFrame(() => { composer.current?.focus(); composer.current?.setSelectionRange(nextCaret, nextCaret); });
  }

  function complete(name: string) {
    if (!suggest) return;
    const after = entry.slice(caret).replace(/^\s+/, "");
    setComposer(`${entry.slice(0, suggest.start)}${name} ${after}`, suggest.start + name.length + 1);
  }

  function file() {
    const body = entry.trim().replace(/\n+/g, " ");
    if (!body) return;
    const added: NoteEntry = { id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, text: body,
      timestamp: Date.now(), ...(turn ? { turnNumber: turn } : {}), tags: detectTags(body) };
    if (commit({ ...notebook, entries: [added, ...notebook.entries] })) setComposer("", 0);
  }

  function remove(id: string) {
    const index = notebook.entries.findIndex((item) => item.id === id);
    if (index < 0) return;
    setUndo({ entry: notebook.entries[index], index });
    commit({ ...notebook, entries: notebook.entries.filter((item) => item.id !== id) });
    setOpenId(null);
  }

  function saveEdit() {
    if (!editing) return;
    const body = editing.text.trim().replace(/\n+/g, " ");
    const entries = body ? notebook.entries.map((item) => item.id === editing.id ? { ...item, text: body, tags: detectTags(body) } : item)
      : notebook.entries.filter((item) => item.id !== editing.id);
    if (commit({ ...notebook, entries })) { setEditing(null); setOpenId(null); }
  }

  const toggle = (category: TagCategory, id: string) => setFilters((current) => ({
    ...current, [category]: current[category].includes(id) ? current[category].filter((other) => other !== id) : [...current[category], id],
  }));
  const time = (at: number) => at ? new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";
  const category = tagCategories[filterTab];

  return (
    <section className="nb" aria-label="Private notes">
      <header className="nb-head">
        <div>
          <span className="ui-kicker"><Icon name="lock" size={12} /> Private · only you can read these</span>
          <h2>Detective’s Notes</h2>
        </div>
        <SaveBadge state={state} onRetry={flush} />
      </header>

      {me.inspectorNotes.length > 0 && <div className="nb-memos">
        {me.inspectorNotes.map(({ id, text: note }, index) => <article className="nb-memo ui-enter" key={id}>
          <span className="nb-clip" aria-hidden="true" />
          <h3><Icon name="inspector" size={15} /> Inspector’s Note {id.match(/\d+/)?.[0] ?? index + 1}</h3>
          <p>{note}</p>
        </article>)}
      </div>}

      {notebook.entries.length > 0 && <div className="nb-find">
        <label className="nb-search">
          <Icon name="suggest" size={16} />
          <input type="search" value={query} placeholder="Search notes…" aria-label="Search notes" onChange={(event) => setQuery(event.target.value)} />
        </label>
        <button type="button" className={`nb-filter-toggle${filterOpen || filterCount ? " active" : ""}`}
          aria-expanded={filterOpen} onClick={() => setFilterOpen(!filterOpen)}>Filter{filterCount ? ` · ${filterCount}` : ""}</button>
      </div>}
      {filterOpen && notebook.entries.length > 0 && <div className="nb-filter ui-enter">
        <div className="ui-segment" role="tablist" style={{ "--count": tagCategories.length, "--index": filterTab } as CSSProperties}>
          <span className="ui-segment-thumb" aria-hidden="true" />
          {tagCategories.map(({ key, label }, index) => <button key={key} type="button" role="tab" aria-selected={filterTab === index}
            className={filterTab === index ? "active" : ""} onClick={() => setFilterTab(index)}>{label}</button>)}
        </div>
        <div className="nb-chip-row nb-filter-row">
          {category.cards.slice().sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) || a.name.localeCompare(b.name))
            .map(({ id, name }) => {
              const on = filters[category.key].includes(id);
              return <button key={id} type="button" aria-pressed={on} className={`nb-chip${on ? " active" : ""}${counts.get(id) ? "" : " empty"}`}
                onClick={() => toggle(category.key, id)}>{name}{counts.get(id) ? <small>{counts.get(id)}</small> : null}</button>;
            })}
        </div>
      </div>}
      {active && <div className="nb-active">
        {tagCategories.flatMap(({ key }) => filters[key].map((id) => <button key={id} type="button" className="nb-tag nb-tag-on"
          aria-label={`Remove filter ${nameOf(id)}`} onClick={() => toggle(key, id)}>{nameOf(id)} ×</button>))}
        {query.trim() && <span className="nb-tag nb-tag-on">“{query.trim()}”</span>}
        <span className="nb-active-count">{shown.length} of {notebook.entries.length}</span>
        <button type="button" className="nb-clear" onClick={() => { setFilters(emptyTags()); setQuery(""); }}>Clear</button>
      </div>}

      <div className="nb-paper">
        <div className="nb-theory">
          <span className="nb-theory-label">Working theory</span>
          {theoryDraft !== null ? <textarea className="nb-page-edit nb-theory-edit" autoFocus value={theoryDraft} rows={2} aria-label="Working theory"
            onChange={(event) => setTheoryDraft(event.target.value)}
            onBlur={() => { if (commit({ ...notebook, theory: theoryDraft.trim() })) setTheoryDraft(null); }} />
            : <button type="button" className="nb-theory-text" onClick={() => setTheoryDraft(notebook.theory)}>
              {notebook.theory || <em>Tap to write who you think did it…</em>}</button>}
        </div>
        {notebook.entries.length === 0 ? <p className="nb-empty">Nothing written yet. Jot your first lead below — names are tagged for you as you write.</p>
          : shown.length === 0 ? <p className="nb-empty">No entries match. Clear the filter to see every note.</p>
            : <ol className="nb-entries">{shown.map((item) => (
              <li key={item.id} className={`nb-entry${openId === item.id ? " open" : ""}`}>
                {editing?.id === item.id ? <div className="nb-entry-edit">
                  <textarea className="nb-page-edit" autoFocus value={editing.text} rows={2} aria-label="Edit entry"
                    onChange={(event) => setEditing({ id: item.id, text: event.target.value })} />
                  <div className="nb-entry-actions">
                    <button type="button" onClick={() => setEditing(null)}>Cancel</button>
                    <button type="button" className="primary" onClick={saveEdit}>Save</button>
                  </div>
                </div> : <>
                  <button type="button" className="nb-entry-body" aria-expanded={openId === item.id}
                    onClick={() => setOpenId(openId === item.id ? null : item.id)}>
                    {(item.turnNumber || item.timestamp) ? <span className="nb-stamp">
                      {[item.turnNumber ? `Turn ${item.turnNumber}` : "", time(item.timestamp)].filter(Boolean).join(" · ")}</span> : null}
                    <span className="nb-entry-text">{item.text}</span>
                  </button>
                  <TagChips tags={item.tags ?? detectTags(item.text)}
                    onTag={(key, id) => { setFilters({ ...emptyTags(), [key]: [id] }); setQuery(""); }} />
                  {openId === item.id && <div className="nb-entry-actions ui-enter">
                    <button type="button" onClick={() => setEditing({ id: item.id, text: item.text })}><Icon name="pen" size={13} /> Edit</button>
                    <button type="button" className="danger" onClick={() => remove(item.id)}>Delete</button>
                  </div>}
                </>}
              </li>))}</ol>}
      </div>

      {undo && <div className="nb-undo ui-enter" role="status">Entry deleted
        <button type="button" onClick={() => {
          const entries = [...notebook.entries];
          entries.splice(undo.index, 0, undo.entry);
          if (commit({ ...notebook, entries })) setUndo(null);
        }}>Undo</button></div>}
      {full && <p className="nb-full" role="alert">The notebook is full. Delete an old entry to make room.</p>}

      <div className="nb-compose-wrap">
        {suggest && <div className="nb-complete" role="listbox" aria-label="Did you mean">
          {suggest.options.map((name) => <button key={name} type="button" role="option" aria-selected="false" className="nb-complete-option"
            onMouseDown={(event) => event.preventDefault()} onClick={() => complete(name)}>{name}</button>)}
        </div>}
        <div className="nb-compose">
          <textarea ref={composer} rows={2} value={entry} maxLength={600} placeholder="New entry…" aria-label="New entry"
            onChange={(event) => { setEntry(event.target.value); setCaret(event.target.selectionStart ?? event.target.value.length); }}
            onSelect={(event) => setCaret(event.currentTarget.selectionStart ?? 0)}
            onKeyDown={(event) => {
              if (event.key === "Tab" && suggest) { event.preventDefault(); complete(suggest.options[0]); }
              else if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); file(); }
            }} />
          <button type="button" className="nb-file" disabled={!entry.trim()} onClick={file}>File it</button>
        </div>
        {allTagIds(preview).length > 0 && <div className="nb-preview"><span>Tags</span><TagChips tags={preview} /></div>}
      </div>

    </section>
  );
}
