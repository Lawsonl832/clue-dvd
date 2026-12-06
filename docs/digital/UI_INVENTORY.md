# Clue DVD Game — UI Design System & Screen Inventory

> **Purpose:** Complete visual specification (colors, gradients, fonts, spacing, ornaments, components, assets, and screenshots) of every existing **Host** and **Phone** screen so a native SwiftUI Apple TV (`apple/tvos`) and iOS (`apple/ios`) implementation matches the current web design **identically**.
>
> **Capture Setup:** All 23 screenshots in `docs/digital/screens/` were captured live from the local app (`vite dev` with local D1 + Durable Objects, zero source edits) using only the free **Developer Test Case (`DEV01`)**:
> - **Host screens:** `1920 × 1080` (`@1x` CSS px — identical coordinate canvas to Apple TV `1920 × 1080 pt`).
> - **Phone screens:** `402 × 874` (`@2x` — iPhone 18 Pro / 17 / 16 Pro frame).

---

## 1. Color Palette & Gradients

Source of truth: `src/client/styles.css` (`@theme` block, lines 8–76) and `src/client/phone/phone.css`.

### 1.1 Core 1920s Art Deco Palette (Host & Shared)

| Token | Hex | RGB | Usage |
|---|---|---|---|
| `--color-background` | `#0f0d0a` | `15, 13, 10` | Primary host canvas background (warm obsidian) |
| `--color-card` / `--color-popover` | `#1c1814` | `28, 24, 20` | Card/panel/modal base surface (dark walnut) |
| `--color-secondary` / `--color-input` | `#1a1613` | `26, 22, 19` | Header top gradient, inputs, secondary surfaces |
| `--color-muted` | `#252019` | `37, 32, 25` | Muted panels & badges |
| `--color-accent` | `#2a241c` | `42, 36, 28` | Clue card gradient stop & hover surfaces |
| `--color-foreground` | `#ece6dc` | `236, 230, 220` | Primary body text (warm parchment) |
| `--color-cream` | `#f5efe6` | `245, 239, 230` | High-contrast labels, button foregrounds, phone text |
| `--color-muted-foreground` | `#9a8e7f` | `154, 142, 127` | Secondary text, captions, nav links, timestamps |
| `--color-border` | `#3d352a` | `61, 53, 42` | Default card & button hairline borders |
| `--color-primary` / `--color-gold` | `#d4af37` | `212, 175, 55` | Primary brand brass/gold (titles, buttons, icons, focus rings) |
| `--color-gold-light` | `#e8d078` | `232, 208, 120` | Metallic gradient highlight, subtitles, hover links |
| `--color-gold-dark` | `#a68a2a` | `166, 138, 42` | Metallic gradient shadow, primary CTA button start stop |
| `--color-destructive` | `#a33c3c` | `163, 60, 60` | Destructive buttons, wrong accusation, abandoned badge |
| `--color-success` | `#2d6b4a` | `45, 107, 74` | Case Solved header/badge/cards, correct accusation |
| `--color-burgundy` | `#722f37` | `114, 47, 55` | Theme accent (card-back borders use `#4a2020`) |
| `--color-emerald` | `#1d4a3a` | `29, 74, 58` | Theme accent |
| `--color-navy` | `#1a2a3a` | `26, 42, 58` | Theme accent |

### 1.2 Phone Companion Palette (`phone.css`)

| Role | Value | Usage |
|---|---|---|
| Phone Canvas (Active Player) | `#0f1218` (html `#0b0e16`) | Deep midnight slate backdrop behind suspect flare |
| Phone Canvas (Join Screen) | `#1c1814` | Matches warm walnut card tone during join |
| `--phone-card-bg` | `rgba(20, 18, 14, 0.94)` | Frosted cards (`backdrop-filter: blur(8px)`) |
| `--phone-border` | `rgba(212, 175, 55, 0.26)` | Subtle gold card hairline |
| Default Phone Accent | `#b68b2d` (`182, 139, 45`) | Fallback before suspect chosen (join screen uses `#d4af37`) |
| Phone Tab / Tile Fill | `rgba(18, 24, 38, 0.85)` / `rgba(16, 22, 34, 0.86)` | Slate-navy resting tab & action tile backgrounds |
| Phone Accuse Tile | `linear-gradient(140deg, rgba(140, 52, 42, 0.92), rgba(28, 12, 12, 0.92))` + border `rgba(206, 95, 72, 0.6)` | Full-width bottom "Make Accusation" tile |
| Phone End-Turn Pulse Pill | `rgba(232, 84, 84, 0.2)` + border `rgba(232, 84, 84, 0.6)` | Pulsing red confirmation pill |
| Deduction Sheet Paper | `#1c1a18` fill, `#4a4540` border, `#2a2622` cells, `#8e867d` cell borders, `#e3ddd6` labels | Tactile dark charcoal Cluepad sheet |

