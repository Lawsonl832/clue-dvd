# Clue DVD Digital Table — Theme Direction & Design System (`Royal Aubergine & Gilded Brass`)

> **Scope:** Design research, color architecture, motifs, hero imagery, moodboard, and 1920×1080 main-screen mockups for the **2006 Clue DVD Game** digital table (Web Host, tvOS Living-Room TV, and companion Phone/iPad controllers).  
> **Status:** Visual specification only — no source code modified in this pass.

---

## 1. Visual Direction Summary

The current UI (`#0f0d0a` espresso brown + `#d4af37` gold) reads like a generic speakeasy rather than **the 2006 Clue DVD Game**. Meanwhile, the chosen purple app icon (`docs/digital/icons/option1-royal-card-lens.png`), the actual 2006 Parker Brothers box cover, the physical card backs, and the animated DVD menus all share a distinct, memorable visual DNA:

- **Imperial Aubergine & Royal Plum Velvet** as the atmospheric base (replacing dark espresso brown).
- **Brushed Antique Brass & Champagne Gold** as refined architectural trim, typography highlights, and primary CTAs.
- **Ruby-Crimson Red Reader Lens** as a surgical 3% accent for secrets, live turns, and decoder interactions.
- **Tactile 2006 DVD Motifs**: card-back Art Deco corner sunburst fans, animated DVD-menu diagonal light-prism facets, embossed tonal fingerprint watermarks, four-point diamond fleurons (`❖`), and circular lens/medallion framing.
- **The 10 Suspects & Tudor Mansion at the Center**: replacing empty brown chrome on the home screen with a dramatic twilight portrait of all 10 suspects on Tudor Mansion's steps, framed with generous dark-aubergine negative space so 10-foot TV typography remains effortless to read.

### Visual Deliverables in `docs/digital/theme/`

| Artifact | Path | Dimensions / Purpose |
|---|---|---|
| Moodboard | `docs/digital/theme/moodboard.png` | `2400×1520` — 2006 heritage refs, 5 hero stills, core swatches, 65/20/12/3 ratio, 10 suspect colors, typography & motifs |
| Home Screen Mockup | `docs/digital/theme/mockup-home-1920x1080.png` | `1920×1080` — Upgraded main screen with 10-suspect hero still, 2006-inspired `CLUE DVD` lockup, frosted plum velvet case cards |
| In-Game Table Mockup | `docs/digital/theme/mockup-ingame-1920x1080.png` | `1920×1080` — Full 10-player living-room table in Royal Aubergine & Gilded Brass with framed gameboard, active suggestion banner, velvet right rail |
| Hero Stills (5) | `docs/digital/theme/stills/hero-01..05-*.png` | `1376×768` (16:9) — Text-free painterly stills ready for Web/tvOS backdrops and modals |
| Reference Archive | `docs/digital/theme/refs/` + `SOURCES.md` | 12 archival captures (internal inspiration only — do not ship in bundle) |

---

## 2. 2006 Clue DVD Game Visual Identity Audit

Research from the 2006 US Parker Brothers box (`#42789`), 2005 UK Parker/Imagination box, physical card scans (`public/images/cards/`), gameboard (`public/images/board/board.jpg`), and DVD menu recordings (`docs/digital/theme/refs/`) reveals six signature visual pillars:

1. **Box Front Cover (`refs/box-front-us.jpg`, `refs/box-front-uk.jpg`):**
   - Deep glossy **imperial plum-aubergine** ground (`#5F133F` → `#3A0B2D`) with an oversized, low-contrast **embossed fingerprint swirl** tucked in the lower-right corner.
   - A large **circular disc / lens portal** split into 4 quadrant room vignettes (Inspector Brown in the Library, Professor Plum in the Kitchen, Mrs. Peacock / Col. Mustard / Miss Scarlet in the Billiard Room, Ashe pouring silver service in the Dining Room).
   - Pure white extra-bold geometric **`CLUE`** wordmark + crisp italic **`DVD`** + small caps **`GAME`**, paired with a warm butter-gold tagline (`#D2BC66`): *"INSPECTOR BROWN NEEDS YOUR HELP!"*
