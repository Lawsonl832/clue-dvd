import Foundation
import Network
import Observation
import Security
import UIKit

enum CaseTheme: String, CaseIterable, Identifiable {
    case developer = "DEV01", generated = "AI01"

    var id: String { rawValue }
    var title: String { self == .developer ? "Developer Test Case" : "AI Mystery" }
}

/// Exact port of the existing Inspector Brown `turn_in_card` interruption routine from
/// `src/client/hooks/useGameStore.ts` and `src/client/table/useInspectorSchedule.ts`.
enum InspectorSchedule {
    struct Pending: Codable, Equatable {
        let message: String
        let interruptionCount: Int
        let nextAtMinutes: Int
    }

    struct Clock: Codable, Equatable {
        let startedAt: Date
        var count: Int
        var pending: Pending?
    }

    static func nextMinute(after interruptionCount: Int) -> Int {
        if interruptionCount <= 0 { return 60 }
        if interruptionCount == 1 { return 70 }
        if interruptionCount == 2 { return 80 }
        return 80 + 7 * (interruptionCount - 2)
    }

    static func buildMessage(themeName: String?, priorCount: Int) -> String {
        let trimmed = themeName?.trimmingCharacters(in: .whitespacesAndNewlines)
        let theme = (trimmed?.isEmpty == false ? trimmed : nil) ?? "the evening"
        let intros = [
            "Inspector Brown interrupts \(theme).",
            "A firm knock interrupts \(theme).",
            "Inspector Brown calls a halt to \(theme).",
        ]
        let intro = intros.randomElement() ?? intros[0]
        if priorCount == 0 {
            return "\(intro) The player with the most cards must turn in one card face up in the Evidence Room. If two or more players are tied for the most cards, each tied player must turn in one card. If you have no cards left, you are eliminated."
        }
        return "\(intro) Each player must turn in one card face up in the Evidence Room. If you have no cards left, you are eliminated."
    }
}

struct HostSession: Codable, Equatable {
    let origin: URL
    let code: String
    let theme: String

    var title: String { CaseTheme(rawValue: theme)?.title ?? "Tudor Mansion" }
    var storageKey: String { origin.absoluteString + "/" + code }

    private func keychainQuery(_ purpose: String) -> [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "com.lawsonlee.clue.tv-\(purpose)",
            kSecAttrAccount as String: storageKey,
        ]
    }

    func save(_ value: String, as purpose: String) throws {
        let query = keychainQuery(purpose)
        let data = Data(value.utf8)
        let status = SecItemAdd(query.merging([
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]) { _, new in new } as CFDictionary, nil)
        if status == errSecDuplicateItem {
            let update = [kSecValueData as String: data] as CFDictionary
            let updated = SecItemUpdate(query as CFDictionary, update)
            if updated == errSecSuccess { return }
        }
        guard status == errSecSuccess else {
            throw CocoaError(.fileWriteUnknown, userInfo: [
                NSLocalizedDescriptionKey: "The TV could not save the case in Keychain (\(status)).",
            ])
        }
    }

    func read(_ purpose: String) -> String? {
        let query = keychainQuery(purpose).merging([kSecReturnData as String: true]) { _, new in new }
        var result: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
              let data = result as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }
}

/// Item 186 (owner): Inspector Brown's and Ashe's pictures rotate through the painted set, stable per moment.
enum CharacterArt {
    static let inspector = ["Inspector Brown", "Inspector Calling", "Inspector Brown 2", "Inspector Brown 3"]
    static let butler = ["Butler Clue", "Butler Image", "Butler Image 2"]
    static func pick(_ set: [String], _ seed: String) -> String {
        var hash: UInt32 = 2166136261
        for unit in seed.unicodeScalars { hash = (hash ^ unit.value) &* 16777619 }
        return set[Int(hash % UInt32(set.count))]
    }
}

struct PublicMoment: Identifiable {
    enum Tone { case gold, alert, violet }
    enum Kind { case move, suggestion, butler, inspector, accusation, evidence, opening, turnIn, passage, search }
    /// Item 173: room, proof box [x, y, w, h], verdict, question and answer of a Search the Room result.
    var search: (sceneId: String, box: [Double], correct: Bool, question: String, answer: String)? = nil

    let id: String
    let title: String
    let detail: String
    let icon: String
    var art: String? = nil
    var tone: Tone = .gold
    var turn: Int? = nil
    var kind: Kind = .inspector
    var suspectId: String? = nil
    var playerName: String? = nil
    var targetSuspectId: String? = nil
    var targetPlayerName: String? = nil
    var passageOutcome: PublicTable.ServerMoment.PassageOutcome? = nil
    var leadQuote: String? = nil
    var cardIds: [String] = []
    var correctCount: Int? = nil
    var disprovedPrivately: Bool = false
    var scopeLabel: String? = nil
    var footerNote: String? = nil
    var roomId: String? = nil
    /// Item 184: the detectives a room summons calls on.
    var summonedNames: [String] = []
    var expiresAt: Date? = nil
    var readingDuration: TimeInterval? = nil

    var requiresContinue: Bool { kind == .turnIn || kind == .accusation }  // item 150: verdict waits for Continue

    /// Whose server voice reads this announcement.
    var voice: TableAudio.Role? {
        switch art {
        case "Butler Image", "Butler Image 2", "Butler Clue": .butler
        case "Inspector screen", "Inspector Brown", "Inspector Calling": .inspector
        default: nil
        }
    }
}

