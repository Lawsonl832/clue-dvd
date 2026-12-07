/**
 * Item 186 (owner, Dec 6): Inspector Brown's and Ashe's pictures rotate through the painted set, a different one per
 * moment (stable for that moment, so a redraw never swaps it). Only the painted style is used; the old 3D renders of
 * "Inspector Brown 2/3" join once their redraws are in.
 */
export const INSPECTOR_ART = ["/images/ui/Inspector Brown.png", "/images/ui/Inspector Calling.png", "/images/ui/Inspector Brown 2.png", "/images/ui/Inspector Brown 3.png"];
export const BUTLER_ART = ["/images/ui/Butler Clue.png", "/images/ui/Butler Image.png", "/images/ui/Butler Image 2.png"];

export function pickArt(set: readonly string[], seed: string): string {
  let hash = 2166136261;
  for (const char of seed) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  return set[hash % set.length];
}
