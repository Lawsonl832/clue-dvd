import type { CSSProperties } from "react";
import { CardImg } from "./card-art";
import { cardNames, pawnColors } from "./data";
import "./card-bank.css";

/**
 * The one card component (owner item 38). Every card face is the printed art, whole and uncropped, with no label bar:
 * the card already prints its name. Theme lives in the frame, glow and backdrop.
 *
 *   size   tiny (map token, face-up strip) · small (hand) · medium (picker grid) · large (selected, reveal, received)
 *          · fill (fills a parent that owns the geometry, such as the hand fan or a card flight)
 *   state  rest · selected (today's chosen look: gold edge, glow, lifted) · choice (beckons) · muted · back (face down)
 *
 * Assets come from build/card-art/bank.py; see docs/digital/CARD_BANK.md.
 */
export type CardSize = "tiny" | "small" | "medium" | "large" | "fill";
export type CardState = "rest" | "selected" | "choice" | "muted" | "back";

const displayed: Record<CardSize, string> = {
  tiny: "48px", small: "(min-width: 700px) 110px, 24vw", medium: "(min-width: 700px) 140px, 26vw",
  large: "min(72vw, 52vh, 380px)", fill: "(min-width: 700px) 200px, 40vw",
};

export function Card({ id, size = "medium", state = "rest", sizes, highResolution = size === "large", className = "", style, label }: {
  id: string; size?: CardSize; state?: CardState; sizes?: string; highResolution?: boolean; className?: string; style?: CSSProperties;
  /** Accessible name; defaults to the card name, or "Face-down card". Pass "" inside a control that names itself. */
  label?: string;
}) {
  const name = label ?? (state === "back" ? "Face-down card" : cardNames[id] ?? id);
  return (
    <span className={`cb cb-${size} cb-${state}${className ? ` ${className}` : ""}`} style={style}
      role={name ? "img" : undefined} aria-label={name || undefined} aria-hidden={name ? undefined : true}>
      <CardImg id={state === "back" ? "back" : id} sizes={sizes ?? displayed[size]} highResolution={highResolution} alt="" />
    </span>
  );
}

const medallionWidths = [160, 320, 640];
const pawnWidths = [96, 192, 384];

/** A suspect's round portrait in a suspect-coloured, gold-bevelled ring (baked art, transparent corners). */
export function Medallion({ id, size = 64, live, className = "" }: { id: string; size?: number; live?: boolean; className?: string }) {
  return (
    <span className={`cb-medallion${live ? " cb-live" : ""}${className ? ` ${className}` : ""}`}
      style={{ "--size": `${size}px`, "--who": pawnColors[id] } as CSSProperties}>
      <img src={`/images/cards/bank/${id}-medallion-320.webp`} alt="" loading="lazy" decoding="async" draggable={false} sizes={`${size}px`}
        srcSet={medallionWidths.map((width) => `/images/cards/bank/${id}-medallion-${width}.webp ${width}w`).join(", ")} />
    </span>
  );
}

/** The board token: a thick suspect-coloured rim and glossy dome around the portrait. */
export function Pawn({ id, size = 40, className = "" }: { id: string; size?: number; className?: string }) {
  return (
    <img className={`cb-pawn${className ? ` ${className}` : ""}`} style={{ "--size": `${size}px` } as CSSProperties}
      src={`/images/cards/bank/${id}-pawn-192.webp`} alt="" loading="lazy" decoding="async" draggable={false} sizes={`${size}px`}
      srcSet={pawnWidths.map((width) => `/images/cards/bank/${id}-pawn-${width}.webp ${width}w`).join(", ")} />
  );
}

const portraitWidths = [320, 640];

/** The arched-portrait art (owner item 39): head, hat and hair whole with room below the chin, aspect 0.86. */
export function Portrait({ id, sizes = "120px", className = "" }: { id: string; sizes?: string; className?: string }) {
  return (
    <img className={`cb-portrait${className ? ` ${className}` : ""}`} src={`/images/cards/bank/${id}-portrait-320.webp`} alt=""
      loading="lazy" decoding="async" draggable={false} sizes={sizes}
      srcSet={portraitWidths.map((width) => `/images/cards/bank/${id}-portrait-${width}.webp ${width}w`).join(", ")} />
  );
}
