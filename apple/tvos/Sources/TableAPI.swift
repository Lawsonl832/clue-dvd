import Darwin
import Foundation

enum LocalNetwork {
    static func isLoopbackHost(_ host: String) -> Bool {
        let h = host.lowercased().trimmingCharacters(in: CharacterSet(charactersIn: "[]"))
        return h == "localhost" || h == "::1" || h == "0.0.0.0" || h == "127.0.0.1" || h.hasPrefix("127.")
    }

    static func isLocalHost(_ host: String) -> Bool {
        let h = host.lowercased().trimmingCharacters(in: CharacterSet(charactersIn: "[]"))
        if isLoopbackHost(h) || h.hasSuffix(".local") || !h.contains(".") { return true }
        let octets = h.split(separator: ".")
        return octets.count == 4 && octets.allSatisfy { UInt8($0) != nil }
    }

    /// Best reachable IPv4 LAN address on this device/Mac (e.g., `192.168.0.243`),
    /// preferring Wi-Fi/Ethernet (`en*`) RFC-1918 private addresses over VPN tunnels (`utun*`).
    static func lanIPv4Address() -> String? {
        var ifaddr: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&ifaddr) == 0, let first = ifaddr else { return nil }
        defer { freeifaddrs(ifaddr) }

        var candidates: [(priority: Int, ip: String)] = []
        var cursor: UnsafeMutablePointer<ifaddrs>? = first
        while let current = cursor {
            defer { cursor = current.pointee.ifa_next }
            let flags = Int32(current.pointee.ifa_flags)
            guard (flags & IFF_UP) != 0,
                  (flags & IFF_RUNNING) != 0,
                  (flags & IFF_LOOPBACK) == 0,
                  let addr = current.pointee.ifa_addr,
                  addr.pointee.sa_family == UInt8(AF_INET) else { continue }

            var hostBuffer = [CChar](repeating: 0, count: Int(NI_MAXHOST))
            let status = getnameinfo(
                addr,
                socklen_t(addr.pointee.sa_len),
                &hostBuffer,
                socklen_t(hostBuffer.count),
                nil,
                0,
                NI_NUMERICHOST
            )
            guard status == 0 else { continue }
            let ip = String(cString: hostBuffer)
            guard !ip.isEmpty, !ip.hasPrefix("127."), !ip.hasPrefix("169.254.") else { continue }

            let name = String(cString: current.pointee.ifa_name)
            let isEthernetOrWiFi = name.hasPrefix("en")
            let isRFC1918 = ip.hasPrefix("192.168.") || ip.hasPrefix("10.") || is172Private(ip)
            let isCGNAT = is100CGNAT(ip)

            let priority: Int
            if isEthernetOrWiFi && isRFC1918 { priority = 0 }
            else if isRFC1918 { priority = 1 }
            else if isEthernetOrWiFi && !isCGNAT { priority = 2 }
            else if !isCGNAT { priority = 3 }
            else { priority = 4 }
            candidates.append((priority, ip))
        }
        return candidates.min(by: { $0.priority < $1.priority })?.ip
    }

    private static func is172Private(_ ip: String) -> Bool {
        let parts = ip.split(separator: ".")
        guard parts.count == 4, parts[0] == "172", let second = Int(parts[1]) else { return false }
        return (16...31).contains(second)
    }

    private static func is100CGNAT(_ ip: String) -> Bool {
        let parts = ip.split(separator: ".")
        guard parts.count == 4, parts[0] == "100", let second = Int(parts[1]) else { return false }
        return (64...127).contains(second)
    }
}

struct PublicTable: Decodable {
    enum Status: String, Decodable { case lobby, active, finished, closed }

    struct Rules: Decodable {
        let minPlayers: Int
        let maxPlayers: Int
        let secretPassages: Bool
        let wrongAccusation: String?
    }

    struct Player: Decodable, Identifiable {
        let id: String
        let name: String
        let suspectId: String
        let retired: Bool
        let bot: Bool?

        var isBot: Bool { bot == true }
    }

    struct Turn: Decodable {
        enum Phase: String, Decodable { case move, action, disprove, observation, surrender, complete }

        let number: Int
        let playerId: String
        let phase: Phase
    }

    struct Suggestion: Decodable {
        enum Status: String, Decodable { case awaitingDisproof = "awaiting-disproof", disproved, undisproved }

        let id: String
        let turn: Int?
        let playerId: String
        let cards: [String: String]
        let status: Status
        let responderId: String?
        let passedPlayerIds: [String]
    }

