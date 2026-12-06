import { createElement, type ImgHTMLAttributes } from "react";
import { ITEMS, LOCATIONS, SUSPECTS, TIMES } from "../../shared/game-elements";

const base = "/images/cards";
const bankWidths = [160, 320, 480];

/**
 * Routine card views use the small bank art and let the browser load images near the viewport.
 * Zooms and full-size overlays opt in to larger sources when they mount.
 */
export function CardImg({ id, sizes, highResolution = false, alt = "", ...rest }: {
  id: string; sizes: string; highResolution?: boolean;
} & ImgHTMLAttributes<HTMLImageElement>) {
  const stem = `${base}/${id}`;
  const webp = id === "inspector"
    ? [`${stem}-640.webp 640w`]
    : bankWidths.map((width) => `${base}/bank/${id}-${width}.webp ${width}w`);
  if (highResolution) {
    if (id !== "inspector") webp.push(`${stem}-640.webp 640w`);
    webp.push(`${stem}-1400.webp 1400w`);
  }
  return createElement("picture", null,
    createElement("source", { type: "image/webp", srcSet: webp.join(", "), sizes }),
    createElement("img", {
      src: `${stem}-640.jpg`,
      srcSet: highResolution ? `${stem}-640.jpg 640w, ${stem}-1400.jpg 1400w` : undefined,
      sizes, alt, loading: highResolution ? "eager" : "lazy", decoding: "async", draggable: false, ...rest,
    }));
}

export const allCardIds = [...SUSPECTS, ...ITEMS, ...LOCATIONS, ...TIMES].map(({ id }) => id);
