# Digital table API

The digital table is a separate, server-authoritative mode. Create one with
`POST /api/table/sessions` to enable digital play for a new lobby. Existing
physical phone lobbies continue at `/api/phone`. A digital lobby has its own
six-character code and player roster. Use the same origin for HTTPS and WSS.

## Authentication and storage

The table code identifies a lobby and lets clients join or read the public
board. Creation issues a `hostToken` once. Joining issues a `playerToken`
once. Keep both in secure client storage and use `Authorization: Bearer TOKEN`
for authenticated HTTP requests. A player token identifies its player and
table, so a client never sends a player ID to choose whose data it reads or
modifies. A host token grants setup, interruption delivery, moment continuation and closure, plus access to the public
board. It cannot retrieve any hand or pad. Keep tokens out of URLs.

The existing Durable Object binding routes each digital code to its own
instance. The object serializes commands and stores the authoritative table
in D1. Solution, deck, hand contents, notes and card deliveries stay in
server storage. Public responses and WebSocket updates are projected from
that record. Tokens persist across reconnects and server restarts.

## Card and board identifiers

Use `GET /api/suspects`, `/api/items`, `/api/locations` and `/api/times`
for canonical card IDs and labels. The board has the eleven location IDs
plus `SPECIAL01` (Evidence Room). Evidence Room has no card. Pantry cards are an
internal draw pile, never a pawn position. The main screen maps room IDs
and suspect IDs to board coordinates and pawn assets.

Use Cluepad order for suggestion and accusation pickers and summaries:
Who (`suspectId`), Where (`locationId`), When (`timeId`), What (`itemId`).
An accusation supplies all four. A regular room suggestion supplies three
and the picker defaults to leaving out What. Named locations must match the
sender's occupied room. In the Evidence Room leave out Where, so the keys
are `suspectId`, `timeId`, and `itemId`. Each field takes a card ID from its
own category.

## HTTP flows

All requests with bodies use JSON. Public reads and all authenticated
responses prohibit caching. Successful commands return the caller's updated
`{"table": {...}, "me": {...}}`. Host responses omit `me`. The unauthenticated
GET returns only `table`. Errors have shape `{"error":"It is not your turn"}`.
A schema validation error can also include an `issues` array. Use 400 for an invalid payload, 403 for wrong role or actor, 404 for an
unknown code, and 409 for a command incompatible with the current state.
Send the snapshot's `turn.number` with ordinary turn commands. Card returns
and turn-ins use the receipt or invitation's original turn. On a 409 or an
interrupted request, refresh the snapshot before offering the action again.

| Method | Path under `/api/table/sessions` | Authority | Body |
|---|---|---|---|
| POST | (collection) | Public | `{"rules":{"minPlayers":3}}` or `{}` |
| GET | `/:code` | Public, host or player | — |
| GET | `/:code/board` | Host or player of the active table | — |
| POST | `/:code/join` | Public | `{"name":"Hazel","suspectId":"S02"}` |
| POST | `/:code/rotate-code` | Host (lobby) | — |
| POST | `/:code/add-bot` | Host (lobby) | `{}` or `{"suspectId":"S06","name":"Bot Plum"}` |
| POST | `/:code/remove-bot` | Host (lobby) | `{"playerId":"UUID"}` |
| POST | `/:code/request-start` | Lead detective (lobby) | `{"themeId":"DEV01"}` or `{}` to request the default theme |
| POST | `/:code/start` | Host | `{"themeId":"DEV01"}` or `{}` to use the lead's choice or the default theme |
| POST | `/:code/deal` | Host | `{"solution":{"suspectId":"S01","locationId":"L01","timeId":"T01","itemId":"I01"},"butlerClues":["Ashe saw the Study locked."],"inspectorNotes":["The collection was intact at Dawn."]}` |
| POST | `/:code/move` | Active player | `{"turn":1,"roomId":"L03","via":"room"}` |
| POST | `/:code/suggest` | Active player | `{"turn":1,"cards":{"suspectId":"S03","locationId":"L03","timeId":"T01"}}` |
| POST | `/:code/disprove` | First matching responder | `{"turn":1,"suggestionId":"UUID","cardId":"S03"}` |
| POST | `/:code/ack-shown-card` | Suggester who received the card | `{"turn":1,"suggestionId":"UUID"}` |
| POST | `/:code/interruption` | Host's existing Inspector Brown timer | `{"interruption":{"type":"turn_in_card","interruptionCount":1,"message":"MESSAGE","nextAtMinutes":70}}` |
| POST | `/:code/continue-moment` | Host or any joined human player | `{"momentId":"ID"}` |
| POST | `/:code/choose-turn-in` | Invited player or mover dropping evidence | `{"turn":12,"turnInId":"UUID","cardId":"T06"}` |
| POST | `/:code/choose-passage-target` | Mover resolving a peek | `{"turn":12,"passageId":"UUID","targetPlayerId":"UUID"}` |
| POST | `/:code/summon-butler` | Active player | `{"turn":2}` |
| POST | `/:code/read-inspector-note` | Active player | `{"turn":3,"noteId":"note1"}` |
| POST | `/:code/look-at-item` | Active player in a room with an item | `{"turn":4}` |
| POST | `/:code/answer-observation` | Player taking the challenge | `{"turn":4,"choice":1}` |
| POST | `/:code/accuse` | Active player | `{"turn":3,"cards":{"suspectId":"S01","locationId":"L01","timeId":"T01","itemId":"I01"}}` |
| POST | `/:code/ack-accusation` | Accuser | `{"turn":3}` |
| POST | `/:code/surrender` | Accuser paying a penalty | `{"turn":5,"cardIds":["T06"]}` |
| POST | `/:code/end-turn` | Active player with flexible rules or a stranded pawn | `{"turn":6}` |
| PATCH | `/:code/pad` | Player | `{"notes":"Check the library","eliminations":{"suspects":[],"items":[],"locations":["L08"],"times":[]}}` |
| POST | `/:code/close` | Host | — |
| GET | `/:code/ws` | Public, host or player | WebSocket upgrade |