2. **Box Back Panel (`refs/box-back-overview.jpg`):**
   - High-contrast plum display headline (`WHO, WHAT, WHERE AND WHEN?`) on an angled parchment dossier sheet, paired with a TV preview showing a **gold magnifying-glass selection cursor** over a moody Tudor Mansion menu.
3. **DVD Main Menu (`refs/dvd-menu-purple-facets.jpg`, `refs/dvd-menu-sepia-facets.jpg`):**
   - Translucent **diagonal Art Deco prism light planes** sweeping slowly across a monochrome architectural shot of Tudor Mansion, shifting gently between **dusty lavender-purple** (`#908896`–`#CFC7DA`), warm champagne-sepia, and cool glass teal.
   - Four-point **diamond fleuron bullets (`❖`)** marking primary actions (*General Case*, *Scotland Yard Tips*).
4. **Tudor Mansion Intro (`refs/tudor-mansion-dvd.jpg`):**
   - Classic 3-story red-brick English country house with steeply pitched dark slate-green mansard roofs, central peaked gable spire over a stone arched portico, leaded multi-pane windows, and a vintage 1920s blue touring roadster on the curved gravel drive.
5. **Physical Card Backs & Red Reader (`public/images/cards/back-640.jpg`, `refs/dvd-red-reader-deck.jpg`):**
   - Saturated **royal orchid-purple** (`#9E41A0` / `#6B2060`) card back framing the red scramble decoder grid with **four stepped Art Deco corner sunburst fans** — an immediately recognizable geometric signature.
   - Translucent **ruby-crimson Red Reader lens** (`#DE181F` / `#C91E3A`) resting beside a warm amber-cream `CASE FILE — CONFIDENTIAL` envelope (`#F7BD77`).
6. **Gameboard & Illustrated Cast (`public/images/board/board.jpg`, `public/images/cards/S01..S10-640.jpg`):**
   - Lush Tudor-green grounds (`#6D7657`), warm amber-ochre parquet corridors (`#AA8671`), and **lavender-tinted room floors** (Library, Billiard Room, Ballroom, Conservatory, Evidence Room) — meaning purple is already baked directly into the physical gameboard!

---

## 3. Extracted Master Palette (Hex)

### 3.1 Heritage Source Extractions

| Source Asset | Key Extracted Hex Values | Role in Theme |
|---|---|---|
| **2006 US Box Front** | `#5F133F`, `#461422`, `#3C1C2B`, `#D2BC66` (tagline gold), `#F7F5F4` (logo) | Imperial plum hero accents, warm champagne-gold callouts, white wordmark |
| **Chosen App Icon (`option1`)** | `#43105D` (corner), `#53176F`, `#742395` (ray), `#9235B0` (glow), `#C3142C` (lens) | Radial violet stage glow, interactive focus aura, ruby decoder lens |
| **Physical Card Back** | `#9E41A0`, `#A749A4` (orchid back), `#F1F3EC` (frame), `#DE181F` (scramble ink) | Subtle orchid micro-accents & card-back motif references |
| **DVD Menu (Purple Phase)** | `#3E3B42`, `#65606A`, `#908896`, `#CFC7DA` | Desaturated amethyst-ash secondary text & translucent diagonal prism sheen |
| **Gameboard (`board.jpg`)** | `#515746`, `#7D8560` (lawn), `#AA8671` (parquet), `#BDAF9A` (stone) | Grounding neutral reference — kept visually crisp inside deep aubergine frame |

### 3.2 All 10 Suspect Card Colors (Extracted Directly from `S01`–`S10` Cards)

