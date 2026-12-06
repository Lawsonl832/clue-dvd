import XCTest

@MainActor
final class HostFlowTests: XCTestCase {
    private let origin = URL(string: "http://127.0.0.1:5397")!
    private let remote = XCUIRemote.shared

    struct Create: Decodable {
        struct Table: Decodable { let code: String }
        let table: Table
        let hostToken: String
    }

    struct Join: Decodable {
        struct Seat: Decodable { let playerId: String }
        let playerToken: String
        let me: Seat
    }

    struct Snapshot: Decodable {
        struct Table: Decodable {
            struct Turn: Decodable { let playerId: String; let number: Int; let phase: String }
            struct Suggestion: Decodable { let id: String; let status: String; let responderId: String? }
            struct DisproofStep: Decodable { let suggestionId: String; let index: Int; let playerId: String; let canDisprove: Bool }
            struct PublicCard: Decodable { let cardId: String; let playerId: String? }
            struct PublicCardEvent: Decodable { let id: String; let type: String; let turn: Int; let cards: [PublicCard] }
            struct TurnIn: Decodable { let id: String; let turn: Int; let scope: String?; let message: String }
            struct Moment: Decodable { let id: String; let kind: String; let title: String; let message: String }

            let turn: Turn?
            let turnOrder: [String]?
            let suggestion: Suggestion?
            let disproofSteps: [DisproofStep]?
            let currentDisproofStep: DisproofStep?
            let positions: [String: String]
            let evidence: [String]
            let publicCardEvents: [PublicCardEvent]?
            let turnIn: TurnIn?
            let lastTurnIn: TurnIn?
            let moments: [Moment]?
            let clockPaused: Bool?
            let inspectorNoteIds: [String]
            let itemRooms: [String]
            let winnerPlayerId: String?
            let revealedSolution: [String: String]?
            let status: String
        }
        struct Me: Decodable {
            struct Note: Decodable { let id: String }
            struct TurnIn: Decodable { let id: String; let turn: Int; let cardIds: [String]; let selectedCardId: String? }
            let hand: [String]
            let disproofOptions: [String]
            let surrenderCount: Int
            let inspectorNotes: [Note]
            let turnIn: TurnIn?
        }
        let table: Table
        let me: Me?
    }

    struct ScenarioResponse: Decodable {
        struct Clue: Decodable { let type: String; let text: String }
        struct Note: Decodable { let text: String }
        struct Case: Decodable {
            let solution: [String: String]
            let clues: [Clue]
            let inspectorNotes: [Note]?
        }
        let scenario: Case
    }

    func testNativeHostAndScriptedPhones() async throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments = ["-ClueServer", origin.absoluteString]
        let voice = URL(string: "http://127.0.0.1:5399")!
        var probe = URLRequest(url: voice.appendingPathComponent("api/tts"))
        probe.timeoutInterval = 2
        guard (try? await URLSession.shared.data(for: probe)) != nil else {
            XCTFail("Start apple/tvos/scripts/mock-tts.mjs to check the server voice")
            return
        }
        app.launchEnvironment["CLUE_TEST_TTS_ORIGIN"] = voice.absoluteString
        app.launch()
        screenshot("01-home", app)

        // Item 50: Verify pressing Up reaches Settings and pressing Down returns cleanly (no focus trap).
        let settingsBtn = app.buttons["open-settings"]
        let newInvBtn = app.buttons["new-investigation"]
        XCTAssertTrue(newInvBtn.waitForExistence(timeout: 8))
        remote.press(.up)
        XCTAssertTrue(settingsBtn.hasFocus, "Pressing Up on Home must reach Settings")
        remote.press(.down)
        let returnedFromSettings = newInvBtn.hasFocus || app.buttons["resume-case"].hasFocus
        XCTAssertTrue(returnedFromSettings, "Pressing Down from Settings must return to Resume Case / New Investigation (Item 50)")

        select(newInvBtn, in: app, directions: [.right])
        select(app.buttons["open-phone-lobby"], in: app, directions: [.down, .right])

        let codeLabel = app.staticTexts["join-code"]
        XCTAssertTrue(codeLabel.waitForExistence(timeout: 12))
        let code = codeLabel.label
        XCTAssertEqual(code.count, 6)

        // Verify lobby QR encodes a phone-reachable LAN address (never 127.0.0.1 / localhost)
        // in the #/table/join/<6-char-code> format accepted by both the iPhone app and web join.
        let qrElement = app.descendants(matching: .any)["lobby-qr"].firstMatch
        XCTAssertTrue(qrElement.waitForExistence(timeout: 8))
        let qrPayload = try XCTUnwrap(qrElement.value as? String)
        XCTAssertFalse(qrPayload.contains("127.0.0.1"), "QR must not encode loopback 127.0.0.1: \(qrPayload)")
        XCTAssertFalse(qrPayload.contains("localhost"), "QR must not encode localhost: \(qrPayload)")
        XCTAssertTrue(qrPayload.hasSuffix("/#/table/join/\(code)"), "Unexpected QR payload format: \(qrPayload)")
        let joinHostLabel = app.staticTexts["lobby-join-host"]
        XCTAssertTrue(joinHostLabel.waitForExistence(timeout: 6))
        XCTAssertFalse(joinHostLabel.label.contains("127.0.0.1"))
        XCTAssertFalse(joinHostLabel.label.contains("localhost"))
        // Confirm the QR's advertised LAN server origin actually serves the table over HTTP.
        let qrURL = try XCTUnwrap(URL(string: qrPayload))
        var lanOriginComps = URLComponents()
        lanOriginComps.scheme = qrURL.scheme
        lanOriginComps.host = qrURL.host
        lanOriginComps.port = qrURL.port
        let lanOrigin = try XCTUnwrap(lanOriginComps.url)
        let lanCheck: Snapshot = try await request("/api/table/sessions/\(code)", base: lanOrigin)
        XCTAssertEqual(lanCheck.table.status, "lobby")

        screenshot("02-lobby-qr", app)
        let path = "/api/table/sessions/\(code)"

        var seats: [Join] = []
        let people = [("Alice", "S01"), ("Basil", "S02"), ("Cleo", "S03")]
        for (name, suspect) in people {
            let created: Join = try await request(path + "/join", body: ["name": name, "suspectId": suspect])
            seats.append(created)
            XCTAssertTrue(app.staticTexts[name].waitForExistence(timeout: 10))
        }
        screenshot("03-lobby-assembled", app)

        select(app.buttons["prepare-case"], in: app, directions: [.down])
        let begin = app.buttons["begin-investigation"]
        XCTAssertTrue(begin.waitForExistence(timeout: 15))
        screenshot("04-setup", app)
        select(begin, in: app, directions: [.down])