Creation returns HTTP 201, sets status `lobby` and returns `{"table":{...},"hostToken":"..."}`.
Join returns HTTP 201, is lobby-only, assigns one unique suspect per player, and returns
`{"table":{...},"me":{...},"playerToken":"..."}`. The host may also join as
a player and then has separate credentials. For solo or small-group play, the
host can seat server-side practice bots in the lobby with `POST /:code/add-bot`
(returning `{"table":{...}}` with `bot: true` on bot seats and no token or hand)
and remove them before start with `POST /:code/remove-bot`. Bots count toward
`minPlayers`/`maxPlayers`, require at least one human detective, and act via
Durable Object alarms using only their own private snapshot. Once the minimum number of
players has joined, the host normally sends `POST /:code/start`. The first
human seat (`table.leadPlayerId`) can request a theme via `request-start`.
The public `table.startRequest` is `{playerId,themeId}` or null. This requests
setup and leaves final start with the host. An omitted host theme uses the
requested theme or defaults to `AI01`. The server prepares the case, locks
the roster, and starts turn 1.
Use `AI01` for AI-authored cases and `DEV01` for the deterministic test case.
On the test worker with live AI off, `AI01` rotates the saved digital cases
and uses `DEV01` when the cache is empty. Start returns `{"table":{...}}`;
the solution and private case material stay on the server.

A host can issue a fresh join code before the lobby starts with
`POST /:code/rotate-code`. Its response and the next authenticated socket
update contain the new `table.code`. Seats, credentials, and version history
continue on the same table. An old code returns 404 for public lookup and
joining, and public sockets on that code close. Previously issued credentials
can still reconnect using the old address and discover the current code.
A rotation request retried at an old address returns the current snapshot.

Legacy `POST /:code/deal` also starts turn 1. It accepts a host-supplied
solution, up to ten ordered `butlerClues` and up to two `inspectorNotes`.
Send source text already checked against the case solution. Additional fields
can schedule case events, as in this example.

```json
{
  "solution":{"suspectId":"S05","locationId":"L07","timeId":"T09","itemId":"I07"},
  "butlerClues":["A public testimony."],
  "butlerOnTurn":2,
  "inspectorNotes":["A private note."],
  "inspectorNoteTurns":[3],
  "lockedPaths":[{"from":"L01","to":"L11","via":"room","opensOnTurn":5}],
  "observations":[{"roomId":"L03","onTurn":2,"scene":"A blue vase sits beside the folded napkin.","question":"What color was the vase?","choices":["Green","Blue","Red"],"answer":1}]
}
```

Each schedule uses the numbered turn that is about to begin. A missing
schedule opens the corresponding supplied clue at deal. An observation
takes one item from the Pantry at its scheduled turn and places it face
down in the specified room. The matching room ID appears in `itemRooms`.
The challenge text and choices appear in the visitor's `me.observation`
after `look-at-item`. The answer and facedown card stay in server storage.

Close returns `{"table":{...}}` with status `closed`. Refresh with the player token to reconnect. An
invalid supplied token rejects even when public reads are possible.