| ID | Suspect | Card Band Hex | Ring / Highlight | Dark Badge Fill (on Aubergine) | Contrast Note on Aubergine (`#1A0B26`) |
|---|---|---|---|---|---|
| `S01` | Miss Scarlet | `#D9465B` | `#F06A7D` | `rgba(217, 70, 91, 0.20)` | High contrast — reserve pure `#C91E3A` for Red Reader / danger so Scarlet stays distinct coral-crimson |
| `S02` | Colonel Mustard | `#DBB24B` | `#F0CE73` | `rgba(219, 178, 75, 0.20)` | Harmonizes naturally with gilded brass |
| `S03` | Mrs. White | `#CCD0E0` | `#E8ECF7` | `rgba(204, 208, 224, 0.16)` | Cool silver-pearl pops cleanly against deep plum |
| `S04` | Mr. Green | `#4E9A74` | `#6EC297` | `rgba(78, 154, 116, 0.20)` | Emerald jewel complement to aubergine |
| `S05` | Mrs. Peacock | `#5660A8` | `#7A85CF` | `rgba(86, 96, 168, 0.22)` | Use lighter `#7A85CF` for ring stroke so sapphire reads clearly at 10 feet |
| `S06` | Professor Plum | `#A2659A` | `#C484BC` | `rgba(162, 101, 154, 0.24)` | **Critical:** Keep UI surfaces dark (`L < 16%`) and stroke Plum's medallion with `#C484BC` + thin gold inner rim |
| `S07` | Mrs. Meadow-Brook | `#4BAFA2` | `#6FD4C7` | `rgba(75, 175, 162, 0.20)` | Crisp jade-teal jewel accent |
| `S08` | Prince Azure | `#6995DB` | `#8EB5F2` | `rgba(105, 149, 219, 0.20)` | Luminous cobalt — high 10-foot clarity |
| `S09` | Lady Lavender | `#BD8CD1` | `#D9B0EB` | `rgba(189, 140, 209, 0.22)` | Bright lilac clearly separates from `#1A0B26` aubergine; distinct from Plum's deeper orchid |
| `S10` | Rusty | `#DC7049` | `#F2916D` | `rgba(220, 112, 73, 0.20)` | Warm russet terracotta — vibrant against cool plum |

---

## 4. Proposed Design Tokens (Drop-In CSS & tvOS/iOS Spec)

### 4.1 How Purple and Gold Coexist Classily — The `65 / 20 / 12 / 3` Rule

Purple turns tacky when it is bright, neon, or saturated across large surfaces. It reads **ultra-classy, theatrical, and museum-grade** when anchored to low-luminance **Imperial Aubergine** (`#0E0715`–`#271138`) with restrained metallic brass hairlines:

- **65% — Deep Aubergine & Obsidian Plum Canvas (`#0E0715` – `#1A0B26`):** Calm, velvety near-black purple base that lets the colorful gameboard, white cards, and 10 suspect portraits glow like stained glass.
- **20% — Plum Velvet & Tudor Violet Surfaces (`#271138` – `#3B1650`):** Raised cards, right rail panels, modals, and frosted glass sheets with soft top-edge champagne inner highlight (`inset 0 1px 0 rgba(237, 213, 133, 0.16)`).
- **12% — Brushed Antique Brass & Champagne Gold (`#A6832C` / `#D4AF37` / `#EDD585`):** Structural 1px hairlines, corner sunburst flourishes, tracked `Cinzel` display headings, active turn borders, and primary CTA fill.
- **3% — Ruby Red Reader Lens (`#C91E3A`):** Reserved exclusively for secret/decoder states, live turn indicators, confidential seals, and accusation tension. Never flood a panel with red.

### 4.2 Complete Token Set (CSS Custom Properties)