@Observable @MainActor final class HostModel {
    /// Used until another address is saved in Settings: the online test server.
    static let defaultServer = "https://clue-digital-test.lawsonsfixandfinish.workers.dev"

    private let preferences = UserDefaults.standard
    private(set) var server = ""
    private(set) var joinAddress = ""
    private(set) var detectedLANIP: String?
    private(set) var networkAvailable = true
    private(set) var connectionTerminated = false
    private(set) var followGeneration = 0
    private(set) var saved: HostSession?
    private(set) var session: HostSession?
    private(set) var table: PublicTable?
    /// Item 151: a solved case holds the board until the accuser's phone reveal has played, then every screen opens the envelope.
    static let solvedHold: TimeInterval = 4.6 + 4 * 0.38 + 1.5
    private(set) var solvedHoldUntil: Date?
    private(set) var solvedTick = 0
    private(set) var envelopeFinished = false
    func finishEnvelope() { envelopeFinished = true }
    private(set) var showingSetup = false
    var closing: String? {
        #if DEBUG && targetEnvironment(simulator)
        if let test = ProcessInfo.processInfo.environment["CLUE_TEST_CLOSING"], !test.isEmpty, table?.winnerPlayerId != nil { return test }
        #endif
        return table?.closing ?? session?.read("ending")
    }
    private(set) var move: BoardMove?
    private(set) var lastMove: BoardMove?
    private var publicReveals: [PublicTable.PublicCardEvent] = []
    var activePublicReveal: PublicTable.PublicCardEvent? { publicReveals.first }
    var pendingPublicRevealIDs: Set<String> { Set(publicReveals.map(\.id)) }
    var moments: [PublicMoment] {
        guard let table else { return [] }
        return table.serverMoments.map { Self.mapServerMoment($0, table: table) }
    }
    private(set) var continuingMomentId: String?
    private(set) var history: [PublicMoment] = []
    private(set) var online = false
    private(set) var busy = false
    var error: String?

    private var seenPublicCardEventIDs: Set<String> = []
    private var hasPublicEventBaseline = false
    private var seenAnnouncementIDs: Set<String> = []
    private var hasAnnouncementBaseline = false
    private var scheduleTask: Task<Void, Never>?
    private var activeSocket: URLSessionWebSocketTask?
    private var retrySleepTask: Task<Void, Never>?
    private let pathMonitor = NWPathMonitor()
    private let monitorQueue = DispatchQueue(label: "com.lawsonlee.clue.tv.network")
    private var lifecycleTokens: [NSObjectProtocol] = []

    var joinURL: URL? {
        guard let session else { return nil }
        return TableAPI.joinURL(for: session.origin, code: table?.code ?? session.code, override: joinAddress, lanIP: detectedLANIP)
    }

    var resolvedPhoneOriginPreview: String? {
        guard let origin = TableAPI.normalizedOrigin(server) else { return nil }
        return TableAPI.reachableJoinOrigin(for: origin, override: joinAddress, lanIP: detectedLANIP)?.absoluteString
    }

    var connectionBannerText: String? {
        guard session != nil, !connectionTerminated else { return nil }
        if !networkAvailable {
            return "No network connection — waiting for Wi-Fi to return…"
        }
        if !online {
            return table == nil
                ? "Connecting to the table…"
                : "Connection interrupted — reconnecting to the live table…"
        }
        return nil
    }

    init() {
        server = preferences.string(forKey: "ClueServer") ?? Self.defaultServer
        joinAddress = preferences.string(forKey: "ClueJoinAddress") ?? ""
        detectedLANIP = LocalNetwork.lanIPv4Address()
        if let code = preferences.string(forKey: "ClueResumeCode"),
           !code.isEmpty,
           let origin = TableAPI.normalizedOrigin(server) {
            saved = HostSession(origin: origin, code: code, theme: CaseTheme.developer.rawValue)
        } else if let data = preferences.data(forKey: "ClueLastHost") {
            saved = try? JSONDecoder().decode(HostSession.self, from: data)
        }
        startNetworkMonitor()
        startLifecycleObservers()
        #if DEBUG && targetEnvironment(simulator)
        // Test hook: open the resume case straight away (screenshots of end screens without a remote).
        if ProcessInfo.processInfo.environment["CLUE_TEST_AUTORESUME"] == "1", saved != nil { resume() }
        #endif
    }