`GET /:code/board` returns the seeded JPEG with `Cache-Control: private, no-store`.
Send the host or player token in the Authorization header. A missing, invalid
or other-table token returns 403. A missing image, unknown table or table
outside active play returns 404. Web hosts and phones render the built-in
board drawing whenever the image is unavailable.

## Original web-game parity

This contract takes precedence over the reference manual in [RULES.md](RULES.md).

- After movement into the Evidence Room, offer Make a Suggestion
  (Who, When, What), Summon the Butler when available, available unread
  Inspector notes, and a separate optional Accusation. The Evidence Room
  remains the digital accusation location. Regular room suggestions
  can omit any one category. Secret passages remain a movement choice
  usable once per turn, followed by a passage outcome before the action chooser.
- `turn.actions` contains the active seat’s public action capabilities.
  `turn.legalDestinations` remains the source of truth for moves. The phone
  should use private `me.unreadInspectorNoteIds` for first-read buttons.
- Server-started cases expose `table.caseSettings` with the resolved
  `theme` (id, name, description) and `difficulty`. The original case
  generator uses expert difficulty. In random seating, `table.turnOrder`
  gives shuffled player IDs and `table.players` retains lobby join order.
  `table.startedAt` is the start timestamp in epoch milliseconds and
  `table.caseStory` carries the public setting and atmosphere.
- `table.lockedRooms` lists still-locked case locations. The server blocks
  entry (including by secret passage) until 75% of testimonies have been
  revealed, ten turns have completed, or the 22-minute clock expires,
  whichever comes first. `table.announcements` is a persistent ordered list
  of public `{id,turn,type,message}` events. Types are `unlock_rooms`
  (includes `roomIds`), `inspector_note_available` (includes `noteId`), and
  `dramatic_event` (includes `affectedSuspects`). Hosts can narrate them
  once per ID. Note availability for server-started cases is 50% and 65%
  of testimonies, respectively. The event contains no private note text.
  First reads consume the turn action and later reads use `me.inspectorNotes`.
- The server starts its own interruption clock for generated cases.
  `table.nextInterruptionAt` is its next deadline in epoch milliseconds,
  or null while card turn-in choices are pending. A past deadline means the
  clock is waiting for the current turn to finish.
  The first three deadlines are 60, 70, and 80 minutes of play, then every
  seven minutes. The clock pauses during turn-in selection. No host polling
  is necessary for server-started cases. `table.turnInHistory` retains the
  public announcements. The host endpoint accepts manual submissions that
  omit `nextAtMinutes`. On a generated case, legacy clock relays carrying
  `nextAtMinutes` are rejected until the server deadline is reached. A due
  interruption waits for the next turn boundary. New clock relays wait
  while `table.clockPaused` is true.
- All cases using the surrender rule require one card per wrong category.
  The accuser can choose any cards from their hand. In the surrender phase,
  `me.surrenderOptions` contains the full hand and `me.surrenderCount`
  gives the number to turn in. An accuser who cannot pay is retired
  and their remaining hand becomes public evidence. `table.lastAccusation`
  has the public result and correct count, also kept in `table.accusationHistory`.
  Only the accuser sees their private guess, payment count, and eligible cards.
- A Butler draw updates the private hand atomically with turn completion.
  `me.lastButlerDraw` is `{turn,cardId}` and can drive the private
  draw animation after reconnect. Public testimony is recorded in
  `table.butlerHistory` in order, with `table.butlerClueCount` giving the
  total in a generated case. Generated cases start with Ashe on
  duty and allow one summon per testimony.

## Rules and turn progression

Default rules use the original web-game turn actions and the 2006 board connections. The host
can override the following on creation. These settings stay fixed during
play and appear in every snapshot.
[Verified 2006 rules and board](RULES.md)

| Field | Default | Values |
|---|---|---|
| `minPlayers` | `2` | Integer 2–10 |
| `maxPlayers` | `10` | Integer from `minPlayers` to 10 (one per suspect) |
| `itemDeal` | `"pantry"` | `"pantry"` or `"initial"` |
| `wrongAccusation` | `"surrender"` | `"surrender"`, `"continue"` or `"retire"` |
| `startingSeat` | `"random"` | `"random"` or `"first"` (first joined) |
| `turnMode` | `"dvd"` | `"dvd"` for mandatory movement and action, `"flexible"` to allow taking an action without moving or passing |
| `roomConnections` | `null` | `null` for the verified board or a directed room-ID adjacency map covering the entire board |
| `secretPassages` | `true` | Boolean |

