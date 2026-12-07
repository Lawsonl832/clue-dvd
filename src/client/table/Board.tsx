import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Lock, Search } from "lucide-react";
import type { MoveEvent } from "../../table/model";
import type { Destination } from "../../table/rules";
import type { PublicTable } from "./api";
import { placeholderLayout, scanLayout, pawnSpot, type Point } from "./board-layout";
import { Pawn as BankPawn } from "./Card";
import { cardImages, cardNames, evidenceRoom, passages, pawnColors, walkways } from "./data";
import { MoveCutscene } from "./MoveCutscene";
import { walkRoute } from "./routes";

function StairGlyph() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2 14h4v-4h4V6h4V2" />
    </svg>
  );
}

function Pawn({
  suspectId, position, label, tag, active, retired, hidden, arrived, crowd, highlighted,
}: {
  suspectId: string; position: Point; label: string; tag: string;
  active: boolean; retired: boolean; hidden: boolean; arrived: boolean; crowd: number; highlighted?: boolean;
}) {
  const [x, y] = position;
  const sizeClass = crowd >= 7 ? " table-pawn-crowd" : crowd >= 4 ? " table-pawn-medium" : crowd <= 1 ? " table-pawn-solo" : "";
  return (
    <div
      className={`table-pawn${sizeClass}${active ? " table-pawn-active" : ""}${retired ? " table-pawn-retired" : ""}${hidden ? " table-pawn-hidden" : ""}${arrived ? " table-pawn-arrived" : ""}${highlighted ? " host-turnin-pawn" : ""}`}
      style={{ left: `${x}%`, top: `${y}%`, "--pawn-color": pawnColors[suspectId] } as CSSProperties}
      title={label}
      role="img"
      aria-label={label}
      data-testid={`pawn-${suspectId}`}
    >
      {active && <span className="table-pawn-banner" aria-hidden="true">{tag}</span>}
      <span className="table-pawn-shadow" aria-hidden="true" />
      <span className="table-pawn-bank-wrap">
        <BankPawn id={suspectId} size={96} className="table-pawn-bank-img" />
      </span>
    </div>
  );
}