```css
:root {
  /* === Background Layers (65%) === */
  --bg-abyss: #0e0715;            /* Deepest canvas / outer vignette (replaces #0f0d0a) */
  --bg-aubergine: #1a0b26;        /* Primary app stage background */
  --bg-plum-mid: #240f34;         /* Header bars, side rails, secondary stage */
  --bg-stage-glow: rgba(116, 35, 149, 0.30); /* Soft overhead theatrical radial wash */
  --bg-box-glow: rgba(95, 19, 63, 0.28);     /* Lower-right US-box imperial plum warmth */

  /* === Surfaces (20%) === */
  --surface-velvet: #271138;      /* Standard card / panel surface (replaces #1c1814) */
  --surface-velvet-deep: #180a24; /* Inset trays, roster rows, input wells (replaces #1a1613) */
  --surface-plum: #3b1650;        /* Hover / raised card / secondary CTA */
  --surface-royal: #4e1a68;       /* Active pill, Butler on-duty badge, focused tvOS tile */
  --surface-box-imperial: #5f133f;/* Hero accent bands, pantry badge, celebratory banners */
  --surface-glass: rgba(34, 15, 49, 0.80);   /* Frosted overlay cards over hero stills */
  --surface-baize: rgba(13, 6, 20, 0.74);    /* Evidence Room card tray & desk wells */

  /* === Borders === */
  --border-subtle: rgba(184, 169, 198, 0.16); /* Quiet dividers, inactive roster rows */
  --border-brass: rgba(212, 175, 55, 0.30);   /* Standard panel borders (replaces #3d352a) */
  --border-brass-strong: rgba(237, 213, 133, 0.56); /* Active card, board frame, lobby ready */
  --border-focus: #edd585;                    /* tvOS D-pad / keyboard focus ring */
  --border-ruby: rgba(235, 96, 120, 0.52);    /* Live badge, secret decoder, accusation alert */

  /* === Text Hierarchy (WCAG AAA on #1A0B26 / #271138) === */
  --text-primary: #f4eef6;        /* Warm parchment mist (replaces #ece6dc) — 15.8:1 contrast */
  --text-secondary: #d1c2e0;      /* Soft lilac-ivory narrative subcopy — 10.7:1 contrast */
  --text-muted: #a695b8;          /* Amethyst ash metadata & timestamps — 6.4:1 contrast */
  --text-gold: #edd585;           /* Champagne gold display headings & active labels */
  --text-gold-deep: #d4af37;      /* Eyebrows, fleurons, icons */
  --text-on-gold: #160a21;        /* Ink on gilded primary buttons (11.2:1 contrast) */

  /* === Semantic & State Accents (12% Gold / 3% Ruby + Jewel States) === */
  --accent-gold: #d4af37;
  --accent-gold-light: #edd585;
  --accent-gold-dark: #a6832c;
  --accent-royal: #742395;        /* Icon royal purple for glows & active pills */
  --accent-orchid: #9e41a0;       /* Card-back orchid micro-accent */
  --accent-ruby: #c91e3a;         /* Red Reader lens / confidential / live pulse */
  --accent-ruby-soft: rgba(201, 30, 58, 0.22);
  --state-success: #4e9a74;       /* Solved case / disproved confirmation */
  --state-success-bg: rgba(78, 154, 116, 0.20);
  --state-warning: #dbb24b;       /* Turn prompt / waiting */
  --state-danger: #d9465b;        /* Wrong accusation / end game destructive */

  /* === Signature Gradients === */
  --grad-stage:
    radial-gradient(ellipse 68% 48% at 32% 0%, rgba(116, 35, 149, 0.30), transparent 68%),
    radial-gradient(ellipse 52% 45% at 88% 92%, rgba(95, 19, 63, 0.28), transparent 68%),
    linear-gradient(160deg, #11071a 0%, #1b0c29 52%, #0e0715 100%);
  --grad-velvet-card: linear-gradient(160deg, rgba(43, 18, 63, 0.86), rgba(21, 9, 32, 0.95));
  --grad-cta-gold: linear-gradient(180deg, #f1db92 0%, #d4af37 52%, #a98324 100%);
  --grad-cta-plum: linear-gradient(160deg, rgba(78, 26, 104, 0.90), rgba(38, 15, 56, 0.94));
  --grad-decoder-glow: linear-gradient(135deg, #3a0b2d 0%, #742395 55%, #c91e3a 100%);
  --grad-gold-text: linear-gradient(180deg, #fff5d4 0%, #edd585 55%, #c69b2e 100%);
  --grad-hero-scrim-left:
    linear-gradient(90deg, #0e0715 0%, #150921 25%, rgba(22, 9, 34, 0.88) 33%,
      rgba(28, 11, 42, 0.34) 45%, rgba(16, 7, 24, 0.08) 62%, rgba(12, 6, 18, 0.28) 100%);

  /* === Elevation & Focus Shadows === */
  --shadow-card: 0 16px 40px rgba(0, 0, 0, 0.52), inset 0 1px 0 rgba(237, 213, 133, 0.15);
  --shadow-cta-gold: 0 10px 30px rgba(212, 175, 55, 0.34), 0 0 0 1px rgba(255, 245, 210, 0.45);
  --shadow-focus-tv: 0 0 0 3px #edd585, 0 0 28px rgba(146, 53, 176, 0.55), 0 14px 36px rgba(0, 0, 0, 0.6);
}
```