- The server reserves the four solution cards before shuffling. In Pantry
  mode, deal equal hands from the 28 other suspect, location and time cards.
  With six or more players, complete another round if it takes at most four
  Pantry items. A six- or ten-player deal uses two items, and an eight-player
  deal uses four. Any leftover non-item cards go face up in `evidence`, including
  one at nine players. The remaining items stay in the Pantry for private
  draws and room observations. Initial mode deals equal hands from all 38
  non-solution cards and places the remainder face up.
- All pawns begin in the Evidence Room. The server selects the first
  detective and subsequent turn order at the deal. Default movement
  follows the verified walkways. The starting
  destinations are Hall, Dining Room, Ballroom, Billiard Room and Library.
  The turn lists current destinations, including the route type. Use
  `via:"room"` (the default) or `via:"secret-passage"` for enabled
  passages between Lounge and Conservatory or Kitchen and Study. A
  custom adjacency map can remove or add ordinary connections.
- A turn starts in `move`. A move changes the phase to `action`. For a secret passage,
  resolve its outcome before choosing an action. Suggestions use three distinct categories. Any named location
  must be the occupied room. Naming a suspect leaves their pawn in place.
- Disproof is paced publicly in clockwise `table.turnOrder`, starting with
  the seat after the suggester and stopping at the first matching hand.
  The first step is published with the suggestion. Each result gets about
  2.5 seconds, including the last result, before the next step or private
  disproof. Only the responder sees the matching options once the public
  sequence ends. The responder always taps a card to send it, including
  when there is a single option.
  The private card goes to the suggester, and the responder receives a
  private sent receipt. The turn advances when the suggestion resolves.
  Flexible turns use `complete` and End Turn after disproof.
  Flexible rules also permit passing before
  taking an action. A stranded pawn can pass under either setting.
- Summon Ashe from any room. Ashe releases the next public testimony even
  when `pantryCount` is zero. The summoner also draws one private item if
  the Pantry has cards. The action advances the DVD turn. Generated cases
  allow summons through the final testimony. Host-supplied deals also allow
  an item-only summon if testimony runs out first. The TV can use
  `table.lastButlerClue.turn` to identify new testimony.
- Read an Inspector note after moving. The table lists
  unlocked IDs (`note1`, `note2`). The player
  selects an unread note as their action, then retains its text in
  `me.inspectorNotes` for rereading. Other players can read the same note
  with their own action.
- From a room with a facedown item, the visitor can choose Look at Item
  and enter `observation`. Answer with the zero-based choice index.
  Success records the private card ID in `me.observations` and marks the
  pad as inspected. Failure stores a result with `cardId:null`. The
  item stays in the room for other detectives and the DVD turn advances.
- Accuse from the Evidence Room with all four categories. A voluntary
  move there opens the action chooser. A correct accusation
  ends the game and publishes `revealedSolution`. A wrong accusation
  normally starts the `surrender` phase. Inspector Brown announces the
  public `correctCount`. The accuser gets a private `surrenderCount` and chooses one distinct
  card from `me.surrenderOptions` per wrong category. Payment removes those cards from the hand,
  makes them public evidence, and advances the turn. If the debt exceeds
  the hand size, the server turns in the remaining hand and retires
  the player. A player who can pay exactly stays in play. If every seat is
  retired, the case ends without a winner and `revealedSolution` opens the
  Case File for everyone. The case also ends this way when the last human
  detective leaves a table that only bots would continue. A host `close`
  never reveals the solution. Optional `continue` advances
  the turn without surrender. Optional `retire` removes the seat from
  turn order while preserving its ability to disprove. The accusation
  guess and the other cards in a hand remain private.
- The pad persists notes (plain text or serialized structured notes, up to
  8,000 characters) and manual elimination lists. Read
  `autoMarks` for cards held, shown to or inspected by that player, or public as evidence. Each entry may
  have one or more sources. Apply these alongside manual marks.
  Public evidence also appears in `table.evidence` and `table.publicCardEvents`.

Digital adaptations include character selection by the players,
selectable saved-table rules, and text-based observation scenes.
Server-generated cases place one room item for observation.

## Private card return