        let turnStatus = app.staticTexts["turn-status"]
        XCTAssertTrue(turnStatus.waitForExistence(timeout: 15))
        if app.staticTexts["NOW FACE UP FOR EVERYONE"].waitForExistence(timeout: 3) {
            try? await Task.sleep(for: .milliseconds(350))
            screenshot("05a-deal-reveal", app)
            if app.staticTexts["NOW FACE UP FOR EVERYONE"].exists { remote.press(.menu) }
            try? await Task.sleep(for: .milliseconds(400))
        }
        let initial: Snapshot = try await request(path)
        let startingId = try XCTUnwrap(initial.table.turn?.playerId)
        let orderedSeats: [Join] = {
            if let order = initial.table.turnOrder, order.count == seats.count {
                let mapped = order.compactMap { id in seats.first { $0.me.playerId == id } }
                if mapped.count == seats.count { return mapped }
            }
            let first = seats.firstIndex { $0.me.playerId == startingId } ?? 0
            return (0..<seats.count).map { seats[(first + $0) % seats.count] }
        }()
        let a = orderedSeats[0]
        let b = orderedSeats[1]
        let c = orderedSeats[2]
        XCTAssertEqual(initial.table.status, "active")
        XCTAssertNil(initial.me)
        XCTAssertNil(initial.table.revealedSolution)
        XCTAssertEqual(Set(initial.table.positions.values), ["SPECIAL01"])
        XCTAssertTrue(app.otherElements["evidence-room-panel"].waitForExistence(timeout: 6)
                      || app.staticTexts["EVIDENCE ROOM · FACE UP"].waitForExistence(timeout: 6))
        // Item 55: Evidence Room and Case Log buttons are removed on Apple TV.
        XCTAssertFalse(app.buttons["open-evidence-room"].exists, "Evidence Room button must be removed on Apple TV (Item 55)")
        XCTAssertFalse(app.buttons["case-log"].exists, "Case Log button must be removed on Apple TV (Item 55)")
        screenshot("05-board", app)

        // Return home, verify Settings Up->Down with Resume Case present (Item 50), move a pawn while away, then resume.
        remote.press(.menu)
        let resumeBtn = app.buttons["resume-case"]
        XCTAssertTrue(resumeBtn.waitForExistence(timeout: 8))
        remote.press(.up)
        XCTAssertTrue(app.buttons["open-settings"].hasFocus, "Up from Resume Case should focus Settings")
        remote.press(.down)
        XCTAssertTrue(resumeBtn.hasFocus || app.buttons["new-investigation"].hasFocus,
                      "Down from Settings must return to Resume Case / New Investigation (Item 50)")
        _ = try await command(path, "move", 1, a, ["roomId": "L03"])
        select(resumeBtn, in: app, directions: [.left])
        XCTAssertTrue(turnStatus.waitForExistence(timeout: 12))
        XCTAssertEqual(turnStatus.label, "Choose an action on your phone.")

        // Item 54: Pick cards held by seat C (so seat B cannot disprove first, then seat C can disprove!).
        let cHand: Snapshot = try await request(path, token: c.playerToken)
        let cCards = try XCTUnwrap(cHand.me?.hand)
        let suspect = cCards.first { $0.hasPrefix("S") } ?? "S01"
        let time = cCards.first { $0.hasPrefix("T") } ?? "T01"
        let bHand: Snapshot = try await request(path, token: b.playerToken)
        let bCards = Set(bHand.me?.hand ?? [])
        let nonBItem = (1...11).map { String(format: "I%02d", $0) }.first { !bCards.contains($0) } ?? "I01"
        _ = try await command(path, "suggest", 1, a,
            ["cards": ["suspectId": suspect, "itemId": nonBItem, "timeId": time]])

        // Watch paced public disproof steps play out on screen ("cannot disprove" -> "can disprove").
        let stepBanner = app.staticTexts["disproof-step-banner"]
        XCTAssertTrue(stepBanner.waitForExistence(timeout: 8), "Cinematic disproof sequence must appear on the board (Item 54)")
        if stepBanner.label.localizedCaseInsensitiveContains("cannot disprove") {
            try? await Task.sleep(for: .milliseconds(450))
            screenshot("06a-disproof-cannot", app)
        }
        // Wait for a "can prove ... wrong" step (or pacing completion).
        let canDeadline = Date.now.addingTimeInterval(10)
        while Date.now < canDeadline {
            if stepBanner.exists && stepBanner.label.localizedCaseInsensitiveContains("can prove") {
                try? await Task.sleep(for: .milliseconds(450))
                screenshot("06b-disproof-can", app)
                break
            }
            try? await Task.sleep(for: .milliseconds(200))
        }
        // Poll server until paced disproof finishes (currentDisproofStep == nil) before responder submits private card.
        var settled: Snapshot = try await request(path)
        let paceDeadline = Date.now.addingTimeInterval(12)
        while settled.table.currentDisproofStep != nil && Date.now < paceDeadline {
            try? await Task.sleep(for: .milliseconds(300))
            settled = try await request(path)
        }
        if let publicSuggestion = settled.table.suggestion, publicSuggestion.status == "awaiting-disproof",
           let responderId = publicSuggestion.responderId,
           let responder = seats.first(where: { $0.me.playerId == responderId }) {
            let privateView: Snapshot = try await request(path, token: responder.playerToken)
            let options = try XCTUnwrap(privateView.me?.disproofOptions)
            XCTAssertGreaterThan(options.count, 1)
            XCTAssertTrue(app.staticTexts["suggestion-status"].waitForExistence(timeout: 8))
            screenshot("06-suggestion", app)
            _ = try await command(path, "disprove", 1, responder,
                ["suggestionId": publicSuggestion.id, "cardId": try XCTUnwrap(options.first)])
        }

        let observation = app.staticTexts["moment-detail"]
        let itemNotice = app.staticTexts.matching(NSPredicate(format: "label CONTAINS 'facedown item'")).firstMatch
        XCTAssertTrue(itemNotice.waitForExistence(timeout: 25))
        screenshot("07-inspector-item", app)
        XCTAssertTrue(itemNotice.waitForNonExistence(timeout: 15))

        _ = try await command(path, "move", 2, b, ["roomId": "L03"])
        let looking = try await command(path, "look-at-item", 2, b)
        XCTAssertEqual(looking.table.turn?.phase, "observation")
        XCTAssertTrue(app.staticTexts.containing(NSPredicate(format: "label CONTAINS 'attempting an observation'")).firstMatch.waitForExistence(timeout: 5))
        let answered = try await command(path, "answer-observation", 2, b, ["choice": 1])
        XCTAssertEqual(answered.table.turn?.number, 3)
        XCTAssertTrue(answered.table.inspectorNoteIds.isEmpty, "An observation does not unlock a generated-case note")