    struct DisproofStep: Decodable, Equatable, Identifiable {
        let suggestionId: String
        let index: Int
        let playerId: String
        let canDisprove: Bool

        var id: String { "\(suggestionId)-\(index)" }
    }

    struct Testimony: Decodable {
        let turn: Int
        let text: String
    }

    struct Accusation: Decodable {
        let playerId: String
        let turn: Int
        let correct: Bool
        let correctCount: Int?
    }

    struct PublicCard: Decodable, Hashable {
        let cardId: String
        let playerId: String?
    }

    struct PublicCardEvent: Decodable, Identifiable, Equatable {
        enum Kind: String, Decodable, Equatable {
            case dealLeftovers = "deal-leftovers"
            case surrender = "surrender"
            case longGameTurnIn = "long-game-turn-in"
            case passageDrop = "passage-drop"
            case legacyEvidence = "legacy-evidence"
            case unknown

            init(from decoder: Decoder) throws {
                let raw = try decoder.singleValueContainer().decode(String.self)
                self = Kind(rawValue: raw) ?? .unknown
            }
        }

        let id: String
        let turn: Int
        let type: Kind
        let cards: [PublicCard]
    }

    struct TurnInAnnouncement: Decodable, Identifiable, Equatable {
        let id: String
        let turn: Int
        let scope: Scope
        let message: String
        let interruptionCount: Int?
        let roomId: String?
        let playerIds: [String]?

        enum Scope: String, Decodable { case mostCards = "most-cards", everyone, location }
    }

    struct Announcement: Decodable, Identifiable, Equatable {
        let id: String
        let turn: Int
        let type: String
        let message: String
        let roomIds: [String]?
        let noteId: String?
        let affectedSuspects: [String]?
    }

    struct ServerMoment: Decodable, Identifiable, Equatable {
        enum Kind: String, Decodable, Equatable {
            case butler, announcement, inspector, suggestion, passage
            case turnIn = "turn-in"
            case accusation
            case search
            case unknown

            init(from decoder: Decoder) throws {
                let raw = try decoder.singleValueContainer().decode(String.self)
                self = Kind(rawValue: raw) ?? .unknown
            }
        }

        enum PassageOutcome: String, Decodable, Equatable {
            case clear
            case peek
            case droppedEvidence = "dropped-evidence"
            case foundItem = "found-item"
            case lost
            case unknown

            init(from decoder: Decoder) throws {
                let raw = try decoder.singleValueContainer().decode(String.self)
                self = PassageOutcome(rawValue: raw) ?? .unknown
            }
        }

        let id: String
        let kind: Kind
        let turn: Int
        let title: String
        let message: String
        let announcementType: String?
        let turnInId: String?
        let scope: TurnInAnnouncement.Scope?
        let playerId: String?
        let targetPlayerId: String?
        let outcome: PassageOutcome?
        let suspectId: String?
        let correctCount: Int?
        let surrenderCount: Int?
        let roomId: String?
        let playerIds: [String]?
        let expiresAt: Double?
        let durationMs: Double?
        // Item 173: Search the Room result.
        let sceneId: String?
        let correct: Bool?
        let question: String?
        let answer: String?
        let box: [Double]?
    }

    struct CaseSettings: Decodable, Equatable {
        struct Theme: Decodable, Equatable {
            let id: String
            let name: String
            let description: String?
        }

        let theme: Theme
        let difficulty: String
    }

    struct StartRequest: Decodable, Equatable {
        let playerId: String
        let themeId: String?
    }