The suggester can show **All done** while a receipt is in `me.pendingShownCards`.
These entries have the same shape as `me.shownCards`. The responder can restore
outgoing cards from `me.pendingSentCards`, whose entries have the same shape as
`me.sentCards`. Send the receipt's original
`turn` and `suggestionId` to `ack-shown-card`, even after the board advances.
This command is safe to retry with the same receipt. The responder sees the
receipt in `me.returnedCards` (`[{"suggestionId":"UUID","playerId":"p1","cardId":"S03","turn":1,"reason":"acknowledged"}]`). Here `playerId` is the suggester.
Animate each returned receipt once by `suggestionId`. DVD turns still advance
immediately, and flexible turns still require End Turn. If the suggester does
not acknowledge, the server returns the card when the following turn ends, the
card becomes public evidence, or the table finishes or closes (`reason:"automatic"`).
The card stays in the responder's hand throughout the private interaction.
Public, host and unrelated player snapshots have no private receipts. An
acknowledgment sends a same-version WebSocket update only to the two participants.

## Public moments

Every snapshot includes `table.moments`, an ordered queue shared by the
public board, host and players. Display only `table.moments[0]`; an empty
array means there is no public moment to show. A reconnect restores the same
head. Use its opaque `id` for rendering and Continue. Each entry has
`id`, `kind`, `turn`, `title` and `message`, for example

```json
{"id":"butler-2","kind":"butler","turn":2,"title":"Ashe’s Testimony","message":"I locked the cabinet before Dinner."}
```

Kinds are `butler` for testimony, `suggestion` for its public result,
`announcement` for case developments,
`inspector` for note or room-item availability, `turn-in` for a card
directive, `passage` for a secret passage outcome, and `accusation` for a public incorrect verdict. Announcements
include their source `announcementType` (`unlock_rooms`,
`inspector_note_available` or `dramatic_event`). Turn-in moments include
`turnInId` and `scope` (`most-cards`, `everyone` or `location`). Accusation moments
include `playerId`, `suspectId`, `correctCount` and an optional
`surrenderCount`. Use existing history fields for the Case Log.

Send Continue with the head's ID and the host or human player's bearer token.
Any joined human detective, including a retired detective and a detective
whose turn it is not, can continue. A matching ID advances the queue by one
and publishes a normal versioned update. A stale ID is a successful no-op
and returns the current snapshot. This makes simultaneous Continue commands
and retries safe. Keep showing the head until an updated snapshot arrives.

Show Continue only on a `turn-in` at the queue head. Informational moments
advance automatically. `table.clockPaused` is true while a card turn-in is
open. `nextInterruptionAt` is null while paused and recalculated on resume. Finished and closed
tables clear the queue. A finished case always publishes `revealedSolution`,
including a case with no winner.

## Public card feed and long games

`table.publicCardEvents` is an ordered, persistent TV feed. Each entry has
`id`, `turn`, `type` and `cards: [{"cardId":"T06","playerId":"p1"}]`.
Use `id` to de-duplicate animations. Types are `deal-leftovers`, `surrender`,
`long-game-turn-in`, `passage-drop` and `legacy-evidence` (cards in an older saved table whose
source was not recorded). `playerId` is `null` for deal leftovers and legacy
evidence. Turn-in entries use the turn-in ID as their event ID. All revealed
cards stay in `table.evidence` and get the `"public"` auto-mark source for every
player, including retired players.

Forward the existing `inspector_interruption` event's `turn_in_card` payload
from the host game timer to `interruption`, preserving its complete message
and one-based `interruptionCount`. The server treats `nextAtMinutes` as source
metadata. The server accepts a new count between actions, in `move` or
`complete`. If an action, disproof, observation or accusation penalty is in
progress, retry when the table reaches one of those phases. Retrying an
already applied count is safe after a network failure.
The first event targets every player tied for the largest hand. Later events
target every active player. Players with empty hands retire. Already retired
players sit out. While players are choosing, `table.turnIn` shows
`{"id":"UUID","turn":12,"type":"turn_in_card","scope":"most-cards","interruptionCount":1,"message":"MESSAGE"}`.
`table.lastTurnIn` retains the same announcement after the interruption clears.
An invited player's `me.turnIn` includes the announcement fields plus
`"cardIds":["T06","S03"]` and `"selectedCardId":null` until they pick.
`choose-turn-in` uses the invitation's original `turn` and `id`. The choice is
private, can be revised until reveal, and only updates that player's socket
until a public reveal. The server reveals one card per participant together
when everyone eligible has picked and the announcement has been continued.
Play pauses during selection and resumes
with the same turn or the next active seat if the current player retires.
A player who pays with their last card is retired (owner rule, Dec 5, 2026). If everyone retires,
the case ends without a winner. Closing the table discards unrevealed choices.

### Public moments and location turn-ins

