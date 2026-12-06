import { useEffect, useRef, useState, type ReactNode } from "react";

/** Read in CSS as --motion-slow; the sheet stays mounted this long so it can slide out. */
const EXIT_MS = 320;

/**
 * A bottom sheet over everything, including the hand dock: slides up on a soft scrim, slides back down on close.
 * Pass `onClose` to let a tap on the scrim, Escape or the handle dismiss it; leave it out for a choice that must be made.
 */
export function Sheet({ open, onClose, label, children, tone, full }: {
  open: boolean; onClose?: () => void; label: string; children: ReactNode; tone?: "gold" | "private";
  /** Takes over the whole screen under the header instead of a centred box (owner item 125). */
  full?: boolean;
}) {
  const [mounted, setMounted] = useState(open);
  const [leaving, setLeaving] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) { setMounted(true); setLeaving(false); return; }
    if (!mounted) return;
    setLeaving(true);
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => { setMounted(false); setLeaving(false); }, reduced ? 0 : EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [open, mounted]);

  useEffect(() => {
    if (!open) return;
    panel.current?.focus({ preventScroll: true });
    if (!onClose) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!mounted) return null;
  return (
    <div className={`ui-sheet-layer${full ? " ui-sheet-full" : ""}${leaving ? " ui-leaving" : ""}`}>
      <div className="ui-sheet-scrim" aria-hidden="true" onClick={onClose} />
      <div ref={panel} className={`ui-sheet${tone ? ` ui-sheet-${tone}` : ""}`} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
        {onClose ? <button type="button" className="ui-sheet-handle" aria-label="Close" onClick={onClose}><i /></button>
          : <span className="ui-sheet-handle" aria-hidden="true"><i /></span>}
        {children}
      </div>
    </div>
  );
}