### 4.3 Direct Migration Map from Current `src/client/styles.css`

| Current Token (`styles.css`) | Old Brown Value | New Royal Aubergine Value | Visual Effect |
|---|---|---|---|
| `--color-background` | `#0f0d0a` | `#0e0715` (`--bg-abyss`) | Shifts void from charcoal-brown to obsidian aubergine |
| `--color-card` / `--color-popover` | `#1c1814` | `#271138` (`--surface-velvet`) | Rich plum velvet cards instead of muddy brown |
| `--color-secondary` / `--color-input` | `#1a1613` | `#180a24` (`--surface-velvet-deep`) | Crisp recessed plum wells |
| `--color-muted` | `#252019` | `#2e1442` | Cohesive plum muted surface |
| `--color-accent` | `#2a241c` | `#3b1650` (`--surface-plum`) | Noticeable regal hover/selection lift |
| `--color-border` | `#3d352a` | `rgba(212, 175, 55, 0.30)` | Hairline antique brass replaces dull taupe |
| `--color-foreground` | `#ece6dc` | `#f4eef6` (`--text-primary`) | Slightly cooler ivory avoids yellowing against purple |
| `--color-muted-foreground` | `#9a8e7f` | `#a695b8` (`--text-muted`) | Harmonious lilac-ash secondary copy |
| `--color-primary` / `--color-gold` | `#d4af37` | `#d4af37` (kept!) + `#edd585` highlight | Preserves existing gold brand equity while making it pop 2× stronger against purple |
| `--color-destructive` | `#a33c3c` | `#c91e3a` (`--accent-ruby`) | Ties danger/secret cues directly to the physical Red Reader lens |

---

## 5. Typography System

1. **Brand Wordmark Lockup (2006 Box Homage):**
   - **`CLUE`**: Bold rounded/geometric sans (`Futura` / `Avenir Next Heavy` / `Montserrat 900`), pure crisp `#FFFFFF`, tight tracking (`-0.025em`), soft violet ambient glow (`0 0 42px rgba(116, 35, 149, 0.45)`). Echoes the exact 2006 box cover and chosen app icon.
   - **`DVD`**: Heavy italic (`800 italic`) in gilded champagne gradient (`#FFF3C4` → `#C69B2E`).
   - **`GAME MASTER` / `DIGITAL TABLE`**: Small tracked `Cinzel` (`0.28em–0.32em`) in `#CEBBE0`.
2. **Display Headings (`Cinzel`, already bundled in `public/fonts/Cinzel.ttf`):**
   - Used for case titles (`THE MONTE CARLO AFFAIR`), section labels (`❖ TURN ORDER`), lobby codes (`66JE2Y`), and CTA buttons. Always uppercase with generous tracking (`0.12em`–`0.26em`).
3. **Narrative, Clues & Testimonies (`Crimson Text`, already bundled):**
   - Used for Inspector Brown's notes, Ashe's testimonies (italicized), suggestions, and descriptive copy. Warm, literary 1920s detective feel.

---

## 6. Signature Motifs, Textures & Lighting