    let code: String
    let status: Status
    let version: Int
    let rules: Rules
    let players: [Player]
    let leadPlayerId: String?
    let startRequest: StartRequest?
    let turnOrder: [String]?
    let positions: [String: String]
    let evidence: [String]
    let publicCardEvents: [PublicCardEvent]?
    let turnIn: TurnInAnnouncement?
    let lastTurnIn: TurnInAnnouncement?
    let turnInHistory: [TurnInAnnouncement]?
    let pantryCount: Int
    let butlerAvailable: Bool
    let lastButlerClue: Testimony?
    let butlerHistory: [Testimony]?
    let butlerClueCount: Int?
    let caseSettings: CaseSettings?
    let startedAt: Double?
    let nextInterruptionAt: Double?
    let lockedRooms: [String]?
    let announcements: [Announcement]?
    let moments: [ServerMoment]?
    let clockPaused: Bool?
    let inspectorNoteIds: [String]
    let itemRooms: [String]?
    /// Item 173: board rooms that hold a search this game.
    let searchRooms: [String]?
    /// Item 176: the latest trip into a secret passage (the walk-in plays once per id).
    let passageWalk: PassageWalk?
    struct PassageWalk: Decodable, Equatable { let id: String; let playerId: String; let turn: Int }
    let turn: Turn?
    let suggestion: Suggestion?
    let disproofSteps: [DisproofStep]?
    let currentDisproofStep: DisproofStep?
    let suggestionHistory: [Suggestion]?
    let lastAccusation: Accusation?
    let accusationHistory: [Accusation]?
    let winnerPlayerId: String?
    let revealedSolution: [String: String]?
    /// Item 172: Search the Room plays on the main screen (count in, then the room slides past).
    let search: Search?
    struct Search: Decodable, Equatable {
        let playerId: String
        let sceneId: String
        let countInMs: Double
        let lookMs: Double
        let startsInMs: Double
    }
    let opening: String?
    let closing: String?

    var activePlayer: Player? { players.first { $0.id == turn?.playerId } }
    var winner: Player? { players.first { $0.id == winnerPlayerId } }
    var hasServerClock: Bool { caseSettings != nil || startedAt != nil || nextInterruptionAt != nil }
    var serverMoments: [ServerMoment] { status == .active ? (moments ?? []) : [] }
    var isClockPaused: Bool { clockPaused == true || !serverMoments.isEmpty || turnIn != nil }

    var orderedPlayers: [Player] {
        guard let turnOrder, !turnOrder.isEmpty else { return players }
        let byId = Dictionary(uniqueKeysWithValues: players.map { ($0.id, $0) })
        var ordered = turnOrder.compactMap { byId[$0] }
        let seen = Set(ordered.map(\.id))
        ordered.append(contentsOf: players.filter { !seen.contains($0.id) })
        return ordered
    }

    /// Suggestion relevant to the live board: hides stale suggestions from earlier turns
    /// and clears suggestions once the table leaves active play.
    var activeSuggestion: Suggestion? {
        guard status == .active, let suggestion else { return nil }
        if suggestion.status == .awaitingDisproof { return suggestion }
        guard let suggestionTurn = suggestion.turn, let currentTurn = turn else {
            return suggestion
        }
        if suggestionTurn == currentTurn.number { return suggestion }
        if suggestionTurn == currentTurn.number - 1 && currentTurn.phase == .move { return suggestion }
        return nil
    }

    /// Announced paced disproof steps for the active suggestion (in clockwise order).
    var activeDisproofSteps: [DisproofStep] {
        guard let suggestion = activeSuggestion else { return [] }
        return (disproofSteps ?? []).filter { $0.suggestionId == suggestion.id }
    }

    /// Currently highlighted paced disproof step while the server is stepping around the table.
    var activeDisproofStep: DisproofStep? {
        guard let suggestion = activeSuggestion,
              let step = currentDisproofStep,
              step.suggestionId == suggestion.id else { return nil }
        return step
    }

    /// Disproof step held on screen: follows server pacing and keeps the positive
    /// "<X> can prove <Y> wrong" beat visible until the private card is sent (Item 98).
    var visibleDisproofStep: DisproofStep? {
        if let step = activeDisproofStep { return step }
        guard let suggestion = activeSuggestion,
              suggestion.status == .awaitingDisproof,
              let responderId = suggestion.responderId else { return nil }
        return activeDisproofSteps.last(where: { $0.canDisprove })
            ?? DisproofStep(suggestionId: suggestion.id, index: activeDisproofSteps.count, playerId: responderId, canDisprove: true)
    }

    /// Persistent public reveals, synthesizing a legacy group for older snapshots without `publicCardEvents`.
    var resolvedPublicCardEvents: [PublicCardEvent] {
        if let publicCardEvents { return publicCardEvents }
        guard !evidence.isEmpty else { return [] }
        return [
            PublicCardEvent(
                id: "evidence",
                turn: 0,
                type: .legacyEvidence,
                cards: evidence.map { PublicCard(cardId: $0, playerId: nil) }
            ),
        ]
    }

    var totalPublicCardCount: Int {
        resolvedPublicCardEvents.reduce(0) { $0 + $1.cards.count }
    }

    func playerName(_ id: String?) -> String {
        players.first { $0.id == id }?.name ?? "A detective"
    }