### 1.3 Suspect Accent Colors (10 Characters)

Used identically on Host Turn Header, Turn Order active rows, New Game picker, and Phone dynamic `--phone-accent` flare/tabs/tiles (`NewGameModal.tsx`, `GamePage.tsx`, `PhoneJoinPage.tsx`, `PhonePlayerPage.tsx`):

| ID | Suspect | Hex | RGB |
|---|---|---|---|
| `S01` | Miss Scarlet | `#da3f55` | `218, 63, 85` |
| `S02` | Colonel Mustard | `#dbad38` | `219, 173, 56` |
| `S03` | Mrs. White | `#e5e0da` | `229, 224, 218` |
| `S04` | Mr. Green | `#6c9b66` | `108, 155, 102` |
| `S05` | Mrs. Peacock | `#54539b` | `84, 83, 155` |
| `S06` | Professor Plum | `#7A29A3` | `122, 41, 163` |
| `S07` | Mrs. Meadow-Brook | `#49aca7` | `73, 172, 167` |
| `S08` | Prince Azure | `#78abd8` | `120, 171, 216` |
| `S09` | Lady Lavender | `#CB94F7` | `203, 148, 247` |
| `S10` | Rusty | `#d9673b` | `217, 103, 59` |

### 1.4 Signature Gradients & Surfaces (for Native SwiftUI Replication)

- **Metallic Gold Title Text (`CLUE`, `PHONE LOBBY`, `THE MYSTERY AWAITS`):**
  Vertical linear gradient `#e8d078` (0%) → `#d4af37` (50%) → `#a68a2a` (100%), with soft drop shadow `rgba(0, 0, 0, 0.5)` (`y: 2, radius: 4`) and warm glow `rgba(212, 175, 55, 0.3)` (`radius: 20`).
- **Primary Gold CTA Button (`Begin Investigation`, `game-modal-btn`, `New Game`):**
  Diagonal linear gradient (`135°`) from `#a68a2a` to `#d4af37`, dark `#0f0d0a` Cinzel uppercase text, shadow `rgba(212, 175, 55, 0.3)`.
- **Host Header Backdrop:**
  Top-center radial gold spotlight `rgba(212, 175, 55, 0.08)` fading to transparent at 50–60%, over vertical linear gradient `#1a1613` (0%) → `#0f0d0a` (100%), bottom hairline `rgba(212, 175, 55, 0.25–0.30)`.
- **Host Panel & Modal Surfaces:**
  - Panels: `rgba(28, 24, 20, 0.70)` fill, `1px` border `rgba(212, 175, 55, 0.20)`, `12px` radius (`rounded-xl`); panel header tinted `rgba(212, 175, 55, 0.05)` with bottom border `rgba(212, 175, 55, 0.15)`.
  - Modals: `135°` linear gradient `rgba(28, 24, 20, 0.98)` → `rgba(15, 13, 10, 0.99)`, border `rgba(212, 175, 55, 0.30)`, `16px` radius (`rounded-2xl`), outer shadow `0 20px 50px rgba(0, 0, 0, 0.5)`, overlay scrim `rgba(0, 0, 0, 0.75)` + `4px` blur.
- **Top Gold Hairline Bar (Header / Card Accent):**
  Centered `4px` (`h-1`) horizontal bar, width `min(70–80%, 350–400px)`, gradient `transparent → #d4af37 → transparent`.

---

## 2. Typography & Fonts

Loaded in `index.html` from Google Fonts:

| Role | Font Family | Weights / Styles | Usage |
|---|---|---|---|
| `--font-display` | **`Cinzel`** | `400` (Regular), `600` (SemiBold), `700` (Bold) | All headings (`h1`–`h6`), titles, button labels, badges, turn name, join code, eyebrows, nav tabs. Almost always **UPPERCASE** with wide tracking (`0.08em`–`0.5em`). |
| `--font-body` | **`Crimson Text`** | `400` (Regular), `600` (SemiBold), `400 Italic` | Body copy, opening/closing narratives (*italic*), Ashe & Inspector clues (*italic*), descriptions, timeline details, inputs. Line height `1.5`–`1.6`. |
| Cluepad Sheet | **`Georgia`** / `Times New Roman` | Regular | Phone Deduction Sheet rows, headers, and toolbar (`phone.css` lines 938–1170). |

### 2.1 Web Type Scale & Native tvOS Font Mapping

> **Important for `apple/tvos`:** Bundle `Cinzel-Regular.ttf`, `Cinzel-SemiBold.ttf`, `Cinzel-Bold.ttf`, `CrimsonText-Regular.ttf`, `CrimsonText-SemiBold.ttf`, and `CrimsonText-Italic.ttf` in the tvOS app bundle (`UIAppFonts` in `Info.plist`) so SwiftUI `.font(.custom("Cinzel-SemiBold", size: ...))` renders identically offline! Scale small web labels up for 10-foot TV legibility (`>= 22 pt` minimum on TV).

| Element | Web Size (`1920×1080`) | Font & Tracking | Recommended tvOS Size (`1920×1080 pt`) |
|---|---|---|---|
| Home Hero Title (`CLUE`) | `72px` (`text-7xl`) | `Cinzel`, uppercase, `0.2em` tracking | `84 pt` |
| Home Subtitle (`DVD GAME`) | `20px` (`text-xl`) | `Cinzel`, uppercase, `0.4em` tracking, `#e8d078` | `28 pt` |
| Lobby Hero (`PHONE LOBBY`) | `48px` (`text-5xl`) | `Cinzel`, uppercase, `0.15em` tracking | `56 pt` |
| Lobby Access Code (`F 7 J 7`) | `64px` (`clamp(2.5rem,8vw,4rem)`) | `Cinzel`, `0.5em` tracking, `#d4af37` + gold glow | `76 pt` |
| Current Turn Suspect Name | `48px` (`text-5xl`) | `Cinzel` Bold, `0.05em` tracking, suspect color | `58 pt` |
| Setup Title (`THE MYSTERY AWAITS`) | `36px` (`text-4xl`) | `Cinzel`, uppercase, `0.15em` tracking, gold gradient | `44 pt` |
| Modal Title (`ASHE'S TESTIMONY`) | `30px` (`text-3xl`) | `Cinzel`, uppercase, tracking-wider, `#d4af37` | `38 pt` |
| Panel Header (`TURN ACTIONS`) | `14px` (`text-sm`) | `Cinzel`, uppercase, tracking-wider, `#d4af37` | `24 pt` |
| Body / Clue / Narrative Copy | `16–18px` (`1.35rem` in modal) | `Crimson Text` Regular/Italic, `#ece6dc` / `#9a8e7f` | `28–34 pt` |
| Eyebrow / Stat Labels | `10–12px` | `Cinzel`, uppercase, `0.3em` tracking, `#9a8e7f` | `20–22 pt` |

---

## 3. Art Deco Ornaments, Radii & Reusable Primitives

1. **Corner Brackets (`.host-header-corner`, `.lobby-header-corner`, `.game-header-corner`, `.lobby-code-corner`):**
   - `1px` L-shaped corner rules in `rgba(212, 175, 55, 0.30–0.60)`, `48–64px` (`w-12` to `w-16`) in headers and `24px` (`w-6`) around the 4-letter join code.
2. **Diamond Divider (`.host-header-divider`, `.deco-divider`, `.game-setup-header-deco`, `.host-footer-deco`):**
   - Centered row (`width: 120–300px`): fading `1px` horizontal line (`transparent → gold 50%`) + `8–12px` rotated `45°` gold square (`#d4af37`, glow `0 0 8px rgba(212, 175, 55, 0.5)`) + fading `1px` horizontal line (`gold 50% → transparent`). On Solved screen, uses `--color-success` (`#2d6b4a`).