`table.moments` is an ordered queue. The head of an informational moment
(`butler`, `suggestion`, `inspector`, `announcement`, `passage`, or `accusation`)
has an `expiresAt` epoch timestamp and `durationMs` for a reading timer.
The server advances it automatically. Queued moments have `expiresAt: null`
until they reach the head. Only `kind: "turn-in"` requires Continue and
that kind has no timer. The informational moments do not pause play or
the game clock. The clock pauses from the time a turn-in opens until the
announcement has been continued and all invited detectives have picked.

Generated games schedule one location directive after the third Butler
testimony, at a turn boundary in the occupied room with the most eligible
detectives. If all eligible detectives are in the Evidence Room, the
directive waits for a named room to be occupied at a turn boundary.
A legacy deal can opt in with `locationTurnInAfterClue` (1 through 10).

A location directive uses `kind: "turn-in", scope: "location"` on its
public moment. Both the moment and `table.turnIn` include `roomId` and
`playerIds`. The public message names the room and its invited detectives.
Only an invited detective gets `me.turnIn`, using the same shape as other
turn-ins with `cardIds` and `selectedCardId`. Any human seat or the host
can Continue. Only the listed seats can choose cards. The cards are
revealed together once both the Continue and the choices are received.

## Secret passage outcomes

After a successful `move` with `via: "secret-passage"`, the server draws
one outcome. The pawn always reaches the destination first.

| Outcome | Chance | Resolution |
| --- | ---: | --- |
| `clear` | 50% | Continue to the usual action. |
| `peek` | 20% | The mover chooses another active detective who holds cards. The server randomly reveals one card from that hand to the mover. If no detective qualifies, continue to the usual action. |
| `dropped-evidence` | 15% | The mover selects and confirms a card from their hand to reveal in the Evidence Room. The last card retires the mover and advances the turn, or ends the case if no active detective remains. An empty hand requires no choice. |
| `found-item` | 10% | Draw from the Butler's Pantry into the mover's hand. If the Pantry is empty, resolve and announce `clear`. |
| `lost` | 5% | Advance immediately to the next turn. |

The public moment has `kind: "passage"`, `outcome`, and `playerId`.
A resolved peek includes `targetPlayerId` and names both detectives in
its `message` after the mover selects a target. The public moment contains
no peeked or found card ID.
It follows the informational moment timer and needs no Continue.
Dropped evidence publishes a `passage-drop` entry in
`table.publicCardEvents` and marks the card as public evidence.

While a choice is pending, the turn stays in `action`. Only the mover
gets `me.passageChoice`, which includes `id`, `turn` and either
`outcome: "peek", targetPlayerIds: [...]` or
`outcome: "dropped-evidence", cardIds: [...]`. During the choice,
`table.turn.actions` is empty. These choices leave the existing Inspector
turn-in queue and clock pause rules in effect.

- For peek, send `POST /:code/choose-passage-target` with
  `{"turn":12,"passageId":"UUID","targetPlayerId":"UUID"}`.
  The mover sees a new `me.shownCards` entry with `source: "passage-peek"`,
  the passage ID in `suggestionId`, and the target's ID in `responderId`.
  The card receives the same `"shown"` automatic Cluepad mark as disproof.
  No card transfer or acknowledgment is needed.
- For dropped evidence, use the existing select-then-confirm hand UI.
  Submit the confirmed card via `POST /:code/choose-turn-in` with
  `{"turn":12,"turnInId":"UUID","cardId":"T06"}`, using the passage
  choice ID as `turnInId`. The server reveals the card immediately.
- A found item appears in the mover's hand and in `me.lastButlerDraw`
  with `source: "passage"`.

## Snapshots

Example after a move, viewed by the player who moved. IDs are shortened
for readability. Order snapshots by `table.version` and then by the
same player's `me.privateVersion` when the table versions are equal. The
private counter advances for that player's private updates only. Positions
are keyed by suspect ID. A join adds a pawn even before the deal.