| Motif | Origin in 2006 Game | How to Use Classily in UI |
|---|---|---|
| **Art Deco Corner Sunburst Fans** | Physical card back corners (`back-640.jpg`) | Fine 1.2px brushed-gold SVG corner fans framing the outer viewport on Home, Lobby, Accusation, and Case Solved screens (never on dense in-game cards). |
| **Translucent Diagonal Prism Planes** | Animated 2006 DVD Main Menu (`dvd-menu-purple-facets.jpg`) | 2–3 ultra-subtle CSS diagonal linear gradients (`3%–5.5%` opacity in amethyst + champagne) behind Home, Lobby, and Table canvas. Can gently drift over 20s on idle Home/Lobby screens. |
| **Embossed Fingerprint Watermark** | 2006 US Box Cover lower-right (`box-front-us.jpg`) | Single oversized tonal fingerprint SVG at `3%–4%` opacity tucked into the lower-right corner of Lobby / Setup / Case File backgrounds — and as the subtle seal on the `"OK / Confirm"` state. |
| **Red Reader Magnifier Lens** | Physical Red Reader & chosen app icon | Circular ruby-glass icon badge (`radial-gradient(#F24962, #B0122A)` + gold bezel) marking live suggestions, secret decoder reveals, and private accusation screens. |
| **Four-Point Diamond Fleuron (`❖`) & Keyhole** | 2006 DVD Menu bullets & mystery branding | Use `❖` instead of generic bullet dots before section headings and along gold hairline rules. Use subtle keyhole silhouette on locked secret passages and sealed Case File envelope cards. |
| **Velvet Micro-Grain & Dual Lighting** | Box satin finish + Tudor Mansion candlelight | Layer a `2%` subtle noise grain over aubergine gradients to prevent TV banding. Pair **warm brass candlelight** (from the active focus/CTA) with **cool amethyst moonlight** (ambient edges). |
| **10-Suspect Spectrum Ribbon** | Chosen app icon bottom color pills | Slim horizontal row of 10 pill ticks (`28px × 6px`) centered in the Home screen footer — subtly uniting the app icon with the main screen. |

---

## 7. Screen-by-Screen Character & Imagery Staging

### 7.1 Home / Main Screen (`docs/digital/theme/mockup-home-1920x1080.png`)
- **Hero Backdrop:** `stills/hero-01-suspects-mansion.png` (the 10 real card portraits as head-and-shoulders busts in two rows on the Tudor Mansion steps, plum twilight relight), anchored right. Keep the left scrim light past ~40% width so Miss Scarlet stays bright.
- **Left Safe Zone (`0–545px`):** Directional `--grad-hero-scrim-left` vignette carries the `CLUE DVD` wordmark, golden primary CTA (`✦ START PHONE LOBBY`), royal-plum secondary CTA (`+ NEW CASE`), and frosted plum-velvet **Your Investigations** cards with circular suspect avatar stacks.
- **Footer:** `TUDOR MANSION · HAMPSHIRE · EST. 1926`, the 10-suspect spectrum ribbon, and *"Keep that Red Reader close at hand..."*.

### 7.2 Phone Lobby (Assembling Detectives)
- **Backdrop:** `stills/hero-02-art-deco-title-backdrop.png` (Art Deco corner sunbursts, prism rays, keyhole horizon, faint fingerprint).
- **Character Presentation — Portrait Gallery on Velvet Plinths:** Retain the circular suspect portrait medallions (`S01`–`S10`), but upgrade their plinth cards from dark brown to `--grad-velvet-card` with each suspect's jewel-tone ring + subtle radial glow matching their card color. Unclaimed seats show refined **keyhole or monochrome silhouette medallions** until a player claims them, then drop in with the existing spring animation.
- **Join Code / QR Panel:** Frosted plum glass with Art Deco corner brackets in brushed gold and a subtle circular medallion ring framing the code.

### 7.3 Case Selection / New Game Modal
- **Backdrop:** `stills/hero-04-tudor-mansion-twilight.png` (Tudor Mansion + vintage blue roadster under twilight clouds) or `stills/hero-05-box-medallion-montage.png` (four-quadrant Art Deco circular lens homage) behind a frosted plum-velvet case picker listing the 10 classic mysteries + General Case with `❖` fleuron bullets echoing the 2006 DVD menu.

