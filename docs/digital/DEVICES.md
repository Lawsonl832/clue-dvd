# Target Device Specifications — iPhone 16/17/18, iPhone Duo & Apple TV (Dec 2026)

> **Purpose:** Authoritative screen dimensions, safe-area insets, orientations, multitasking/fold behaviors, and tvOS focus/layout guidance for `apple/ios` (native WKWebView wrapper + web phone client) and `apple/tvos` (native SwiftUI Apple TV app).
>
> **Local Build & Simulator Environment (Verified Dec 5, 2026):**
> - **Xcode:** `Xcode 27.2` (Build `27B52`) at `DEVELOPER_DIR="/Volumes/MAC MINI/Applications/Xcode.app/Contents/Developer"`
> - **Installed Runtimes:**
>   - `iOS 27.2 (24B8117)` — `com.apple.CoreSimulator.SimRuntime.iOS-27-2`
>   - `iOS 27.2 (24B91016s)` — `com.apple.CoreSimulator.SimRuntime.iOS-27-2-iPhone19-4` *(dedicated iPhone Duo runtime)*
>   - `tvOS 27.2 (24K150)` — `com.apple.CoreSimulator.SimRuntime.tvOS-27-2`

---

## 1. iPhone 16, 17 & 18 Families — Screen Sizes & Safe Areas

> **Lineup Note (Fall 2026):** In the iPhone 18 generation, Apple shipped **iPhone 18 Pro**, **iPhone 18 Pro Max**, and **iPhone Duo** (there is no base "iPhone 18" device type in Xcode 27.2; **iPhone 17**, **iPhone 17e**, and **iPhone Air** remain current alongside them).
> All models below use **`@3x`** logical scale and **Display P3** color gamut. Pixel dimensions, logical scale, corner radii, and model IDs are verified directly against Xcode 27.2 CoreSimulator `capabilities.plist` files.

### 1.1 Standard (Slab) iPhone Models (16, 17, Air, 18)

| Model(s) | Model ID(s) | Diagonal | Logical Size (pt, Portrait) | Native Pixels (px) | Scale / PPI | Cutout | Corner Radius (pt) | Portrait Safe Area (T / B / L / R, pt) | Landscape Safe Area on iOS 26–27 (T / B / L / R, pt) | Size Class (Port / Land) |
|---|---|---:|---|---|---|---:|---:|---|---|---|
| **iPhone 18 Pro Max**<br>iPhone 17 Pro Max<br>iPhone 16 Pro Max | `iPhone19,3`<br>`iPhone18,2`<br>`iPhone17,2` | 6.9" | **440 × 956** | 1320 × 2868 | `@3x` / 460 | Dynamic Island | 62.0 | **62 / 34 / 0 / 0**<br>*(usable 440 × 860)* | **20 / 20 / 62 / 62**<br>*(iOS 18: 0/21/62/62)* | C×R / **R×C** |
| **iPhone Air** | `iPhone18,4` | 6.5" | **420 × 912** | 1260 × 2736 | `@3x` / 460 | Dynamic Island | 62.0 | **68 / 34 / 0 / 0**<br>*(usable 420 × 810)* | **20 / 29 / 68 / 68** *(or 20/20/68/68; check live)* | C×R / **R×C** |
| **iPhone 16 Plus** | `iPhone17,4` | 6.7" | **430 × 932** | 1290 × 2796 | `@3x` / 460 | Dynamic Island | 55.0 | **59 / 34 / 0 / 0**<br>*(usable 430 × 839)* | **20 / 20 / 59 / 59**<br>*(iOS 18: 0/21/59/59)* | C×R / **R×C** |
| **iPhone 18 Pro**<br>iPhone 17 Pro<br>iPhone 17<br>iPhone 16 Pro | `iPhone19,2`<br>`iPhone18,1`<br>`iPhone18,3`<br>`iPhone17,1` | 6.3" | **402 × 874** | 1206 × 2622 | `@3x` / 460 | Dynamic Island | 62.0 | **62 / 34 / 0 / 0**<br>*(usable 402 × 778)* | **20 / 20 / 62 / 62**<br>*(iOS 18: 0/21/62/62)* | C×R / C×C |
| **iPhone 16** | `iPhone17,3` | 6.1" | **393 × 852** | 1179 × 2556 | `@3x` / 460 | Dynamic Island | 55.0 | **59 / 34 / 0 / 0**<br>*(usable 393 × 759)* | **20 / 20 / 59 / 59**<br>*(iOS 18: 0/21/59/59)* | C×R / C×C |
| **iPhone 17e**<br>iPhone 16e | `iPhone18,5`<br>`iPhone17,5` | 6.1" | **390 × 844** | 1170 × 2532 | `@3x` / 460 | Narrow Notch | 47.33 | **47 / 34 / 0 / 0**<br>*(usable 390 × 763)* | **20 / 20 / 47 / 47**<br>*(iOS 18: 0/21/47/47)* | C×R / C×C |

