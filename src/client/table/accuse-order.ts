/**
 * The original phone accusation's narrowed view: cards the detective circled come first, cards crossed out on the
 * Cluepad (or marked automatically) drop behind "Show all". A card already picked is never hidden.
 */
export type AccuseCard = { id: string; name: string };

export function orderForAccusation<T extends AccuseCard>(
  cards: readonly T[], opts: { circled: ReadonlySet<string>; struck: ReadonlySet<string>; picked?: string },
) {
  const rank = (id: string) => (opts.circled.has(id) ? 0 : opts.struck.has(id) ? 2 : 1);
  const ordered = cards.map((card, index) => ({ card, index }))
    .sort((a, b) => rank(a.card.id) - rank(b.card.id) || a.index - b.index).map(({ card }) => card);
  const hidden = ordered.filter(({ id }) => opts.struck.has(id) && !opts.circled.has(id) && id !== opts.picked);
  return { visible: ordered.filter((card) => !hidden.includes(card)), hidden };
}

/** Short summary shown over the "show all" control. */
export function narrowedNote(hidden: number, showAll: boolean) {
  if (!hidden) return "";
  return showAll ? "Showing every card." : `${hidden} crossed out on your Cluepad ${hidden === 1 ? "is" : "are"} tucked away.`;
}
