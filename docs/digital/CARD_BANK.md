# Card asset bank (owner items 32, 37, 38)

One set of card assets and one card component for every screen. Each card face is the original printed art: shown whole, never cropped, and never given an extra name label (the art already prints the name). The theme comes from the frame, glow and backdrop.

## Generating the assets

`clue-app/build/card-art/bank.py` reads the 42 original PNGs listed in `build/card-art/map.tsv` and runs once:

```
python3 build/card-art/bank.py <repo root> build/card-art/map.tsv
```

The 640 px and 1400 px faces, plus the legacy face crops, are made by `cards.py` / `faces.py`. Phase 2 can retire the legacy face crops.

## Files (served from `/images/cards/`)

| Asset | Path | Widths | Use |
|---|---|---|---|
| Card face | `bank/{id}-{w}.webp` | 160, 320, 480 | tiny / small / medium |
| Card face | `{id}-{w}.webp` and `.jpg` | 640, 1400 | large / selected / reveal / received |
| Card back | `bank/back-{w}.webp`, `back-{640,1400}.*` | same | face down |
| Portrait medallion | `bank/S{01-10}-medallion-{w}.webp` (transparent) | 160, 320, 640 | waiting state, turn banner, rosters, lobby |
| Board pawn | `bank/S{01-10}-pawn-{w}.webp` (transparent) | 96, 192, 384 | map tokens |
| Arched portrait | `bank/S{01-10}-portrait-{w}.webp` (aspect 0.86) | 320, 640 | item 39 zoomed-out arch; kept as an alternative (Lawson picked option A) |

IDs come from `src/shared/game-elements.ts`: S01–S10, I01–I11, L01–L11, T01–T10. The card aspect ratio is 640 × 942, which is about 0.68. Suspect colours are `pawnColors` in `src/client/table/data.ts`.

On the web, pick the width with `srcset` and `sizes` (displayed width × devicePixelRatio). On tvOS, bundle the 480 px face for grids, the 1400 px face for reveals, and the 320 or 640 px medallion and 192 px pawn, then draw the frame natively using the specification below.

## Component API (`src/client/table/Card.tsx`, styles in `card-bank.css`)

```tsx
<Card id="S01" size="tiny|small|medium|large|fill" state="rest|selected|choice|muted|back"
      sizes?="css sizes override" label?="accessible name ('' inside a self-naming control)" className? style? />
<Medallion id="S01" size={64} live? />   // live = pulsing ring for the active detective
<Pawn id="S01" size={40} />
```

- `tiny` is 46 px wide and is used for map tokens and face-up strips. `small` is min(24vw, 104px) and is used for the hand and mini rows. `medium` is min(28vw, 140px) and is used for picker grids. `large` is min(72vw, 52dvh × 0.68, 380px) and is used for the selected card, reveals and received cards. `fill` fills a parent that controls the geometry, such as a hand-fan card, a card flight or a picker cell; the parent draws the frame.
- Override the width with `--cb-w`.
- Frame: a 1 px edge in `rgba(243, 211, 130, .55)`, a radius of 6.5% of the width, a `#0d0b09` backdrop, and a soft drop shadow. The image uses `object-fit: contain`.
- `selected` is the picker's chosen-card look, which Lawson likes. It has a `#f3d382` edge, a 2 px gold ring, a 22 px gold glow, and is lifted 6 px and rotated −1.5°. `choice` slowly pulses a gold glow. `muted` applies brightness 0.5 and saturation 0.6. `back` shows the card back.
- Reduced motion turns off the lift, the pulse and the ring.

The phone uses these components for the hand fan, the disproof stage, card flights, the picker, the timeline, the turn screen and the turn banner. The host and TV can use the same assets and frame specification; see Neon's phase.

## Character select and lobbies: option A (Lawson's pick, Dec 5)

On character select and in lobbies (phone join, web host lobby, Apple TV lobby), show the full printed card. Don't add a name label, because the card already prints the name. Each card sits in its suspect's colour:

- Card: radius 8 px and a 2 px border in the suspect colour (`pawnColors`).
- Shadow: `0 10px 20px rgba(0,0,0,.5), 0 0 0 3px rgba(0,0,0,.45), 0 0 18px <suspect colour at 35%>`.
- Tile: padding 7 px, radius 14 px, background `rgba(0,0,0,.25)`, and a 1 px border in `rgba(212,175,55,.16)`.
- Selected tile: the card lifts 6 px, rotates −1.5° and gets a 2 px `#f3d382` ring plus a 26 px glow in the suspect colour. The tile gets a suspect-coloured border and a radial glow.
- Taken seat: grayscale 0.85 and brightness 0.55.

Small spots (pawns, the waiting medallion and the turn banner) keep the matching medallion or pawn. On the phone, `JoinTablePage.tsx` puts `<Card size="fill">` inside `.table-join-cardframe` (styles in `phone-ui.css`). The web host lobby and the TV still need the same treatment.