```json
{
  "table": {
    "code": "ABCD23",
    "status": "active",
    "version": 6,
    "rules": {"minPlayers":2,"maxPlayers":10,"itemDeal":"pantry","wrongAccusation":"surrender","startingSeat":"random","turnMode":"dvd","roomConnections":null,"secretPassages":true},
    "players": [
      {"id":"p1","name":"Hazel","suspectId":"S02","retired":false},
      {"id":"p2","name":"Alex","suspectId":"S03","retired":false},
      {"id":"p3","name":"Sam","suspectId":"S04","retired":false}
    ],
    "positions": {"S02":"L03","S03":"SPECIAL01","S04":"SPECIAL01"},
    "evidence": ["L07"],
    "publicCardEvents": [{"id":"deal-leftovers","type":"deal-leftovers","turn":1,"cards":[{"cardId":"L07","playerId":null}]}],
    "turnIn": null,
    "lastTurnIn": null,
    "moments": [],
    "clockPaused": false,
    "pantryCount": 10,
    "butlerAvailable": true,
    "lastButlerClue": null,
    "inspectorNoteIds": ["note1"],
    "itemRooms": ["L03"],
    "turn": {"number":1,"playerId":"p1","phase":"action","legalDestinations":[]},
    "suggestion": null,
    "lastAccusation": null,
    "winnerPlayerId": null,
    "revealedSolution": null,
    "opening": "Inspector Brown opens the case.",
    "closing": null
  },
  "me": {
    "playerId":"p1",
    "privateVersion":0,
    "hand":["S05","S06","S07","L02","L04","L05","T02","T05","T07"],
    "shownCards":[],
    "sentCards":[],
    "pendingShownCards":[],
    "pendingSentCards":[],
    "returnedCards":[],
    "turnIn":null,
    "observations":[],
    "observation":null,
    "surrenderCount":0,
    "autoMarks":[
      {"cardId":"S05","sources":["held"]},{"cardId":"S06","sources":["held"]},
      {"cardId":"S07","sources":["held"]},{"cardId":"L02","sources":["held"]},
      {"cardId":"L04","sources":["held"]},{"cardId":"L05","sources":["held"]},
      {"cardId":"T02","sources":["held"]},{"cardId":"T05","sources":["held"]},
      {"cardId":"T07","sources":["held"]},{"cardId":"L07","sources":["public"]}
    ],
    "notes":"",
    "eliminations":{"suspects":[],"items":[],"locations":[],"times":[]},
    "disproofOptions":[],
    "inspectorNotes":[],
    "lastAccusation":null
  }
}
```

`table.opening` is the public opening narration after `/start`.
`table.closing` becomes public once a detective wins when closing narration
is available. Legacy deals have no opening or closing narration.
`revealedSolution` is public for every finished case, with or without a winner.

A lobby has no turn. A move-phase turn can include
`"legalDestinations":[{"roomId":"L01","via":"room"},{"roomId":"L03","via":"room"},{"roomId":"L06","via":"secret-passage"}]` when leaving the Lounge.
A pending public suggestion is
`{"id":"UUID","turn":1,"playerId":"p1","cards":{"suspectId":"S03","locationId":"L03","timeId":"T01"},"status":"awaiting-disproof","responderId":"p2","passedPlayerIds":[]}`.
The table snapshot includes `disproofSteps` (an ordered list of the steps
already announced for `table.suggestion`) and `currentDisproofStep` (the
active step, or null after pacing ends). Each step is
`{"suggestionId":"UUID","index":0,"playerId":"p2","canDisprove":true}`.
For a positive step, show “<responder> can prove <suggester> wrong”.
For a pass, show that the seat could not disprove. `index` starts at
zero and increases per suggestion. Future
outcomes are omitted. `passedPlayerIds` grows as passes are announced
and `responderId` is populated when a match is announced. During pacing
`turn.phase` is `disprove`, `suggestion.status` is `awaiting-disproof`,
and every player's `me.disproofOptions` is empty. Then the public table
stays in `disprove` with `currentDisproofStep: null` until a card is sent.
Keep the positive result as the final public text. Only the responder
receives `me.disproofOptions` and must tap one card, even if it is the only
option. On the update to `disproved`, show the face-down transfer.
A successful disproof has no separate result moment. If the responder leaves before showing a card,
the sequence continues from that seat.
The result becomes `disproved` or `undisproved`. It can remain visible through
the start of the next turn so everyone can see the outcome, then clears when
the next detective moves or acts. Finished and closed tables have no suggestion.
When there is no suggestion, or for a saved suggestion from before this change,
the list is empty and the current step is null.
`table.suggestionHistory` keeps resolved suggestions in order, using the same
public fields for the Case Log. It contains public guesses and disproof outcomes.
An in-progress disproof from an older saved table may lack `suggestion.turn`.
The responder sees `"disproofOptions":["S03","T01"]` in
their own `me` until they choose. The suggester's `shownCards` goes from
empty to `[{"suggestionId":"UUID","responderId":"p2","cardId":"S03","turn":1}]`.
Use `suggestionId` to de-duplicate the phone animation. Public accusation
results have shape `{"playerId":"p1","turn":3,"correct":false,"correctCount":2}`.
The count is 0–4, and older saved results may omit it. The guess and per-category
correctness remain private. The accuser's own `me.lastAccusation` also has the count and the guess when
available. `me.pendingAccusation` is the same private result while its
verdict is unacknowledged, or null otherwise. Resume the verdict from this
field on reconnect. Dismissing the verdict sends `ack-accusation` with its
original turn. Repeating that acknowledgment is safe and does not clear a
later verdict. It leaves the last result available in the private snapshot.