3. **Icons:** `lucide-react` stroke icons (`Plus`, `Users`, `Clock`, `Sparkles`, `Trash2`, `Menu`, `Smartphone`, `RefreshCw`, `X`, `Search`, `Gavel`, `DoorOpen`, `BookOpen`, `MessageCircle`, `ArrowLeft`, `Bell`, `CheckCircle`, `XCircle`). Map cleanly to **SF Symbols** on tvOS (`magnifyingglass`, `hammer`, `door.left.hand.open`, `book`, `bubble.left`, `bell`, `person.2`, `clock`, `sparkles`, `checkmark.circle`, `xmark.circle`, `line.3.horizontal`).
4. **Border Radii:** Cards `8px` (`rounded-lg`) / `12px` (`rounded-xl`), Modals `16px` (`rounded-2xl`), Badges & Pills `999px` (capsule), Phone cards `16px`, Phone buttons `14px`, Phone tiles `16px`, Phone tabs `12px`.
5. **Card Aspect Ratio:** `--card-aspect-ratio: 0.76` (portrait playing-card ratio ~3:4).
6. **Viewport No-Scroll Host Architecture:** `#root` is `height: 100dvh; overflow: hidden; display: flex; flex-direction: column;` with responsive `--space-xs..xl` CSS variables (`@media (max-height: 1080px)` tightens padding to `4/8/12/16/20px` so the entire host screen fits on 1080p without page scrolling!).

---

## 4. Host / TV Screen Inventory (13 Screenshots — `1920 × 1080`)