### 7.4 In-Game Digital Table (`docs/digital/theme/mockup-ingame-1920x1080.png`)
- **Canvas:** `--grad-stage` with `4%` diagonal prism sheen — zero noisy artwork behind the board so the physical gameboard stays 100% dominant.
- **Board Frame:** Wrapped inside a deep plum-velvet tray (`--grad-velvet-card`) with a **double hairline brass bezel** (`2px solid rgba(212,175,55,0.48)` + recessed aubergine mat). Secret passage nodes appear as royal-violet & gold circular medallions (`⇄`).
- **Active Turn & Suggestion:** The active room glows with a champagne-gold perimeter and pill tag (`BASIL · STUDY`); live suggestions dock in a frosted plum-velvet ribbon anchored at the bottom of the board with the **ruby Red Reader lens badge**.
- **Right Command Rail:** Three stacked velvet panels — (1) Active Detective Spotlight with suspect-color vertical accent bar, (2) 10-Detective Turn Order grid where every suspect color pops cleanly against `#180A24`, and (3) Evidence Room Face-Up tray on dark velvet baize showing full uncropped `0.72–0.76` cards.

### 7.5 Inspector Brown / Ashe Modals & Evidence Room Fullscreen
- **Backdrop:** Softly blurred `stills/hero-03-evidence-room.png` at `28%` opacity beneath a deep aubergine vignette (`rgba(14, 7, 21, 0.84)`).
- **Portrait Frame:** Place `Inspector Brown.png` or `Butler Image.png` inside a double-beveled brass frame with Art Deco corner ticks and a ruby/gold header seal (`❖ INSPECTOR'S NOTE` or `❖ ASHE'S TESTIMONY`).

### 7.6 End Screen / Case Solved
- **Backdrop:** `stills/hero-05-box-medallion-montage.png` (dimmed) or `stills/hero-02-art-deco-title-backdrop.png` with warm celebratory champagne sunburst glow.
- **Character Presentation:** Culprit's portrait rises into a dramatic circular gold-and-ruby **Case Solved Medallion** above the 4 revealed solution cards (Suspect, Item, Location, Time) fanned out on plum velvet baize, accompanied by the winning detective's badge.

### 7.7 Companion Phone & iPad Controllers
- Swap the existing brown variables in `phone.css` / `phone-ui.css` to the exact same `--bg-abyss`, `--surface-velvet`, `--border-brass`, and `--accent-ruby` tokens so players' phones visually match the living-room TV and the purple app icon they tapped to launch.

---

Portrait (1080×1920) versions: `stills/hero-01|03|04|05-*-portrait.png`, text-free with a calm top third. 03–05 extend top and bottom with blurred mirrored art.

## 8. Generated Hero Stills & Exact Regeneration Prompts

All 5 stills are saved in `docs/digital/theme/stills/` at `1376×768` (16:9), visually verified for **zero text/watermarks**, cohesive painterly 1920s gouache-oil style, and rich aubergine-gold color harmony.