**Key Takeaways for Slab iPhones:**
- **Status bar vs. top safe area:** On every Dynamic Island model, the status bar box is **54 pt** tall, while `safeAreaInsets.top` is **59 pt** (16 / 16 Plus), **62 pt** (16 Pro / 17 / 17 Pro / 18 Pro / Pro Max), or **68 pt** (iPhone Air — deepest Dynamic Island inset!). On notch models (`16e`, `17e`), both are **47 pt**.
- **iOS 26/27 landscape top inset change:** Starting in iOS 26 (and continuing in iOS 27), landscape `safeAreaInsets.top` is no longer `0` — it reports **20 pt** on modern models. Never hardcode landscape top inset to `0`.
- **Width range across slab iPhones:** **390 pt** (narrowest: `16e`/`17e`) up to **440 pt** (widest: `16/17/18 Pro Max`) in portrait, and **844–956 pt** wide (`390–440 pt` tall) in landscape.
- **Display Zoom:** Keep layouts functional down to `320 × 693 pt` (Zoomed mode on 6.1"/6.3" phones) and `375 × 812 pt` (Zoomed mode on 6.5"/6.7"/6.9" phones) without horizontal overflow.

---

## 2. iPhone Duo (`iPhone19,4`) — Foldable Displays, Poses, Orientations & Split View

> **Hardware Summary (Apple Tech Specs + Xcode 27.2 `iPhone19,4` `capabilities.plist`):**
> - Released Oct 23, 2026. Single scene moves dynamically across two displays — **never use `UIScreen.main` for layout** (it remains pinned to the outer display even when the app is on the inner display!).
> - Both displays run at **`@3x`** logical scale with **Dynamic Island**, ProMotion (up to 120 Hz), and Display P3.

### 2.1 Outer & Inner Display Specifications

| Property | Outer Display (`screenID: 1`, Closed) | Inner Folding Display (`screenID: 3`, Open) |
|---|---|---|
| **Diagonal** | 5.4" (5.36" rect) | 7.6" (7.58" rect) |
| **Physical OLED Panel** | 1398 × 2034 px (460 ppi) | 1878 × 2670 px (430 ppi) |
| **Logical Render Buffer** | 1398 × 2034 px (`@3x`) | **2007 × 2853 px** (`@3x`, downsampled to panel at ~`2.807×`) |
| **Default Orientation & Points** | **Portrait: `466 × 678 pt`** (`nativeRotation: 0`) | **Landscape (Open Flat): `951 × 669 pt`** (`nativeRotation: 270`) |
| **Rotated Orientation & Points** | **Landscape: `678 × 466 pt`** | **Portrait (Upright): `669 × 951 pt`** |
| **Aspect Ratio** | `~1 : 1.45` *(wider & shorter than any slab iPhone)* | `~1.42 : 1` *(tablet-like spread)* |
| **Corner Radii (Xcode 27.2 plist)** | **Asymmetric:** Left (hinge) `8 pt`, Right `59 pt` | **Symmetric:** All 4 corners `55 pt` *(59 pt bezel outer)* |
| **Size Classes (Default Pose)** | `Compact` width × `Regular` height | **`Regular` width × `Regular` height** |
| **Front Camera / Reserved Region** | Always present (occludes top of trailing rail; expands to Dynamic Island) | Hidden under display; occludes only while camera is active |

### 2.2 All Poses, Orientations, Safe Areas & Bar Placement

On iPhone Duo, iOS 27 introduces **vertical controls** along the trailing/outer hardware edge to preserve vertical space on the shorter `678 pt` / `669 pt` height. Measured in Xcode 27.1+ Simulator:

