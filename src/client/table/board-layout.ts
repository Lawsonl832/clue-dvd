/**
 * The board is drawn from this one config so a photo or 3-D scan of the real game board can replace the
 * placeholder drawing without code changes.
 *
 * For a new scan, seed it into D1 and set `aspect` to its width divided by its height.
 * Every coordinate is a percentage of the board image, from its top-left corner: x 0..100 across, y 0..100 down.
 * - rooms: the centre and size of each room's tappable hotspot.
 * - pawnSpots: where pawns stand in a room, filled in order (the room centre is used when none are listed).
 * - paths: the walking route between two adjacent rooms as in-between points, keyed "FROM-TO" with room ids
 *   (either order works; the route starts and ends at the room centres).
 * - stairs: the secret-passage stair in each corner room. A passage walks room -> stair, under the house, -> stair -> room.
 * Room ids: L01 Hall, L02 Lounge, L03 Dining Room, L04 Kitchen, L05 Ballroom, L06 Conservatory, L07 Billiard Room,
 * L08 Library, L09 Study, L10 Rose Garden, L11 Fountain, SPECIAL01 Evidence Room.
 */
export type Point = [number, number];
export type RoomSpot = { x: number; y: number; w: number; h: number; grounds?: boolean };

export interface BoardLayout {
  aspect: number;
  rooms: Record<string, RoomSpot>;
  pawnSpots: Record<string, Point[]>;
  /** Optional vertical nudge (board-height %) for a room's pawn group, keyed by room id or "*" for every room. */
  pawnShift?: Record<string, number>;
  paths: Record<string, Point[]>;
  stairs: Record<string, Point>;
  /** The house walls in the placeholder drawing; ignored when an image is set. */
  house: { x: number; y: number; w: number; h: number };
}

const room = (x: number, y: number, grounds = false): RoomSpot =>
  grounds ? { x, y, w: 16, h: 12.5, grounds } : { x, y, w: 21, h: 15 };

/** The drawn stand-in, used when no board image is available. */
export const placeholderLayout: BoardLayout = {
  aspect: 1.3,
  house: { x: 8, y: 6, w: 75, h: 83 },
  // Centre points follow RULES.md §8.3, with room for short labels on compact screens.
  rooms: {
    L09: room(21, 19), L01: room(47, 19), L02: room(72, 19),
    L08: room(21, 40), L07: room(21, 60), SPECIAL01: room(47, 49), L03: room(72, 49),
    L06: room(21, 80), L05: room(47, 78), L04: room(72, 78),
    L11: room(91, 44, true), L10: room(59, 93, true),
  },
  pawnSpots: {},
  // The drawn rooms print their name in a band along the bottom (the Evidence Room's sits at the top),
  // so pawns stand in the artwork above it instead of covering the name.
  pawnShift: { "*": -2.1, L10: -1.6, L11: -1.6, SPECIAL01: 1.9 },
  // Outdoor walks leave the house through a door and follow the grounds instead of crossing rooms.
  paths: {
    "L01-L11": [[47, 3], [91, 3]],
    "L10-L11": [[91, 93]],
    "L06-L10": [[21, 93]],
  },
  stairs: { L09: [10.5, 11.5], L02: [82.5, 11.5], L06: [10.5, 87.5], L04: [82.5, 85.5] },
};

const spot = (x: number, y: number, w: number, h: number, grounds = false): RoomSpot => ({ x, y, w, h, grounds });

/**
 * The real board (public/images/board/board.jpg, 2200 x 2200): the owner's own photos, stitched flat and cleaned of
 * glare (Dec 7). Room boxes are centre x/y and width/height in percent of the picture.
 */
export const scanLayout: BoardLayout = {
  aspect: 1,
  house: { x: 9, y: 10, w: 73, h: 74 },
  rooms: {
    L09: spot(21, 19.5, 20, 17),
    L01: spot(46.5, 24, 17, 22),
    L02: spot(71.5, 25, 23, 22),
    L08: spot(20, 38.5, 22, 16),
    SPECIAL01: spot(45.5, 49, 15, 20),
    L03: spot(71, 49.5, 22, 20),
    L07: spot(20, 57, 21, 15),
    L06: spot(19.5, 74.5, 21, 17),
    L05: spot(46, 73, 22, 18),
    L04: spot(71.5, 74.5, 19, 17),
    L11: spot(88, 39, 13, 13, true),
    L10: spot(60.5, 88.5, 13, 13, true),
  },
  // Pawns stand in a row across the lower floor of each room, clear of the room name.
  pawnSpots: {},
  // Corridors on the printed board, then the garden path that loops round the house.
  paths: {
    "L09-L01": [[34,  23.5]],
    "L01-L02": [[57,  24]],
    "SPECIAL01-L08": [[34,  41]],
    "SPECIAL01-L07": [[34,  56]],
    "SPECIAL01-L03": [[56.5,  44]],
    "L06-L05": [[32,  74]],
    "L05-L04": [[59,  72.5]],
    "L01-L11": [[46,  5],  [88,  5]],
    "L10-L11": [[88,  89.5]],
    "L06-L10": [[23,  89.5]],
  },
  stairs: { L09: [13, 13], L02: [81, 15], L06: [11, 81], L04: [80, 82] },
};

/** Where the nth pawn in a room stands. */
export function pawnSpot(roomId: string, index: number, count: number, layout: BoardLayout): Point | undefined {
  const spots = layout.pawnSpots[roomId];
  if (spots?.length) return spots[index % spots.length];
  const room = layout.rooms[roomId];
  if (!room) return undefined;
  const shift = layout.pawnShift?.[roomId] ?? layout.pawnShift?.["*"] ?? 0;
  const spot = shift ? { ...room, y: room.y + shift } : room;
  if (count <= 1) return [spot.x, spot.y + spot.h * .08];
  if (count <= 3) {
    const spacing = Math.min(5.2, Math.max(4.0, spot.w * .29));
    return [spot.x + (index - (count - 1) / 2) * spacing, spot.y + spot.h * .12];
  }
  if (count <= 6) {
    const topCount = Math.ceil(count / 2);
    const isTop = index < topCount;
    const rowCount = isTop ? topCount : count - topCount;
    const col = isTop ? index : index - topCount;
    const spacing = Math.min(4.8, Math.max(3.8, spot.w * .28));
    const rowGap = Math.min(6.4, Math.max(5.2, spot.h * .34));
    return [
      spot.x + (col - (rowCount - 1) / 2) * spacing,
      spot.y + (isTop ? -rowGap * .45 : rowGap * .55),
    ];
  }
  // 7–10 detectives (e.g. start of a full game in the Evidence Room): three balanced rows (e.g. 3-4-3).
  const rowSizes = count === 7 ? [2, 3, 2] : count === 8 ? [3, 3, 2] : count === 9 ? [3, 3, 3] : [3, 4, 3];
  let row = 0;
  let col = index;
  while (row < rowSizes.length - 1 && col >= rowSizes[row]) {
    col -= rowSizes[row];
    row += 1;
  }
  const inRow = rowSizes[row];
  const spacing = Math.min(4.2, Math.max(3.5, spot.w * .25));
  const rowGap = Math.min(5.4, Math.max(4.6, spot.h * .27));
  return [
    spot.x + (col - (inRow - 1) / 2) * spacing,
    room.y + (row - 1) * rowGap,
  ];
}