| File | Primary Usage | Exact Prompt (for Future Regeneration / Variants) |
|---|---|---|
| `stills/hero-01-suspects-mansion.png` | Home / Main Screen full-bleed hero | **Composite, not generated:** real card art from `public/images/suspects/`, cut out and relit over an empty-steps painted plate. Do not regenerate the suspects with AI. Alternates: `-v1` (original), `-regen` (AI full-body redraw), `-composite` (earlier rough cut-out). |
| `stills/hero-02-art-deco-title-backdrop.png` | Phone Lobby, Settings, Solved backdrop | *"16:9 opulent 1920s Art Deco luxury mystery backdrop in deep imperial aubergine and royal plum velvet (#150A1F, #3E1252, #5A1B6E) with tactile micro-grain, restrained brushed antique-gold (#D4AF37) stepped corner sunburst fans in all four corners, soft translucent smoky-amethyst and champagne diagonal prism light rays from above, faint tonal detective fingerprint watermark in lower-right shadow, delicate glowing golden keyhole at lower-center horizon, generous serene dark-plum negative space in center; zero text or logos."* |
| `stills/hero-03-evidence-room.png` | Inspector/Ashe modals, Evidence Room, Accusation | *"16:9 painterly 1920s mystery view across a dark mahogany and royal-plum velvet-baize investigator's desk lit by a warm brass banker's lamp on left and cool amethyst moonlight through tall leaded manor windows with plum velvet drapes & gold tassels on right; props: silver-and-brass ruby-crimson Red Reader magnifying glass over text-free mansion floorplan, burgundy wax-sealed cream envelope, open spiral notepad, gold spectacles, antique brass pocket watch, emerald-and-gold scarab brooch, silver skeleton key; deep aubergine shadows; zero readable text or logos."* |
| `stills/hero-04-tudor-mansion-twilight.png` | Case Selection, Game Intro establishing shot | *"16:9 1920s gouache-and-oil painterly twilight establishing shot of a three-story red-brick English Tudor manor with steep slate-green mansard roofs, central peaked-gable entrance tower with stone arched portico and iron spire, warm amber-lit leaded windows and gate lanterns, wet gravel drive through emerald hedges and rose gardens, vintage 1920s royal-blue open touring roadster illuminating evening mist, dramatic aubergine/plum-violet clouds leaving left third calm for UI overlay; zero text or logos."* |
| `stills/hero-05-box-medallion-montage.png` | 2006 Box Cover Homage, Case Select / Solved alt | *"16:9 full-bleed 1920s Art Deco painterly homage to the 2006 Clue DVD circular cover: left-of-center brushed gold-and-silver circular medallion with subtle ruby inner edge and hairline gold mullions framing four candlelit Tudor Mansion room vignettes (Library detective silhouette, moonlit purple Conservatory, emerald Billiard Room, silver-service Dining Room) set on deep royal-aubergine plum velvet with gold corner sunbursts, faint lower-right fingerprint whorls, gold dust motes, open dark-plum right negative space; zero text or logos."* |

---

## 9. Visual Guardrails — Do / Don't

### DO
- **DO** anchor at least 65% of every screen in deep, low-luminance aubergine (`#0E0715`–`#1A0B26`) so purple feels like **velvet evening attire**, never like a bright toy menu.
- **DO** pair every purple surface with hairline antique gold (`rgba(212,175,55,0.28–0.48)`) and warm parchment-mist text (`#F4EEF6`) for effortless 10-foot TV contrast.
- **DO** use `rgba` directional scrims over hero stills so all 10 suspects and Tudor Mansion stay crisp while overlaid typography maintains >10:1 readability.
- **DO** keep Professor Plum (`#C484BC`) and Lady Lavender (`#D9B0EB`) bright-ringed on medallions so they never disappear into `#271138` plum cards.
- **DO** reserve Ruby Red Reader (`#C91E3A`) strictly for secret/decoder cues, live pulses, and accusation drama (≤3% of viewport).
- **DO** show physical Clue DVD cards uncropped (`object-fit: contain`, `0.72–0.76` aspect ratio) so their category color bands and labels stay legible from across the couch.

### DON'T
- **DON'T** use saturated violet (`#742395`) or card-back orchid (`#9E41A0`) as large full-screen backgrounds — it destroys class and creates visual fatigue in a dark living room.
- **DON'T** introduce neon magenta, hot pink, or cyberpunk cyan glows — keep every highlight rooted in **antique brass, smoky amethyst, or ruby glass**.
- **DON'T** place heavy UI cards directly over characters' faces on the Home screen (keep the left UI column ≤`545px` on 1920px wide, or shift hero art right).
- **DON'T** ship any third-party reference images from `docs/digital/theme/refs/` in `public/` or the production app bundle — they are strictly for internal design inspiration.
- **DON'T** mix warm muddy brown panels (`#1c1814`) alongside plum velvet panels (`#271138`) on the same screen — migrate the full surface stack together for cohesive polish.