export function Board({
  table, scanUrl, move, options, onPick, disabled, onCinemaChange, showTurnInSpotlight,
}: { table: PublicTable; scanUrl?: string; move?: MoveEvent | null; options?: Destination[]; onPick?: (destination: Destination) => void;
  disabled?: boolean; showTurnInSpotlight?: boolean; onCinemaChange?: (playing: boolean) => void }) {
  const spotlight = showTurnInSpotlight && table.turnIn?.scope === "location" ? table.turnIn : null;
  const active = table.players.find(({ id }) => id === table.turn?.playerId);
  const stage = useRef<HTMLDivElement>(null);
  const played = useRef<number | undefined>(undefined);
  const [cinema, setCinema] = useState<{ move: MoveEvent; scan?: string } | null>(null);
  const cutscene = cinema?.move;
  const [arrived, setArrived] = useState<MoveEvent | null>(null);
  const [failedUrl, setFailedUrl] = useState<string>();
  const availableScan = scanUrl === failedUrl ? undefined : scanUrl;
  const scan = cinema ? cinema.scan : availableScan;
  const boardLayout = scan ? scanLayout : placeholderLayout;
  const house = boardLayout.house;
  useLayoutEffect(() => { onCinemaChange?.(!!cutscene); }, [cutscene, onCinemaChange]);

  // The server's move event drives one cutscene per version; a reconnect snapshot never replays it.
  useEffect(() => {
    if (!move || played.current === move.version || !boardLayout.rooms[move.fromRoomId] || !boardLayout.rooms[move.toRoomId]) return;
    played.current = move.version;
    if (table.positions[move.suspectId] !== move.toRoomId) return;
    setCinema({ move, scan: availableScan });
  }, [move, table.positions, boardLayout, availableScan]);

  return (
    <div className={`table-board${options ? " table-board-picker" : ""}${cutscene ? " table-board-cinema" : ""}${scan ? " table-board-scan" : ""}`}
      style={{ aspectRatio: boardLayout.aspect, "--board-aspect": boardLayout.aspect } as CSSProperties} aria-label="Tudor Mansion board">
      <div className="table-board-stage" ref={stage}>
        {scan ? <img className="table-board-image" src={scan} alt="" draggable={false} onError={() => {
          setFailedUrl(scan);
          if (cinema) { setArrived(cinema.move); setCinema(null); }
        }} /> : <svg className="table-board-paths" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <pattern id="table-floor" width="4" height="4" patternUnits="userSpaceOnUse">
              <path d="M0 0h2v2H0zM2 2h2v2H2z" />
            </pattern>
          </defs>
          <rect className="table-board-outline" x={house.x} y={house.y} width={house.w} height={house.h} rx="2.4" />
          <rect className="table-board-floor" x={house.x} y={house.y} width={house.w} height={house.h} rx="2.4" />
          <rect className="table-board-outline-inner" x={house.x + 1.2} y={house.y + 1.4} width={house.w - 2.4} height={house.h - 2.8} rx="1.6" />
          {walkways.map(([from, to]) => {
            const { d, outdoor } = walkRoute(boardLayout, from, to);
            return outdoor
              ? <g key={`${from}-${to}`} className="table-garden-path"><path d={d} /><path className="table-garden-gravel" d={d} /></g>
              : <path key={`${from}-${to}`} className="table-hall-path" d={d} />;
          })}
        </svg>}
        {Object.entries(boardLayout.rooms).map(([id, { x, y, w, h, grounds }]) => {
          const legal = options?.filter(({ roomId }) => roomId === id) ?? [];
          const isLocked = table.lockedRooms?.includes(id) ?? false;
          const tooltip = legal[0]?.via === "secret-passage" ? `${cardNames[id]} via secret passage` : cardNames[id];
          const appearance = `table-room ${id === evidenceRoom ? "table-room-evidence" : ""} ${grounds ? "table-room-grounds" : ""}${isLocked ? " table-room-locked" : ""}${spotlight?.roomId === id ? " host-turnin-room" : ""}`;
          const style = { left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` };
          const content = <>
            {cardImages[id] && <img src={cardImages[id]} alt="" />}
            {isLocked && <span className="table-room-lock" title={`${cardNames[id]} is locked`} aria-label={`${cardNames[id]} is locked`}><Lock size={13} /> Locked</span>}
            <span>{cardNames[id]}</span>
            {(table.itemRooms.includes(id) || ((table as { searchRooms?: string[] }).searchRooms ?? []).includes(id)) && <b className="table-room-item" title="A room to search" aria-label="A room to search"><Search size={13} strokeWidth={2.6} /></b>}
          </>;
          if (legal.length && onPick) return (
            <button key={id} type="button" className={`${appearance} table-room-legal${legal[0].via === "secret-passage" ? " table-room-legal-passage" : ""}`}
              style={style} disabled={disabled} onClick={() => onPick(legal[0])} aria-label={tooltip} title={tooltip}>
              {content}
            </button>
          );
          return <div key={id} className={appearance} style={style} data-room={id}>{content}</div>;
        })}
        {table.rules.secretPassages && passages.flatMap((pair) => pair.map((roomId, index) => {
          const [x, y] = boardLayout.stairs[roomId] ?? [0, 0];
          const other = pair[1 - index];
          return (
            <span key={roomId} className="table-stair" style={{ left: `${x}%`, top: `${y}%` }}
              title={`Secret passage to the ${cardNames[other]}`} role="img" aria-label={`Secret passage to the ${cardNames[other]}`}>
              <StairGlyph />
            </span>
          );
        }))}
        {table.players.map((player) => {
          const room = table.positions[player.suspectId];
          const roommates = table.players.filter(({ suspectId }) => table.positions[suspectId] === room);
          const position: Point | undefined = pawnSpot(room, roommates.indexOf(player), roommates.length, boardLayout);
          if (!position) return null;
          return (
            <Pawn key={player.id} suspectId={player.suspectId} position={position}
              label={`${player.name}, ${cardNames[player.suspectId]}, in ${cardNames[room]}`}
              tag={player.name}
              highlighted={spotlight?.playerIds?.includes(player.id)}
              active={active?.id === player.id}
              retired={player.retired}
              hidden={cutscene?.suspectId === player.suspectId}
              arrived={!cutscene && arrived?.suspectId === player.suspectId}
              crowd={roommates.length} />
          );
        })}
      </div>
      {table.rules.secretPassages && !scan && <p className="table-board-legend" aria-hidden="true">
        <StairGlyph /> Secret passages · Study ⇄ Kitchen · Lounge ⇄ Conservatory
      </p>}
      <span className="table-board-corner table-board-corner-tr" aria-hidden="true" />
      <span className="table-board-corner table-board-corner-bl" aria-hidden="true" />
      {cutscene && stage.current && (
        <MoveCutscene key={cutscene.version} move={cutscene} stage={stage.current} boardLayout={boardLayout}
          playerName={table.players.find(({ id }) => id === cutscene.playerId)?.name}
          onDone={() => { setArrived(cutscene); setCinema(null); }} />
      )}
    </div>
  );
}
