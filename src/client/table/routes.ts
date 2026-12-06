import { type BoardLayout, type Point } from "./board-layout";

export type { Point };

const center = (boardLayout: BoardLayout, roomId: string): Point => {
  const { x, y } = boardLayout.rooms[roomId];
  return [x, y];
};

function roundedPolyline(points: Point[], radius = 3.5) {
  let d = `M ${points[0].join(" ")}`;
  for (let index = 1; index < points.length - 1; index++) {
    const [px, py] = points[index - 1];
    const [cx, cy] = points[index];
    const [nx, ny] = points[index + 1];
    const into = Math.hypot(cx - px, cy - py);
    const out = Math.hypot(nx - cx, ny - cy);
    const r = Math.min(radius, into / 2, out / 2);
    d += ` L ${cx - (cx - px) / into * r} ${cy - (cy - py) / into * r}`;
    d += ` Q ${cx} ${cy} ${cx + (nx - cx) / out * r} ${cy + (ny - cy) / out * r}`;
  }
  return `${d} L ${points[points.length - 1].join(" ")}`;
}

function waypoints(boardLayout: BoardLayout, from: string, to: string) {
  return boardLayout.paths[`${from}-${to}`] ?? boardLayout.paths[`${to}-${from}`]?.slice().reverse();
}

/** The walking route between adjacent rooms; `outdoor` marks routes that leave the house. */
export function walkRoute(boardLayout: BoardLayout, from: string, to: string) {
  const between = waypoints(boardLayout, from, to) ?? [];
  const grounds = !!(boardLayout.rooms[from]?.grounds || boardLayout.rooms[to]?.grounds);
  return { d: roundedPolyline([center(boardLayout, from), ...between, center(boardLayout, to)]), outdoor: grounds };
}

// Down the corner stair, a tunnel under the house, and up the opposite stair.
function passageRoute(boardLayout: BoardLayout, fromRoomId: string, toRoomId: string) {
  const [from, to] = [center(boardLayout, fromRoomId), center(boardLayout, toRoomId)];
  const [down, up] = [boardLayout.stairs[fromRoomId] ?? from, boardLayout.stairs[toRoomId] ?? to];
  const middle: Point = [50, 50];
  const bow = (point: Point): Point => [point[0] + (point[0] - middle[0]) * .25, point[1] + (point[1] - middle[1]) * .25];
  return `M ${from.join(" ")} L ${down.join(" ")} C ${bow(down).join(" ")} ${bow(up).join(" ")} ${up.join(" ")} L ${to.join(" ")}`;
}

/** The route a pawn walks between two room centres, matching what the board draws. */
export function moveRoute(boardLayout: BoardLayout, fromRoomId: string, toRoomId: string, via: "room" | "secret-passage") {
  return via === "secret-passage" ? passageRoute(boardLayout, fromRoomId, toRoomId) : walkRoute(boardLayout, fromRoomId, toRoomId).d;
}

export { center as roomCenter };
