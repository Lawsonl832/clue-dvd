# Clue for Apple TV

Clue TV is a native SwiftUI host for the digital table. The TV opens the case, displays the live Tudor Mansion board, presents the face-up Evidence Room and public reveals, and announces Butler and Inspector Brown milestones. Detectives join on their phones to choose destinations, inspect private cards, make suggestions or accusations, and respond privately to Inspector Brown turn-ins.

## Build and run

Open the shared **ClueTV** scheme in `ClueTV.xcodeproj`. The app targets tvOS 17 and later. The bundle identifier is `com.lawsonlee.clue` and the configured team is `77LUKASH4N`. The command below uses Xcode 27.2 on the project Mac and puts DerivedData in the sibling `build-tv` directory.

From the repository root:

```sh
apple/tvos/scripts/xcode.sh -destination 'platform=tvOS Simulator,name=Apple TV 4K (4th generation) (at 1080p)' build
```

For an unsigned generic device build:

```sh
apple/tvos/scripts/xcode.sh -destination 'generic/platform=tvOS' CODE_SIGNING_ALLOWED=NO build
```

### Board image and config

`scripts/bundle-art.sh` packages resized JPEGs from `public/images`, including the single board scan at `public/images/board/board.jpg` (1978×1588, gitignored) when present. [Resources/BoardLayout.json](Resources/BoardLayout.json) mirrors `src/client/table/board-layout.ts` with normalized `0…100` room hotspots, pawn spots, walking paths, and secret-passage stairs for both the real board scan and the drawn fallback placeholder (used automatically if `board.jpg` is absent). Pawn placement, walking footsteps, secret-passage tunnels, and camera zoom/pan framing all run in the board image coordinate system.

Card IDs, labels, and artwork paths come from the verified shared web catalog in [Resources/Cards.json](Resources/Cards.json). Cinzel and Crimson Text are registered locally and distributed with their SIL Open Font Licenses in [Resources/Fonts](Resources/Fonts).

## TestFlight (internal only)

0.1 (1) uploaded Dec 5, 2026 to the "Clue Digital Table" record (iOS and tvOS share it). From `apple/`, run `./release.sh tvos <next-build>`. It archives unsigned (the team has no registered Apple TV for development signing) and signs at export. Regenerate the app icon and Top Shelf art with `swift scripts/make_art.swift`.

## Host an investigation

1. The server defaults to the online test server (`https://clue-digital-test.lawsonsfixandfinish.workers.dev`). To use another, open **Settings** and save its HTTP or HTTPS origin. On a local network, use the server Mac’s reachable LAN address and port. **Phone address** can override the QR destination when the TV uses a different route to the same server.
2. Open **New Investigation**. **Developer Test Case** (`DEV01`) and three detectives are selected by default. **AI Mystery** uses the provider configured on the server when you choose **Prepare Case**.
3. Ask each detective to scan the lobby QR code or enter the six-character code in the digital phone client. Once the minimum roster joins, select **Prepare Case**, review the opening, and select **Begin Investigation**.
4. Follow live pawn movement (with camera push/follow/pull cutscenes on the board image), turn order, and public suggestion status.
5. **Evidence Room** cards revealed to the whole table (deal leftovers, wrong-accusation surrenders, and Inspector Brown long-game turn-ins) animate face up over the board once per event ID and remain on display in the main-screen **Evidence Room · Face Up** panel. Select **Evidence Room** to open the full grouped gallery, or **Case Log** to browse the investigation timeline. Use **Continue** to acknowledge Butler/Inspector announcements and **Listen** or Play/Pause to hear the public text in an Apple system voice.
6. During long games, the host runs the existing Inspector Brown `turn_in_card` interruption schedule (60, 70, 80, then every 7 minutes, with the exact existing wording and variants from `src/client/hooks/useGameStore.ts`), forwarding it to `POST /api/table/sessions/:code/interruption`. While invited players choose privately on their phones, the TV displays Inspector Brown’s announcement verbatim; once everyone chooses, the revealed cards flip face up together and join the Evidence Room.
7. At **Case Closed**, select each of the four cards to reveal the solution and read the closing. **Investigations** returns home, where **Resume Case** opens the most recent table. **End Session** closes the current table after confirmation.

The Siri Remote moves focus with directional presses and activates the selected button with Select. Back dismisses the open reveal/overlay/sheet, returns from setup to the lobby, or returns from a table to the investigation list. Static board hotspots and pawns stay outside the focus order.

## Local simulator test

Install the repo’s dependencies, apply local D1 migrations, and start Vite and its Worker on a free port. The UI test suite expects port `5397`, using isolated Worker state beside DerivedData.

```sh
pnpm exec wrangler d1 migrations apply DB --local --persist-to '../build-tv/worker-state'
pnpm dev --config apple/tvos/scripts/vite.local.config.ts --host 0.0.0.0 --port 5397 --strictPort
```

In a second terminal:

```sh
apple/tvos/scripts/xcode.sh \
  -destination 'platform=tvOS Simulator,name=Apple TV 4K (4th generation) (at 1080p)' \
  -parallel-testing-enabled NO \
  -resultBundlePath '../build-tv/native-flow-9.xcresult' test
```

Use ordinary simulator signing so the host can save its credential to Keychain. The suite runs two end-to-end UI tests against the local Worker using only the free `DEV01` case:

- `testNativeHostAndScriptedPhones` — home, new table, QR lobby, 3 scripted phone joins, setup, deal leftover reveal + board, dedicated Evidence Room gallery, resume, move, suggestion/disproof, observation item & note, wrong accusation + surrender reveal, Ashe testimony, secret-passage camera cutscene, correct accusation, 4-card solution reveal, and Settings.
- `testInspectorTurnInAndEvidenceRoom` — live `turn_in_card` interruption banner with verbatim Inspector Brown announcement, private `choose-turn-in` from eligible phones, face-up public reveal overlay, and dedicated Evidence Room gallery with player attribution and Inspector notice.

[Simulator screenshots](screens) are exported from the passing result bundle (`20` PNGs).

## Public data and parity

The TV subscribes anonymously to the digital-table WebSocket (`{"type":"subscribe"}`). Host authorization (`Authorization: Bearer <hostToken>`, stored in Keychain) is used only for HTTP mutations (`deal`, `interruption`, and `close`). The transport disables cookies, and `TableEnvelope` rejects any envelope containing a player-private `me` field while tolerating non-move `event` objects on the socket stream.

`table.publicCardEvents` drives the Evidence Room and one-time reveal overlay, de-duplicated by event ID with legacy `table.evidence` fallback. Reconnect snapshots restore current pawn positions and seed the reveal baseline without replaying prior moves or reveals. Player credentials, hands, pad marks, private Inspector notes, disproof options, private turn-in selections, and accusation guesses remain exclusively on the phones.

Physical-game-only DVD features (magnifying-glass card-symbol setup, unscripted mid-turn DVD interruptions, forced relocations, and chance-based secret-passage outcomes) remain outside the digital-table contract. Complete cross-reconnect event history beyond `table.publicCardEvents`, `table.lastButlerClue`, and `table.lastTurnIn` would require a server public-event history cursor. No server changes were needed for this implementation.
