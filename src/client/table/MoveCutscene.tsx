import { useLayoutEffect, useMemo, useRef, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import type { MoveEvent } from "../../table/model";
import type { BoardLayout } from "./board-layout";
import { Pawn as BankPawn } from "./Card";
import { cardImages, cardNames, pawnColors } from "./data";
import { moveRoute, roomCenter, type Point } from "./routes";

const SVG = "http://www.w3.org/2000/svg";
const PUSH = 650;
const TRAVEL = 1900;
const PULL = 600;
const TOTAL = 3700;
const REDUCED_TOTAL = 1800;
const ZOOM = 1.75;
const SAMPLES = 36;

type Sample = { x: number; y: number; angle: number };

function sampleRoute(stage: HTMLElement, d: string, aspect: number) {
  // Measure inside the document: some engines cannot measure a detached path.
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.style.cssText = "position:absolute;width:0;height:0;visibility:hidden";
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("d", d);
  svg.appendChild(path);
  stage.appendChild(svg);
  const length = path.getTotalLength();
  const at = (distance: number) => path.getPointAtLength(Math.max(0, Math.min(length, distance)));
  const samples: Sample[] = Array.from({ length: SAMPLES }, (_, index) => {
    const here = at(length * index / (SAMPLES - 1));
    const ahead = at(length * index / (SAMPLES - 1) + .6);
    const behind = at(length * index / (SAMPLES - 1) - .6);
    // The board is 1.3 times wider than tall, so horizontal steps look longer on screen.
    const angle = Math.atan2(ahead.y - behind.y, (ahead.x - behind.x) * aspect) * 180 / Math.PI;
    return { x: here.x, y: here.y, angle };
  });
  svg.remove();
  return { samples, length };
}

function camera([x, y]: Point, zoom: number) {
  const clamp = (value: number) => Math.min(0, Math.max(100 - 100 * zoom, value));
  return `translate(${clamp(50 - zoom * x)}%, ${clamp(50 - zoom * y)}%) scale(${zoom})`;
}

export function MoveCutscene({ move, stage, boardLayout, playerName, onDone }: {
  move: MoveEvent; stage: HTMLDivElement; boardLayout: BoardLayout; playerName?: string; onDone: () => void;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const finished = useRef(false);
  const done = useRef(onDone);
  done.current = onDone;
  const passage = move.via === "secret-passage";
  const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const route = moveRoute(boardLayout, move.fromRoomId, move.toRoomId, move.via);
  const color = pawnColors[move.suspectId];

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    done.current();
  };

  useLayoutEffect(() => {
    const animations: Animation[] = [];
    const run = (element: Element | null | undefined, frames: Keyframe[], options: KeyframeAnimationOptions) => {
      if (element) animations.push(element.animate(frames, { fill: "both", ...options }));
    };
    const total = reduced ? REDUCED_TOTAL : TOTAL;
    const card = overlay.current?.querySelector(".table-cutscene-arrival");
    const caption = overlay.current?.querySelector(".table-cutscene-caption");

    if (reduced) {
      run(card, [{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .82 }, { opacity: 0 }], { duration: total });
    } else {
      const { samples, length } = sampleRoute(stage, route, boardLayout.aspect);
      const start = (index: number) => (PUSH + TRAVEL * index / (SAMPLES - 1)) / TOTAL;
      const from = roomCenter(boardLayout, move.fromRoomId);
      const to = samples[samples.length - 1];
      const pullEnd = (PUSH + TRAVEL + PULL) / TOTAL;

      // Camera: push in on the origin, ride along the route, then pull back to the whole house.
      stage.classList.add("table-board-stage-cinema");
      run(stage, [
        { transform: camera([50, 50], 1), offset: 0, easing: "cubic-bezier(.5,0,.2,1)" },
        { transform: camera(from, ZOOM), offset: PUSH / TOTAL },
        ...samples.map(({ x, y }, index) => ({ transform: camera([x, y], ZOOM), offset: start(index) })),
        { transform: camera([50, 50], 1), offset: pullEnd, easing: "ease-out" },
        { transform: camera([50, 50], 1), offset: 1 },
      ], { duration: TOTAL });

      const path = samples.map(({ x, y }, index) => ({ left: `${x}%`, top: `${y}%`, offset: start(index) }));
      const follow = [{ left: `${from[0]}%`, top: `${from[1]}%`, offset: 0 }, ...path, { left: `${to.x}%`, top: `${to.y}%`, offset: 1 }];
      const traveler = layer.current?.querySelector(".table-cutscene-traveler");
      const spot = layer.current?.querySelector(".table-cutscene-spot");
      run(spot, follow, { duration: TOTAL });
      run(spot?.firstElementChild, [{ opacity: 0 }, { opacity: 1, offset: PUSH / TOTAL }, { opacity: 1, offset: (PUSH + TRAVEL) / TOTAL }, { opacity: 0, offset: pullEnd }, { opacity: 0 }],
        { duration: TOTAL });
      run(traveler, follow, { duration: TOTAL });

      if (passage) {
        // Fade out down the origin stair, travel as an ember through the tunnel, rise from the far stair.
        const down = boardLayout.stairs[move.fromRoomId] ?? from;
        const up = boardLayout.stairs[move.toRoomId] ?? [to.x, to.y];
        const enter = PUSH / TOTAL + Math.hypot(down[0] - from[0], down[1] - from[1]) / length * TRAVEL / TOTAL;
        const exit = (PUSH + TRAVEL) / TOTAL - Math.hypot(to.x - up[0], to.y - up[1]) / length * TRAVEL / TOTAL;
        run(traveler, [
          { opacity: 0, transform: "translate(-50%, -50%) scale(.6)", offset: 0 },
          { opacity: 1, transform: "translate(-50%, -50%) scale(1)", offset: .1 },
          { opacity: 1, transform: "translate(-50%, -50%) scale(1)", offset: enter },
          { opacity: 0, transform: "translate(-50%, -50%) scale(.45)", offset: enter + .05 },
          { opacity: 0, transform: "translate(-50%, -50%) scale(.45)", offset: exit - .05 },
          { opacity: 1, transform: "translate(-50%, -50%) scale(1.12)", offset: exit },
          { opacity: 1, transform: "translate(-50%, -50%) scale(1)", offset: .92 },
          { opacity: 0, transform: "translate(-50%, -50%) scale(1)", offset: 1 },
        ], { duration: TOTAL });
        const ember = layer.current?.querySelector(".table-cutscene-ember");
        run(ember, follow, { duration: TOTAL });
        run(ember?.firstElementChild, [{ opacity: 0, offset: 0 }, { opacity: 0, offset: enter }, { opacity: 1, offset: enter + .04 },
          { opacity: 1, offset: exit - .04 }, { opacity: 0, offset: exit }, { opacity: 0, offset: 1 }], { duration: TOTAL });
        const tunnel = layer.current?.querySelector<SVGPathElement>(".table-cutscene-tunnel");
        run(tunnel, [{ strokeDashoffset: 100, opacity: 1 }, { strokeDashoffset: 100, offset: PUSH / TOTAL },
          { strokeDashoffset: 0, opacity: 1, offset: (PUSH + TRAVEL) / TOTAL }, { strokeDashoffset: 0, opacity: 0, offset: pullEnd + .05 }, { opacity: 0 }],
          { duration: TOTAL });
      } else {
        run(traveler, [
          { opacity: 0, transform: "translate(-50%, -50%) scale(.6)", offset: 0 },
          { opacity: 1, transform: "translate(-50%, -50%) scale(1)", offset: .1 },
          ...samples.map((_, index) => ({
            opacity: 1, offset: start(index),
            // A gentle bob reads as walking without hiding the portrait.
            transform: `translate(-50%, ${index % 2 ? -56 : -50}%) scale(1) rotate(${index % 2 ? 2.5 : -2.5}deg)`,
          })),
          { opacity: 1, transform: "translate(-50%, -50%) scale(1.14)", offset: start(SAMPLES - 1) + .03 },
          { opacity: 1, transform: "translate(-50%, -50%) scale(1)", offset: .92 },
          { opacity: 0, transform: "translate(-50%, -50%) scale(1)", offset: 1 },
        ], { duration: TOTAL });
        layer.current?.querySelectorAll<HTMLElement>(".table-cutscene-step").forEach((step) => {
          const when = Number(step.dataset.at);
          run(step, [{ opacity: 0, offset: 0 }, { opacity: 0, offset: when }, { opacity: .9, offset: Math.min(when + .02, 1) },
            { opacity: .35, offset: Math.min(when + .2, 1) }, { opacity: 0, offset: 1 }], { duration: TOTAL });
        });
      }

      run(caption, [{ opacity: 0, transform: "translateY(-8px)" }, { opacity: 1, transform: "none", offset: .12 },
        { opacity: 1, transform: "none", offset: .62 }, { opacity: 0, transform: "none", offset: .72 }, { opacity: 0 }], { duration: TOTAL });
      const reveal = (PUSH + TRAVEL - 150) / TOTAL;
      run(card, [{ opacity: 0, transform: "translateY(14px) scale(.96)", offset: 0 },
        { opacity: 0, transform: "translateY(14px) scale(.96)", offset: reveal },
        { opacity: 1, transform: "none", offset: reveal + .1, easing: "ease-out" },
        { opacity: 1, transform: "none", offset: .9 }, { opacity: 0, transform: "translateY(-6px)", offset: 1 }], { duration: TOTAL });
      run(card?.querySelector("img"), [{ transform: "scale(1.22)", filter: "brightness(.35)", offset: 0 },
        { transform: "scale(1.22)", filter: "brightness(.35)", offset: reveal },
        { transform: "scale(1)", filter: "brightness(1)", offset: Math.min(reveal + .22, 1) }, { transform: "scale(1)", filter: "brightness(1)" }],
      { duration: TOTAL, easing: "ease-out" });
    }

    const timer = window.setTimeout(finish, total);
    const skip = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Enter" || event.key === " ") finish();
    };
    window.addEventListener("keydown", skip);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", skip);
      animations.forEach((animation) => animation.cancel());
      stage.classList.remove("table-board-stage-cinema");
    };
    // The cutscene is keyed by move version and plays once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const steps = useMemo(() => passage || reduced ? [] : (() => {
    const { samples, length } = sampleRoute(stage, route, boardLayout.aspect);
    const count = Math.max(6, Math.min(18, Math.round(length / 3.4)));
    return Array.from({ length: count }, (_, index) => {
      const fraction = (index + .5) / count;
      const sample = samples[Math.min(SAMPLES - 1, Math.round(fraction * (SAMPLES - 1)))];
      const side = index % 2 ? 1 : -1;
      const radians = (sample.angle + 90) * Math.PI / 180;
      return {
        left: sample.x + Math.cos(radians) * .9 * side / boardLayout.aspect, top: sample.y + Math.sin(radians) * .9 * side,
        angle: sample.angle + 90, at: (PUSH + TRAVEL * fraction) / TOTAL,
      };
    });
  })(), [passage, reduced, route, stage, boardLayout.aspect]);
  const room = cardNames[move.toRoomId];
  const suspect = cardNames[move.suspectId];

  return <>
    {!reduced && createPortal(
      <div className="table-cutscene-layer" ref={layer} aria-hidden="true" style={{ "--pawn-color": color } as CSSProperties}>
        <div className="table-cutscene-spot"><i /></div>
        {passage && <svg className="table-cutscene-tunnel-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
          <path className="table-cutscene-tunnel" d={route} pathLength={100} />
        </svg>}
        {steps.map((step, index) => (
          <span key={index} className="table-cutscene-step" data-at={step.at}
            style={{ left: `${step.left}%`, top: `${step.top}%`, transform: `translate(-50%, -50%) rotate(${step.angle}deg)` }} />
        ))}
        {passage && <span className="table-cutscene-ember"><i /></span>}
        <div className="table-cutscene-traveler">
          <span className="table-cutscene-candle" />
          <span className="table-pawn-bank-wrap table-cutscene-bank-wrap">
            <BankPawn id={move.suspectId} size={128} className="table-pawn-bank-img" />
          </span>
        </div>
      </div>, stage)}
    <div className={`table-cutscene${passage ? " table-cutscene-passage" : ""}`} ref={overlay}
      onClick={finish} role="presentation" data-testid="move-cutscene">
      {!reduced && <div className="table-cutscene-caption">
        <span>{passage ? "Through the secret passage" : `Turn ${move.turn}`}</span>
        <strong style={{ color }}>{suspect}</strong>
        <small>{cardNames[move.fromRoomId]} <i aria-hidden="true">→</i> {room}</small>
      </div>}
      <div className="table-cutscene-arrival" role="status" aria-live="polite">
        <figure>
          {cardImages[move.toRoomId] ? <img src={cardImages[move.toRoomId]} alt="" /> : <span className="table-cutscene-evidence" aria-hidden="true">◆</span>}
        </figure>
        <span className="table-cutscene-eyebrow">{playerName ? `${playerName} · ${suspect}` : suspect}</span>
        <div className="table-cutscene-divider" aria-hidden="true"><i /><b /><i /></div>
        <strong>{passage ? `Emerges in the ${room}` : `Enters the ${room}`}</strong>
      </div>
      <button type="button" className="table-cutscene-skip" onClick={(event) => { event.stopPropagation(); finish(); }}>
        Skip <span aria-hidden="true">›</span>
      </button>
    </div>
  </>;
}