    func optionalPlayerName(_ id: String?) -> String? {
        guard let id else { return nil }
        return players.first { $0.id == id }?.name
    }

    func caption(for event: PublicCardEvent) -> String {
        switch event.type {
        case .dealLeftovers:
            return "Left over from the deal"
        case .surrender:
            var seen: Set<String> = []
            let names = event.cards.compactMap { optionalPlayerName($0.playerId) }.filter { seen.insert($0).inserted }
            return "Surrendered by \(names.isEmpty ? "a detective" : names.joined(separator: ", "))"
        case .longGameTurnIn:
            return "Turned in for Inspector Brown"
        case .passageDrop:
            var seen: Set<String> = []
            let names = event.cards.compactMap { optionalPlayerName($0.playerId) }.filter { seen.insert($0).inserted }
            return "Dropped in the secret passage by \(names.isEmpty ? "a detective" : names.joined(separator: ", "))"
        case .legacyEvidence, .unknown:
            return "In the Evidence Room"
        }
    }
}

struct BoardMove: Decodable, Equatable {
    let type: String?
    let version: Int
    let turn: Int?
    let playerId: String?
    let suspectId: String
    let fromRoomId: String
    let toRoomId: String
    let via: String

    var secret: Bool { via == "secret-passage" }
}

struct TableEnvelope: Decodable {
    enum CodingKeys: String, CodingKey { case type, table, hostToken, event, me }
    private struct EventHeader: Decodable { let type: String? }

    let type: String?
    let table: PublicTable?
    let hostToken: String?
    let event: BoardMove?

    init(from decoder: Decoder) throws {
        let fields = try decoder.container(keyedBy: CodingKeys.self)
        guard !fields.contains(.me) else { throw TableAPI.Problem.privateResponse }
        type = try fields.decodeIfPresent(String.self, forKey: .type)
        table = try fields.decodeIfPresent(PublicTable.self, forKey: .table)
        hostToken = try fields.decodeIfPresent(String.self, forKey: .hostToken)
        if fields.contains(.event), (try? fields.decodeNil(forKey: .event)) == false {
            if let header = try? fields.decode(EventHeader.self, forKey: .event), header.type == "move" {
                event = try? fields.decode(BoardMove.self, forKey: .event)
            } else {
                event = nil
            }
        } else {
            event = nil
        }
    }
}

struct TableAPI {
    enum Problem: LocalizedError {
        case invalidResponse, privateResponse, rejected(Int, String), disconnected

        var errorDescription: String? {
            switch self {
            case .invalidResponse: "The server returned an unexpected response."
            case .privateResponse: "The server returned a player response to the TV."
            case let .rejected(_, message): message
            case .disconnected: "The table stream disconnected."
            }
        }
    }