        _ = try await command(path, "move", 3, c, ["roomId": "L01"])
        _ = try await command(path, "summon-butler", 3, c)
        waitForTimedMoment(in: app)
        _ = try await command(path, "move", 4, a, ["roomId": "SPECIAL01"])
        let wrong = try await command(path, "accuse", 4, a, [
            "cards": ["suspectId": "S01", "itemId": "I01", "locationId": "L01", "timeId": "T01"],
        ])
        let surrender = try XCTUnwrap(wrong.me?.surrenderCount)
        XCTAssertEqual(surrender, 4)
        XCTAssertTrue(observation.waitForExistence(timeout: 8))
        XCTAssertTrue(observation.label.contains("incorrect"))
        XCTAssertTrue(app.staticTexts["0 / 4 CORRECT"].exists)
        screenshot("09-accusation-incorrect", app)
        XCTAssertFalse(app.buttons["continue-moment"].exists)
        XCTAssertTrue(observation.waitForNonExistence(timeout: 15))

        let cards = Array(try XCTUnwrap(wrong.me?.hand).prefix(surrender))
        let surrendered = try await command(path, "surrender", 4, a, ["cardIds": cards])
        XCTAssertTrue(cards.allSatisfy { surrendered.table.evidence.contains($0) })
        // Verify live public card reveal overlay triggers for surrendered cards and stale Turn 1 suggestion is gone.
        let revealHeading = app.staticTexts["NOW FACE UP FOR EVERYONE"]
        XCTAssertTrue(revealHeading.waitForExistence(timeout: 6))
        XCTAssertFalse(app.staticTexts["suggestion-status"].exists, "Stale suggestion from Turn 1 must not linger on Turn 5")
        try? await Task.sleep(for: .milliseconds(1600))
        screenshot("09b-surrender-reveal", app)
        // Dismiss reveal cleanly so the next steps proceed immediately.
        if revealHeading.exists { remote.press(.menu) }

        _ = try await command(path, "move", 5, b, ["roomId": "L02"])
        _ = try await command(path, "summon-butler", 5, b)
        XCTAssertTrue(observation.waitForExistence(timeout: 8))
        screenshot("10-ashe", app)
        let audioStatus = app.staticTexts["audio-status"]
        remote.press(.playPause)
        expect(audioStatus, contains: "narration=speaking voice=server")
        remote.press(.playPause)
        expect(audioStatus, contains: "narration=paused voice=server")
        XCTAssertFalse(app.buttons["continue-moment"].exists)
        XCTAssertTrue(observation.waitForNonExistence(timeout: 30))

        for (number, seat, room) in [(6, c, "L09"), (7, a, "L08")] {
            _ = try await command(path, "move", number, seat, ["roomId": room])
            let testimony = try await command(path, "summon-butler", number, seat)
            if let directive = testimony.table.turnIn, directive.scope == "location" {
                XCTAssertTrue(app.buttons["continue-moment"].waitForExistence(timeout: 30))
                await continueMoment(in: app)
                for invitee in seats {
                    let player: Snapshot = try await request(path, token: invitee.playerToken)
                    guard let invitation = player.me?.turnIn, let card = invitation.cardIds.first else { continue }
                    let _: Snapshot = try await request(path + "/choose-turn-in", token: invitee.playerToken, body: [
                        "turn": invitation.turn, "turnInId": invitation.id, "cardId": card,
                    ])
                }
            } else {
                waitForTimedMoment(in: app)
            }
        }

        let secret = try await command(path, "move", 8, b, ["roomId": "L06", "via": "secret-passage"])
        XCTAssertTrue(secret.table.positions.values.contains("L06"))
        let secretCaption = app.staticTexts.containing(NSPredicate(format: "label BEGINSWITH 'Secret Passage'")).firstMatch
        XCTAssertTrue(secretCaption.waitForExistence(timeout: 4))
        try? await Task.sleep(for: .milliseconds(900))
        screenshot("11-secret-passage", app)
        // Pressing Play/Pause during an active move cutscene skips it without leaving the table.
        remote.press(.playPause)
        XCTAssertTrue(app.staticTexts["turn-status"].waitForExistence(timeout: 4))
        // Five of ten testimonies unlock the first Inspector note.
        let fifthTestimony = try await command(path, "summon-butler", 8, b)
        XCTAssertTrue(fifthTestimony.table.inspectorNoteIds.contains("note1"))
        let noteNotice = app.staticTexts.containing(NSPredicate(format: "label CONTAINS 'Note 1 is now available'")).firstMatch
        XCTAssertTrue(noteNotice.waitForExistence(timeout: 25))
        screenshot("08-inspector-note", app)
        XCTAssertTrue(noteNotice.waitForNonExistence(timeout: 15))

        _ = try await command(path, "move", 9, c, ["roomId": "L01"])
        let note = try await command(path, "read-inspector-note", 9, c, ["noteId": "note1"])
        XCTAssertEqual(note.me?.inspectorNotes.first?.id, "note1")

        let caseFile: ScenarioResponse = try await request("/api/scenarios/generate", body: ["themeId": "DEV01"])
        _ = try await command(path, "move", 10, a, ["roomId": "SPECIAL01"])
        _ = try await command(path, "accuse", 10, a, ["cards": caseFile.scenario.solution])
        let ending = app.staticTexts["CASE CLOSED"]
        XCTAssertTrue(ending.waitForExistence(timeout: 8))
        screenshot("12-case-closed", app)
        let won: Snapshot = try await request(path)
        XCTAssertEqual(won.table.winnerPlayerId, a.me.playerId)
        XCTAssertEqual(won.table.revealedSolution, caseFile.scenario.solution)
        XCTAssertNil(won.me)