    private func startLifecycleObservers() {
        let center = NotificationCenter.default
        let bg = center.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor [weak self] in self?.handleBackground() }
        }
        let willFg = center.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor [weak self] in self?.handleForeground() }
        }
        let active = center.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor [weak self] in self?.handleForeground() }
        }
        lifecycleTokens = [bg, willFg, active]
    }

    private func abortActiveSocket() {
        if let socket = activeSocket {
            (socket as URLSessionTask).cancel()
            activeSocket = nil
        }
    }

    private func startNetworkMonitor() {
        pathMonitor.pathUpdateHandler = { [weak self] path in
            let satisfied = path.status == .satisfied
            let lanIP = LocalNetwork.lanIPv4Address()
            Task { @MainActor [weak self] in
                guard let self else { return }
                let wasAvailable = self.networkAvailable
                self.networkAvailable = satisfied
                self.detectedLANIP = lanIP
                if !satisfied {
                    self.online = false
                    self.abortActiveSocket()
                } else if !wasAvailable {
                    self.wakeReconnect()
                }
            }
        }
        pathMonitor.start(queue: monitorQueue)
    }

    func saveSettings(server: String, joinAddress: String) -> String? {
        guard let origin = TableAPI.normalizedOrigin(server) else {
            return "Enter an HTTP or HTTPS server address, with no path."
        }
        let join = joinAddress.trimmingCharacters(in: .whitespacesAndNewlines)
        var cleanJoin = ""
        if !join.isEmpty {
            guard let parsedJoin = TableAPI.normalizedOrigin(join) else {
                return "Enter an HTTP or HTTPS phone address, or leave it blank."
            }
            if let host = parsedJoin.host, LocalNetwork.isLoopbackHost(host) {
                return "Phone address cannot be localhost or 127.0.0.1. Enter your LAN IP or public URL."
            }
            cleanJoin = parsedJoin.absoluteString
        }
        self.server = origin.absoluteString
        self.joinAddress = cleanJoin
        self.detectedLANIP = LocalNetwork.lanIPv4Address()
        preferences.set(self.server, forKey: "ClueServer")
        preferences.set(self.joinAddress, forKey: "ClueJoinAddress")
        return nil
    }

    func create(theme: CaseTheme) async {
        guard !busy, let origin = TableAPI.normalizedOrigin(server) else { return }
        error = nil
        busy = true
        defer { busy = false }
        do {
            let response = try await TableAPI(origin: origin).create()
            guard let table = response.table, let token = response.hostToken else { throw TableAPI.Problem.invalidResponse }
            let new = HostSession(origin: origin, code: table.code, theme: theme.rawValue)
            try new.save(token, as: "host")
            preferences.set(try JSONEncoder().encode(new), forKey: "ClueLastHost")
            saved = new
            open(new)
            self.table = table
        } catch { self.error = error.localizedDescription }
    }

    func resume() {
        guard let saved, !busy else { return }
        if saved.read("host") == nil && preferences.string(forKey: "ClueResumeCode") != saved.code {
            forgetResume(saved)
            return
        }
        open(saved)
    }

    private func forgetResume(_ previous: HostSession) {
        guard saved == previous else { return }
        preferences.removeObject(forKey: "ClueLastHost")
        if preferences.string(forKey: "ClueResumeCode") == previous.code {
            preferences.removeObject(forKey: "ClueResumeCode")
        }
        saved = nil
    }

    private func open(_ new: HostSession) {
        leave()
        detectedLANIP = LocalNetwork.lanIPv4Address()
        followGeneration &+= 1
        session = new
    }

    func leave() {
        scheduleTask?.cancel()
        scheduleTask = nil
        retrySleepTask?.cancel()
        retrySleepTask = nil
        abortActiveSocket()
        session = nil
        table = nil
        showingSetup = false
        move = nil
        lastMove = nil
        publicReveals = []
        seenPublicCardEventIDs = []
        hasPublicEventBaseline = false
        seenAnnouncementIDs = []
        hasAnnouncementBaseline = false
        continuingMomentId = nil
        history = []
        online = false
        connectionTerminated = false
        error = nil
    }

    func cancelSetup() { showingSetup = false }
    func dismissPublicReveal() { if !publicReveals.isEmpty { publicReveals.removeFirst() } }
    func skipMove() { move = nil }

    var hasHostToken: Bool {
        guard let session else { return false }
        if session.read("host") != nil { return true }
        #if DEBUG && targetEnvironment(simulator)
        if let envToken = ProcessInfo.processInfo.environment["CLUE_TEST_HOST_TOKEN"], !envToken.isEmpty {
            return true
        }
        #endif
        return false
    }

    func continueCurrentMoment() async {
        guard let session, let current = moments.first, current.requiresContinue, continuingMomentId != current.id else { return }
        guard let token = hostToken(for: session) else { return }
        continuingMomentId = current.id
        defer {
            if continuingMomentId == current.id { continuingMomentId = nil }
        }
        let api = TableAPI(origin: session.origin)
        do {
            let response = try await api.continueMoment(session.code, token: token, momentId: current.id)
            guard self.session == session, let updated = response.table else { return }
            accept(updated, live: true)
        } catch {
            await refreshAfterFailure(api, session: session, error: error)
        }
    }

    func handleBackground() {
        // Clear transient animations and immediately abort live socket while backgrounded
        // so pawns never freeze mid-cutscene and URLSessionWebSocketTask never hangs on close handshake.
        move = nil
        lastMove = nil
        publicReveals = []
        abortActiveSocket()
        if session != nil { online = false }
    }

    func handleForeground() {
        detectedLANIP = LocalNetwork.lanIPv4Address()
        guard let current = session, !connectionTerminated else { return }
        move = nil
        lastMove = nil
        if !online {
            abortActiveSocket()
            wakeReconnect()
            // Restart follow() cleanly so a stale suspended WebSocket can never stall reconnection.
            followGeneration &+= 1
        }
        // Always probe HTTP immediately on foreground return for instant (<20ms) state reconciliation.
        Task { [weak self] in
            await self?.reconcileForegroundSnapshot(for: current)
        }
    }

    private func reconcileForegroundSnapshot(for target: HostSession) async {
        let api = TableAPI(origin: target.origin)
        do {
            let latest = try await api.get(target.code, token: target.read("host"))
            guard session == target, let current = latest.table else { return }
            let missedUpdates = table.map { current.version > $0.version } ?? true
            accept(current, live: false)
            if missedUpdates && online {
                // Socket missed updates while inactive/suspended: bounce it cleanly.
                online = false
                abortActiveSocket()
                wakeReconnect()
                followGeneration &+= 1
            }
        } catch {
            guard session == target else { return }
            if case TableAPI.Problem.rejected(404, _) = error {
                self.error = "This investigation is no longer available on the server."
                connectionTerminated = true
                online = false
                abortActiveSocket()
            } else {
                online = false
                abortActiveSocket()
                wakeReconnect()
            }
        }
    }

    func retryNow() {
        guard let current = session else { return }
        if connectionTerminated {
            open(current)
        } else {
            error = nil
            abortActiveSocket()
            wakeReconnect()
            followGeneration &+= 1
        }
    }

    private func wakeReconnect() {
        retrySleepTask?.cancel()
        retrySleepTask = nil
    }

    func prepare() {
        guard !busy, let table, table.status == .lobby,
              table.players.count >= table.rules.minPlayers,
              table.players.contains(where: { !$0.isBot }) else { return }
        showingSetup = true
    }

    func rotateCode() async {
        guard !busy, let table, table.status == .lobby,
              let session, let token = hostToken(for: session) else { return }
        error = nil
        busy = true
        defer { busy = false }
        let api = TableAPI(origin: session.origin)
        do {
            let response = try await api.rotateCode(table.code, token: token)
            guard self.session == session, let updated = response.table else { return }
            accept(updated, live: true)
        } catch {
            await refreshAfterFailure(api, session: session, error: error)
        }
    }

    func addBot() async {
        guard !busy, let session, let token = hostToken(for: session) else { return }
        error = nil
        busy = true
        defer { busy = false }
        let api = TableAPI(origin: session.origin)
        do {
            let response = try await api.addBot(session.code, token: token)
            guard self.session == session, let table = response.table else { return }
            accept(table, live: true)
        } catch {
            await refreshAfterFailure(api, session: session, error: error)
        }
    }

    func removeBot(_ playerId: String) async {
        guard !busy, let session, let token = hostToken(for: session) else { return }
        error = nil
        busy = true
        defer { busy = false }
        let api = TableAPI(origin: session.origin)
        do {
            let response = try await api.removeBot(session.code, token: token, playerId: playerId)
            guard self.session == session, let table = response.table else { return }
            accept(table, live: true)
        } catch {
            await refreshAfterFailure(api, session: session, error: error)
        }
    }

    func begin() async {
        guard !busy, showingSetup, let session, let token = hostToken(for: session) else { return }
        error = nil
        busy = true
        defer { busy = false }
        let api = TableAPI(origin: session.origin)
        do {
            let response = try await api.start(session.code, token: token, theme: session.theme)
            guard self.session == session, let table = response.table else { return }
            accept(table, live: true)
        } catch {
            await refreshAfterFailure(api, session: session, error: error)
        }
    }

    func close() async {
        guard !busy, let session, let token = hostToken(for: session) else { return }
        error = nil
        busy = true
        defer { busy = false }
        let api = TableAPI(origin: session.origin)
        do {
            let response = try await api.close(session.code, token: token)
            guard self.session == session, let table = response.table else { return }
            accept(table)
        } catch {
            await refreshAfterFailure(api, session: session, error: error)
        }
    }

    private func hostToken(for session: HostSession) -> String? {
        if let token = session.read("host") { return token }
        #if DEBUG && targetEnvironment(simulator)
        if let envToken = ProcessInfo.processInfo.environment["CLUE_TEST_HOST_TOKEN"], !envToken.isEmpty {
            return envToken
        }
        #endif
        error = "The host key is unavailable on this Apple TV."
        return nil
    }

    private func refreshAfterFailure(_ api: TableAPI, session: HostSession, error: any Error) async {
        let refreshed = try? await api.get(session.code, token: session.read("host"))
        guard self.session == session else { return }
        if let current = refreshed?.table { accept(current) }
        self.error = error.localizedDescription
    }

    func follow(_ session: HostSession) async {
        let api = TableAPI(origin: session.origin)
        var retry = 0
        var shouldProbeHTTP = (table == nil)
        while !Task.isCancelled, self.session == session {
            if !networkAvailable || UIApplication.shared.applicationState == .background {
                online = false
                shouldProbeHTTP = true
                await interruptibleSleep(milliseconds: 1_000)
                continue
            }
            if shouldProbeHTTP {
                do {
                    let initial = try await api.get(session.code, token: session.read("host"))
                    guard !Task.isCancelled, self.session == session else { return }
                    if let current = initial.table {
                        move = nil
        lastMove = nil
                        accept(current, live: false)
                    }
                    guard self.session == session else { return }
                    shouldProbeHTTP = false
                } catch {
                    guard !Task.isCancelled, self.session == session else { return }
                    if case let TableAPI.Problem.rejected(status, _) = error, status == 403 || status == 404 {
                        forgetResume(session)
                        leave()
                        return
                    }
                    if case TableAPI.Problem.privateResponse = error {
                        self.error = error.localizedDescription
                        connectionTerminated = true
                        online = false
                        return
                    }
                    self.error = error.localizedDescription
                }
            }
            let socket = api.socket(session.code)
            activeSocket = socket
            socket.resume()
            do {
                try await consume(socket, session: session) {
                    retry = 0
                    shouldProbeHTTP = false
                }
            } catch {
                guard !Task.isCancelled, self.session == session else { return }
                online = false
                if case TableAPI.Problem.privateResponse = error {
                    self.error = error.localizedDescription
                    connectionTerminated = true
                    return
                }
                // Probe HTTP on reconnect to detect 404 (table gone after restart) or reconcile immediately.
                shouldProbeHTTP = true
            }
            if activeSocket === socket { activeSocket = nil }
            let delay = min(500 * (1 << retry), 8_000)
            retry = min(retry + 1, 4)
            await interruptibleSleep(milliseconds: delay)
        }
    }

    private func interruptibleSleep(milliseconds: Int) async {
        let sleepTask = Task<Void, Never> { _ = try? await Task.sleep(for: .milliseconds(milliseconds)) }
        retrySleepTask = sleepTask
        await sleepTask.value
        if retrySleepTask == sleepTask { retrySleepTask = nil }
    }

    private func consume(
        _ socket: URLSessionWebSocketTask, session: HostSession, connected: () -> Void
    ) async throws {
        try await withTaskCancellationHandler {
            defer { (socket as URLSessionTask).cancel() }
            var lastServerActivity = Date.now
            let heartbeat = Task {
                while !Task.isCancelled {
                    do {
                        try await Task.sleep(for: .seconds(10))
                        if Date.now.timeIntervalSince(lastServerActivity) > 16 {
                            (socket as URLSessionTask).cancel()
                            return
                        }
                        try await socket.send(.string(#"{"type":"ping"}"#))
                    } catch {
                        (socket as URLSessionTask).cancel()
                        return
                    }
                }
            }
            defer { heartbeat.cancel() }
            var subscription = ["type": "subscribe"]
            if let token = session.read("host") { subscription["token"] = token }
            let payload = try JSONEncoder().encode(subscription)
            try await socket.send(.string(String(decoding: payload, as: UTF8.self)))
            while !Task.isCancelled, self.session == session {
                let frame = try await socket.receive()
                lastServerActivity = Date.now
                let data: Data
                switch frame {
                case .data(let bytes): data = bytes
                case .string(let text): data = Data(text.utf8)
                @unknown default: continue
                }
                let message = try JSONDecoder().decode(TableEnvelope.self, from: data)
                guard !Task.isCancelled, self.session == session else { return }
                if message.type == "pong" { continue }
                guard let current = message.table else { continue }
                if message.type == "snapshot" {
                    if table.map({ current.version >= $0.version }) ?? true {
                        move = nil
        lastMove = nil
                        accept(current, live: false)
                    }
                    guard self.session == session else { return }
                    if table != nil { error = nil }
                    online = true
                    connected()
                } else if message.type == "update", online {
                    accept(current, live: true, event: message.event)
                }
            }
        } onCancel: {
            (socket as URLSessionTask).cancel()
        }
    }

    private func accept(_ next: PublicTable, live: Bool = false, event: BoardMove? = nil) {
        let old = table
        if !live { move = nil }
        if let old, next.version < old.version { return }
        if let session, next.status == .closed || next.status == .finished {
            forgetResume(session)
            if next.status == .closed || old == nil {
                leave()
                return
            }
        }
        if old?.status == .active, next.status == .finished, next.winnerPlayerId != nil, solvedHoldUntil == nil {
            solvedHoldUntil = Date().addingTimeInterval(Self.solvedHold)
            envelopeFinished = false
            Task { @MainActor [weak self] in
                try? await Task.sleep(nanoseconds: UInt64(Self.solvedHold * 1_000_000_000))
                self?.solvedTick &+= 1
            }
        }
        if let old, next.version == old.version {
            if !live { syncPublicCardEvents(next, live: false) }
            syncInspectorSchedule(for: next)
            return
        }
        if live, let old {
            if let event, event.version == next.version, next.positions[event.suspectId] == event.toRoomId {
                move = event
                lastMove = event
                let name = next.players.first { $0.suspectId == event.suspectId }?.name ?? "A detective"
                let detail = "\(name) moved from \(Cards.name(event.fromRoomId)) to \(Cards.name(event.toRoomId))."
                record(PublicMoment(id: "move-\(event.version)", title: event.secret ? "Secret Passage" : "Pawn moved",
                                    detail: detail, icon: event.secret ? "door.left.hand.open" : "figure.walk",
                                    tone: event.secret ? .violet : .gold, turn: event.turn ?? next.turn?.number,
                                    kind: .move, suspectId: event.suspectId), announce: false)
            }
            if let clue = next.lastButlerClue, clue.turn != old.lastButlerClue?.turn {
                record(PublicMoment(id: "ashe-\(clue.turn)", title: "Ashe’s Testimony", detail: clue.text,
                                    icon: "bell.fill", art: CharacterArt.pick(CharacterArt.butler, "ashe-\(clue.turn)"), turn: clue.turn, kind: .butler))
            }
            let newNotes = next.inspectorNoteIds.filter { !old.inspectorNoteIds.contains($0) }
            let newRooms = (next.itemRooms ?? []).filter { !(old.itemRooms ?? []).contains($0) }
            let hasNoteAnnouncement = (next.announcements ?? []).contains {
                $0.type == "inspector_note_available" && !seenAnnouncementIDs.contains($0.id)
            }
            if old.status == .active, (!newNotes.isEmpty && !hasNoteAnnouncement) || !newRooms.isEmpty {
                var details: [String] = []
                if !newNotes.isEmpty, !hasNoteAnnouncement {
                    details.append("Inspector Brown has made \(newNotes.count == 1 ? "a new note" : "new notes") available on your phones.")
                }
                for room in newRooms {
                    details.append("A facedown item can now be inspected in the \(Cards.name(room)).")
                }
                record(PublicMoment(id: "inspector-\(next.version)", title: "Inspector Brown",
                                    detail: details.joined(separator: "\n\n"), icon: "magnifyingglass",
                                    art: "Inspector screen", turn: next.turn?.number, kind: .inspector))
            }
            if let turnIn = next.turnIn, turnIn.id != old.turnIn?.id {
                record(PublicMoment(id: "turn-in-\(turnIn.id)", title: "Inspector Brown",
                                    detail: turnIn.message, icon: "magnifyingglass", turn: turnIn.turn, kind: .inspector), announce: false)
            }
            if let suggestion = next.suggestion,
               suggestion.id != old.suggestion?.id || suggestion.status != old.suggestion?.status {
                let orderedCards = Cards.pickerCategories.compactMap { suggestion.cards[$0.1] }
                let suspectId = next.players.first(where: { $0.id == suggestion.playerId })?.suspectId
                record(PublicMoment(id: "suggest-\(suggestion.id)-\(suggestion.status.rawValue)",
                                    title: "\(next.playerName(suggestion.playerId))’s suggestion",
                                    detail: suggestionStatus(suggestion, table: next), icon: "text.bubble.fill",
                                    turn: suggestion.turn ?? next.turn?.number, kind: .suggestion,
                                    suspectId: suspectId, cardIds: orderedCards,
                                    disprovedPrivately: suggestion.status == .disproved), announce: false)
            }
            if let accusation = next.lastAccusation, accusation.turn != old.lastAccusation?.turn {
                let name = next.playerName(accusation.playerId)
                let suspectId = next.players.first(where: { $0.id == accusation.playerId })?.suspectId
                let detail: String
                if accusation.correct {
                    detail = "\(name) solved the case."
                } else if let correctCount = accusation.correctCount {
                    let debt = max(0, 4 - correctCount)
                    let accuserRetired = next.players.first(where: { $0.id == accusation.playerId })?.retired == true
                    if accuserRetired {
                        detail = "\(name)’s accusation was incorrect — \(correctCount) of 4 correct. \(name) is eliminated from the case."
                    } else if next.turn?.phase == .surrender || ((next.rules.wrongAccusation ?? "surrender") == "surrender" && debt > 0) {
                        let cardWord = debt == 1 ? "card" : "cards"
                        detail = "\(name)’s accusation was incorrect — \(correctCount) of 4 correct. Surrender \(debt) \(cardWord) to the Evidence Room."
                    } else {
                        detail = "\(name)’s accusation was incorrect — \(correctCount) of 4 correct."
                    }
                } else {
                    detail = "\(name)’s accusation was incorrect."
                }
                record(PublicMoment(id: "accuse-\(accusation.turn)",
                                    title: accusation.correct ? "Accusation Confirmed" : "Accusation Incorrect",
                                    detail: detail,
                                    icon: accusation.correct ? "checkmark.seal.fill" : "xmark.seal.fill",
                                    tone: accusation.correct ? .gold : .alert,
                                    turn: accusation.turn, kind: .accusation,
                                    suspectId: suspectId, correctCount: accusation.correctCount),
                       announce: !accusation.correct)
            }
        }
        table = next
        if next.status != .active {
            move = nil
            lastMove = nil
            publicReveals = []
            continuingMomentId = nil
        }
        syncPublicCardEvents(next, live: live)
        syncAnnouncements(next, live: live)
        if let opening = next.opening {
            record(PublicMoment(id: "opening", title: "Case Opening", detail: opening,
                                icon: "book.fill", turn: 0, kind: .opening), announce: false)
        }
        if next.status != .lobby { showingSetup = false }
        syncInspectorSchedule(for: next)
    }

    private func syncAnnouncements(_ table: PublicTable, live: Bool) {
        let list = table.announcements ?? []
        let fresh = list.filter { !seenAnnouncementIDs.contains($0.id) }
        for item in fresh { seenAnnouncementIDs.insert(item.id) }
        if !hasAnnouncementBaseline || !live {
            hasAnnouncementBaseline = true
            return
        }
        guard table.status == .active else { return }
        for item in fresh {
            let title: String
            let icon: String
            let art: String?
            switch item.type {
            case "unlock_rooms":
                title = "Rooms Unlocked"
                icon = "lock.open.fill"
                art = "Inspector screen"
            case "inspector_note_available":
                title = "Inspector Brown"
                icon = "magnifyingglass"
                art = "Inspector screen"
            case "dramatic_event":
                title = "Manor Development"
                icon = "sparkles"
                art = "Inspector screen"
            default:
                title = "Inspector Brown"
                icon = "magnifyingglass"
                art = "Inspector screen"
            }
            let tone: PublicMoment.Tone = item.type == "dramatic_event" ? .violet : .gold
            record(PublicMoment(id: "announcement-\(item.id)", title: title, detail: item.message,
                                icon: icon, art: art, tone: tone, turn: item.turn, kind: .inspector))
        }
    }

    private func syncPublicCardEvents(_ table: PublicTable, live: Bool) {
        let events = table.resolvedPublicCardEvents
        let fresh = events.filter { !seenPublicCardEventIDs.contains($0.id) }
        for item in fresh { seenPublicCardEventIDs.insert(item.id) }
        if !hasPublicEventBaseline || !live {
            hasPublicEventBaseline = true
            return
        }
        for item in fresh {
            let names = item.cards.map { Cards.name($0.cardId) }.joined(separator: ", ")
            record(PublicMoment(id: "public-cards-\(item.id)", title: "Evidence Room",
                                detail: "\(table.caption(for: item)): \(names).",
                                icon: "rectangle.stack.fill", turn: item.turn, kind: .evidence,
                                cardIds: item.cards.map(\.cardId)), announce: false)
        }
        if table.status == .active {
            publicReveals.append(contentsOf: fresh.filter { !$0.cards.isEmpty })
        }
    }

    private func syncInspectorSchedule(for table: PublicTable) {
        scheduleTask?.cancel()
        scheduleTask = nil
        // Server-started generated cases own their interruption clock via Durable Object alarms (PARITY.md).
        guard !table.hasServerClock else { return }
        guard let session, table.status == .active, let token = session.read("host") else { return }
        let clockKey = "ClueTableClock.\(session.storageKey)"
        var clock = loadClock(forKey: clockKey) ?? InspectorSchedule.Clock(startedAt: initialClockDate, count: 0, pending: nil)
        let delivered = table.turnInHistory?.compactMap(\.interruptionCount).last ?? table.lastTurnIn?.interruptionCount
        if let delivered, delivered > clock.count {
            clock.count = delivered
            if let pending = clock.pending, pending.interruptionCount <= delivered {
                clock.pending = nil
            }
        }
        saveClock(clock, forKey: clockKey)
        scheduleTask = Task { [weak self] in
            await self?.runInspectorSchedule(session: session, token: token, clockKey: clockKey)
        }
    }

    private var initialClockDate: Date {
        #if DEBUG && targetEnvironment(simulator)
        if let age = ProcessInfo.processInfo.environment["CLUE_TEST_CLOCK_AGE"], let minutes = Double(age) {
            return .now.addingTimeInterval(-minutes * 60)
        }
        #endif
        return .now
    }

    private func runInspectorSchedule(session: HostSession, token: String, clockKey: String) async {
        let api = TableAPI(origin: session.origin)
        while !Task.isCancelled, self.session == session, self.table?.status == .active {
            var clock = loadClock(forKey: clockKey) ?? InspectorSchedule.Clock(startedAt: .now, count: 0, pending: nil)
            if let pending = clock.pending {
                do {
                    let response = try await api.interruption(
                        session.code,
                        token: token,
                        message: pending.message,
                        count: pending.interruptionCount,
                        nextAtMinutes: pending.nextAtMinutes
                    )
                    guard !Task.isCancelled, self.session == session else { return }
                    clock.count = pending.interruptionCount
                    clock.pending = nil
                    saveClock(clock, forKey: clockKey)
                    if let updated = response.table { accept(updated, live: true) }
                } catch {
                    // 409 while a disproof, observation, or surrender is open:
                    // wait briefly or retry immediately on the next table version update.
                    try? await Task.sleep(for: .seconds(15))
                }
                continue
            }
            let targetMinute = InspectorSchedule.nextMinute(after: clock.count)
            let due = clock.startedAt.addingTimeInterval(TimeInterval(targetMinute * 60))
            let remaining = due.timeIntervalSinceNow
            if remaining > 0 {
                try? await Task.sleep(for: .seconds(remaining))
                guard !Task.isCancelled, self.session == session, self.table?.status == .active else { return }
            }
            let nextCount = clock.count + 1
            clock.pending = InspectorSchedule.Pending(
                message: InspectorSchedule.buildMessage(themeName: session.title, priorCount: clock.count),
                interruptionCount: nextCount,
                nextAtMinutes: InspectorSchedule.nextMinute(after: nextCount)
            )
            saveClock(clock, forKey: clockKey)
        }
    }

    private func loadClock(forKey key: String) -> InspectorSchedule.Clock? {
        guard let data = preferences.data(forKey: key) else { return nil }
        return try? JSONDecoder().decode(InspectorSchedule.Clock.self, from: data)
    }

    private func saveClock(_ clock: InspectorSchedule.Clock, forKey key: String) {
        if let data = try? JSONEncoder().encode(clock) {
            preferences.set(data, forKey: key)
        }
    }

    private static func mapServerMoment(_ moment: PublicTable.ServerMoment, table: PublicTable) -> PublicMoment {
        var mapped = describeServerMoment(moment, table: table)
        mapped.expiresAt = moment.expiresAt.map { Date(timeIntervalSince1970: $0 / 1000) }
        mapped.readingDuration = moment.durationMs.map { $0 / 1000 }
        return mapped
    }

    private static func describeServerMoment(_ moment: PublicTable.ServerMoment, table: PublicTable) -> PublicMoment {
        switch moment.kind {
        case .suggestion:
            return PublicMoment(id: moment.id, title: moment.title, detail: moment.message,
                                icon: "person.2", turn: moment.turn, kind: .suggestion)
        case .butler:
            return PublicMoment(
                id: moment.id,
                title: moment.title,
                detail: moment.message,
                icon: "bell.fill",
                art: CharacterArt.pick(CharacterArt.butler, moment.id),
                tone: .gold,
                turn: moment.turn,
                kind: .butler
            )
        case .announcement:
            let icon: String
            switch moment.announcementType {
            case "unlock_rooms": icon = "lock.open.fill"
            case "dramatic_event": icon = "sparkles"
            default: icon = "magnifyingglass"
            }
            return PublicMoment(
                id: moment.id,
                title: moment.title,
                detail: moment.message,
                icon: icon,
                art: "Inspector screen",
                tone: moment.announcementType == "dramatic_event" ? .violet : .gold,
                turn: moment.turn,
                kind: .inspector
            )
        case .inspector:
            return PublicMoment(
                id: moment.id,
                title: moment.title,
                detail: moment.message,
                icon: "magnifyingglass",
                art: "Inspector screen",
                tone: .gold,
                turn: moment.turn,
                kind: .inspector
            )
        case .turnIn:
            let scopeLabel = moment.roomId.map(Cards.name) ?? (moment.scope == .mostCards ? "Most Cards" : "All Detectives")
            return PublicMoment(
                id: moment.id,
                title: moment.title,
                detail: moment.message,
                icon: "magnifyingglass",
                art: "Inspector Calling",
                tone: .gold,
                turn: moment.turn,
                kind: .turnIn,
                scopeLabel: scopeLabel,
                footerNote: "Detectives are choosing a card on their phones.",
                roomId: moment.roomId,
                summonedNames: (moment.playerIds ?? []).map { table.playerName($0) }
            )
        case .accusation:
            return PublicMoment(
                id: moment.id,
                title: moment.title,
                detail: moment.message,
                icon: "xmark.seal.fill",
                art: nil,
                tone: .alert,
                turn: moment.turn,
                kind: .accusation,
                suspectId: moment.suspectId,
                correctCount: moment.correctCount
            )
        case .passage:
            let outcome = moment.outcome ?? .clear
            let actor = table.players.first { $0.id == moment.playerId }
            let target = moment.targetPlayerId.flatMap { targetId in
                table.players.first { $0.id == targetId }
            }
            let title: String
            let icon: String
            let tone: PublicMoment.Tone
            let leadQuote: String
            let scopeLabel: String
            let footerNote: String
            switch outcome {
            case .clear, .unknown:
                title = "Clear Passage"
                icon = "door.left.hand.open"
                tone = .gold
                leadQuote = "Silent footsteps along the hidden stair…"
                scopeLabel = "Safe Passage"
                footerNote = "Continue the turn as normal."
            case .peek:
                if target != nil {
                    title = "Secret Peek"
                    icon = "eye.fill"
                    tone = .violet
                    leadQuote = "A glimpse through a crack in the paneling…"
                    scopeLabel = "Private Peek"
                    footerNote = "The peeked card stays private."
                } else {
                    title = "Empty Shadows"
                    icon = "eye.slash.fill"
                    tone = .violet
                    leadQuote = "No lantern burns beyond the wall…"
                    scopeLabel = "No Cards to Peek"
                    footerNote = "Continue the turn as normal."
                }
            case .droppedEvidence:
                let mustDrop = !moment.message.localizedCaseInsensitiveContains("no evidence")
                title = "Dropped Evidence"
                icon = "rectangle.stack.fill"
                tone = .alert
                leadQuote = "Something slipped loose in the dark…"
                scopeLabel = mustDrop ? "Leave 1 Card Behind" : "No Cards Held"
                footerNote = mustDrop
                    ? "Choosing a card on their phone to place face up in the Evidence Room."
                    : "Continue the turn as normal."
            case .foundItem:
                title = "Found in the Passage"
                icon = "sparkles"
                tone = .gold
                leadQuote = "Glinting beneath a loose floorboard…"
                scopeLabel = "Butler’s Pantry"
                footerNote = "Added privately into their hand."
            case .lost:
                title = "Lost in the Dark"
                icon = "flame.fill"
                tone = .violet
                leadQuote = "A draft blows out your candle…"
                scopeLabel = "Turn Ended"
                footerNote = "Arrived safely, but the turn ends with no action."
            }
            return PublicMoment(
                id: moment.id,
                title: title,
                detail: moment.message,
                icon: icon,
                art: nil,
                tone: tone,
                turn: moment.turn,
                kind: .passage,
                suspectId: actor?.suspectId,
                playerName: actor?.name,
                targetSuspectId: target?.suspectId,
                targetPlayerName: target?.name,
                passageOutcome: outcome,
                leadQuote: leadQuote,
                scopeLabel: scopeLabel,
                footerNote: footerNote
            )
        case .search:
            let name = table.playerName(moment.playerId)
            var mapped = PublicMoment(
                id: moment.id,
                title: (moment.correct ?? false) ? "\(name) got it right" : "\(name) got it wrong",
                detail: "",
                icon: (moment.correct ?? false) ? "checkmark.seal.fill" : "xmark.seal.fill",
                tone: (moment.correct ?? false) ? .gold : .alert,
                turn: moment.turn,
                kind: .search,
                suspectId: moment.suspectId
            )
            if let sceneId = moment.sceneId {
                mapped.search = (sceneId, moment.box ?? [0, 0, 1, 1], moment.correct ?? false, moment.question ?? "", moment.answer ?? "")
            }
            return mapped
        case .unknown:
            return PublicMoment(
                id: moment.id,
                title: moment.title,
                detail: moment.message,
                icon: "sparkles",
                art: "Inspector screen",
                tone: .gold,
                turn: moment.turn,
                kind: .inspector
            )
        }
    }

    private func record(_ moment: PublicMoment, announce _: Bool = true) {
        if history.contains(where: { $0.id == moment.id }) { return }
        history.insert(moment, at: 0)
        if history.count > 25 { history.removeLast() }
    }
}

func suggestionStatus(_ suggestion: PublicTable.Suggestion, table: PublicTable) -> String {
    let suggester = table.playerName(suggestion.playerId)
    if let step = table.activeDisproofStep, step.suggestionId == suggestion.id {
        let stepName = table.playerName(step.playerId)
        return step.canDisprove ? "\(stepName) can prove \(suggester) wrong." : "\(stepName) cannot disprove."
    }
    let name = table.playerName(suggestion.responderId)
    switch suggestion.status {
    case .awaitingDisproof:
        if suggestion.responderId == nil {
            return "Checking detectives around the table…"
        }
        return "\(name) can prove \(suggester) wrong."
    case .disproved: return "\(name) showed a card privately."
    case .undisproved: return "No detective could disprove the suggestion."
    }
}
