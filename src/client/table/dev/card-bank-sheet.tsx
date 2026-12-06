// Dev only, never imported by the app: renders the card bank contact sheet or the portrait options with the real
// components, for screenshots. Load in the Vite dev server: import("/src/client/table/dev/card-bank-sheet.tsx?mode=bank").
import { createElement as h, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import { ITEMS, LOCATIONS, SUSPECTS, TIMES } from "../../../shared/game-elements";
import { Card, Medallion, Pawn, Portrait } from "../Card";
import { pawnColors } from "../data";
import "../../styles.css";
import "../table.css";
import "../phone-ui.css";

const all = [...SUSPECTS, ...ITEMS, ...LOCATIONS, ...TIMES];
const css = `
body { margin: 0; background: #0b0e16; color: #ece6dc; font-family: "Crimson Text", serif; }
.sheet { padding: 28px; display: grid; gap: 18px; }
.sheet h1 { margin: 0; font: 1.6rem Cinzel, serif; letter-spacing: .12em; color: #ffdf84; text-transform: uppercase; }
.sheet .legend { display: grid; grid-template-columns: 150px 46px 104px 140px 140px 140px 140px 180px 104px 96px 56px; gap: 18px; align-items: end;
  font: .7rem Cinzel, serif; letter-spacing: .16em; text-transform: uppercase; color: #bfa16a; }
.cols { display: grid; grid-template-columns: 1fr 1fr; gap: 0 48px; }
.row { display: grid; grid-template-columns: 150px 46px 104px 140px 140px 140px 140px 180px 104px 96px 56px; gap: 18px; align-items: center;
  padding: 16px 0; border-top: 1px solid rgba(242, 194, 48,.14); }
.row > b { font: .8rem Cinzel, serif; letter-spacing: .08em; color: #e8d9b4; }
.row > b small { display: block; color: #8e8471; font: .75rem "Crimson Text", serif; }
.row .cb-small { --cb-w: 104px; } .row .cb-medium { --cb-w: 140px; } .row .cb-large { --cb-w: 180px; }
.arch { display: block; width: 104px; border-radius: 999px 999px 10px 10px; overflow: hidden; border: 2px solid #c4a049; box-shadow: 0 8px 16px rgba(0,0,0,.5); }
.opts { padding: 26px; display: grid; gap: 22px; }
.opts h1 { margin: 0; font: 1.5rem Cinzel, serif; letter-spacing: .12em; color: #ffdf84; text-transform: uppercase; }
.opts p { margin: 0; color: #cfc2a8; max-width: 70ch; }
.grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 14px; }
.tile { display: grid; justify-items: center; gap: 6px; padding: 8px 6px 10px; border-radius: 16px; background: rgba(0,0,0,.25); border: 1px solid rgba(242, 194, 48,.16); }
.tile.sel { background: radial-gradient(circle at 50% 20%, color-mix(in srgb, var(--who) 30%, transparent), transparent 70%); border-color: var(--who); }
.tile small { font: .62rem Cinzel, serif; letter-spacing: .1em; text-transform: uppercase; color: #efe4cf; text-align: center; }
.optA .cb { --cb-w: 100%; width: 100%; --cb-edge: var(--who); border-width: 2px;
  box-shadow: 0 10px 20px rgba(0,0,0,.5), 0 0 0 3px rgba(0,0,0,.45), 0 0 18px color-mix(in srgb, var(--who) 35%, transparent); }
.optA .sel .cb { transform: translateY(-6px) rotate(-1.5deg); box-shadow: 0 14px 24px rgba(0,0,0,.55), 0 0 0 2px #ffdf84, 0 0 26px color-mix(in srgb, var(--who) 70%, transparent); }
.optA .tile small { display: none; }
.optB .sel .cb-medallion { filter: drop-shadow(0 0 14px var(--who)) drop-shadow(0 8px 10px rgba(0,0,0,.6)); transform: scale(1.06); }
.plaque { position: relative; display: grid; place-items: center; width: 100%; aspect-ratio: .82; border-radius: 999px 999px 12px 12px; overflow: hidden;
  background: repeating-conic-gradient(from 180deg at 50% 46%, color-mix(in srgb, var(--who) 42%, #1a140c) 0 6deg, color-mix(in srgb, var(--who) 18%, #120e0a) 6deg 12deg);
  border: 2px solid #c4a049; box-shadow: inset 0 0 0 4px #120e0a, inset 0 0 0 5px rgba(243,211,130,.5), 0 10px 20px rgba(0,0,0,.5); }
.plaque::after { content: ""; position: absolute; left: 50%; top: 6px; width: 12px; height: 12px; translate: -50% 0; rotate: 45deg; background: #ffdf84; box-shadow: 0 0 8px rgba(243,211,130,.7); }
.plaque::before { content: ""; position: absolute; left: 10%; right: 10%; bottom: 10%; height: 2px; background: linear-gradient(90deg, transparent, #c4a049, transparent); }
.optC .sel .plaque { border-color: #ffdf84; box-shadow: inset 0 0 0 4px #120e0a, inset 0 0 0 5px #ffdf84, 0 0 24px var(--who), 0 10px 20px rgba(0,0,0,.5); }
.uses { display: flex; align-items: center; gap: 18px; padding: 14px; border-radius: 16px; background: rgba(0,0,0,.3); }
`;

function bank() {
  const rows = all.map(({ id, name }) => h("div", { className: "row", key: id },
    h("b", null, name, h("small", null, id)),
    h(Card, { id, size: "tiny" }), h(Card, { id, size: "small" }), h(Card, { id, size: "medium" }),
    h(Card, { id, size: "medium", state: "selected" }), h(Card, { id, size: "medium", state: "choice" }),
    h(Card, { id, size: "medium", state: "muted" }), h(Card, { id, size: "large" }),
    id.startsWith("S") ? h("span", { className: "arch" }, h(Portrait, { id, sizes: "104px" })) : h("span"),
    id.startsWith("S") ? h(Medallion, { id, size: 96 }) : h("span"), id.startsWith("S") ? h(Pawn, { id, size: 56 }) : h("span")));
  const legend = h("div", { className: "legend" }, ...["Card", "tiny", "small", "medium", "selected", "choice", "muted", "large", "portrait", "medallion", "pawn"].map((t) => h("span", { key: t }, t)));
  return h("div", { className: "sheet" }, h("h1", null, "Card bank · 42 cards × states"),
    h("div", { className: "cols" }, h("div", null, legend, rows.slice(0, 21)), h("div", null, legend, rows.slice(21))));
}

function option(key: string, title: string, text: string, face: (id: string) => ReturnType<typeof h>) {
  return h("section", { className: `opts opt${key}`, key },
    h("h1", null, `Option ${key} · ${title}`), h("p", null, text),
    h("div", { className: "grid" }, SUSPECTS.map(({ id, name }, index) => h("div", {
      key: id, className: `tile${index === 8 ? " sel" : ""}`, style: { "--who": pawnColors[id] } as CSSProperties,
    }, face(id), h("small", null, name)))),
    h("div", { className: "uses" }, h(Medallion, { id: "S04", size: 72, live: true }), h(Pawn, { id: "S04", size: 40 }), h(Pawn, { id: "S01", size: 40 }), h(Pawn, { id: "S09", size: 40 }),
      h("span", { style: { color: "#cfc2a8" } }, "Shared everywhere else: waiting medallion, turn banner, board pawns")));
}

function portraits() {
  return h("div", null,
    option("A", "Full card, suspect frame", "The whole printed card, never cropped, in a frame and glow of the suspect's colour. Selected tile lifts with the gold edge.",
      (id) => h(Card, { id, size: "medium", label: "" })),
    option("B", "Crafted medallion", "Baked portrait coin: suspect-coloured lit rim, gold bead, soft dome highlight. Selected tile glows in the suspect's colour.",
      (id) => h(Medallion, { id, size: 112 })),
    option("C", "Art Deco plaque", "The medallion set on a sunburst arch plaque in the suspect's colour with a gold keystone, for a 1926 manor feel.",
      (id) => h("span", { className: "plaque" }, h(Medallion, { id, size: 96 }))));
}

const mode = new URL(import.meta.url).searchParams.get("mode") ?? "bank";
const style = document.createElement("style");
style.textContent = css;
document.head.appendChild(style);
document.body.innerHTML = "<div id=sheet></div>";
document.documentElement.className = "";
createRoot(document.getElementById("sheet")!).render(mode === "bank" ? bank() : portraits());