        let fields = ["suspectId", "itemId", "locationId", "timeId"]
        let revealButtons = fields.map { app.buttons["reveal-\($0)"] }
        XCTAssertTrue(revealButtons[0].hasFocus, "Default focus on Case Closed should land on the WHO solution card")
        select(revealButtons[0], in: app)
        for index in 1..<revealButtons.count {
            remote.press(.right)
            XCTAssertTrue(revealButtons[index].hasFocus)
            remote.press(.select)
        }
        XCTAssertTrue(app.staticTexts.containing(NSPredicate(format: "label CONTAINS 'And so the truth is revealed'")).firstMatch.exists)
        screenshot("13-solution", app)
        remote.press(.menu)
        XCTAssertTrue(app.buttons["new-investigation"].waitForExistence(timeout: 8))
        XCTAssertFalse(app.buttons["resume-case"].exists)
        select(app.buttons["open-settings"], in: app, directions: [.up, .right])
        XCTAssertTrue(app.textFields["server-address"].waitForExistence(timeout: 8))
        let preview = app.staticTexts["settings-qr-preview"]
        XCTAssertTrue(preview.waitForExistence(timeout: 6))
        XCTAssertFalse(preview.label.contains("127.0.0.1"))
        screenshot("14-settings", app)
        select(app.buttons["save-settings"], in: app, directions: [.down, .down, .down, .right])
        XCTAssertTrue(app.buttons["new-investigation"].waitForExistence(timeout: 8))
        XCTAssertFalse(app.textFields["server-address"].exists)
    }

    func testInspectorTurnInAndEvidenceRoom() async throws {
        continueAfterFailure = false
        let created: Create = try await request("/api/table/sessions", body: ["rules": ["minPlayers": 3, "maxPlayers": 3]])
        let code = created.table.code
        let path = "/api/table/sessions/\(code)"

        var seats: [Join] = []
        for (name, suspect) in [("Alice", "S01"), ("Basil", "S02"), ("Cleo", "S03")] {
            seats.append(try await request(path + "/join", body: ["name": name, "suspectId": suspect]))
        }
        let generated: ScenarioResponse = try await request("/api/scenarios/generate", body: ["themeId": "DEV01"])
        let _: Snapshot = try await request(path + "/deal", token: created.hostToken, body: [
            "solution": generated.scenario.solution,
            "butlerClues": generated.scenario.clues.filter { $0.type == "butler" }.prefix(10).map(\.text),
            "inspectorNotes": (generated.scenario.inspectorNotes ?? []).prefix(2).map(\.text),
        ])

        let app = XCUIApplication()
        app.launchArguments = ["-ClueServer", origin.absoluteString, "-ClueResumeCode", code]
        app.launchEnvironment["CLUE_TEST_HOST_TOKEN"] = created.hostToken
        app.launch()
        select(app.buttons["resume-case"], in: app, directions: [.left])
        XCTAssertTrue(app.staticTexts["turn-status"].waitForExistence(timeout: 12))

        // Forward the exact existing Inspector Brown turn_in_card interruption wording.
        let verbatimMessage = "Inspector Brown interrupts Developer Test Case. The player with the most cards must turn in one card face up in the Evidence Room. If two or more players are tied for the most cards, each tied player must turn in one card. If you have no cards left, you are eliminated."
        let interrupted: Snapshot = try await request(path + "/interruption", token: created.hostToken, body: [
            "interruption": [
                "type": "turn_in_card",
                "message": verbatimMessage,
                "interruptionCount": 1,
                "nextAtMinutes": 70,
            ],
        ])
        XCTAssertEqual(interrupted.table.turnIn?.message, verbatimMessage)

        let momentDetail = app.staticTexts["moment-detail"]
        XCTAssertTrue(momentDetail.waitForExistence(timeout: 8))
        XCTAssertEqual(momentDetail.label, verbatimMessage)
        await continueMoment(in: app)

        let bannerMessage = app.staticTexts["inspector-turn-in-message"]
        XCTAssertTrue(bannerMessage.waitForExistence(timeout: 8))
        XCTAssertEqual(bannerMessage.label, verbatimMessage)
        screenshot("15-inspector-turn-in", app)

        // Each invited player picks a card privately on their phone.
        var turnedInCards: [String] = []
        for seat in seats {
            let privateSnap: Snapshot = try await request(path, token: seat.playerToken)
            if let invite = privateSnap.me?.turnIn, let pick = invite.cardIds.first {
                turnedInCards.append(pick)
                _ = try await request(path + "/choose-turn-in", token: seat.playerToken, body: [
                    "turn": invite.turn,
                    "turnInId": invite.id,
                    "cardId": pick,
                ]) as Snapshot
            }
        }
        XCTAssertEqual(turnedInCards.count, 3)

        // Verify the live public reveal plays over the board and flips the turned-in cards face up.
        let revealHeading = app.staticTexts["NOW FACE UP FOR EVERYONE"]
        XCTAssertTrue(revealHeading.waitForExistence(timeout: 8))
        XCTAssertTrue(app.staticTexts["TURNED IN FOR INSPECTOR BROWN"].waitForExistence(timeout: 4))
        try? await Task.sleep(for: .milliseconds(1600))
        screenshot("16-turn-in-reveal", app)
        if revealHeading.exists { remote.press(.menu) }

        // Verify all turned-in cards plus deal leftovers stay displayed in the enlarged face-up Evidence Room strip.
        let panel = app.otherElements["evidence-room-panel"]
        XCTAssertTrue(panel.waitForExistence(timeout: 6))
        XCTAssertTrue(app.staticTexts["4 CARDS"].waitForExistence(timeout: 6))
        XCTAssertFalse(app.buttons["open-evidence-room"].exists)
        screenshot("17-evidence-room-strip-4-cards", app)
    }

    func testFivePlayersLongNamesAndFourteenCardEvidence() async throws {
        continueAfterFailure = false
        let created: Create = try await request("/api/table/sessions", body: ["rules": ["minPlayers": 5, "maxPlayers": 5]])
        let code = created.table.code
        let path = "/api/table/sessions/\(code)"

        let people = [
            ("Lady Alexandra Montgomery-Smythe", "S01"),
            ("Bartholomew Fitzwilliam III", "S02"),
            ("Constance Featherstonehaugh", "S03"),
            ("Sir Reginald Pemberton-Wells", "S04"),
            ("Genevieve Ashworth-Bellingham", "S05"),
        ]
        var seats: [Join] = []
        for (name, suspect) in people {
            seats.append(try await request(path + "/join", body: ["name": name, "suspectId": suspect]))
        }

        let app = XCUIApplication()
        app.launchArguments = ["-ClueServer", origin.absoluteString, "-ClueResumeCode", code]
        app.launchEnvironment["CLUE_TEST_HOST_TOKEN"] = created.hostToken
        app.launch()
        select(app.buttons["resume-case"], in: app, directions: [.left])
        XCTAssertTrue(app.buttons["prepare-case"].waitForExistence(timeout: 12))
        screenshot("18-lobby-5-players", app)

        let generated: ScenarioResponse = try await request("/api/scenarios/generate", body: ["themeId": "DEV01"])
        let dealt: Snapshot = try await request(path + "/deal", token: created.hostToken, body: [
            "solution": generated.scenario.solution,
            "butlerClues": generated.scenario.clues.filter { $0.type == "butler" }.prefix(10).map(\.text),
            "inspectorNotes": (generated.scenario.inspectorNotes ?? []).prefix(2).map(\.text),
            "butlerOnTurn": 1,
        ])
        XCTAssertTrue(app.staticTexts["turn-status"].waitForExistence(timeout: 12))
        if app.staticTexts["NOW FACE UP FOR EVERYONE"].waitForExistence(timeout: 3) {
            remote.press(.menu)
        }
        screenshot("19-board-5-players", app)

        // Drive turns to accumulate >= 14 face-up cards in the Evidence Room:
        // Round 1 (turns 1-5): all 5 players leave Evidence Room and read note1.
        // Round 2 (turns 6-8): 3 players return to Evidence Room, accuse wrongly, and surrender 4 cards each
        // (3 deal leftovers + 12 surrendered = 15 face-up cards!).
        let startId = try XCTUnwrap(dealt.table.turn?.playerId)
        let startIdx = try XCTUnwrap(seats.firstIndex { $0.me.playerId == startId })
        let byId = Dictionary(uniqueKeysWithValues: seats.map { ($0.me.playerId, $0) })
        let orderedFromServer = (dealt.table.turnOrder ?? []).compactMap { byId[$0] }
        let ordered = orderedFromServer.count == seats.count
            ? orderedFromServer
            : (0..<5).map { seats[(startIdx + $0) % 5] }
        let round1Rooms = ["L01", "L03", "L05", "L07", "L08"]

        var turnNumber = 1
        for idx in 0..<5 {
            let seat = ordered[idx]
            _ = try await command(path, "move", turnNumber, seat, ["roomId": round1Rooms[idx]])
            _ = try await command(path, "read-inspector-note", turnNumber, seat, ["noteId": "note1"])
            turnNumber += 1
        }

        let wrongCards = ["suspectId": "S01", "itemId": "I01", "locationId": "L01", "timeId": "T01"]
        for idx in 0..<3 {
            let seat = ordered[idx]
            _ = try await command(path, "move", turnNumber, seat, ["roomId": "SPECIAL01"])
            let wrong = try await command(path, "accuse", turnNumber, seat, ["cards": wrongCards])
            let count = try XCTUnwrap(wrong.me?.surrenderCount)
            let cards = Array(try XCTUnwrap(wrong.me?.hand).prefix(count))
            _ = try await command(path, "surrender", turnNumber, seat, ["cardIds": cards])
            if app.staticTexts["NOW FACE UP FOR EVERYONE"].waitForExistence(timeout: 4) {
                remote.press(.menu)
            }
            turnNumber += 1
        }

        // Player 4 moves from L07 to L08 and makes a suggestion that gets disproved so table.suggestion stays visible.
        let p4 = ordered[3]
        _ = try await command(path, "move", turnNumber, p4, ["roomId": "L08"])
        let p5Hand: Snapshot = try await request(path, token: ordered[4].playerToken)
        let p5Cards = try XCTUnwrap(p5Hand.me?.hand)
        let sCard = p5Cards.first { $0.hasPrefix("S") } ?? "S06"
        let tCard = p5Cards.first { $0.hasPrefix("T") } ?? "T01"
        _ = try await command(path, "suggest", turnNumber, p4, [
            "cards": ["suspectId": sCard, "itemId": "I01", "timeId": tCard],
        ])
        // Wait for paced public disproof steps to finish before responder submits private disproof.
        var sugSettled: Snapshot = try await request(path)
        let sugPaceDeadline = Date.now.addingTimeInterval(15)
        while sugSettled.table.currentDisproofStep != nil && Date.now < sugPaceDeadline {
            try? await Task.sleep(for: .milliseconds(300))
            sugSettled = try await request(path)
        }
        if let publicSug = sugSettled.table.suggestion, publicSug.status == "awaiting-disproof",
           let responder = seats.first(where: { $0.me.playerId == publicSug.responderId }) {
            let rSnap: Snapshot = try await request(path, token: responder.playerToken)
            if let pick = rSnap.me?.disproofOptions.first {
                _ = try await command(path, "disprove", turnNumber, responder, [
                    "suggestionId": publicSug.id, "cardId": pick,
                ])
            }
        }

        // Now trigger Inspector Brown turn-in while table.suggestion is ALSO visible!
        let verbatim = "Inspector Brown interrupts Developer Test Case. The player with the most cards must turn in one card face up in the Evidence Room. If two or more players are tied for the most cards, each tied player must turn in one card. If you have no cards left, you are eliminated."
        let interrupted: Snapshot = try await request(path + "/interruption", token: created.hostToken, body: [
            "interruption": [
                "type": "turn_in_card",
                "message": verbatim,
                "interruptionCount": 1,
                "nextAtMinutes": 70,
            ],
        ])
        XCTAssertGreaterThanOrEqual(interrupted.table.evidence.count, 14)
        XCTAssertTrue(app.buttons["continue-moment"].waitForExistence(timeout: 90))
        await continueMoment(in: app)
        XCTAssertTrue(app.staticTexts["inspector-turn-in-message"].waitForExistence(timeout: 8))
        XCTAssertTrue(app.staticTexts["turn-room"].exists, "Current player's room must remain visible below long player names")
        let evidencePanel = app.otherElements["evidence-room-panel"]
        XCTAssertTrue(evidencePanel.waitForExistence(timeout: 4))
        screenshot("20-stress-5p-turnin-suggestion-14cards", app)
        // Ensure Evidence Room strip stays cleanly within the 60pt tvOS safe area (frame.maxY <= 1020).
        XCTAssertLessThanOrEqual(evidencePanel.frame.maxY, 1020,
                                 "Evidence panel overflowed tvOS safe area in 5-player stress state (maxY=\(evidencePanel.frame.maxY))")
        XCTAssertFalse(app.buttons["open-evidence-room"].exists)
        XCTAssertFalse(app.buttons["case-log"].exists)
    }

    func testRobustnessBackgroundMidCutsceneAndResume() async throws {
        continueAfterFailure = false
        let created: Create = try await request("/api/table/sessions", body: ["rules": ["minPlayers": 3, "maxPlayers": 3]])
        let code = created.table.code
        let path = "/api/table/sessions/\(code)"

        var seats: [Join] = []
        for (name, suspect) in [("Alice", "S01"), ("Basil", "S02"), ("Cleo", "S03")] {
            seats.append(try await request(path + "/join", body: ["name": name, "suspectId": suspect]))
        }
        let generated: ScenarioResponse = try await request("/api/scenarios/generate", body: ["themeId": "DEV01"])
        let dealt: Snapshot = try await request(path + "/deal", token: created.hostToken, body: [
            "solution": generated.scenario.solution,
            "butlerClues": generated.scenario.clues.filter { $0.type == "butler" }.prefix(10).map(\.text),
            "inspectorNotes": (generated.scenario.inspectorNotes ?? []).prefix(2).map(\.text),
            "butlerOnTurn": 1,
        ])
        let firstId = try XCTUnwrap(dealt.table.turn?.playerId)
        let firstIdx = try XCTUnwrap(seats.firstIndex { $0.me.playerId == firstId })
        let a = seats[firstIdx]

        let app = XCUIApplication()
        app.launchArguments = ["-ClueServer", origin.absoluteString, "-ClueResumeCode", code]
        app.launchEnvironment["CLUE_TEST_HOST_TOKEN"] = created.hostToken
        app.launch()
        select(app.buttons["resume-case"], in: app, directions: [.left])
        XCTAssertTrue(app.staticTexts["turn-status"].waitForExistence(timeout: 12))

        // Trigger a live move cutscene, then background the app mid-cutscene!
        _ = try await command(path, "move", 1, a, ["roomId": "L03"])
        try? await Task.sleep(for: .milliseconds(700))
        XCUIDevice.shared.press(.home)
        try? await Task.sleep(for: .milliseconds(1200))

        // While backgrounded, finish turn 1 on the server.
        let afterButler = try await command(path, "summon-butler", 1, a)
        XCTAssertEqual(afterButler.table.turn?.number, 2)
        // Return to foreground and let the restored testimony advance on its reading timer.
        app.activate()
        waitForTimedMoment(in: app)
        let turnHeading = app.staticTexts["turn-heading"]
        XCTAssertTrue(turnHeading.waitForExistence(timeout: 12))
        let deadline = Date.now.addingTimeInterval(10)
        while turnHeading.label != "TURN · 2", Date.now < deadline {
            try? await Task.sleep(for: .milliseconds(300))
        }
        XCTAssertEqual(turnHeading.label, "TURN · 2")
        screenshot("23-after-foreground-reconcile", app)

        // Cold kill & relaunch to verify resuming an in-progress table restores state without replaying reveals.
        app.terminate()
        app.launch()
        select(app.buttons["resume-case"], in: app, directions: [.left])
        XCTAssertTrue(app.staticTexts["turn-status"].waitForExistence(timeout: 12))
        XCTAssertFalse(app.staticTexts["NOW FACE UP FOR EVERYONE"].waitForExistence(timeout: 2),
                       "Old deal reveal must not replay when resuming an in-progress table")

        // A deleted or expired table returns to Home and clears its resume shortcut.
        app.terminate()
        app.launchArguments = ["-ClueServer", origin.absoluteString, "-ClueResumeCode", "NOPE99"]
        app.launch()
        select(app.buttons["resume-case"], in: app, directions: [.left])
        let resume = app.buttons["resume-case"]
        XCTAssertTrue(resume.waitForNonExistence(timeout: 10))
        XCTAssertTrue(app.buttons["new-investigation"].waitForExistence(timeout: 8))
    }

    func testTenDetectivesMusicAndVoices() async throws {
        continueAfterFailure = false
        // No player-count selection in the new-case modal: open lobby accepts 2..10 detectives as they join.
        var app = XCUIApplication()
        app.launchArguments = ["-ClueServer", origin.absoluteString, "-ClueMusicEnabled", "YES"]
        app.launch()
        let status = app.staticTexts["audio-status"]
        expect(status, contains: "music=playing")
        select(app.buttons["new-investigation"], in: app, directions: [.right])
        XCTAssertTrue(app.buttons["open-phone-lobby"].waitForExistence(timeout: 6))
        XCTAssertFalse(app.buttons["seats-2"].exists)
        screenshot("20-new-case", app)
        remote.press(.menu)
        app.terminate()

        let created: Create = try await request("/api/table/sessions", body: ["rules": ["minPlayers": 2, "maxPlayers": 10]])
        let code = created.table.code
        let path = "/api/table/sessions/\(code)"
        let names = ["Alexandra", "Bartholomew", "Constance", "Reginald", "Genevieve",
                     "Wilhelmina", "Algernon", "Persephone", "Montgomery", "Rosalind"]
        var seats: [Join] = []
        for (index, name) in names.enumerated() {
            seats.append(try await request(path + "/join", body: ["name": name, "suspectId": String(format: "S%02d", index + 1)]))
        }
        app = XCUIApplication()
        app.launchArguments = ["-ClueServer", origin.absoluteString, "-ClueResumeCode", code]
        app.launchEnvironment["CLUE_TEST_HOST_TOKEN"] = created.hostToken
        app.launch()
        select(app.buttons["resume-case"], in: app, directions: [.left])
        XCTAssertTrue(app.buttons["prepare-case"].waitForExistence(timeout: 12))
        for name in names { assertOnScreen(app.staticTexts[name], app) }
        assertOnScreen(app.buttons["prepare-case"], app)
        screenshot("21-lobby-10-players", app)

        // The opening reads in the built-in voice while the music ducks beneath it.
        select(app.buttons["prepare-case"], in: app, directions: [.down])
        XCTAssertTrue(app.buttons["begin-investigation"].waitForExistence(timeout: 8))
        remote.press(.playPause)
        expect(status, contains: "music=ducked narration=speaking voice=system")
        remote.press(.playPause)
        expect(status, contains: "music=playing narration=paused")

        let generated: ScenarioResponse = try await request("/api/scenarios/generate", body: ["themeId": "DEV01"])
        let dealt: Snapshot = try await request(path + "/deal", token: created.hostToken, body: [
            "solution": generated.scenario.solution,
            "butlerClues": generated.scenario.clues.filter { $0.type == "butler" }.prefix(10).map(\.text),
            "inspectorNotes": (generated.scenario.inspectorNotes ?? []).prefix(2).map(\.text),
        ])
        XCTAssertEqual(dealt.table.evidence.count, 8)
        XCTAssertTrue(app.staticTexts["turn-status"].waitForExistence(timeout: 12))
        if app.staticTexts["NOW FACE UP FOR EVERYONE"].waitForExistence(timeout: 3) {
            try? await Task.sleep(for: .milliseconds(1600))
            screenshot("22-deal-8-leftovers", app)
            if app.staticTexts["NOW FACE UP FOR EVERYONE"].exists { remote.press(.menu) }
        }
        try? await Task.sleep(for: .milliseconds(500))
        for index in 1...10 { assertOnScreen(app.staticTexts[String(format: "order-S%02d", index)], app) }
        assertOnScreen(app.otherElements["evidence-room-panel"], app)
        screenshot("23-board-10-players", app)

        // Ashe: the announcement holds the music; with no voice key the TV falls back to its own voice.
        let startId = try XCTUnwrap(dealt.table.turn?.playerId)
        let first = try XCTUnwrap(seats.first { $0.me.playerId == startId })
        _ = try await command(path, "move", 1, first, ["roomId": "L03"])
        try? await Task.sleep(for: .seconds(5))
        _ = try await command(path, "summon-butler", 1, first)
        let testimonyDetail = app.staticTexts["moment-detail"]
        XCTAssertTrue(testimonyDetail.waitForExistence(timeout: 10))
        XCTAssertFalse(app.buttons["continue-moment"].exists)
        expect(status, contains: "music=paused")
        remote.press(.playPause)
        expect(status, contains: "narration=speaking voice=system")
        XCTAssertTrue(testimonyDetail.waitForNonExistence(timeout: 15))
        expect(status, contains: "music=playing narration=idle")

        // Inspector Brown with all ten detectives asked: the banner and turn order stay on screen.
        let _: Snapshot = try await request(path + "/interruption", token: created.hostToken, body: [
            "interruption": ["type": "turn_in_card", "interruptionCount": 1,
                             "message": InspectorText.mostCards],
        ])
        XCTAssertTrue(app.staticTexts["moment-detail"].waitForExistence(timeout: 8))
        await continueMoment(in: app)
        XCTAssertTrue(app.staticTexts["inspector-turn-in-message"].waitForExistence(timeout: 8))
        expect(status, contains: "music=paused")
        assertOnScreen(app.staticTexts["order-S10"], app)
        assertOnScreen(app.otherElements["evidence-room-panel"], app)
        screenshot("24-turn-in-10-players", app)

        // The speaker button switches the music off and the choice is kept.
        remote.press(.menu)
        XCTAssertTrue(app.buttons["open-settings"].waitForExistence(timeout: 8))
        select(app.buttons["open-settings"], in: app, directions: [.up, .right])
        let toggle = app.buttons["music-setting"]
        XCTAssertTrue(toggle.waitForExistence(timeout: 6))
        select(toggle, in: app, directions: [.down, .down])
        expect(status, contains: "music=off")
        screenshot("25-settings-music-off", app)
        remote.press(.select)
        expect(status, contains: "music=playing")
    }

    func testPopupsServerQueueAndUnsolvedEnding() async throws {
        continueAfterFailure = false
        let created: Create = try await request("/api/table/sessions", body: [
            "rules": [
                "minPlayers": 2,
                "maxPlayers": 2,
                "wrongAccusation": "retire",
                "turnMode": "flexible",
                "startingSeat": "first",
            ],
        ])
        let code = created.table.code
        let path = "/api/table/sessions/\(code)"

        let alice: Join = try await request(path + "/join", body: ["name": "Alice", "suspectId": "S01"])
        let basil: Join = try await request(path + "/join", body: ["name": "Basil", "suspectId": "S02"])
        let generated: ScenarioResponse = try await request("/api/scenarios/generate", body: ["themeId": "DEV01"])
        let dealt: Snapshot = try await request(path + "/deal", token: created.hostToken, body: [
            "solution": generated.scenario.solution,
            "butlerClues": generated.scenario.clues.filter { $0.type == "butler" }.prefix(4).map(\.text),
            "inspectorNotes": (generated.scenario.inspectorNotes ?? []).prefix(2).map(\.text),
            "butlerOnTurn": 1,
        ])
        XCTAssertEqual(dealt.table.status, "active")

        let app = XCUIApplication()
        app.launchArguments = ["-ClueServer", origin.absoluteString, "-ClueResumeCode", code]
        app.launchEnvironment["CLUE_TEST_HOST_TOKEN"] = created.hostToken
        app.launch()
        select(app.buttons["resume-case"], in: app, directions: [.left])
        XCTAssertTrue(app.staticTexts["turn-status"].waitForExistence(timeout: 12))
        if app.staticTexts["NOW FACE UP FOR EVERYONE"].waitForExistence(timeout: 3) {
            remote.press(.menu)
        }

        // Item 81: Ashe advances automatically while the case clock keeps running.
        let afterButler = try await command(path, "summon-butler", 1, alice)
        XCTAssertEqual(afterButler.table.moments?.first?.kind, "butler")
        XCTAssertEqual(afterButler.table.clockPaused, false)
        let detail = app.staticTexts["moment-detail"]
        XCTAssertTrue(detail.waitForExistence(timeout: 8))
        XCTAssertFalse(app.buttons["continue-moment"].exists)
        XCTAssertFalse(app.descendants(matching: .any)["clock-paused-indicator"].firstMatch.exists)
        screenshot("26a-popup-timed", app)
        XCTAssertTrue(detail.waitForNonExistence(timeout: 15))

        // Item 75: Retiring every detective without solving shows Case Closed + all 4 solution cards on Apple TV.
        _ = try await command(path, "end-turn", 1, alice)
        let wrongCards = ["suspectId": "S01", "itemId": "I01", "locationId": "L01", "timeId": "T01"]
        let basilWrong = try await command(path, "accuse", 2, basil, ["cards": wrongCards])
        XCTAssertEqual(basilWrong.table.status, "active")
        waitForTimedMoment(in: app)

        let aliceWrong = try await command(path, "accuse", 3, alice, ["cards": wrongCards])
        XCTAssertEqual(aliceWrong.table.status, "finished")
        XCTAssertNil(aliceWrong.table.winnerPlayerId)
        XCTAssertEqual(aliceWrong.table.revealedSolution, generated.scenario.solution)

        XCTAssertTrue(app.staticTexts["CASE CLOSED"].waitForExistence(timeout: 8),
                      "Unsolved ending must show Case Closed on Apple TV (Item 75)")
        let unsolvedBanner = app.descendants(matching: .any)["unsolved-banner"].firstMatch
        XCTAssertTrue(unsolvedBanner.waitForExistence(timeout: 6))
        assertOnScreen(unsolvedBanner, app)

        let fields = ["suspectId", "itemId", "locationId", "timeId"]
        let revealButtons = fields.map { app.buttons["reveal-\($0)"] }
        XCTAssertTrue(revealButtons[0].waitForExistence(timeout: 6))
        XCTAssertTrue(revealButtons[0].hasFocus, "Default focus on unsolved Case Closed must land on WHO card")
        select(revealButtons[0], in: app)
        for index in 1..<revealButtons.count {
            remote.press(.right)
            XCTAssertTrue(revealButtons[index].hasFocus)
            remote.press(.select)
        }
        for button in revealButtons { assertOnScreen(button, app) }
        XCTAssertTrue(app.staticTexts["case-closing-text"].waitForExistence(timeout: 6))
        screenshot("26b-unsolved-case-closed", app)
    }

    private func waitForTimedMoment(in app: XCUIApplication, file: StaticString = #filePath, line: UInt = #line) {
        let detail = app.staticTexts["moment-detail"]
        XCTAssertTrue(detail.waitForExistence(timeout: 12), file: file, line: line)
        XCTAssertFalse(app.buttons["continue-moment"].exists, file: file, line: line)
        XCTAssertTrue(detail.waitForNonExistence(timeout: 25), file: file, line: line)
    }

    private func continueMoment(in app: XCUIApplication, directions: [XCUIRemote.Button] = [],
                                file: StaticString = #filePath, line: UInt = #line) async {
        let button = app.buttons["continue-moment"]
        XCTAssertTrue(button.waitForExistence(timeout: 8), "Expected Continue button on pop-up", file: file, line: line)
        let detail = app.staticTexts["moment-detail"]
        let previousText = detail.exists ? detail.label : nil
        select(button, in: app, directions: directions)
        let deadline = Date.now.addingTimeInterval(8)
        while Date.now < deadline {
            if !button.exists { return }
            if let previousText, detail.exists, detail.label != previousText { return }
            try? await Task.sleep(for: .milliseconds(150))
        }
        XCTFail("Pop-up did not advance after pressing Continue", file: file, line: line)
    }

    private enum InspectorText {
        static let mostCards = "Inspector Brown interrupts Developer Test Case. The player with the most cards must turn in one card face up in the Evidence Room. If two or more players are tied for the most cards, each tied player must turn in one card. If you have no cards left, you are eliminated."
    }

    private func expect(_ element: XCUIElement, contains text: String, file: StaticString = #filePath, line: UInt = #line) {
        let found = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label CONTAINS %@", text), object: element)
        XCTAssertEqual(XCTWaiter.wait(for: [found], timeout: 10), .completed,
                       "Expected \(text); got \(element.exists ? element.label : "nothing")", file: file, line: line)
    }

    private func assertOnScreen(_ element: XCUIElement, _ app: XCUIApplication, file: StaticString = #filePath, line: UInt = #line) {
        XCTAssertTrue(element.waitForExistence(timeout: 6), file: file, line: line)
        XCTAssertTrue(app.windows.firstMatch.frame.contains(element.frame),
                      "\(element.identifier) \(element.label) is clipped: \(element.frame)", file: file, line: line)
    }

    /// Opt-in visual soak: resumes a live table that a script is playing and saves a frame every few
    /// seconds. Skipped unless TEST_RUNNER_CLUE_WATCH_CODE and TEST_RUNNER_CLUE_WATCH_DIR are set.
    func testWatchLiveTable() throws {
        let env = ProcessInfo.processInfo.environment
        guard let code = env["CLUE_WATCH_CODE"], let dir = env["CLUE_WATCH_DIR"] else {
            throw XCTSkip("Set CLUE_WATCH_CODE and CLUE_WATCH_DIR to watch a live table")
        }
        let server = env["CLUE_WATCH_ORIGIN"] ?? origin.absoluteString
        let seconds = Double(env["CLUE_WATCH_SECONDS"] ?? "600") ?? 600
        let every = Double(env["CLUE_WATCH_EVERY"] ?? "4") ?? 4
        let app = XCUIApplication()
        app.launchArguments = ["-ClueServer", server, "-ClueResumeCode", code]
        app.launch()
        select(app.buttons["resume-case"], in: app, directions: [.left])
        let started = Date()
        var frame = 0
        while Date().timeIntervalSince(started) < seconds {
            frame += 1
            let url = URL(fileURLWithPath: dir).appendingPathComponent(String(format: "tv-%04d.png", frame))
            try? XCUIScreen.main.screenshot().pngRepresentation.write(to: url)
            Thread.sleep(forTimeInterval: every)
        }
    }

    private func select(_ button: XCUIElement, in app: XCUIApplication, directions: [XCUIRemote.Button] = []) {
        XCTAssertTrue(button.waitForExistence(timeout: 8))
        for direction in directions where !button.hasFocus { remote.press(direction) }
        XCTAssertTrue(button.hasFocus, "Expected focus on \(button.identifier); focused control: \(app.buttons.allElementsBoundByIndex.first(where: \.hasFocus)?.label ?? "none")")
        remote.press(.select)
    }

    private func screenshot(_ name: String, _ app: XCUIApplication) {
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    private func command(_ path: String, _ action: String, _ turn: Int, _ seat: Join,
                         _ body: [String: Any] = [:]) async throws -> Snapshot {
        try await request(path + "/" + action, token: seat.playerToken,
                          body: body.merging(["turn": turn]) { _, latest in latest })
    }

    private func request<T: Decodable>(_ path: String, token: String? = nil, body: [String: Any]? = nil, base: URL? = nil, timeout: TimeInterval = 10) async throws -> T {
        var request = URLRequest(url: URL(string: path, relativeTo: base ?? origin)!.absoluteURL, timeoutInterval: timeout)
        if let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        if let body {
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        let (data, response) = try await URLSession.shared.data(for: request)
        let status = try XCTUnwrap(response as? HTTPURLResponse).statusCode
        guard (200..<300).contains(status) else {
            throw NSError(domain: path, code: status, userInfo: [NSLocalizedDescriptionKey: String(decoding: data, as: UTF8.self)])
        }
        return try JSONDecoder().decode(T.self, from: data)
    }
}

extension HostFlowTests {
    /// Opt-in simulator matrix. The companion driver joins the two iOS simulators
    /// and the remaining headless browsers using the exact QR payload read here.
    func testMixedNativeAndWebPhones() async throws {
        struct DriverState: Decodable {
            let ok: Bool
            let state: String?
            let error: String?
        }

        let driver = URL(string: "http://127.0.0.1:5398")!
        guard let _: DriverState = try? await request("/health", base: driver) else {
            throw XCTSkip("Mixed-device simulator driver is not running")
        }
        continueAfterFailure = false
        for count in 3...5 {
            let app = XCUIApplication()
            app.launchArguments = ["-ClueServer", origin.absoluteString]
            app.launchEnvironment["CLUE_TEST_CLOCK_AGE"] = "60"
            app.launch()
            select(app.buttons["new-investigation"], in: app, directions: [.right])
            select(app.buttons["open-phone-lobby"], in: app, directions: [.down, .right])
            let qrElement = app.descendants(matching: .any)["lobby-qr"].firstMatch
            XCTAssertTrue(qrElement.waitForExistence(timeout: 8))
            let qr = try XCTUnwrap(qrElement.value as? String)
            let code = app.staticTexts["join-code"].label
            XCTAssertTrue(qr.hasSuffix("/#/table/join/\(code)"))
            XCTAssertFalse(qr.contains("127.0.0.1"))
            screenshot("tvos-\(count)-lobby-qr", app)

            let _: DriverState = try await request("/join", body: ["qr": qr, "count": count], base: driver, timeout: 90)
            select(app.buttons["prepare-case"], in: app, directions: [.down])
            select(app.buttons["begin-investigation"], in: app, directions: [.down])
            let path = "/game/\(code)"
            let _: DriverState = try await request(path + "/play", body: [:], base: driver)

            let inspector = app.staticTexts["inspector-turn-in-message"]
            XCTAssertTrue(inspector.waitForExistence(timeout: 20))
            XCTAssertTrue(inspector.label.contains("most cards"))
            screenshot("tvos-\(count)-inspector-turn-in", app)
            let _: DriverState = try await request(path + "/inspector", body: [:], base: driver)
            try await waitForDriver("revealed", at: path, driver: driver)
            let publicReveal = app.staticTexts["TURNED IN FOR INSPECTOR BROWN"]
            XCTAssertTrue(publicReveal.waitForExistence(timeout: 12))
            screenshot("tvos-\(count)-inspector-reveal", app)
            let _: DriverState = try await request(path + "/reveal", body: [:], base: driver)

            try await waitForDriver("moving", at: path, driver: driver)
            XCTAssertTrue(app.staticTexts["Evidence Room → Hall"].waitForExistence(timeout: 6))
            screenshot("tvos-\(count)-movement-cutscene", app)
            let _: DriverState = try await request(path + "/move", body: [:], base: driver)

            try await waitForDriver("won", at: path, driver: driver)
            XCTAssertTrue(app.staticTexts["CASE CLOSED"].waitForExistence(timeout: 10))
            screenshot("tvos-\(count)-case-closed", app)
            let _: DriverState = try await request(path + "/close", body: [:], base: driver)
            app.terminate()
        }

        func waitForDriver(_ wanted: String, at path: String, driver: URL) async throws {
            let deadline = Date.now.addingTimeInterval(100)
            while .now < deadline {
                let current: DriverState = try await request(path, base: driver)
                if let error = current.error {
                    throw NSError(domain: "Mixed simulator driver", code: 1,
                                  userInfo: [NSLocalizedDescriptionKey: error])
                }
                if current.state == wanted { return }
                try await Task.sleep(for: .milliseconds(150))
            }
            XCTFail("Mixed simulator driver did not reach \(wanted)")
        }
    }
}