| Pose / Mode | Display | Frame (pt) | Size Class (W × H) | System Bar Axis | Safe Area Insets (T / B / L / R, pt) | Usable Safe Content (pt) |
|---|---|---:|---|---|---|---|
| **Closed (Portrait)** | Outer | **466 × 678** | Compact × Regular | Vertical (trailing edge) | **0 / 34 / 0 / 84** | **382 × 644** |
| **Closed (Landscape / Tent)** | Outer | **678 × 466** | Compact × Compact | Vertical (trailing/hardware edge) | **0 / 34 / 0 / 84** *(or leading when rotated 180° — check live)* | **~594 × 432** |
| **Open Flat (Landscape)** | Inner | **951 × 669** | Regular × Regular | Vertical (trailing edge) | **0 / 34 / 0 / 84** | **867 × 635** |
| **Open Upright (Portrait)** | Inner | **669 × 951** | Regular × Regular | **Horizontal** (standard top/bottom bars) | **82 / 34 / 0 / 0** *(measured in iOS 27.1 sim)* | **669 × 835** |
| **Partially Folded (Book)** | Inner | **951 × 669** | Regular × Regular | Vertical (trailing edge) | Same + **active vertical Fold Division** at center (`x ≈ 475.5 pt`) | Split left/right halves around fold |
| **Partially Folded (Laptop/Seated)** | Inner | **669 × 951** | Regular × Regular | Horizontal (controls in bottom half) | Same + **active horizontal Fold Division** at center (`y ≈ 475.5 pt`) | Split top/bottom halves around fold |
| **Split View (50/50 side-by-side)** | Inner | **~475 × 669** per app *(minus divider)* | Compact × Regular *(system-assigned)* | **Vertical on each app's OUTER edge** | **Left app: leading ~84 pt**; **Right app: trailing ~84 pt** (`T: 0, B: 34`) | **~385–390 × 635** per app |