| # | Screen | Route / Trigger | Screenshot | Layout & Visual Notes |
|---|---|---|---|---|
| 1 | **Home (Empty)** | `#/` (no saved games) | `screens/host-01-home-empty.png` | Top Art Deco header (`A MYSTERY AT TUDOR MANSION` / `CLUE` gold gradient / diamond / `DVD GAME` / `ANNO 1926` / `◆ INVESTIGATIONS ◆`); floating top-right Settings hamburger button (`top: 24px, right: 24px`); `max-w-6xl` center column with header row (`Your Investigations` + outline `Start Phone Lobby` + gold `New Game`), centered empty card (`No Investigations Yet` + `Start New Investigation`), and Art Deco footer (`TUDOR MANSION • EST. 1926` / *"The truth shall be revealed"*). |
| 2 | **Settings Dialog** | Click top-right `Menu` button | `screens/host-02-settings-modal.png` | Centered `max-w-lg` Radix Dialog on `bg-black/80` scrim (`#1c1814` fill, `#3d352a` border, `Cinzel` gold title `Settings`, `Menu music` toggle row). |
| 3 | **New Game Modal** | Click `New Game` | `screens/host-03-new-game-modal.png` | `max-w-[500px]` dialog: `Theme` dropdown (`Developer Test Case` auto-fills 3 Dev players), `Players` count dropdown, 2-column player rows (Name text input + suspect picker trigger showing thumbnail & suspect-tinted border), footer `Cancel` + gold `Begin Investigation`. Clicking a character opens the 5×2 `.suspect-picker-panel` overlay. |
| 4 | **Host Phone Lobby (Initial)** | `#/host-lobby` (no active session) | `screens/host-04-lobby-create.png` | Full-viewport `.lobby-page` with Art Deco header (`← RETURN TO INVESTIGATIONS` left, `DETECTIVE ASSEMBLY / PHONE LOBBY` center, subtitle *"Summon your fellow investigators"*), centered `.lobby-create-card` with gold circle smartphone icon, `BEGIN ASSEMBLY`, description, gold `CREATE PHONE LOBBY` button, and footer. |
| 5 | **Host Phone Lobby (Active)** | `#/host-lobby` after creating session + 2 players joined | `screens/host-05-lobby-active.png` | Side-by-side 2-column grid (`minmax(280px, 380px) 1fr`, `max-w-[1400px]`): **Left:** `.lobby-code-card` showing `SECRET ACCESS CODE`, corner-bracketed 4-character gold code (`F 7 J 7`) with glow, `Visit` URL pill, `NEW CODE` & `END SESSION` buttons. **Right:** `ASSEMBLED DETECTIVES` centered grid of `140px`-wide portrait cards (`.lobby-detective-card`) with `LEAD` gold capsule badge on first player, suspect portrait (`aspect 0.9`), player name + suspect label. |
| 6 | **Game — Setup Phase** | `#/game/:id` (`status: setup`) | `screens/host-06-game-setup.png` | Compact `.game-header` (`CASE FILE / Developer Test Case` left, `SETUP` badge top-right, `← SAVE & EXIT` / `EXIT WITHOUT SAVING` right). 2-column equal split (`1fr 1fr`, `max-w-6xl`): **Left:** `THE MYSTERY AWAITS`, 3 stat cards (`Expert`, `3 Players`, `10 Clues`), italic Opening Narrative box with floating book icon (plus Sealed Rooms box when present). **Right:** `PLACE THESE CARDS IN THE ENVELOPE` with 4 side-by-side red-magnifying-glass `.solution-card` tiles (`WHO`, `WHAT`, `WHERE`, `WHEN`, each a 2×3 symbol grid over `/images/Back of card design.png`) and large gold `BEGIN INVESTIGATION` button. *(Note: in digital table mode, this screen adapts to skip physical symbol setup and deal cards directly to phones.)* |
| 7 | **Game — Investigation Phase** | `#/game/:id` (`status: in_progress`) | `screens/host-07-game-active.png` | `.game-header` expands to center-stage **Current Turn** (`CURRENT TURN`, diamond divider, large `48px` suspect name in suspect's accent color, player name, stats row `Elapsed / Clues / Turn #`, full-width gold progress bar). Main `.game-active-grid` splits **`1.3fr` left / `0.7fr` right**: **Left Top:** `TURN ACTIONS` panel with horizontal grid of action tiles (`Summon the Butler` highlighted with gold glow, `Accusation`, `Secret Passage`, `Inspector Note`, `Suggestion`). **Left Bottom:** `TURN ORDER` list with colored dots, player/suspect names, and `NOW` suspect-colored pill on active player. **Right:** `INVESTIGATION TIMELINE` vertical event log (`GameHistory`). *(In digital table mode, the Mansion Board becomes the hero centerpiece on TV!)* |
| 8 | **Clue Reveal Modal (Ashe's Testimony)** | Click `Summon the Butler` | `screens/host-08-clue-reveal-modal.png` | `.game-modal-lg` (`max-w-[700px]`) over blurred scrim: gold circle icon, `ASHE'S TESTIMONY`, large rounded 16:9 Butler portrait (`/images/ui/Butler Image.png` or `Butler Image 2.png`, `max-h-[45vh]`), clue quote card (`Ashe` + `CLUE #1` badge + italic Crimson Text quote), gold CTA `I TOOK THE TOP PANTRY ITEM CARD`. |
| 9 | **Secret Passage Modal** | Click `Secret Passage` | `screens/host-09-secret-passage-modal.png` | `.game-modal` (`max-w-[500px]`): door icon, `SECRET PASSAGE`, event description in italic `18px`, *"Your turn continues."*, gold `CONTINUE` button. |
| 10 | **Make Suggestion Modal** | Click `Suggestion` | `screens/host-10-suggestion-modal.png` | `.game-modal` (`max-w-[500px]`): chat icon, `MAKE SUGGESTION`, 2×2 grid of category toggle buttons (`Suspect`, `Item`, `Location`, `Time` showing `Included`/`Omitted`), `CANCEL` + gold `SUGGESTION RESOLVED — END TURN` (enabled when exactly 3 selected). |
| 11 | **Accusation Panel Modal** | Click `Accusation` | `screens/host-11-accusation-modal.png` | Wide `sm:max-w-[900px]` Radix Dialog: gavel icon + `MAKE YOUR ACCUSATION`, 4-column summary strip (`WHO / WHAT / WHERE / WHEN`), multi-column grid of full-art card tiles (`.accusation-card`, aspect `0.76`, selected gold ring), footer `CANCEL` / `BACK` left and `NEXT` (or red `MAKE ACCUSATION` on step 4) right. Wrong accusations display 4 green/red checkmarks (`X/4 correct`) and penalty resolution buttons. |
| 12 | **Game — Solved (`CASE CLOSED`)** | Correct 4/4 accusation | `screens/host-12-game-solved.png` | Header swaps Current Turn for green `CASE SOLVED` pill + `WINNER` + player name in gold. Main `.game-solved` shows green diamond divider + `CASE CLOSED`, 4 centered `.reveal-card` 3D flip cards (`WHO`, `WHAT`, `WHERE`, `WHEN` — front uses `/images/Back of card design.png` + `"Tap to reveal"`, back shows green-bordered card artwork), green-bordered italic Closing Narrative box, and outline `← RETURN TO CASE FILES` button. |
| 13 | **Home (Populated Grid)** | `#/` with saved games | `screens/host-13-home-with-games.png` | 3-column `.home-page-grid` of investigation cards showing colored status badges (`SETUP` muted, `IN PROGRESS` gold, `SOLVED` green, `ABANDONED` red), timestamp, hover trash button, theme title, and 3 `IconStat` rows (difficulty, players, clues revealed). |

> **Additional Host Modals (verified in `GamePage.tsx`, triggered by timed/turn milestones):**
> - **Inspector Interruption Intro & Main Modals** (lines 1643–1691): `.game-modal-lg` with pulsing gold bell icon (`game-modal-icon-alert`), `/images/ui/Inspector screen.png` or `Inspector Brown.png`–`3.png`, instruction copy, and `OK` / `Continue`.
> - **Inspector's Notes Modal** (lines 1724–1782): 2-column `Note 1` / `Note 2` picker → *"Other players should look away now."* privacy screen → `Confidential (N1/N2)` italic text panel.
> - **Recoverable Penalty & Pantry Draw Modals** (lines 1576–1614): `.game-modal` overlays matching the exact same header/body/footer styling.

---

## 5. Phone Companion Screen Inventory (10 Screenshots — `402 × 874 @2x`)

| # | Screen | Route / State | Screenshot | Layout & Visual Notes |
|---|---|---|---|---|
| 14 | **Phone Join — Step 1 (Code)** | `#/phone` | `screens/phone-01-join-code.png` | `.phone-shell-join` (`#1c1814` bg, gold top diamond rule & warm radial flare): `.phone-join-hero` card with dashed inner gold border (`CLUE MANOR` crest, `JOIN THE INVESTIGATION`, 3 step pills `CODE` / `IDENTITY` / `READY`), and `ACCESS CODE` card with wide-tracked 4-char input (`letter-spacing: 0.32em`) + outline `VERIFY CODE` button. |
| 15 | **Phone Join — Step 2 (Profile)** | `#/phone` (verified code) | `screens/phone-02-join-profile.png` | `CODE` pill turns green (`done`); `DETECTIVE PROFILE` card reveals below with lobby counter, `Detective Name` input, selected suspect preview card (`54×54` avatar + suspect-colored Cinzel name), **5×2 Suspect Portrait Grid** (all 10 cards with `Taken` pills on claimed suspects), and full-width gold `JOIN THE TABLE` CTA. |
| 16 | **Phone Player — Pre-Game Lobby (Lead)** | `#/phone/session/:code` (`lobby`) | `screens/phone-03-player-lobby-lead.png` | Suspect-themed radial top flare & accent (Miss Scarlet `#da3f55` shown), `DETECTIVE NOTEBOOK` header + `Alice · Miss Scarlet · Code F7J7`, Lead-only `START INVESTIGATION` card (Theme `<select>`, Difficulty `<select>`, `START GAME` button), and `DETECTIVES` roster card with `· Lead` tag. *(Non-lead players see "Waiting for the lead detective to start.")* |
| 17 | **Phone Player — Setup Phase (Lead)** | `#/phone/session/:code` (`setup`) | `screens/phone-04-player-setup-lead.png` | `SETUP COMPLETE?` card with `TOGGLE SYMBOL REVEAL` (secondary) and `BEGIN INVESTIGATION` (primary suspect-accented) buttons. *(Non-lead players see waiting card.)* |
| 18 | **Phone Player — Notes Tab** | Active game, Tab 1 (`NOTES`) | `screens/phone-05-player-notes.png` | Header + centered `TURN: YOU` (or current player) pill + 2×2 `.phone-tabs` grid (`NOTES`, `DEDUCTIONS`, `TURN`, `ACCUSE` — expands to 4-across above `430px`). Body stacks: `FILTER NOTES` card (4 category filter buttons), `ADD NOTE` quick-composer (input + `+` button + 4 quick-insert chip menus for Suspect/Item/Location/Time), saved note cards with turn badge + delete confirm, and `INSPECTOR NOTES` section at bottom. |
| 19 | **Phone Player — Deductions / Cluepad Tab** | Active game, Tab 2 (`DEDUCTIONS`) | `screens/phone-06-player-cluepad.png` | Tactile dark charcoal `.phone-deduction-paper` (`#1c1a18` with subtle diagonal paper hatch) listing all 42 cards grouped faithfully to the 2006 Hasbro Cluepad (`SUSPECTS: MEN / WOMEN`, `LOCATIONS`, `TIME`, `ITEMS: ANTIQUES / DESK ITEMS / JEWELRY` — with **Medal** under Jewelry!). Tap row to strikethrough, long-press to circle (`final`), tap grid cells to stamp marks using the floating bottom 3×2 `.phone-deduction-toolbar` (`UNDO`, `X`, `/`, `✓`, `?`, `DOT`). |
| 20 | **Phone Player — Turn Tab (Active Turn)** | Active game, Tab 3 (`TURN`, your turn) | `screens/phone-07-player-turn.png` | `CHOOSE YOUR ACTION` card containing a 2-column `.phone-action-grid` of suspect-tinted tiles (`SUMMON THE BUTLER`, `MAKE SUGGESTION`, `READ INSPECTOR NOTE`, `USE SECRET PASSAGE`) plus full-width bottom crimson `MAKE ACCUSATION` tile. |
| 21 | **Phone Player — Turn Tab (Waiting)** | Active game, Tab 3 (`TURN`, opponent's turn) | `screens/phone-07b-player2-turn.png` | Same layout with opponent's suspect theme (Colonel Mustard `#dbad38` shown!), dimmed/disabled tiles or waiting notice until it's their turn. |
| 22 | **Phone Player — Accusation Tab** | Active game, Tab 4 (`ACCUSE`) | `screens/phone-08-player-accusation.png` | 2×2 `.phone-accusation-steps` summary buttons (`WHO`, `WHAT`, `WHERE`, `WHEN`) + 5-column card-art picker grid (`.phone-grid-accuse`) + submit button. |
| 23 | **Legacy Phone Host Lobby** | `#/phone/host` | `screens/phone-09-phone-host.png` | Mobile-formatted host lobby card showing 4-char join code, `COPY CODE`, `PLAYERS JOINED` list, `RETURN TO MAIN SITE`, and `END PHONE SESSION`. |

---

## 6. Static Assets Inventory (`public/`)

For bundling or loading in `apple/tvos` and `apple/ios`, note the **exact filenames** (including spaces and original spellings in `public/images/`):

- **Card Back & UI Backgrounds:**
  - `/images/Back of card design.png` (6.3 MB)
  - `/images/Accusation screen.jpg`
- **NPC / Cutscene Portraits (`public/images/ui/`):**
  - `Butler Image.png`, `Butler Image 2.png`
  - `Inspector Brown.png`, `Inspector Brown 2.png`, `Inspector Brown 3.png`, `Inspector screen.png`
- **Card Symbol Icons (`public/images/Card Icon Assets/`):**
  - `Clock.svg`, `Fingerprint.svg`, `Magnifying_glass.svg.png`, `notepad.svg`, `whistle.svg`
- **Suspect Portraits (`public/images/suspects/`):**
  - `Miss_Scarlet.png`, `Mustard.png`, `Mrs._White.png`, `Mr._Green.png`, `Mrs_ Peacock.png` *(note space)*, `Prof._Plum.png`, `Mrs._Meadow-brook.png`, `Prince_Azure.png`, `Lady Lavendar.png` *(note spelling & space)*, `Rusty.png`
- **Item Art (`public/images/items/`):**
  - `Spyglass.png`, `Revolver.png`, `Rare_Book.png`, `Medal.png`, `Billfold.png`, `Gold_Pen.png`, `Letter_Opener.png`, `Crystal_Paperweight.png`, `Pocket_watch.png`, `Jade_Hairpin.png`, `Scarab_Broach.png` *(note spelling)*
- **Location Art (`public/images/locations/`):**
  - `Hall.png`, `Lounge.png`, `Dining Room.png`, `Kitchen.png`, `Ballroom.png`, `Conservatory.png`, `Billiard_Room.png`, `Library.png`, `Study.png`, `Rose Garden.png`, `Fountain.png`
- **Time Art (`public/images/times/`):**
  - `Dawn.png`, `Breakfast.png`, `Late Morning.png`, `Lunch.png`, `Early Afternoon.png`, `Tea_Time.png`, `Dusk.png`, `Dinner.png`, `Night.png`, `Midnight.png`
- **Audio (`public/audio/`):**
  - `menu.mp3` (looping background music on Home & Game routes, default volume `0.35`, fades smoothly to `0` during narration/muting).