    let origin: URL
    private static let session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.urlCache = nil
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        return URLSession(configuration: config)
    }()

    static func normalizedOrigin(_ input: String) -> URL? {
        let address = input.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !address.isEmpty, !address.contains(" ") else { return nil }
        let value: String
        if address.contains("://") {
            value = address
        } else {
            let authority = address.prefix { $0 != "/" && $0 != "#" && $0 != "?" }
            let rawHost = authority.hasPrefix("[")
                ? String(authority.prefix { $0 != "]" })
                : String(authority.prefix { $0 != ":" })
            value = (LocalNetwork.isLocalHost(rawHost) ? "http://" : "https://") + address
        }
        guard var components = URLComponents(string: value),
              let host = components.host, !host.isEmpty,
              let scheme = components.scheme?.lowercased(), ["http", "https"].contains(scheme),
              components.user == nil, components.password == nil,
              components.path.isEmpty || components.path == "/",
              components.query == nil, components.fragment == nil else { return nil }
        components.scheme = scheme
        components.host = host.lowercased()
        components.path = ""
        return components.url
    }

    /// Resolves a phone-reachable origin for the lobby QR code.
    /// Never returns a loopback (`127.0.0.1` / `localhost` / `::1`) URL: when the TV talks to a local
    /// server on loopback, it substitutes the Mac/host's LAN IPv4 address so phones on Wi-Fi can join.
    static func reachableJoinOrigin(for origin: URL, override: String = "", lanIP: String? = nil) -> URL? {
        if let explicit = normalizedOrigin(override),
           let host = explicit.host, !LocalNetwork.isLoopbackHost(host) {
            return explicit
        }
        guard var components = URLComponents(url: origin, resolvingAgainstBaseURL: false),
              let host = components.host, !host.isEmpty else { return nil }
        if LocalNetwork.isLoopbackHost(host) {
            guard let resolved = lanIP ?? LocalNetwork.lanIPv4Address() else { return nil }
            components.host = resolved
        }
        components.path = ""
        components.query = nil
        components.fragment = nil
        return components.url
    }

    static func joinURL(for origin: URL, code: String, override: String = "", lanIP: String? = nil) -> URL? {
        guard let base = reachableJoinOrigin(for: origin, override: override, lanIP: lanIP),
              var link = URLComponents(url: base, resolvingAgainstBaseURL: false) else { return nil }
        link.path = "/"
        link.fragment = "/table/join/\(code.uppercased())"
        return link.url
    }

    func create() async throws -> TableEnvelope {
        try await request("/api/table/sessions", body: ["rules": ["minPlayers": 2, "maxPlayers": 10]])
    }

    func get(_ code: String, token: String? = nil) async throws -> TableEnvelope {
        try await request("/api/table/sessions/\(code)", token: token)
    }

    func start(_ code: String, token: String, theme: String) async throws -> TableEnvelope {
        try await request("/api/table/sessions/\(code)/start", body: ["themeId": theme], token: token, timeout: 900)
    }

    func rotateCode(_ code: String, token: String) async throws -> TableEnvelope {
        try await request("/api/table/sessions/\(code)/rotate-code", body: [:], token: token)
    }

    func addBot(_ code: String, token: String) async throws -> TableEnvelope {
        try await request("/api/table/sessions/\(code)/add-bot", body: [:], token: token)
    }

    func removeBot(_ code: String, token: String, playerId: String) async throws -> TableEnvelope {
        try await request("/api/table/sessions/\(code)/remove-bot", body: ["playerId": playerId], token: token)
    }

    func interruption(
        _ code: String, token: String, message: String, count: Int, nextAtMinutes: Int
    ) async throws -> TableEnvelope {
        try await request("/api/table/sessions/\(code)/interruption", body: [
            "interruption": [
                "type": "turn_in_card",
                "message": message,
                "interruptionCount": count,
                "nextAtMinutes": nextAtMinutes,
            ],
        ], token: token)
    }

    func continueMoment(_ code: String, token: String, momentId: String) async throws -> TableEnvelope {
        try await request("/api/table/sessions/\(code)/continue-moment", body: ["momentId": momentId], token: token)
    }

    func close(_ code: String, token: String) async throws -> TableEnvelope {
        try await request("/api/table/sessions/\(code)/close", body: [:], token: token)
    }

    func socket(_ code: String) -> URLSessionWebSocketTask {
        var address = URLComponents(url: origin, resolvingAgainstBaseURL: false)!
        address.scheme = address.scheme == "https" ? "wss" : "ws"
        address.path = "/api/table/sessions/\(code)/ws"
        return Self.session.webSocketTask(with: address.url!)
    }

    /// Server voice for Ashe ("butler") or Inspector Brown. Throws when no voice key is configured.
    func speech(_ text: String, role: String, code: String, token: String) async throws -> Data {
        var request = URLRequest(url: URL(string: "/api/tts", relativeTo: origin)!.absoluteURL, timeoutInterval: 12)
        request.httpMethod = "POST"
        request.httpBody = try JSONSerialization.data(withJSONObject: ["text": text, "role": role, "code": code])
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        let (data, response) = try await Self.session.data(for: request)
        guard let response = response as? HTTPURLResponse, (200..<300).contains(response.statusCode),
              response.mimeType?.hasPrefix("audio/") == true else { throw Problem.invalidResponse }
        return data
    }

    private struct Failure: Decodable { let error: String }

    private func request<T: Decodable>(
        _ path: String, body: [String: Any]? = nil, token: String? = nil, timeout: TimeInterval = 15
    ) async throws -> T {
        let url = URL(string: path, relativeTo: origin)!.absoluteURL
        var request = URLRequest(url: url, timeoutInterval: timeout)
        if let body {
            request.httpMethod = "POST"
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        if let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        let (data, response) = try await Self.session.data(for: request)
        guard let response = response as? HTTPURLResponse else { throw Problem.invalidResponse }
        guard (200..<300).contains(response.statusCode) else {
            let error = try? JSONDecoder().decode(Failure.self, from: data)
            throw Problem.rejected(response.statusCode, error?.error ?? "Table request failed (\(response.statusCode)).")
        }
        return try JSONDecoder().decode(T.self, from: data)
    }
}