> **CRITICAL iPhone Duo Rules for `apple/ios` and Web Phone Client:**
> 1. **Asymmetric horizontal safe areas (`84 pt` vertical column):** On Duo outer (portrait) and inner (landscape), `safeAreaInsets.top` is **`0 pt`** and `safeAreaInsets.trailing` is **`84 pt`** (the time/status cluster + vertical control rail live along the right edge, NOT across the top!). In Split View, the left-hand app receives its `84 pt` inset on the **leading (left)** edge while the right-hand app gets it on the **trailing (right)** edge. **Never assume `left == right` safe area insets.**
> 2. **CSS / WKWebView integration:**
>    - Keep `<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">` so `env(safe-area-inset-top/right/bottom/left)` reports real system insets on both slab iPhones and iPhone Duo.
>    - Pad all edge-touching headers, bottom nav bars, modals, and drawers with `max(12px, env(safe-area-inset-left))` and `max(12px, env(safe-area-inset-right))`, plus `env(safe-area-inset-top)` and `env(safe-area-inset-bottom)`.
>    - Use `100dvw` / `100dvh` (or container queries / ResizeObserver), never hardcoded viewport heights or fixed pixel widths.
> 3. **Short vertical height on Duo Outer (`644 pt` usable) & Inner Landscape (`635 pt` usable):** That is **134–216 pt shorter** vertically than iPhone 18 Pro (`778 pt`) and Pro Max (`860 pt`)! Keep sticky headers/tabs compact so the Cluepad, dealt cards, and suggestion picker never run out of vertical scroll space.
> 4. **Inner Display (`867 × 635 pt` usable) = two-column opportunity:** When `viewportWidth >= 700pt` (iPhone Duo inner open landscape or portrait), the phone UI can comfortably display two panes (e.g., player's dealt hand + active action/suggestion panel beside the Cluepad, or an even 2- or 4-column grid so content divides cleanly across the center fold at `x ≈ 475.5 pt`).
> 5. **Split View (~`385 pt` usable width):** Ensure the compact single-column phone layout works cleanly at `~375–390 pt` wide × `~635 pt` tall — covering both iPhone Duo Outer (`382 × 644 pt`) AND iPhone Duo Split View (`~385 × 635 pt`) AND iPhone 16e/17e (`390 pt`)!
> 6. **Transient unfold frames (~130 ms):** During an unfold animation, iOS passes through transient window sizes (`466×562` → `951×553` → `951×669`). Avoid expensive layout thrashing or destroying modal state on intermediate resize events (debounce heavy layout switches by ~150 ms).
> 7. **Native `apple/ios` wrapper checklist:**
>    - Link against the **iOS 27.1+ SDK** (Xcode 27.2) so the app runs full-bleed on iPhone Duo instead of letterboxed compatibility mode.
>    - Support all orientations (`Portrait`, `LandscapeLeft`, `LandscapeRight`) and `UIRequiresFullScreen = NO` so iPhone Duo Split View works properly.
>    - Read geometry from `GeometryReader` / `windowScene.effectiveGeometry`, **never** `UIScreen.main.bounds`.
>    - Respect `GeometryProxy.reservedRegions(kind:)` / `UIView.reservedRegions(kind:)` if adding native overlays near the center fold or camera.
>    - Test with Simulator `com.apple.CoreSimulator.SimDeviceType.iPhone-Duo` on runtime `com.apple.CoreSimulator.SimRuntime.iOS-27-2-iPhone19-4`.

---

## 3. Apple TV (tvOS 27.2) — Screen Sizes, Safe Area & Focus Engine Guidance

> **Verified from Xcode 27.2 `AppleTV18,1` / `AppleTV14,1` `capabilities.plist` and Apple tvOS Human Interface Guidelines.**

### 3.1 Display Coordinate Space & Safe Area

| Mode / Device | Model ID | Logical Canvas (pt) | Physical Pixels (px) | Scale | Gamut | Safe Area Insets (T / B / L / R, pt) | Primary Safe Content Area (pt) |
|---|---|---:|---:|---:|---|---|---:|
| **Apple TV 4K (4th gen, 3rd gen, 2nd gen, 1st gen) — 4K** | `AppleTV18,1`, `AppleTV14,1`, `AppleTV11,1`, `AppleTV6,2` | **1920 × 1080** | 3840 × 2160 | `@2x` | Display P3 | **60 / 60 / 80 / 80** | **1760 × 960** |
| **Apple TV 4K (at 1080p) / Apple TV HD** | `AppleTV18,1` (1080p), `AppleTV5,3` | **1920 × 1080** | 1920 × 1080 | `@1x` | Display P3 / sRGB | **60 / 60 / 80 / 80** | **1760 × 960** |

**tvOS Safe Area Rules (Apple HIG — Layout):**
- **Always design in `1920 × 1080 pt`** (Apple TV scales identically across 1080p `@1x` and 4K `@2x`; provide `@2x` or vector/SF Symbol/SwiftUI Shape assets so 4K TVs stay razor-sharp).
- **Inset all primary interactive UI, text, cards, and board labels by `60 pt` top & bottom and `80 pt` left & right** (`1760 × 960 pt` safe box) to avoid TV overscan cropping and edge legibility issues.
- **Full-bleed backgrounds:** Background gradients (`#120e12` / `#2c1e2e`), ambient Tudor Mansion vignette, and atmospheric lighting SHOULD extend edge-to-edge (`ignoresSafeArea()`) behind the `1760 × 960 pt` safe layout.
- **No dynamic screen adaptation:** Unlike iOS, tvOS shows the exact same `1920 × 1080 pt` interface on a 43" bedroom TV and an 85" living room TV viewed from 8–12 feet away.

### 3.2 10-Foot Readability & Typography Guidelines (tvOS)

- Viewers sit **8–12 feet away** from the screen:
  - Minimum readable secondary/caption text: **`22–24 pt`** (never use web-sized `10–14 px` labels verbatim on TV!).
  - Body text (clues, testimony quotes, narratives): **`29–34 pt`** with generous line height (`1.3–1.4×`).
  - Section headers / room names on board: **`26–38 pt`** (`semibold`/`bold`).
  - Hero headings / lobby join code: **`56–96 pt`**.
- **Color & contrast on TV:** High-contrast parchment (`#f4e8d1` / `#f5ebd6`) on deep mahogany/plum (`#141013` / `#1c171b`) with warm brass/gold accents (`#d4af37` / `#c8a24a`) works exceptionally well in dim living rooms — avoid pure `#ffffff` glare across large surfaces.

### 3.3 Siri Remote & Focus Engine Rules (Native SwiftUI `apple/tvos`)

Per Apple HIG (*Designing for tvOS*, *Remotes*, *Focus and selection*, *About focus interactions for Apple TV*):

1. **No pointer / indirect directional focus only:**
   - Never emulate a cursor or touch drag. Everything interactive must be reachable via cardinal swipes/clicks (**Up / Down / Left / Right**) on the Siri Remote clickpad and activated with **Select (Press)**.
2. **Standard Siri Remote button mappings:**
   - **Clickpad swipe / directional ring:** Moves focus in that direction.
   - **Clickpad center press (Select):** Activates the focused button/control (never trigger actions on bare touch/tap without press).
   - **Back (`<` / Menu) button:** Pops navigation, closes an open modal/sheet/drawer, or pauses/returns to Home (and exits to tvOS Home Screen only from root). Handle with SwiftUI `.onExitCommand { ... }` where custom dismiss is needed.
   - **Play/Pause button:** Secondary shortcut (e.g., replay/toggle voiceover narration or skip cutscene) via `.onPlayPauseCommand { ... }`.
3. **Grid alignment & `.focusSection()` (CRITICAL for Clue's TV screen):**
   - The tvOS Focus Engine searches along a straight line in the swipe direction for the nearest focusable view. If two groups of controls aren't directly aligned (e.g., a top header bar, the central board/clue card, and a right-hand sidebar or bottom action row), swiping between them will **fail silently** unless wrapped in `.focusSection()`.
   - Put `.focusSection()` on major layout regions (top bar, main stage/clue panel, side rail/controls, modal action row) so swiping between regions always lands predictably.
   - Use `@FocusState` + `.defaultFocus($focusedField, .primaryAction)` whenever a screen, modal, or phase transitions (e.g., Lobby → Active Case → Accusation Result → Case Solved) so focus never gets stranded on a removed view.
4. **Focus visual feedback & padding:**
   - Focused controls in tvOS **scale up** (~1.05×–1.10×), elevate with drop shadow/glow, and show specular/brass focus rings.
   - Leave **at least `24–40 pt` of spacing** between adjacent focusable cards/buttons (and keep focused bounds clear of the `60/80 pt` safe-area edges) so scaled focused elements never overlap neighbors or clip.
   - Use native SwiftUI `Button` with `.buttonStyle(.card)` or a custom `ButtonStyle` reading `@Environment(\.isFocused)` for custom brass-bordered Clue cards so the app keeps the **exact 1920s Tudor Mansion look** while still feeling unmistakably native to tvOS.
5. **Non-interactive host/TV elements stay non-focusable:**
   - On the Apple TV screen during digital table mode, players control moves/suggestions/cards from their **iPhones**, while the Apple TV displays the **main board, animated pawn moves, clue reveals, lobby code, and case controls**. Only controls the host actually triggers with the remote (e.g., *New Game*, *Begin Investigation*, *Reveal Next Clue*, *Replay Audio*, *Mute*, *Open Lobby*, *Settings*, *End Game*) should be focusable — do NOT make every static board room or read-only badge focusable unless the host needs to inspect it with the remote.

---

## 4. Sources

1. **Local Xcode 27.2 Simulator Profiles (Verified Dec 5, 2026):** `/Volumes/MAC MINI/Applications/Xcode.app/Contents/Developer` (`xcrun simctl list devicetypes -j`, `capabilities.plist` for `iPhone17,1–5`, `iPhone18,1–5`, `iPhone19,2–4`, `AppleTV14,1`, `AppleTV18,1`).
2. **Apple Technical Specifications:**
   - iPhone Duo: `https://www.apple.com/iphone-duo/specs/` and `https://support.apple.com/en-us/148588`
   - iPhone 18 Pro: `https://support.apple.com/en-us/148590`
   - iPhone Duo Product Overview: `https://www.apple.com/iphone-duo`
3. **Apple Human Interface Guidelines & Developer Documentation (Sept–Dec 2026):**
   - *Designing for iPhone Duo:* `https://developer.apple.com/design/human-interface-guidelines/designing-for-iphone-duo`
   - *Preparing your app for iPhone Duo:* `https://developer.apple.com/documentation/technologyoverviews/preparing-your-app-for-iphone-duo`
   - *Layout (iOS & tvOS safe areas):* `https://developer.apple.com/design/human-interface-guidelines/layout`
   - *Designing for tvOS:* `https://developer.apple.com/design/human-interface-guidelines/designing-for-tvos`
   - *Remotes (tvOS):* `https://developer.apple.com/design/human-interface-guidelines/remotes`
   - *Focus and selection:* `https://developer.apple.com/design/human-interface-guidelines/focus-and-selection`
   - *SwiftUI `focusSection()`:* `https://developer.apple.com/documentation/swiftui/view/focussection()`
   - *About focus interactions for Apple TV:* `https://developer.apple.com/documentation/uikit/about-focus-interactions-for-apple-tv`
4. **Measured iOS 26 / iOS 27 Simulator Safe-Area & Screen-Size References:**
   - Randall Torres, *iPhone Duo Screen Sizes and Layout Notes for Developers* (Xcode 27.1 simulator probe, Oct–Nov 2026): `https://randyventures.com/blog/iphone-duo-screen-sizes-and-layout-notes-for-developers`
   - Appetite UI, *iPhone screen sizes in Figma for iOS 27* & *How to design for iPhone Duo* (Oct–Nov 2026): `https://www.appetiteui.com/blog/iphone-screen-sizes-figma` and `https://www.appetiteui.com/blog/design-for-iphone-duo-in-figma`
   - iOS Ref (`https://iosref.com/res`), Use Your Loaf (*iPhone 17 Screen Sizes*, `https://useyourloaf.com/blog/iphone-17-screen-sizes/`), Flexdger / MyLarpWallet (*iPhone status bar & safe area dimensions*, Xcode 27 simulator, `https://flexdger.com/guides/iphone-status-bar-dimensions`).