When Ashe draws a Pantry Item, only the recipient's `me.lastButlerDraw`
changes to `{"turn":2,"cardId":"I03"}`. Use the turn to deduplicate the
private receipt. A testimony without an Item leaves the receipt unchanged.
Finished and closed tables
have no turn.

## WebSockets and animation

On connection, send exactly one subscription message. For a public board
use `{"type":"subscribe"}`. A host or player can send
`{"type":"subscribe","token":"..."}`; the socket role then stays fixed.
A bad token or second subscription closes with policy code 1008. The
server responds with `{"type":"snapshot","table":{...}}` plus `me` for
a player. Send `{"type":"ping"}` to receive `{"type":"pong"}`.
Use HTTP for all mutations.

Each public mutation sends an update containing the same public snapshot
to all subscribers, with each player's own `me` attached only to their
socket. Private pad writes, card acknowledgments and sealed turn-in choices
keep the board version and notify only the relevant players. No public event
carries a private card ID. Example movement update with an abridged table:

```json
{
  "type":"update",
  "table":{"code":"ABCD23","version":6,"positions":{"S02":"L03","S03":"SPECIAL01","S04":"SPECIAL01"}},
  "event":{"type":"move","version":6,"turn":1,"playerId":"p1","suspectId":"S02","fromRoomId":"SPECIAL01","toRoomId":"L03","via":"room"}
}
```

A host-authenticated socket can also receive live `{"type":"case-progress","code":"ABCD23","progress":{"stage":"occasion","message":"Preparing the case.","progress":2,"elapsedMs":0}}` frames while `start` generates the case. These frames carry only generation stage text, are not replayed, and do not change the board version. The active snapshot marks successful completion.

Other updates can carry `"event":null`. Read `table.publicCardEvents` for new
public reveals, including after reconnect. On the TV, animate a new move from
`fromRoomId` to `toRoomId` once per version, then reconcile the
display with `table.positions`. Keep player IDs and room IDs as
opaque strings. Multiple pawns can share a room.

Each new public step is sent on an `update` with
`"event":{"type":"disproof-step","version":7,"turn":1,"step":{"suggestionId":"UUID","index":0,"playerId":"p2","canDisprove":true}}`.
The same update includes the complete announced list and current step in
`table`. De-duplicate by `suggestionId` and `index`. Reconnecting clients
can restore the sequence from the snapshot. Public and host snapshots and
events report only whether a seat can disprove. Match options, the number of
matches, and the card shown are private. The updates that open and resolve
the choice each carry `event: null` for every matching hand size.

For a live disproof update, the responder animates a new entry in
`me.sentCards`; the suggester animates a new entry in `me.shownCards`. Everyone else receives only the public
disproof outcome. After a disconnect, subscribe again with the stored
credential. The fresh snapshot restores positions, turn, pending
disproof options, hand, shown-card history and notes. Render current
positions immediately. Missed movement events are not replayed. Treat
the reconnect snapshot as a new animation baseline and restore pending private
card views and turn-in invitations from `me`.

## Local setup and physical lobby compatibility

Apply the migrations before starting local development with
`pnpm exec wrangler d1 migrations apply DB --local`. The digital table
schema starts at migration `0011`. Migration `0014` adds join-code rotation. Existing physical sessions with a fully
migrated schema keep their data. A local database left half-migrated by
the old duplicate-column sequence can use a fresh local persistence path.

Physical WebSocket clients send `{"type":"resume"}` upon connection. Players
include their `playerToken` (the reconnect token from join), and receive their
private notes, eliminations, Inspector text and action feedback. Hosts include
`hostToken` and optionally `lastEventId` to replay and receive events. Physical
lobby HTTP reads and unauthenticated sockets receive the redacted roster.

## Web and iPhone entry points

On the phone, enter either code at `/#/phone`. The native handoff can
continue to fill `input#code` and activate its card's first button.
`/?code=ABCD23` and `/#/phone?code=ABCD23` also verify a supplied code.
The digital notebook uses `/#/phone/session/ABCD23` after joining, so the
native shell can restore that route. A digital invite may also use
`/#/table/join/ABCD23`. On live transfers the web notebook sends
`cardSent` or `cardReceived` to the iPhone haptics bridge. Cinzel and
Crimson Text are served from `/fonts` with their SIL Open Font licenses.
