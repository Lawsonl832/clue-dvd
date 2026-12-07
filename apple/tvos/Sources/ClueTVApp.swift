import SwiftUI
import UIKit

@main
struct ClueTVApp: App {
    init() {
        UIApplication.shared.isIdleTimerDisabled = true
    }

    var body: some Scene {
        WindowGroup { HostScreen().preferredColorScheme(.dark) }
    }
}

struct HostScreen: View {
    private enum Stage: Equatable { case home, connecting, lobby, setup, active, envelope, ending }
    private enum Sheet: Equatable { case settings, newCase, close }
    private enum Focus: Hashable {
        case newCase, resume, settings, home, retry, addBot, removeBot(String), rotateCode, prepare, begin, close, music, musicSetting
        case theme(CaseTheme), create, dismiss, save, server, joinAddress, continueMoment
        case narration, reveal(String)
    }

    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var model = HostModel()
    @State private var sheet: Sheet?
    @State private var theme: CaseTheme = .developer
    @State private var serverDraft = ""
    @State private var joinDraft = ""
    @State private var settingsError: String?
    @State private var audio = TableAudio()
    @State private var revealed: Set<String> = []
    @FocusState private var focus: Focus?
    /// Item 170: Continue on the solved envelope lays "what really happened" over it, then Finish Game returns to the menu.
    @State private var envelopeStory = false
    /// Item 199 (owner): Continue on the envelope first shows the culprit's arrest.
    @State private var envelopeArrest = false
    /// Item 176: passage walk-ins already played on this TV.
    @State private var playedWalks: Set<String> = []

    private var stage: Stage {
        guard model.session != nil else { return .home }
        guard let table = model.table else { return .connecting }
        switch table.status {
        case .lobby: return model.showingSetup ? .setup : .lobby
        case .active: return .active
        case .finished:
            _ = model.solvedTick
            if table.winnerPlayerId != nil, table.revealedSolution != nil, !model.envelopeFinished {
                if let hold = model.solvedHoldUntil, Date() < hold { return .active }
                return .envelope
            }
            return .ending
        case .closed: return .ending
        }
    }

    private var moment: PublicMoment? {
        // Moves, reveals and the paced around-the-table disproof (item 54) play first; a queued
        // testimony or bulletin waits so it never covers the sequence everyone has to watch.
        if stage == .active, model.move != nil || model.activePublicReveal != nil || model.table?.visibleDisproofStep != nil {
            return nil
        }
        // Item 160: once the case is solved the envelope and the end screen own the TV; a leftover verdict pop-up must
        // never sit over them (it disabled the envelope's Continue).
        if stage == .envelope || stage == .ending { return nil }
        return model.moments.first
    }
    // Item 184 (owner): every Inspector summons, room ones included, takes the whole TV.
    private var modalIsOpen: Bool { sheet != nil || moment.map { $0.roomId == nil || $0.kind == .turnIn } == true }
    /// Testimony, Inspector Brown and confirmation interruptions pause the menu music.
    private var musicIsHeld: Bool {
        moment != nil || sheet == .close || (stage == .active && model.table?.turnIn != nil)
    }

    var body: some View {
        ZStack {
            backdrop
            VStack(spacing: stage == .active ? 8 : 12) {
                if stage == .home {
                    home
                } else if let session = model.session {
                    caseHeader(session)
                    if let error = model.error { errorBanner(error) }
                    if stage != .connecting, stage != .ending, let banner = model.connectionBannerText {
                        connectionBanner(banner)
                    }
                    switch stage {
                    case .home: EmptyView()
                    case .connecting: connectingView
                    case .lobby: if let table = model.table { lobby(table) }
                    case .setup: if let table = model.table { setup(table) }
                    case .active: if let table = model.table { active(table) }
                    case .envelope: if let table = model.table {
                        // Item 169: Continue is the screen's own Manor control, bound to the TV focus, so the remote lands on it.
                        ZStack {
                            CaseEnvelopeReveal(table: table, onDone: {
                                focus = .continueMoment
                                #if DEBUG && targetEnvironment(simulator)
                                if ProcessInfo.processInfo.environment["CLUE_TEST_AUTOCONTINUE"] == "1" {
                                    Task { try? await Task.sleep(nanoseconds: 3_000_000_000); continueEnvelope() }
                                }
                                #endif
                            }) {
                                control("Continue", .continueMoment, primary: true) { continueEnvelope() }
                                .disabled(envelopeStory)
                            }
                            .blur(radius: envelopeStory || envelopeArrest ? 9 : 0)
                            .opacity(envelopeStory || envelopeArrest ? 0.35 : 1)
                            if envelopeArrest, let culprit = table.revealedSolution?["suspectId"] { arrestScene(culprit) }
                            if envelopeStory { solvedStory }
                        }
                    }
                    case .ending: if let table = model.table { ending(table) }
                    }
                }
            }
            .padding(.horizontal, stage == .home ? 52 : 44)
            .padding(.vertical, stage == .home ? 10 : 6)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .ignoresSafeArea(.container, edges: .horizontal)
            .disabled(modalIsOpen)
            .accessibilityHidden(modalIsOpen)

            // Item 176 (owner): before a passage outcome, the TV walks down the secret passage, bears right and stops.
            if let table = model.table, table.status == .active, let walk = table.passageWalk,
               walk.turn == table.turn?.number, !playedWalks.contains(walk.id) {
                TVPassageWalk(name: table.playerName(walk.playerId)) { playedWalks.insert(walk.id) }
                    .id("walk-\(walk.id)").ignoresSafeArea()
            }
            // Item 172 (owner): Search the Room plays on the TV for everyone; the searcher answers on their phone.
            if stage == .active, let table = model.table, let search = table.search {
                modalScrim.ignoresSafeArea().transition(.opacity)
                TVSearchShowcase(search: search, name: table.playerName(search.playerId))
                    .id("\(search.playerId)-\(search.sceneId)-\(table.turn?.number ?? 0)")
                    .transition(.opacity)
            }
            // Item 167 (owner): while the accuser's phone flips the winning accusation, the TV shows the same four cards
            // and lights the four seals in step, then the envelope follows. No blank board in between.
            if stage == .active, let table = model.table, table.status == .finished, let winner = table.winner,
               let solution = table.revealedSolution {
                modalScrim.ignoresSafeArea().transition(.opacity)
                SolvedAccusationReveal(winner: winner, solution: solution, turn: table.lastAccusation?.turn)
                    .transition(.opacity)
            }

            if modalIsOpen {
                modalScrim
                    .ignoresSafeArea()
                    .transition(.opacity)
                if let sheet {
                    switch sheet {
                    case .settings: settings
                    case .newCase: newCase
                    case .close: closeConfirmation
                    }
                } else if let moment {
                    momentCard(moment)
                }
            }
        }
        #if DEBUG && targetEnvironment(simulator)
        .overlay(alignment: .bottomTrailing) {
            Text(audio.status).font(.system(size: 2)).opacity(0.02).accessibilityIdentifier("audio-status")
        }
        #endif
        .foregroundStyle(Manor.cream)
        .font(Manor.prose(30))
        .onAppear {
            UIApplication.shared.isIdleTimerDisabled = true
            audio.holdMusic(musicIsHeld)
            audio.start()
        }
        .onChange(of: musicIsHeld) { audio.holdMusic(musicIsHeld) }
        .defaultFocus($focus, defaultFocus)
        .task(id: "\(model.session?.storageKey ?? "")#\(model.followGeneration)") {
            if let session = model.session { await model.follow(session) }
        }
        .onChange(of: scenePhase) { _, phase in
            switch phase {
            case .background:
                UIApplication.shared.isIdleTimerDisabled = false
                audio.setForeground(false)
                model.handleBackground()
            case .inactive:
                audio.stopNarration()
            case .active:
                UIApplication.shared.isIdleTimerDisabled = true
                audio.setForeground(true)
                model.handleForeground()
            @unknown default:
                break
            }
        }
        .onChange(of: stage) {
            audio.stopNarration()
            if stage != .ending { revealed = [] }
            if stage == .home { sheet = nil }
            focus = defaultFocus
        }
        .onChange(of: modalIsOpen) { focus = defaultFocus }
        .onChange(of: model.online) {
            // Never leave focus stranded on a button that became disabled when offline.
            let onLobbyBotControl: Bool = {
                if focus == .addBot { return true }
                if case .removeBot = focus { return true }
                return false
            }()
            if !model.online, focus == .close || focus == .prepare || focus == .begin || onLobbyBotControl {
                focus = .home
            }
        }
        .onChange(of: moment?.id) {
            audio.stopNarration()
            if sheet == nil { focus = defaultFocus }
        }
        .onPlayPauseCommand(perform: handlePlayPause)
        .modifier(ExitHandler(enabled: stage != .home || modalIsOpen || model.move != nil || model.activePublicReveal != nil, action: goBack))
    }

    private var defaultFocus: Focus {
        switch sheet {
        case .settings: return .server
        case .newCase: return .theme(theme)
        case .close: return .dismiss
        case .none: break
        }
        if let moment {
            if moment.requiresContinue { return .continueMoment }
            if moment.art != nil { return .narration }
        }
        switch stage {
        case .home: return model.saved == nil ? .newCase : .resume
        case .connecting: return model.error != nil ? .retry : .home
        case .lobby: return lobbyReady ? .prepare : .home
        case .setup: return model.online ? .begin : .home
        case .active: return .home
        case .envelope: return .continueMoment
        case .ending:
            if model.table?.revealedSolution != nil {
                return .reveal("suspectId")
            }
            return .home
        }
    }

    private var lobbyReady: Bool {
        guard let table = model.table else { return false }
        return model.online && table.players.count >= table.rules.minPlayers && table.players.contains(where: { !$0.isBot })
    }

    private func canAddBot(_ table: PublicTable) -> Bool {
        let humanCount = table.players.filter { !$0.isBot }.count
        return model.online && !model.busy && table.players.count < table.rules.maxPlayers &&
            (humanCount > 0 || table.players.count < table.rules.maxPlayers - 1)
    }

    @ViewBuilder
    private var backdrop: some View {
        ZStack {
            ManorStageCanvas(showPrismPlanes: stage == .active || stage == .connecting || stage == .setup)

            switch stage {
            case .home:
                HeroStill(name: "hero-01-suspects-mansion")
                    .offset(y: -86)
                    .mask {
                        // The lifted art ends about 86 pt above the screen's bottom edge, so fade it out
                        // before that point; a fade lower down left a hard line under the suspects.
                        LinearGradient(
                            stops: [.init(color: .white, location: 0.70), .init(color: .clear, location: 0.855)],
                            startPoint: .top, endPoint: .bottom
                        )
                        .ignoresSafeArea()
                    }
                // Directional left scrim (`--grad-hero-scrim-left`) keeps the left safe-zone crisp while all 10 suspects shine on the right.
                LinearGradient(
                    stops: [
                        .init(color: Manor.abyss, location: 0.00),
                        .init(color: Color(hex: 0x150921), location: 0.25),
                        .init(color: Color(hex: 0x160922).opacity(0.90), location: 0.34),
                        .init(color: Color(hex: 0x1c0b2a).opacity(0.36), location: 0.46),
                        .init(color: Color(hex: 0x100718).opacity(0.08), location: 0.64),
                        .init(color: Color(hex: 0x0c0612).opacity(0.30), location: 1.00),
                    ],
                    startPoint: .leading, endPoint: .trailing
                )
                .ignoresSafeArea()
                // Soft top & bottom edge polish for top bar and footer spectrum legibility
                LinearGradient(
                    stops: [
                        .init(color: Manor.abyss.opacity(0.55), location: 0.0),
                        .init(color: .clear, location: 0.14),
                        .init(color: .clear, location: 0.90),
                        .init(color: Manor.abyss.opacity(0.64), location: 1.0),
                    ],
                    startPoint: .top, endPoint: .bottom
                )
                .ignoresSafeArea()
                DiagonalPrismOverlay(opacity: 0.72)
                ArtDecoViewportFrame(inset: 16, cornerSize: 56, opacity: 0.56)
                    .ignoresSafeArea()

            case .lobby, .connecting:
                HeroStill(name: "hero-02-art-deco-title-backdrop").opacity(0.82)
                Manor.abyss.opacity(0.18).ignoresSafeArea()

            case .setup:
                HeroStill(name: "hero-04-tudor-mansion-twilight").opacity(0.55)
                RadialGradient(
                    colors: [Manor.aubergine.opacity(0.28), Manor.abyss.opacity(0.75)],
                    center: .center, startRadius: 120, endRadius: 960
                )
                .ignoresSafeArea()
                ArtDecoViewportFrame(inset: 14, cornerSize: 42, opacity: 0.42)
                    .ignoresSafeArea()

            case .active:
                EmptyView()

            case .ending, .envelope:
                let endingHero = model.table?.winner != nil ? "hero-05-box-medallion-montage" : "hero-02-art-deco-title-backdrop"
                HeroStill(name: endingHero).opacity(0.50)
                RadialGradient(
                    colors: [
                        model.table?.winner != nil ? Manor.gold.opacity(0.14) : Manor.royalAccent.opacity(0.18),
                        Manor.abyss.opacity(0.74),
                    ],
                    center: .top, startRadius: 40, endRadius: 940
                )
                .ignoresSafeArea()
                ArtDecoViewportFrame(inset: 14, cornerSize: 44, opacity: 0.52)
                    .ignoresSafeArea()
            }
        }
        .accessibilityHidden(true)
    }

    private var modalScrim: some View {
        let tone = moment?.tone ?? .gold
        let heroKey: String = {
            switch sheet {
            case .newCase: return "hero-04-tudor-mansion-twilight"
            case .settings, .close: return "hero-02-art-deco-title-backdrop"
            case .none: return "hero-03-evidence-room"
            }
        }()
        let centerColor: Color = {
            if sheet != nil { return Manor.velvet.opacity(0.68) }
            switch tone {
            case .alert: return Manor.ruby.opacity(0.36)
            case .violet: return Manor.royalAccent.opacity(0.46)
            case .gold: return Manor.plum.opacity(0.72)
            }
        }()
        return ZStack {
            Manor.abyss.ignoresSafeArea()
            HeroStill(name: heroKey)
                .opacity(0.34)
            RadialGradient(
                colors: [centerColor, Manor.abyss.opacity(0.72)],
                center: .center, startRadius: 60, endRadius: 980
            )
        }
        .drawingGroup()
    }

    private func control(_ label: String, _ field: Focus, icon: String? = nil,
                         primary: Bool = false, compact: Bool = false, readyGlow: Bool = false, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: compact ? 8 : 10) {
                if let icon {
                    Image(systemName: icon)
                        .font(.system(size: compact ? 18 : 21, weight: .semibold))
                        .accessibilityHidden(true)
                }
                Text(label.uppercased())
                    .lineLimit(1)
            }
        }
        .buttonStyle(ManorButtonStyle(primary: primary, compact: compact, readyGlow: readyGlow))
        .focused($focus, equals: field)
    }

    private var connectingView: some View {
        VStack(spacing: 24) {
            Spacer()
            if model.connectionTerminated {
                Image(systemName: "wifi.exclamationmark")
                    .font(.system(size: 52, weight: .light))
                    .foregroundStyle(Manor.red)
                    .accessibilityHidden(true)
                Heading(title: "Investigation Unavailable", size: 42)
                Text("Check that the server is running and this case is still open.")
                    .font(Manor.prose(28))
                    .foregroundStyle(Manor.secondary)
                    .multilineTextAlignment(.center)
                HStack(spacing: 28) {
                    control("Try Again", .retry, icon: "arrow.clockwise", action: model.retryNow)
                        .accessibilityIdentifier("retry-connection")
                    control("Return to Investigations", .home, icon: "arrow.left", primary: true, action: model.leave)
                }
                .focusSection()
            } else {
                ProgressView()
                    .scaleEffect(1.4)
                    .tint(Manor.lightGold)
                Text(model.connectionBannerText ?? "Connecting to the table…")
                    .font(Manor.prose(30))
                    .foregroundStyle(Manor.lightGold)
                    .accessibilityIdentifier("connecting-status")
                if model.error != nil {
                    control("Try Again", .retry, icon: "arrow.clockwise", primary: true, action: model.retryNow)
                        .accessibilityIdentifier("retry-connection")
                        .focusSection()
                }
            }
            Spacer()
        }
        .frame(maxWidth: .infinity)
    }

    private var home: some View {
        VStack(spacing: 0) {
            // Top bar: royal purple icon + Scotland Yard label on left, Settings button on right.
            HStack(alignment: .center, spacing: 16) {
                BrandIconBadge(size: 46)
                Text("SCOTLAND YARD · DIGITAL TABLE")
                    .font(Manor.display(18))
                    .tracking(3.0)
                    .foregroundStyle(Manor.lightGold)
                Spacer()
                homeFacts
                control("Settings", .settings, icon: "gearshape", action: openSettings)
                    .accessibilityIdentifier("open-settings")
            }
            .frame(maxWidth: .infinity)
            .padding(.top, 8)
            .focusSection()

            Spacer(minLength: 14)

            // Keep the investigation controls to the left of the cast.
            HStack(alignment: .bottom, spacing: 24) {
                VStack(alignment: .leading, spacing: 18) {
                    HStack(spacing: 10) {
                        Circle()
                            .fill(Manor.ruby)
                            .frame(width: 9, height: 9)
                            .shadow(color: Manor.ruby, radius: 6)
                        Text("A MYSTERY AT TUDOR MANSION · 1926")
                            .font(Manor.display(17))
                            .tracking(3.0)
                            .foregroundStyle(Manor.secondary)
                    }

                    ClueWordmarkLockup(subtitle: "GAME MASTER")

                    Ornament()
                        .frame(width: 500)

                    (Text("Inspector Brown needs your help. ")
                        .font(Manor.quote(27))
                        .foregroundStyle(Manor.lightGold)
                     + Text("Gather your fellow detectives on their phones and uncover Who, What, Where, and When.")
                        .font(Manor.prose(27))
                        .foregroundStyle(Manor.cream))
                        .lineSpacing(4)
                        .frame(maxWidth: 560, alignment: .leading)

                    if let error = model.error { errorBanner(error) }

                    HStack(spacing: 18) {
                        if model.saved != nil {
                            control("Resume Case", .resume, icon: "sparkles", primary: true, action: model.resume)
                                .accessibilityIdentifier("resume-case")
                        }
                        control("New Investigation", .newCase, icon: "plus", primary: model.saved == nil) {
                            model.error = nil
                            if TableAPI.normalizedOrigin(model.server) == nil { openSettings() }
                            else { sheet = .newCase }
                        }
                        .accessibilityIdentifier("new-investigation")
                    }
                    .padding(.top, 4)

                    // Frosted plum-velvet Your Investigations dossier card
                    VStack(alignment: .leading, spacing: 10) {
                        HStack {
                            SectionLabel(text: "Your Investigations", size: 19)
                            Spacer()
                            Text(model.saved != nil ? "1 CASE ON FILE" : "NO ACTIVE CASES")
                                .font(Manor.display(15))
                                .tracking(2.0)
                                .foregroundStyle(Manor.muted)
                        }

                        VStack(alignment: .leading, spacing: 10) {
                            if let saved = model.saved {
                                HStack {
                                    HStack(spacing: 7) {
                                        Circle()
                                            .fill(Manor.ruby)
                                            .frame(width: 7, height: 7)
                                            .shadow(color: Manor.ruby, radius: 4)
                                        Text("IN PROGRESS")
                                            .font(Manor.display(14))
                                            .tracking(1.8)
                                            .foregroundStyle(Manor.cream)
                                    }
                                    .padding(.horizontal, 12)
                                    .padding(.vertical, 4)
                                    .background(Manor.rubySoft, in: Capsule())
                                    .overlay { Capsule().strokeBorder(Manor.borderRuby, lineWidth: 1) }

                                    Spacer()

                                    Text("Code \(saved.code)")
                                        .font(Manor.prose(23))
                                        .foregroundStyle(Manor.secondary)
                                }

                                Text(saved.title.uppercased())
                                    .font(Manor.display(29))
                                    .tracking(1.6)
                                    .foregroundStyle(Manor.cream)
                                    .lineLimit(1)
                                    .minimumScaleFactor(0.8)

                            } else {
                                Text("NO INVESTIGATIONS YET")
                                    .font(Manor.display(25))
                                    .tracking(1.6)
                                    .foregroundStyle(Manor.cream)
                                Text("Open a case file and invite your detectives.")
                                    .font(Manor.prose(25))
                                    .foregroundStyle(Manor.secondary)
                            }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .manorPanel(cornerRadius: 14, padding: 20, frosted: true)
                    }
                    .frame(width: 560, alignment: .leading)
                    .padding(.top, 6)
                }
                .frame(maxWidth: 660, alignment: .leading)

                Spacer(minLength: 20)
            }
            .frame(maxWidth: .infinity)
            .focusSection()

            Spacer(minLength: 14)

            // Footer with hairline rule, 10-Suspect Spectrum Ribbon, and Red Reader motto
            VStack(spacing: 12) {
                Rectangle()
                    .fill(LinearGradient(colors: [.clear, Manor.borderBrass, .clear], startPoint: .leading, endPoint: .trailing))
                    .frame(height: 1)
                HStack(alignment: .center) {
                    Text("TUDOR MANSION · HAMPSHIRE · EST. 1926")
                        .font(Manor.display(15))
                        .tracking(2.6)
                        .foregroundStyle(Manor.muted)
                    Spacer()
                    SuspectSpectrumRibbon()
                    Spacer()
                    Text("“Keep that Red Reader close at hand…”")
                        .font(Manor.quote(21))
                        .foregroundStyle(Manor.secondary)
                }
            }
            .padding(.bottom, 6)
        }
    }

    private var homeFacts: some View {
        VStack(alignment: .trailing, spacing: 3) {
            Text("10 SUSPECTS · 11 VALUABLES · 11 LOCATIONS · 10 TIMES")
                .font(Manor.display(15))
                .tracking(1.2)
                .foregroundStyle(Manor.lightGold)
            Text("12,100 possible mysteries at Tudor Mansion")
                .font(Manor.prose(23))
                .foregroundStyle(Manor.cream)
        }
        .manorPanel(cornerRadius: 12, padding: 10, frosted: true)
    }

    private func caseHeader(_ session: HostSession) -> some View {
        let isSolved = stage == .ending && model.table?.winner != nil
        let isLive = stage == .active
        return VStack(spacing: 6) {
            HStack(alignment: .center, spacing: 18) {
                HStack(spacing: 18) {
                    BrandIconBadge(size: 46)
                    VStack(alignment: .leading, spacing: 2) {
                        HStack(spacing: 6) {
                            Text("❖")
                                .font(.system(size: 12))
                                .foregroundStyle(Manor.gold)
                                .accessibilityHidden(true)
                            Text("DIGITAL TABLE · CASE FILE")
                                .font(Manor.display(16))
                                .tracking(2.2)
                                .foregroundStyle(Manor.lightGold)
                        }
                        Text((model.table?.caseSettings?.theme.name ?? session.title).uppercased())
                            .font(Manor.display(29))
                            .tracking(1.6)
                            .foregroundStyle(Manor.goldText)
                            .lineLimit(1)
                            .minimumScaleFactor(0.78)
                            .accessibilityIdentifier("case-title")
                    }
                }
                .padding(.leading, 6)
                Spacer()
                if stage != .lobby, stage != .ending {
                    HStack(spacing: 10) {
                        Text("JOIN CODE")
                            .font(Manor.display(15))
                            .tracking(1.8)
                            .foregroundStyle(Manor.muted)
                        Text(session.code)
                            .font(Manor.display(25))
                            .tracking(4.5)
                            .foregroundStyle(Manor.cream)
                    }
                    .padding(.horizontal, 18)
                    .padding(.vertical, 6)
                    .background(Manor.velvetGlass, in: Capsule())
                    .overlay { Capsule().strokeBorder(Manor.borderBrass, lineWidth: 1.1) }
                }
                HStack(spacing: 8) {
                    Circle()
                        .fill(isSolved ? Manor.green : (isLive ? Manor.ruby : Manor.gold))
                        .frame(width: 8, height: 8)
                        .shadow(color: isSolved ? Manor.green : (isLive ? Manor.ruby : Manor.gold), radius: 5)
                    Text(statusTitle)
                        .font(Manor.display(19))
                        .tracking(1.6)
                        .foregroundStyle(isSolved ? Manor.green : Manor.cream)
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 7)
                .background {
                    if isSolved {
                        Capsule().fill(Manor.successDeep.opacity(0.22))
                    } else if isLive {
                        Capsule().fill(Manor.rubySoft)
                    } else {
                        Capsule().fill(Manor.velvetGlass)
                    }
                }
                .overlay {
                    Capsule().strokeBorder(
                        isSolved ? Manor.green.opacity(0.55) : (isLive ? Manor.borderRuby : Manor.borderBrass),
                        lineWidth: 1.1
                    )
                }
                Button { audio.musicEnabled.toggle() } label: {
                    Image(systemName: audio.musicEnabled ? "speaker.wave.2" : "speaker.slash")
                        .font(.system(size: 22, weight: .semibold))
                }
                .buttonStyle(ManorButtonStyle())
                .focused($focus, equals: .music)
                .accessibilityLabel(audio.musicEnabled ? "Turn music off" : "Turn music on")
                .accessibilityIdentifier("toggle-music")
                if stage == .active || stage == .lobby || stage == .setup {
                    control("End game", .close, icon: "flag") { sheet = .close }.disabled(model.busy || !model.online)
                }
                control(stage == .setup ? "Back to Lobby" : "Investigations", .home, icon: "arrow.left", action: goBack)
                    .disabled(model.busy)
            }
            .focusSection()
            Ornament()
        }
    }

    private var statusTitle: String {
        switch stage {
        case .home, .connecting: return "CONNECTING"
        case .lobby: return "LOBBY"
        case .setup: return "SETUP"
        case .active: return model.table?.turn.map { "IN PROGRESS · TURN \($0.number)" } ?? "IN PROGRESS"
        case .envelope: return "CASE SOLVED"
        case .ending:
            if model.table?.winner != nil { return "CASE SOLVED" }
            return model.table?.revealedSolution != nil ? "CASE CLOSED" : "CLOSED"
        }
    }

    private func lobby(_ table: PublicTable) -> some View {
        let count = table.players.count
        let crowded = count > 5
        let cardHeight: CGFloat = count <= 3 ? 340 : (count <= 5 ? 286 : 202)
        let slotMaxWidth: CGFloat = count <= 3 ? 286 : (count <= 5 ? 236 : 210)

        return VStack(spacing: crowded ? 10 : 14) {
            Heading(title: "Phone Lobby", size: crowded ? 44 : 52)
            HStack(alignment: .top, spacing: 28) {
                VStack(spacing: 14) {
                    Spacer(minLength: 0)
                    SectionLabel(text: "Join code")
                    Text(table.code).font(Manor.display(82)).tracking(14)
                        .foregroundStyle(Manor.goldText)
                        .shadow(color: Manor.gold.opacity(0.28), radius: 16)
                        .accessibilityIdentifier("join-code")
                    if let url = model.joinURL {
                        CodeQR(url: url)
                        Text(hostPortLabel(for: url))
                            .font(Manor.prose(26)).foregroundStyle(Manor.cream)
                            .lineLimit(1)
                            .minimumScaleFactor(0.85)
                            .accessibilityIdentifier("lobby-join-host")
                        Text("Scan with your phone to join.").font(Manor.prose(25)).foregroundStyle(Manor.secondary)
                    } else {
                        VStack(spacing: 12) {
                            Image(systemName: "qrcode.viewfinder")
                                .font(.system(size: 54, weight: .light))
                                .foregroundStyle(Manor.red)
                            Text("No phone-reachable address found.")
                                .font(Manor.display(23))
                                .foregroundStyle(Manor.red)
                                .multilineTextAlignment(.center)
                            Text("Set your Mac’s LAN IP or server URL in Settings so phones can scan the QR code.")
                                .font(Manor.prose(24))
                                .foregroundStyle(Manor.secondary)
                                .multilineTextAlignment(.center)
                        }
                        .padding(18)
                        .frame(minHeight: 262)
                        .accessibilityIdentifier("lobby-qr-unavailable")
                    }
                    control("New Join Code", .rotateCode, icon: "arrow.clockwise") {
                        Task { await model.rotateCode() }
                    }
                    .disabled(!model.online || model.busy)
                    .accessibilityIdentifier("rotate-code")
                    Spacer(minLength: 0)
                }
                .focusSection()
                .frame(width: 472)
                .frame(maxHeight: .infinity)
                .manorPanel(frosted: true)
                .overlay {
                    ArtDecoViewportFrame(inset: 10, cornerSize: 28, opacity: 0.44)
                }

                VStack(alignment: .center, spacing: crowded ? 12 : 18) {
                    HStack(spacing: 16) {
                        SectionLabel(text: table.players.isEmpty
                            ? "Assembled Detectives"
                            : "Assembled Detectives · \(table.players.count)")
                        if lobbyReady {
                            HStack(spacing: 8) {
                                Circle()
                                    .fill(Manor.green)
                                    .frame(width: 9, height: 9)
                                    .shadow(color: Manor.green, radius: 6)
                                Text("READY TO INVESTIGATE")
                                    .font(Manor.display(18))
                                    .tracking(1.8)
                                    .foregroundStyle(Manor.lightGold)
                            }
                            .padding(.horizontal, 16)
                            .padding(.vertical, 5)
                            .background(
                                LinearGradient(colors: [Manor.successDeep.opacity(0.32), Manor.royal.opacity(0.42)],
                                               startPoint: .leading, endPoint: .trailing),
                                in: Capsule()
                            )
                            .overlay { Capsule().strokeBorder(Manor.green.opacity(0.62), lineWidth: 1.2) }
                            .transition(.opacity.combined(with: .scale(scale: 0.9)))
                        }
                    }

                    Spacer(minLength: 0)

                    if table.players.isEmpty {
                        VStack(spacing: 16) {
                            Image(systemName: "person.2.wave.2")
                                .font(.system(size: 56, weight: .light))
                                .foregroundStyle(Manor.gold.opacity(0.75))
                            Text("Waiting for detectives to scan the QR code…")
                                .font(Manor.quote(34))
                                .foregroundStyle(Manor.secondary)
                        }
                    } else {
                        let firstHumanId = table.leadPlayerId ?? table.players.first(where: { !$0.isBot })?.id
                        VStack(spacing: crowded ? 12 : 18) {
                            ForEach(Array(stride(from: 0, to: table.players.count, by: 5)), id: \.self) { start in
                                HStack(alignment: .top, spacing: crowded ? 16 : 24) {
                                    ForEach(Array(table.players[start..<min(start + 5, table.players.count)].enumerated()), id: \.element.id) { offset, player in
                                        Group {
                                            if player.isBot {
                                                Button {
                                                    Task {
                                                        await model.removeBot(player.id)
                                                        if focus == .removeBot(player.id) { focus = .addBot }
                                                    }
                                                } label: {
                                                    EmptyView()
                                                }
                                                .buttonStyle(LobbyBotTileButtonStyle(
                                                    suspectId: player.suspectId,
                                                    playerName: player.name,
                                                    cardHeight: cardHeight,
                                                    arrivalIndex: start + offset
                                                ))
                                                .focused($focus, equals: .removeBot(player.id))
                                                .disabled(!model.online || model.busy)
                                                .accessibilityLabel("Remove \(player.name)")
                                                .accessibilityIdentifier("remove-bot-\(player.suspectId)")
                                            } else {
                                                LobbyDetectivePortrait(
                                                    suspectId: player.suspectId,
                                                    playerName: player.name,
                                                    isLead: player.id == firstHumanId,
                                                    isBot: false,
                                                    cardHeight: cardHeight,
                                                    arrivalIndex: start + offset
                                                )
                                            }
                                        }
                                        .frame(maxWidth: slotMaxWidth)
                                        .accessibilityIdentifier("seat-\(player.suspectId)")
                                    }
                                }
                            }
                        }
                    }

                    Spacer(minLength: 0)

                    if let req = table.startRequest, let reqTheme = req.themeId,
                       let themeTitle = CaseTheme(rawValue: reqTheme)?.title {
                        Text("Lead detective requested: \(themeTitle)")
                            .font(Manor.prose(26)).foregroundStyle(Manor.lightGold)
                    }
                    if table.players.isEmpty {
                        Text("At least \(table.rules.minPlayers) detectives needed to begin (up to \(table.rules.maxPlayers)).")
                            .font(Manor.prose(27)).foregroundStyle(Manor.secondary)
                    } else if table.players.count < table.rules.minPlayers {
                        let needed = table.rules.minPlayers - table.players.count
                        Text("Waiting for at least \(needed) more \(needed == 1 ? "detective" : "detectives") to join (up to \(table.rules.maxPlayers)).")
                            .font(Manor.prose(27)).foregroundStyle(Manor.secondary)
                    } else if !table.players.contains(where: { !$0.isBot }) {
                        Text("Join on at least one phone to begin.")
                            .font(Manor.prose(27)).foregroundStyle(Manor.lightGold)
                    } else if table.players.count < table.rules.maxPlayers {
                        Text("Ready to begin — more detectives can still join (up to \(table.rules.maxPlayers)).")
                            .font(Manor.prose(27)).foregroundStyle(Manor.secondary)
                    } else {
                        Text("All \(table.rules.maxPlayers) detectives assembled — ready to begin.")
                            .font(Manor.prose(27)).foregroundStyle(Manor.lightGold)
                    }
                    HStack(spacing: 28) {
                        control("Add Bot", .addBot, icon: "cpu") {
                            Task { await model.addBot() }
                        }
                        .accessibilityIdentifier("add-bot")
                        .disabled(!canAddBot(table))

                        control("Prepare Case", .prepare, primary: true, readyGlow: lobbyReady) {
                            model.prepare()
                        }
                        .accessibilityIdentifier("prepare-case")
                        .disabled(!lobbyReady || model.busy)
                    }
                    .focusSection()
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .manorPanel(frosted: true)
                .overlay {
                    if lobbyReady {
                        RoundedRectangle(cornerRadius: 16)
                            .strokeBorder(
                                LinearGradient(colors: [Manor.lightGold.opacity(0.68), Manor.gold.opacity(0.32), Manor.lightGold.opacity(0.58)],
                                               startPoint: .topLeading, endPoint: .bottomTrailing),
                                lineWidth: 1.8
                            )
                            .allowsHitTesting(false)
                    }
                }
                .animation(ManorMotion.resolve(reduceMotion, ManorMotion.spring), value: lobbyReady)
            }
            .frame(maxHeight: .infinity)
            .focusSection()
        }
        .padding(.top, 4)
        .onChange(of: lobbyReady) { if lobbyReady && sheet == nil { focus = .prepare } }
    }

    private func hostPortLabel(for url: URL) -> String {
        guard let host = url.host(percentEncoded: false) else { return url.absoluteString }
        return url.port.map { "\(host):\($0)" } ?? host
    }

    private var setupOpening: String {
        "A valuable has been stolen from Tudor Mansion. Find who took it, what they took, where it happened, and when."
    }

    private func setup(_ table: PublicTable) -> some View {
        VStack(spacing: 30) {
            Spacer(minLength: 0)
            Heading(title: "The Mystery Awaits", size: 62)
            HStack(alignment: .top, spacing: 35) {
                VStack(alignment: .leading, spacing: 22) {
                    HStack(spacing: 24) {
                        SectionLabel(text: "Expert")
                        SectionLabel(text: "\(table.players.count) detectives")
                    }
                    Ornament()
                    Text(setupOpening)
                        .font(Manor.quote(32))
                        .foregroundStyle(Manor.cream)
                        .lineSpacing(6)
                        .minimumScaleFactor(0.84)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .manorPanel(frosted: true)

                VStack(spacing: 24) {
                    HStack(spacing: 12) {
                        RedReaderLensBadge(diameter: 32)
                        SectionLabel(text: "The Case File", fleuron: false)
                    }
                    HStack(spacing: 14) {
                        ForEach(Cards.categories, id: \.1) { category in
                            VStack(spacing: 8) {
                                Text(category.0.uppercased())
                                    .font(Manor.display(22))
                                    .tracking(1.6)
                                    .foregroundStyle(Manor.lightGold)
                                ZStack {
                                    CardBackArt()
                                        .aspectRatio(0.68, contentMode: .fit)
                                        .frame(height: 150)
                                        .clipShape(RoundedRectangle(cornerRadius: 8))
                                        .overlay {
                                            RoundedRectangle(cornerRadius: 8)
                                                .strokeBorder(Manor.borderBrassStrong, lineWidth: 1.2)
                                        }
                                    Image(systemName: "lock.fill")
                                        .font(.system(size: 16, weight: .semibold))
                                        .foregroundStyle(Manor.lightGold)
                                        .padding(7)
                                        .background(Manor.abyss.opacity(0.82), in: Circle())
                                        .overlay { Circle().strokeBorder(Manor.borderBrass, lineWidth: 1) }
                                }
                            }
                            .frame(maxWidth: .infinity)
                        }
                    }
                    Text("The four solution cards stay sealed. Your phones receive your private cards when play begins.")
                        .font(Manor.prose(27)).multilineTextAlignment(.center).foregroundStyle(Manor.secondary)
                    control(model.busy ? "Dealing Cards…" : "Begin Investigation", .begin, icon: "magnifyingglass", primary: true) {
                        Task { await model.begin() }
                    }
                    .accessibilityIdentifier("begin-investigation")
                    .disabled(!model.online || model.busy)
                }
                .frame(width: 650)
                .manorPanel(frosted: true)
            }
            .focusSection()
            Spacer()
        }
    }

    private func active(_ table: PublicTable) -> some View {
        let currentSuggestion = table.activeSuggestion
        let ordered = table.orderedPlayers
        let locked = table.lockedRooms ?? []
        let superDense = table.turnIn != nil && currentSuggestion != nil
        let denseSidebar = superDense || (ordered.count > 6 && (table.turnIn != nil || currentSuggestion != nil))

        return HStack(alignment: .top, spacing: 22) {
            // Hero Board: dominates ~60% of 1080p width at full height below header.
            MansionBoard(
                table: table,
                move: model.move,
                publicReveal: model.activePublicReveal,
                onDismissPublicReveal: model.dismissPublicReveal,
                onFinishMove: model.skipMove
            )
            .frame(maxWidth: .infinity, maxHeight: .infinity)

            // Wide right command column (~40% width, full height): Now Playing, Turn Order,
            // Active Spotlight, Evidence Room card band on velvet baize, and Remote buttons.
            VStack(alignment: .leading, spacing: superDense ? 6 : (denseSidebar ? 8 : 11)) {
                // Item 144 (owner): the face row sits above the turn box.
                TurnOrderMedallions(table: table, ordered: ordered)

                if let turn = table.turn, let player = table.activePlayer {
                    NowPlayingCard(
                        table: table,
                        turn: turn,
                        player: player,
                        lastMove: model.lastMove,
                        statusText: phaseStatus(turn, table: table),
                        compact: denseSidebar,
                        hideNarration: superDense
                    )
                }

                if !locked.isEmpty {
                    HStack(spacing: 10) {
                        Image(systemName: "lock.fill")
                            .font(.system(size: 19, weight: .semibold))
                            .foregroundStyle(Manor.lightGold)
                            .accessibilityHidden(true)
                        Text("Locked: \(locked.map(Cards.name).joined(separator: ", "))")
                            .font(Manor.prose(24))
                            .foregroundStyle(Manor.cream)
                            .lineLimit(1)
                            .truncationMode(.tail)
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 8)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Manor.velvet.opacity(0.94), in: RoundedRectangle(cornerRadius: 12))
                    .overlay { RoundedRectangle(cornerRadius: 12).strokeBorder(Manor.borderBrassStrong, lineWidth: 1.1) }
                    .accessibilityIdentifier("locked-rooms-banner")
                }

                if let turnIn = table.turnIn {
                    TurnInBanner(announcement: turnIn, compact: currentSuggestion != nil || ordered.count > 5)
                }

                if let suggestion = currentSuggestion {
                    SuggestionStageCard(table: table, suggestion: suggestion, compact: table.turnIn != nil)
                }

                if let testimony = table.lastButlerClue, table.turnIn == nil, currentSuggestion == nil, table.totalPublicCardCount == 0 {
                    HStack(alignment: .top, spacing: 14) {
                        Art(name: CharacterArt.pick(CharacterArt.butler, "ashe-\(testimony.turn)"))
                            .scaledToFill()
                            .frame(width: 62, height: 62, alignment: .top)
                            .clipShape(Circle())
                            .overlay { Circle().strokeBorder(Manor.metal, lineWidth: 1.6) }
                        VStack(alignment: .leading, spacing: 4) {
                            HStack(spacing: 6) {
                                Text("❖")
                                    .font(.system(size: 13))
                                    .foregroundStyle(Manor.gold)
                                Text("ASHE’S LATEST TESTIMONY")
                                    .font(Manor.display(21))
                                    .tracking(1.6)
                                    .foregroundStyle(Manor.lightGold)
                            }
                            Text("“\(testimony.text)”")
                                .font(Manor.quote(25))
                                .foregroundStyle(Manor.cream)
                                .lineLimit(3)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(14)
                    .background {
                        RoundedRectangle(cornerRadius: 16).fill(Manor.velvetCard)
                    }
                    .overlay { RoundedRectangle(cornerRadius: 16).strokeBorder(Manor.borderBrass, lineWidth: 1.1) }
                }

                // Dynamic Evidence Room card band fills all remaining vertical space with large Card Asset Bank cards.
                EvidenceRoomStrip(
                    table: table,
                    hiddenEventIDs: model.pendingPublicRevealIDs,
                    compact: denseSidebar
                )
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
            .frame(width: 736)
            .frame(maxHeight: .infinity)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private func turnOrderRow(_ player: PublicTable.Player, table: PublicTable, size: CGFloat, compact: Bool = false) -> some View {
        let isTurn = player.id == table.turn?.playerId
        let activeStep = table.visibleDisproofStep
        let disproofStep = table.activeDisproofSteps.first { $0.playerId == player.id }
        let isDisproofSpotlight = activeStep?.playerId == player.id
        let ring = Manor.ringAccent(player.suspectId)
        return HStack(spacing: 9) {
            DetectiveMedallion(suspectId: player.suspectId, diameter: compact ? 24 : 28, active: isTurn || isDisproofSpotlight)
            Text(player.name)
                .font(Manor.prose(size))
                .foregroundStyle(player.retired ? Manor.muted : ((isTurn || isDisproofSpotlight) ? Manor.lightGold : Manor.cream))
                .lineLimit(1)
                .truncationMode(.tail)
                .accessibilityIdentifier("order-\(player.suspectId)")
            Spacer(minLength: 4)
            if let disproofStep, activeStep != nil {
                Image(systemName: disproofStep.canDisprove ? "checkmark.circle.fill" : "xmark.circle.fill")
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(disproofStep.canDisprove ? Manor.green : Manor.red)
            } else if player.retired {
                Text("Out").font(Manor.prose(22)).foregroundStyle(Manor.red)
            } else if isTurn {
                Circle()
                    .fill(Manor.lightGold)
                    .frame(width: 9, height: 9)
                    .accessibilityLabel("Current turn")
            }
        }
        .padding(.horizontal, 9)
        .padding(.vertical, compact ? 2 : 3.5)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background {
            if isDisproofSpotlight {
                RoundedRectangle(cornerRadius: 9)
                    .fill(
                        LinearGradient(
                            colors: [(activeStep?.canDisprove == true ? Manor.successDeep : Manor.royal).opacity(0.65), Manor.velvet.opacity(0.88)],
                            startPoint: .leading, endPoint: .trailing
                        )
                    )
                    .overlay {
                        RoundedRectangle(cornerRadius: 9)
                            .strokeBorder(activeStep?.canDisprove == true ? Manor.green : ring, lineWidth: 1.6)
                    }
            } else if isTurn {
                RoundedRectangle(cornerRadius: 9)
                    .fill(
                        LinearGradient(colors: [Manor.plum.opacity(0.92), Manor.velvet.opacity(0.86)],
                                       startPoint: .leading, endPoint: .trailing)
                    )
                    .overlay {
                        RoundedRectangle(cornerRadius: 9)
                            .strokeBorder(Manor.borderBrassStrong, lineWidth: 1.4)
                    }
            } else {
                RoundedRectangle(cornerRadius: 9)
                    .fill(Manor.velvetDeep.opacity(0.68))
                    .overlay {
                        RoundedRectangle(cornerRadius: 9)
                            .strokeBorder(Manor.borderSubtle, lineWidth: 0.8)
                    }
            }
        }
    }

    private func phaseStatus(_ turn: PublicTable.Turn, table: PublicTable) -> String {
        if let step = table.visibleDisproofStep {
            let name = table.playerName(step.playerId)
            if step.canDisprove, let suggestion = table.activeSuggestion {
                return "\(name) can prove \(table.playerName(suggestion.playerId)) wrong."
            }
            return "\(name) cannot disprove."
        }
        let isBot = table.activePlayer?.isBot == true
        switch turn.phase {
        case .move: return isBot ? "Bot is choosing a room…" : "Choose a room on your phone."
        case .action:
            if isBot { return "Bot is taking a turn…" }
            return "Choose an action on your phone."
        case .disprove:
            if let suggestion = table.activeSuggestion, let responderId = suggestion.responderId {
                return "\(table.playerName(responderId)) can prove \(table.playerName(suggestion.playerId)) wrong."
            }
            return "Checking detectives around the table…"
        case .observation: return "A detective is searching the room."
        case .surrender: return "Waiting for cards to be surrendered to the Evidence Room."
        case .complete: return isBot ? "Bot is finishing its turn…" : "Confirm the end of your turn on your phone."
        }
    }

    private func ending(_ table: PublicTable) -> some View {
        VStack(spacing: 18) {
            Heading(title: table.revealedSolution != nil ? "Case Closed" : "Investigation Ended", size: 70)
            if let solution = table.revealedSolution {
                if let winner = table.winner {
                    HStack(spacing: 14) {
                        DetectiveMedallion(suspectId: winner.suspectId, diameter: 48, active: true)
                        Text("WINNER · \(winner.name.uppercased())")
                            .font(Manor.display(30))
                            .tracking(2.2)
                            .foregroundStyle(Manor.green)
                            .lineLimit(1)
                            .minimumScaleFactor(0.75)
                    }
                    .padding(.horizontal, 24)
                    .padding(.vertical, 8)
                    .background(
                        LinearGradient(colors: [Manor.successDeep.opacity(0.24), Manor.velvet],
                                       startPoint: .leading, endPoint: .trailing),
                        in: Capsule()
                    )
                    .overlay { Capsule().strokeBorder(Manor.green.opacity(0.55), lineWidth: 1.2) }
                } else {
                    HStack(spacing: 12) {
                        Image(systemName: "lock.open.fill")
                            .font(.system(size: 24, weight: .semibold))
                            .foregroundStyle(Manor.lightGold)
                            .accessibilityHidden(true)
                        Text("THE THIEF ESCAPED · CASE UNSOLVED")
                            .font(Manor.display(28))
                            .tracking(2.0)
                            .foregroundStyle(Manor.lightGold)
                            .lineLimit(1)
                            .minimumScaleFactor(0.75)
                    }
                    .padding(.horizontal, 24)
                    .padding(.vertical, 8)
                    .background(
                        LinearGradient(colors: [Manor.rubySoft, Manor.velvet],
                                       startPoint: .leading, endPoint: .trailing),
                        in: Capsule()
                    )
                    .overlay { Capsule().strokeBorder(Manor.borderRuby, lineWidth: 1.2) }
                    .accessibilityIdentifier("unsolved-banner")
                }

                HStack(spacing: 34) {
                    ForEach(Cards.categories, id: \.1) { label, key in
                        if let id = solution[key] {
                            solutionCard(category: label, key: key, id: id)
                        }
                    }
                }
                .frame(maxWidth: .infinity)
                .frame(height: 360)
                .focusSection()
                if revealed.count == Cards.categories.count {
                    let closingText = model.closing
                        ?? (table.winner == nil ? "All detectives were eliminated before solving the mystery. The Case File has been opened for everyone." : nil)
                    if let closingText {
                        Text(closingText)
                            .font(Manor.quote(29))
                            .foregroundStyle(Manor.cream)
                            .lineSpacing(4)
                            .multilineTextAlignment(.center)
                            .minimumScaleFactor(0.85)
                            .frame(maxWidth: 1280)
                            .manorPanel(frosted: true)
                            .accessibilityIdentifier("case-closing-text")
                    }
                } else {
                    Text("Select each card to open the case file.").font(Manor.prose(29)).foregroundStyle(Manor.secondary)
                }
            } else {
                Text(table.status == .closed ? "The host closed this digital table." : "The thief escaped. The case remains unsolved.")
                    .font(Manor.prose(30))
                    .foregroundStyle(Manor.secondary)
            }
            Spacer(minLength: 0)
        }
        .padding(.top, 20)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private func solutionCard(category: String, key: String, id: String) -> some View {
        let open = revealed.contains(key)
        return Button {
            withAnimation(.easeInOut(duration: 0.23)) { _ = revealed.insert(key) }
        } label: {
            VStack(spacing: 10) {
                SectionLabel(text: category, fleuron: false, size: 22)
                if open {
                    CardFace(id: id).transition(.opacity.combined(with: .scale(scale: 0.83)))
                } else {
                    ZStack {
                        CardBackArt()
                            .aspectRatio(0.68, contentMode: .fit)
                            .clipShape(RoundedRectangle(cornerRadius: 9))
                            .overlay {
                                RoundedRectangle(cornerRadius: 9)
                                    .strokeBorder(Manor.borderBrassStrong, lineWidth: 1.2)
                            }
                        Image(systemName: "key.fill")
                            .font(.system(size: 20, weight: .semibold))
                            .foregroundStyle(Manor.lightGold)
                            .padding(10)
                            .background(Manor.abyss.opacity(0.82), in: Circle())
                            .overlay { Circle().strokeBorder(Manor.borderBrass, lineWidth: 1) }
                    }
                    Text("Reveal")
                        .font(Manor.display(22))
                        .tracking(1.6)
                        .foregroundStyle(Manor.cream)
                }
            }
            .frame(width: 192, height: 304)
        }
        .buttonStyle(SolutionCardButtonStyle())
        .focused($focus, equals: .reveal(key))
        .accessibilityLabel(open ? "\(category), \(Cards.name(id))" : "Reveal \(category)")
        .accessibilityIdentifier("reveal-\(key)")
    }

    private var newCase: some View {
        modal("New Investigation", icon: "folder.badge.plus", width: 1240) {
            SectionLabel(text: "Mystery")
            HStack(spacing: 28) {
                ForEach(CaseTheme.allCases) { option in
                    control(option.title, .theme(option), icon: option == theme ? "checkmark" : nil) {
                        theme = option
                    }
                }
            }
            .focusSection()
            if theme == .generated {
                Text("AI Mystery uses the provider configured on your server. Preparing this case can incur usage charges.")
                    .font(Manor.prose(26)).foregroundStyle(Manor.secondary).multilineTextAlignment(.center)
            }
            Text("Detectives join from their phones in the lobby (2–10 players). Start whenever everyone is ready.")
                .font(Manor.prose(27)).foregroundStyle(Manor.secondary).multilineTextAlignment(.center)
            if let error = model.error { errorBanner(error) }
            HStack(spacing: 28) {
                control("Cancel", .dismiss, action: dismissSheet).disabled(model.busy)
                control(model.busy ? "Opening Table…" : "Open Phone Lobby", .create, primary: true) {
                    Task {
                        await model.create(theme: theme)
                        if model.session != nil { dismissSheet() }
                    }
                }
                .accessibilityIdentifier("open-phone-lobby")
                .disabled(model.busy)
            }
            .focusSection()
        }
    }

    private var settings: some View {
        let previewOrigin = TableAPI.normalizedOrigin(serverDraft).flatMap {
            TableAPI.reachableJoinOrigin(for: $0, override: joinDraft, lanIP: model.detectedLANIP)?.absoluteString
        }
        return modal("Settings", icon: "gearshape", width: 960) {
            VStack(alignment: .leading, spacing: 10) {
                SectionLabel(text: "Server address")
                TextField("Server address", text: $serverDraft,
                          prompt: Text("http://192.168.0.x:5173 or https://…").foregroundStyle(focus == .server ? Manor.velvet : Manor.muted))
                    .foregroundStyle(focus == .server ? Manor.onGold : Manor.cream)
                    .textContentType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                    .focused($focus, equals: .server)
                    .accessibilityIdentifier("server-address")
                SectionLabel(text: "Phone address (optional)")
                TextField("Phone address", text: $joinDraft,
                          prompt: Text("Same as server address").foregroundStyle(focus == .joinAddress ? Manor.velvet : Manor.muted))
                    .foregroundStyle(focus == .joinAddress ? Manor.onGold : Manor.cream)
                    .textContentType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                    .focused($focus, equals: .joinAddress)
                    .accessibilityIdentifier("phone-address")
                if let previewOrigin {
                    Text("Lobby QR phones will open: \(previewOrigin)")
                        .font(Manor.prose(24))
                        .foregroundStyle(Manor.lightGold)
                        .lineLimit(1)
                        .truncationMode(.middle)
                        .accessibilityIdentifier("settings-qr-preview")
                } else {
                    Text("Use a LAN IP or public URL reachable from players’ phones.")
                        .font(Manor.prose(24)).foregroundStyle(Manor.secondary)
                }
            }
            .focusSection()
            control("Menu Music · \(audio.musicEnabled ? "On" : "Off")", .musicSetting,
                    icon: audio.musicEnabled ? "speaker.wave.2" : "speaker.slash") {
                audio.musicEnabled.toggle()
            }
            .accessibilityIdentifier("music-setting")
            .focusSection()
            if let settingsError { errorBanner(settingsError) }
            HStack(spacing: 28) {
                control("Cancel", .dismiss, action: dismissSheet)
                control("Save Settings", .save, primary: true) {
                    settingsError = model.saveSettings(server: serverDraft, joinAddress: joinDraft)
                    if settingsError == nil { dismissSheet() }
                }
                .accessibilityIdentifier("save-settings")
            }
            .focusSection()
        }
    }

    private var closeConfirmation: some View {
        modal("End game", icon: "flag", iconColor: Manor.red, width: 760) {
            Text("End the game for all detectives?")
                .foregroundStyle(Manor.cream)
                .multilineTextAlignment(.center)
            HStack(spacing: 28) {
                control("Keep Playing", .dismiss, action: dismissSheet)
                control("End game", .close, primary: true) {
                    dismissSheet()
                    Task { await model.close() }
                }
            }
            .focusSection()
        }
    }

    /// Item 140 (owner): the TV keeps the verdict sealed while the phones run their accusation reveal, then shows it at
    /// the same beat as the phone's stamp (AccusationReveal.tsx: 4600 ms + 380 ms per correct card), so nobody can look
    /// up at the TV and spoil the result.
    @ViewBuilder
    private func momentCard(_ moment: PublicMoment) -> some View {
        if moment.kind == .turnIn {
            inspectorSummons(moment)
        } else if moment.kind == .inspector && moment.art == "Inspector screen" {
            inspectorNotice(moment)
        } else if moment.kind == .accusation {
            VerdictGate(momentId: moment.id, delay: 4.6 + 0.38 * Double(moment.correctCount ?? 0),
                        suspense: { verdictSuspense(moment) },
                        verdict: { momentCardBody(moment) })
                .id(moment.id)
        } else {
            momentCardBody(moment)
        }
    }

    /// Item 187 (owner): Inspector Brown's notices (and Ashe's) in the summons' design, timed, no button.
    private func inspectorNotice(_ moment: PublicMoment) -> some View {
        let butler = moment.title == "Ashe the Butler"
        return VStack(spacing: 18) {
            Text(butler ? "❖  ASHE THE BUTLER" : "❖  SCOTLAND YARD · INSPECTOR BROWN")
                .font(Manor.display(22)).tracking(4).foregroundStyle(Color(red: 0.91, green: 0.64, blue: 0.49))
            ZStack {
                if let image = Art.load(named: CharacterArt.pick(butler ? CharacterArt.butler : CharacterArt.inspector, moment.id)) {
                    Image(uiImage: image).resizable().scaledToFill().frame(width: 240, height: 240, alignment: .top)
                }
            }
            .frame(width: 240, height: 240)
            .clipShape(Circle())
            .overlay { Circle().strokeBorder(Manor.gold, lineWidth: 5) }
            .shadow(color: Color(red: 0.84, green: 0.29, blue: 0.18).opacity(0.6), radius: 40)
            Text(moment.title.uppercased())
                .font(Manor.display(64)).tracking(5).foregroundStyle(Manor.lightGold)
                .multilineTextAlignment(.center)
                .shadow(color: Manor.gold.opacity(0.4), radius: 20)
            if !moment.detail.isEmpty {
                Text("“\(moment.detail)”")
                    .font(Manor.quote(36)).foregroundStyle(Manor.cream)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 34).padding(.vertical, 22)
                    .frame(maxWidth: 1300)
                    .background(Color.white.opacity(0.07), in: RoundedRectangle(cornerRadius: 18))
                    .overlay { RoundedRectangle(cornerRadius: 18).strokeBorder(Manor.gold.opacity(0.35), lineWidth: 1.4) }
            }
        }
        .padding(.horizontal, 60)
    }

    /// Item 184 (owner): the TV's Inspector summons, in the phone pop-up's design; the TV holds the only Continue.
    private func inspectorSummons(_ moment: PublicMoment) -> some View {
        let continuing = model.continuingMomentId == moment.id
        let who: String = {
            guard moment.roomId != nil, let room = moment.scopeLabel else { return "EVERY DETECTIVE MUST TURN IN A CARD" }
            let names = ListFormatter.localizedString(byJoining: moment.summonedNames)
            return "\(names.isEmpty ? "THE DETECTIVES" : names.uppercased()) IN THE \(room.uppercased()) MUST TURN IN A CARD"
        }()
        return VStack(spacing: 18) {
            Text("❖  SCOTLAND YARD · INTERRUPTION")
                .font(Manor.display(22)).tracking(4).foregroundStyle(Color(red: 0.91, green: 0.64, blue: 0.49))
            ZStack {
                if let image = Art.load(named: CharacterArt.pick(CharacterArt.inspector, moment.id)) {
                    Image(uiImage: image).resizable().scaledToFill()
                        .frame(width: 260, height: 260, alignment: .top)
                }
            }
            .frame(width: 260, height: 260)
            .clipShape(Circle())
            .overlay { Circle().strokeBorder(Manor.gold, lineWidth: 5) }
            .shadow(color: Color(red: 0.84, green: 0.29, blue: 0.18).opacity(0.6), radius: 40)
            Text("INSPECTOR BROWN")
                .font(Manor.display(72)).tracking(6).foregroundStyle(Manor.lightGold)
                .shadow(color: Manor.gold.opacity(0.4), radius: 20)
            Text("has summoned the detectives").font(Manor.quote(34)).foregroundStyle(Manor.cream)
            if !moment.detail.isEmpty {
                Text("“\(moment.detail)”")
                    .font(Manor.quote(36)).foregroundStyle(Manor.cream)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 34).padding(.vertical, 22)
                    .frame(maxWidth: 1300)
                    .background(Color.white.opacity(0.07), in: RoundedRectangle(cornerRadius: 18))
                    .overlay { RoundedRectangle(cornerRadius: 18).strokeBorder(Manor.gold.opacity(0.35), lineWidth: 1.4) }
            }
            Text(who)
                .font(Manor.display(24)).tracking(3)
                .foregroundStyle(Color(red: 1, green: 0.95, blue: 0.9))
                .padding(.horizontal, 26).padding(.vertical, 10)
                .background(Color(red: 0.70, green: 0.15, blue: 0.12), in: Capsule())
            control(continuing ? "Continuing…" : "Continue", .continueMoment, primary: true) {
                Task { await model.continueCurrentMoment() }
            }
            .disabled(continuing || !model.online || !model.hasHostToken)
            .accessibilityIdentifier("continue-moment")
            Text("Detectives choose their card on their phones, then continue here.")
                .font(Manor.quote(26)).foregroundStyle(Manor.cream.opacity(0.65))
        }
        .padding(.horizontal, 60)
    }

    private func verdictSuspense(_ moment: PublicMoment) -> some View {
        VStack(spacing: 22) {
            Text(moment.turn.map { "❖  TURN \($0) · ACCUSATION" } ?? "❖  ACCUSATION")
                .font(Manor.display(20))
                .tracking(3.2)
                .foregroundStyle(Manor.secondary)
            if let suspectId = moment.suspectId {
                DetectiveMedallion(suspectId: suspectId, diameter: 112, active: true)
            }
            Heading(title: "The Case File Opens", size: 46)
            Ornament().frame(width: 360)
            SealedCaseFileRow()
            Text("Inspector Brown opens the case file…")
                .font(Manor.quote(34))
                .foregroundStyle(Manor.cream)
                .shadow(color: .black.opacity(0.75), radius: 10, y: 3)
        }
        .padding(.horizontal, 64)
        .padding(.vertical, 44)
    }

    private func momentCardBody(_ moment: PublicMoment) -> some View {
        let isAlert = moment.tone == .alert
        let crestColor: Color = isAlert ? Manor.red : (moment.tone == .violet ? Manor.textAccent("S09") : Manor.lightGold)
        let moreWaiting = max(0, model.moments.count - 1)
        let isContinuing = model.continuingMomentId == moment.id
        let artHeight: CGFloat = moment.scopeLabel != nil ? 268 : 326
        let eyebrow: String = {
            if moment.kind == .turnIn {
                return "❖  SCOTLAND YARD · INTERRUPTION"
            }
            if moment.kind == .suggestion { return "❖  SUGGESTION RESULT" }
            if moment.kind == .search { return "❖  SEARCH THE ROOM" }
            if moment.kind == .passage {
                if let turn = moment.turn, turn > 0 {
                    return "❖  TURN \(turn) · SECRET PASSAGE"
                }
                return "❖  SECRET PASSAGE"
            }
            if let turn = moment.turn, turn > 0 {
                return "❖  TURN \(turn) · \(moment.kind == .butler ? "ASHE’S TESTIMONY" : moment.kind == .accusation ? "VERDICT" : "INSPECTOR’S NOTE")"
            }
            return moment.kind == .butler ? "❖  ASHE THE BUTLER" : "❖  SCOTLAND YARD BULLETIN"
        }()

        return VStack(spacing: 16) {
            if isAlert && moment.kind == .accusation {
                RedReaderLensBadge(diameter: 64)
            } else {
                Image(systemName: moment.icon)
                    .font(.system(size: 30, weight: .light))
                    .foregroundStyle(crestColor)
                    .padding(16)
                    .background(
                        RadialGradient(colors: [crestColor.opacity(0.28), Manor.plum.opacity(0.45)],
                                       center: .center, startRadius: 4, endRadius: 42),
                        in: Circle()
                    )
                    .overlay { Circle().strokeBorder(crestColor.opacity(0.55), lineWidth: 1.4) }
                    .shadow(color: crestColor.opacity(0.45), radius: 22)
                    .accessibilityHidden(true)
            }

            Text(eyebrow)
                .font(Manor.display(20))
                .tracking(3.2)
                .foregroundStyle(isAlert || moment.kind == .turnIn ? Manor.red : Manor.secondary)

            Heading(title: moment.title, size: 46)
            Ornament().frame(width: 360)

            if let search = moment.search {
                // Item 175 (owner): the table sees only right or wrong; the close-up is on the searcher's phone.
                Text(search.correct ? "✓  RIGHT" : "✗  WRONG")
                    .font(Manor.display(64)).tracking(6)
                    .foregroundStyle(search.correct ? Manor.lightGold : Manor.red)
                    .padding(.vertical, 30)
            } else if let art = moment.art {
                // Double-beveled brass frame with Art Deco corner ticks per THEME.md §7.5
                ZStack {
                    Art(name: art)
                        .scaledToFill()
                        .frame(width: 660, height: artHeight, alignment: .top)
                        .clipped()
                    RadialGradient(
                        colors: [.clear, .clear, Manor.abyss.opacity(0.82)],
                        center: .center, startRadius: 110, endRadius: 360
                    )
                    LinearGradient(
                        colors: [Manor.abyss.opacity(0.18), .clear, .clear, Manor.abyss.opacity(0.84)],
                        startPoint: .top, endPoint: .bottom
                    )
                }
                .frame(width: 660, height: artHeight)
                .clipShape(RoundedRectangle(cornerRadius: 20))
                .overlay {
                    RoundedRectangle(cornerRadius: 20)
                        .strokeBorder(Manor.metal, lineWidth: 2.2)
                }
                .overlay {
                    RoundedRectangle(cornerRadius: 16)
                        .strokeBorder(Manor.borderBrass, lineWidth: 1)
                        .padding(5)
                }
                .overlay {
                    ArtDecoViewportFrame(inset: 6, cornerSize: 28, opacity: 0.65)
                }
                .shadow(color: crestColor.opacity(0.26), radius: 34)
                .shadow(color: .black.opacity(0.75), radius: 30, y: 12)
            } else if moment.kind == .passage {
                passageShowcase(moment)
            } else if moment.kind == .accusation {
                VStack(spacing: 18) {
                    if let suspectId = moment.suspectId {
                        DetectiveMedallion(suspectId: suspectId, diameter: 112, active: true)
                    }
                    if let correct = moment.correctCount {
                        HStack(spacing: 16) {
                            ForEach(0..<4, id: \.self) { index in
                                let hit = index < correct
                                Image(systemName: hit ? "checkmark.circle.fill" : "xmark.circle.fill")
                                    .font(.system(size: 36))
                                    .foregroundStyle(hit ? Manor.green : Manor.red)
                                    .shadow(color: (hit ? Manor.green : Manor.ruby).opacity(0.55), radius: 12)
                            }
                            Text("\(correct) / 4 CORRECT")
                                .font(Manor.display(26))
                                .tracking(2)
                                .foregroundStyle(Manor.cream)
                                .padding(.leading, 8)
                        }
                    }
                }
                .padding(.vertical, 6)
            }

            if let scopeLabel = moment.scopeLabel {
                Text(scopeLabel.uppercased())
                    .font(Manor.display(18))
                    .tracking(2.0)
                    .foregroundStyle(Manor.lightGold)
                    .padding(.horizontal, 18)
                    .padding(.vertical, 5)
                    .background(Manor.gold.opacity(0.16), in: Capsule())
                    .overlay { Capsule().strokeBorder(Manor.gold.opacity(0.45), lineWidth: 1) }
            }

            Text(moment.detail)
                .font(Manor.quote(34))
                .lineSpacing(5)
                .foregroundStyle(Manor.cream)
                .multilineTextAlignment(.center)
                .lineLimit(6)
                .minimumScaleFactor(0.78)
                .frame(maxWidth: 1040)
                .shadow(color: .black.opacity(0.75), radius: 10, y: 3)
                .accessibilityIdentifier("moment-detail")

            if let footerNote = moment.footerNote {
                Text(footerNote)
                    .font(Manor.prose(24))
                    .foregroundStyle(Manor.lightGold)
            }

            HStack(spacing: 32) {
                if moment.art != nil {
                    control("Listen", .narration, icon: "speaker.wave.2") { narrate(moment.detail, as: moment.voice) }
                }
                if moment.requiresContinue {
                    control(isContinuing ? "Continuing…" : "Continue", .continueMoment, primary: true) {
                        Task { await model.continueCurrentMoment() }
                    }
                    .disabled(isContinuing || !model.online || !model.hasHostToken)
                    .accessibilityIdentifier("continue-moment")
                }
            }
            .padding(.top, 4)
            .focusSection()

            if let expiry = moment.expiresAt, let duration = moment.readingDuration, duration > 0 {
                TimelineView(.periodic(from: .now, by: 0.1)) { time in
                    GeometryReader { geometry in
                        let remaining = min(1, max(0, expiry.timeIntervalSince(time.date) / duration))
                        Capsule().fill(Manor.gold.opacity(0.18))
                            .overlay(alignment: .leading) {
                                Capsule().fill(Manor.lightGold.opacity(0.82))
                                    .frame(width: geometry.size.width * remaining)
                            }
                    }
                }
                .frame(width: 300, height: 3)
                .accessibilityHidden(true)
            }

            if moreWaiting > 0 {
                Text(moreWaiting == 1 ? "1 MORE WAITING" : "\(moreWaiting) MORE WAITING")
                    .font(Manor.display(16))
                    .tracking(1.6)
                    .foregroundStyle(Manor.secondary)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 5)
                    .background(Manor.velvetDeep.opacity(0.78), in: Capsule())
                    .overlay { Capsule().strokeBorder(Manor.borderSubtle, lineWidth: 1) }
                    .accessibilityIdentifier("moment-queue-count")
            }
        }
        .padding(.horizontal, 56)
        .padding(.vertical, 32)
        .frame(maxWidth: 1320)
        .background {
            RoundedRectangle(cornerRadius: 28)
                .fill(RadialGradient(
                    colors: [Manor.velvet.opacity(0.94), Manor.abyss.opacity(0.94)],
                    center: .center, startRadius: 80, endRadius: 720
                ))
                .shadow(color: .black.opacity(0.70), radius: 28, y: 10)
        }
        .overlay {
            RoundedRectangle(cornerRadius: 28)
                .strokeBorder(isAlert ? Manor.borderRuby : Manor.borderBrass, lineWidth: 1.4)
        }
        .overlay {
            if moment.kind == .passage {
                ArtDecoViewportFrame(inset: 12, cornerSize: 32, opacity: 0.48)
            }
        }
        .transition(.opacity.combined(with: .scale(scale: reduceMotion ? 1 : 0.94)))
        .focusSection()
    }

    @ViewBuilder
    private func passageShowcase(_ moment: PublicMoment) -> some View {
        let outcome = moment.passageOutcome ?? .clear
        VStack(spacing: 16) {
            if let lead = moment.leadQuote {
                Text(lead)
                    .font(Manor.quote(28))
                    .foregroundStyle(Manor.lightGold)
                    .multilineTextAlignment(.center)
                    .shadow(color: Manor.gold.opacity(0.24), radius: 10)
                    .accessibilityIdentifier("passage-lead")
            }

            HStack(spacing: 30) {
                if let suspectId = moment.suspectId {
                    VStack(spacing: 8) {
                        DetectiveMedallion(
                            suspectId: suspectId,
                            diameter: moment.targetSuspectId != nil ? 96 : 112,
                            active: outcome != .lost,
                            pulse: outcome == .clear || outcome == .foundItem
                        )
                        .opacity(outcome == .lost ? 0.72 : 1.0)
                        if let name = moment.playerName {
                            Text(name.uppercased())
                                .font(Manor.display(18))
                                .tracking(1.6)
                                .foregroundStyle(Manor.cream)
                                .lineLimit(1)
                        }
                    }
                }

                if outcome == .peek, let targetSuspectId = moment.targetSuspectId {
                    HStack(spacing: 14) {
                        Image(systemName: "arrow.right")
                            .font(.system(size: 22, weight: .semibold))
                            .foregroundStyle(Manor.lightGold.opacity(0.85))
                            .accessibilityHidden(true)
                        passageCardToken(badgeIcon: "eye.fill", alert: false, tilt: 0)
                        Image(systemName: "arrow.right")
                            .font(.system(size: 22, weight: .semibold))
                            .foregroundStyle(Manor.lightGold.opacity(0.85))
                            .accessibilityHidden(true)
                    }

                    VStack(spacing: 8) {
                        DetectiveMedallion(suspectId: targetSuspectId, diameter: 96, active: false)
                        if let targetName = moment.targetPlayerName {
                            Text(targetName.uppercased())
                                .font(Manor.display(18))
                                .tracking(1.6)
                                .foregroundStyle(Manor.cream)
                                .lineLimit(1)
                        }
                    }
                } else if outcome == .foundItem {
                    passageCardToken(badgeIcon: "sparkles", alert: false, tilt: 5)
                } else if outcome == .droppedEvidence {
                    passageCardToken(badgeIcon: "rectangle.stack.fill", alert: true, tilt: -7)
                }
            }
            .padding(.vertical, 4)
        }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("passage-outcome-card")
    }

    private func passageCardToken(badgeIcon: String, alert: Bool, tilt: Double) -> some View {
        ZStack(alignment: .bottomTrailing) {
            CardBackArt()
                .frame(width: 78, height: 115)
                .clipShape(RoundedRectangle(cornerRadius: 10))
                .overlay {
                    RoundedRectangle(cornerRadius: 10)
                        .strokeBorder(alert ? Manor.red.opacity(0.75) : Manor.lightGold.opacity(0.75), lineWidth: 1.6)
                }
                .shadow(color: (alert ? Manor.ruby : Manor.gold).opacity(0.36), radius: 18)
                .shadow(color: .black.opacity(0.65), radius: 14, y: 6)

            Image(systemName: badgeIcon)
                .font(.system(size: 16, weight: .bold))
                .foregroundStyle(alert ? Manor.cream : Manor.onGold)
                .frame(width: 34, height: 34)
                .background(
                    alert ? AnyShapeStyle(Manor.ruby) : AnyShapeStyle(Manor.metal),
                    in: Circle()
                )
                .overlay { Circle().strokeBorder(Manor.aubergine, lineWidth: 2) }
                .offset(x: 10, y: 10)
                .accessibilityHidden(true)
        }
        .rotationEffect(.degrees(tilt))
        .accessibilityHidden(true)
    }

    private func handlePlayPause() {
        guard sheet == nil else { return }
        if let moment {
            if moment.art != nil { narrate(moment.detail, as: moment.voice) }
            return
        }
        if stage == .active, model.move != nil {
            model.skipMove()
            return
        }
        if stage == .active, model.activePublicReveal != nil {
            model.dismissPublicReveal()
            return
        }
        if audio.isNarrating {
            narrate("")
            return
        }
        switch stage {
        case .setup:
            narrate(setupOpening)
        case .active:
            if let text = model.table?.turnIn?.message {
                narrate(text, as: .inspector)
            } else if let text = model.table?.lastButlerClue?.text {
                narrate(text, as: .butler)
            } else if let text = model.table?.opening {
                narrate(text)
            }
        case .ending:
            if revealed.count == Cards.categories.count, let closing = model.closing {
                narrate(closing)
            }
        case .home, .connecting, .lobby, .envelope:
            break
        }
    }

    private func narrate(_ text: String, as role: TableAudio.Role? = nil) {
        audio.toggleNarration(text, role: role, session: model.session, code: model.table?.code)
    }

    private func modal<Content: View>(_ title: String, icon: String, iconColor: Color = Manor.lightGold,
                                     width: CGFloat, @ViewBuilder content: () -> Content) -> some View {
        VStack(spacing: 20) {
            Image(systemName: icon).font(.system(size: 29, weight: .light))
                .foregroundStyle(iconColor).padding(13)
                .background(Manor.plum, in: Circle())
                .overlay { Circle().strokeBorder(iconColor.opacity(0.55), lineWidth: 1.2) }
                .accessibilityHidden(true)
            Heading(title: title, size: 42)
            Ornament().frame(width: 300)
            content()
        }
        .padding(18)
        .frame(width: width)
        .manorPanel(cornerRadius: 22, padding: 28, frosted: true)
        .overlay {
            ArtDecoViewportFrame(inset: 10, cornerSize: 28, opacity: 0.42)
        }
        .focusSection()
    }

    private func connectionBanner(_ text: String) -> some View {
        HStack(spacing: 12) {
            Image(systemName: model.networkAvailable ? "arrow.triangle.2.circlepath" : "wifi.slash")
                .font(.system(size: 22, weight: .semibold))
                .foregroundStyle(Manor.lightGold)
                .accessibilityHidden(true)
            Text(text)
                .font(Manor.prose(25))
                .foregroundStyle(Manor.lightGold)
        }
        .padding(.horizontal, 18)
        .padding(.vertical, 6)
        .background(Manor.velvet.opacity(0.92), in: Capsule())
        .overlay { Capsule().strokeBorder(Manor.borderBrassStrong, lineWidth: 1.1) }
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("connection-banner")
    }

    private func errorBanner(_ error: String) -> some View {
        Text(error).font(Manor.prose(27)).foregroundStyle(Manor.red)
            .multilineTextAlignment(.center).padding(.vertical, 4)
            .accessibilityIdentifier("host-error")
    }

    private func openSettings() {
        serverDraft = model.server
        joinDraft = model.joinAddress
        settingsError = nil
        sheet = .settings
    }

    private func dismissSheet() {
        sheet = nil
        model.error = nil
    }

    private func continueEnvelope() {
        if !envelopeArrest, model.table?.revealedSolution?["suspectId"] != nil {
            withAnimation(.easeInOut(duration: 0.8)) { envelopeArrest = true }
            Task { try? await Task.sleep(nanoseconds: 300_000_000); focus = .dismiss }
            return
        }
        withAnimation(.easeInOut(duration: 0.5)) { envelopeArrest = false }
        if model.closing?.isEmpty == false {
            withAnimation(.easeInOut(duration: 0.8)) { envelopeStory = true }
            Task { try? await Task.sleep(nanoseconds: 300_000_000); focus = .dismiss }
        } else { finishGame() }
    }

    private func arrestScene(_ culprit: String) -> some View {
        VStack(spacing: 26) {
            Text("❖  SCOTLAND YARD · THE ARREST")
                .font(Manor.display(24)).tracking(3.6).foregroundStyle(Manor.lightGold)
            ZStack {
                if let image = Art.load(named: "arrest-\(culprit)") {
                    Image(uiImage: image).resizable().scaledToFill()
                }
            }
            .frame(width: 960, height: 540)
            .clipShape(RoundedRectangle(cornerRadius: 20))
            .overlay { RoundedRectangle(cornerRadius: 20).strokeBorder(Manor.metal, lineWidth: 2.4) }
            .shadow(color: .black.opacity(0.7), radius: 30, y: 12)
            (Text(Cards.name(culprit)).foregroundStyle(Manor.lightGold) + Text(" is taken into custody.").foregroundStyle(Manor.cream))
                .font(Manor.quote(38))
            // Owner (Dec 7): the arrest and what really happened show together.
            if let closing = model.closing, !closing.isEmpty {
                Text(closing)
                    .font(Manor.quote(30)).foregroundStyle(Manor.cream)
                    .multilineTextAlignment(.center).lineSpacing(6)
                    .frame(maxWidth: 1400)
                    .minimumScaleFactor(0.6)
            }
            control("Finish Game", .dismiss, primary: true) { finishGame() }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .transition(.opacity)
    }

    private func finishGame() {
        envelopeArrest = false
        envelopeStory = false
        model.finishEnvelope()
        model.leave()
    }

    private var solvedStory: some View {
        VStack(spacing: 34) {
            Text("❖  WHAT REALLY HAPPENED")
                .font(Manor.display(26)).tracking(3.6).foregroundStyle(Manor.lightGold)
            Text(model.closing ?? "")
                .font(Manor.quote(40))
                .foregroundStyle(Manor.cream)
                .multilineTextAlignment(.center)
                .lineSpacing(10)
                .frame(maxWidth: 1400)
                .shadow(color: .black.opacity(0.85), radius: 14, y: 3)
                .minimumScaleFactor(0.6)
            control("Finish Game", .dismiss, primary: true) { finishGame() }
        }
        .padding(.horizontal, 90)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(RadialGradient(colors: [Manor.abyss.opacity(0.35), Manor.abyss.opacity(0.75)], center: .center, startRadius: 80, endRadius: 1100))
        .transition(.opacity)
    }

    private func goBack() {
        guard !model.busy else { return }
        if sheet != nil { dismissSheet() }
        else if let moment {
            if moment.requiresContinue { Task { await model.continueCurrentMoment() } }
        }
        else if stage == .active, model.move != nil { model.skipMove() }
        else if stage == .active, model.activePublicReveal != nil { model.dismissPublicReveal() }
        else if stage == .setup { model.cancelSetup() }
        else if stage != .home { model.leave() }
    }
}

private struct ExitHandler: ViewModifier {
    let enabled: Bool
    let action: () -> Void

    func body(content: Content) -> some View {
        if enabled { content.onExitCommand(perform: action) }
        else { content }
    }
}


/// Holds a sealed "suspense" face for `delay` seconds, then reveals the verdict (item 140).
@MainActor struct VerdictGate<Suspense: View, Verdict: View>: View {
    /// Item 166: a verdict already revealed on this TV shows straight away if the pop-up is drawn again
    /// (app relaunched by an update, reconnect), instead of replaying the suspense and verdict a second time.
    static var seenKey: String { "clue-verdicts-revealed" }
    static func wasRevealed(_ id: String) -> Bool { (UserDefaults.standard.stringArray(forKey: seenKey) ?? []).contains(id) }
    static func markRevealed(_ id: String) {
        var seen = UserDefaults.standard.stringArray(forKey: seenKey) ?? []
        guard !seen.contains(id) else { return }
        seen.append(id)
        UserDefaults.standard.set(Array(seen.suffix(40)), forKey: seenKey)
    }
    let momentId: String
    let delay: Double
    @ViewBuilder let suspense: () -> Suspense
    @ViewBuilder let verdict: () -> Verdict
    @State private var revealed: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    init(momentId: String, delay: Double, @ViewBuilder suspense: @escaping () -> Suspense, @ViewBuilder verdict: @escaping () -> Verdict) {
        self.momentId = momentId
        self.delay = delay
        self.suspense = suspense
        self.verdict = verdict
        _revealed = State(initialValue: Self.wasRevealed(momentId))
    }

    var body: some View {
        ZStack {
            if revealed {
                verdict().transition(.opacity.combined(with: .scale(scale: 0.94)))
            } else {
                suspense().transition(.opacity)
            }
        }
        .task {
            guard !revealed else { return }
            try? await Task.sleep(nanoseconds: UInt64(max(0, delay) * 1_000_000_000))
            guard !Task.isCancelled else { return }
            Self.markRevealed(momentId)
            withAnimation(reduceMotion ? nil : .spring(response: 0.55, dampingFraction: 0.82)) { revealed = true }
        }
    }
}

/// Four sealed case-file cards that breathe while the verdict is pending.
@MainActor struct SealedCaseFileRow: View {
    @State private var pulse = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        HStack(spacing: 22) {
            ForEach(0..<4, id: \.self) { index in
                CardBackArt()
                    .frame(width: 118, height: 174)
                    .clipShape(RoundedRectangle(cornerRadius: 10))
                    .overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(Manor.borderBrassStrong, lineWidth: 1.4) }
                    .shadow(color: Manor.gold.opacity(pulse ? 0.42 : 0.12), radius: pulse ? 22 : 8)
                    .scaleEffect(pulse ? 1.03 : 1)
                    .animation(reduceMotion ? nil : .easeInOut(duration: 1.1).repeatForever().delay(Double(index) * 0.18), value: pulse)
            }
        }
        .onAppear { pulse = true }
    }
}


/// Item 151: the solved-case envelope on the main screen. It lands, opens, the four answer cards slide out and flip,
/// and it then waits for Continue (it never clears on its own).
@MainActor struct CaseEnvelopeReveal<Continue: View>: View {
    let table: PublicTable
    let onDone: () -> Void
    @ViewBuilder let continueControl: () -> Continue
    @State private var landed = false
    @State private var turned = false
    @State private var flapOpen = false
    @State private var cardsOut = 0
    @State private var cardsFlipped = 0
    @State private var done = false
    @State private var stamped = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private let order: [(key: String, label: String)] = [("suspectId", "WHO"), ("locationId", "WHERE"), ("timeId", "WHEN"), ("itemId", "WHAT")]

    var body: some View {
        let solution = table.revealedSolution ?? [:]
        VStack(spacing: 20) {
            Text("❖  SCOTLAND YARD · THE CASE FILE")
                .font(Manor.display(24)).tracking(3.4).foregroundStyle(Manor.lightGold)
            ZStack {
                envelope
                    .frame(width: 480, height: 300)
                    .rotationEffect(.degrees(landed ? -2 : -14))
                    .offset(y: landed ? (stamped ? -20 : 0) : -900)
                    .scaleEffect(stamped ? 0.86 : 1)
                    .opacity(landed && !stamped ? 1 : 0)
                // Item 153: a big green rubber stamp lands where the envelope was.
                Text("CASE SOLVED")
                    .font(Manor.display(104)).fontWeight(.bold).tracking(7)
                    .foregroundStyle(Color(red: 0.24, green: 0.81, blue: 0.49))
                    .padding(.horizontal, 40).padding(.vertical, 12)
                    .background(Color(red: 0.04, green: 0.14, blue: 0.09).opacity(0.45), in: RoundedRectangle(cornerRadius: 14))
                    .overlay { RoundedRectangle(cornerRadius: 14).strokeBorder(Color(red: 0.24, green: 0.81, blue: 0.49), lineWidth: 6) }
                    .overlay { RoundedRectangle(cornerRadius: 8).strokeBorder(Color(red: 0.24, green: 0.81, blue: 0.49).opacity(0.8), lineWidth: 2).padding(11) }
                    .shadow(color: Color(red: 0.24, green: 0.81, blue: 0.49).opacity(0.5), radius: 30)
                    .rotationEffect(.degrees(-6))
                    .scaleEffect(stamped ? 1 : 2.3)
                    .opacity(stamped ? 1 : 0)
            }
            .frame(height: 300)
            HStack(spacing: 40) {
                ForEach(Array(order.enumerated()), id: \.offset) { index, entry in
                    VStack(spacing: 12) {
                        ZStack {
                            if cardsFlipped > index, let id = solution[entry.key] {
                                CardFace(id: id).transition(.asymmetric(insertion: .scale(scale: 0.2, anchor: .center).combined(with: .opacity), removal: .opacity))
                            } else {
                                CardBackArt()
                                    .clipShape(RoundedRectangle(cornerRadius: 12))
                                    .overlay { RoundedRectangle(cornerRadius: 12).strokeBorder(Manor.borderBrassStrong, lineWidth: 1.4) }
                            }
                        }
                        .frame(width: 170, height: 250)
                        .rotation3DEffect(.degrees(cardsFlipped > index ? 0 : 0), axis: (x: 0, y: 1, z: 0))
                        .shadow(color: .black.opacity(0.6), radius: 16, y: 10)
                        Text(entry.label).font(Manor.display(22)).tracking(2.4).foregroundStyle(Manor.lightGold)
                            .opacity(cardsFlipped > index ? 1 : 0)
                    }
                    .offset(x: cardsOut > index ? 0 : CGFloat(1.5 - Double(index)) * 236, y: cardsOut > index ? 0 : -330)
                    .scaleEffect(cardsOut > index ? 1 : 0.5)
                    .opacity(cardsOut > index ? 1 : 0)
                }
            }
            VStack(spacing: 12) {
EmptyView()
                if let winner = table.winner {
                    HStack(spacing: 14) {
                        DetectiveMedallion(suspectId: winner.suspectId, diameter: 84, active: true)
                        Text("Solved by").font(Manor.quote(44)).foregroundStyle(Manor.cream)
                        Text(winner.name).font(Manor.display(56)).foregroundStyle(Manor.lightGold).shadow(color: Manor.gold.opacity(0.45), radius: 18)
                    }
                }
                continueControl()
                    .disabled(!done)
                    .accessibilityIdentifier("envelope-continue")
            }
            .opacity(done ? 1 : 0)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .task { await play() }
    }

    private var envelope: some View {
        ZStack(alignment: .top) {
            if turned {
                ZStack(alignment: .top) {
                    envelopeLayer("envelope-pocket")
                    envelopeLayer("envelope-back").opacity(flapOpen ? 0 : 1)
                    envelopeLayer("envelope-flap")
                        .frame(height: 182)
                        .rotation3DEffect(.degrees(flapOpen ? -178 : 0), axis: (x: 1, y: 0, z: 0), anchor: .top, perspective: 0.6)
                }
                .transition(.opacity)
            } else {
                envelopeLayer("envelope-front").transition(.opacity)
            }
        }
        .rotation3DEffect(.degrees(turned ? 0 : 0), axis: (x: 0, y: 1, z: 0))
        .shadow(color: .black.opacity(0.6), radius: 26, y: 16)
    }

    private func envelopeLayer(_ name: String) -> some View {
        Group {
            if let image = Art.load(named: name) {
                Image(uiImage: image).resizable()
            } else {
                RoundedRectangle(cornerRadius: 8).fill(LinearGradient(colors: [Color(red: 0.85, green: 0.69, blue: 0.45), Color(red: 0.76, green: 0.59, blue: 0.33)], startPoint: .topLeading, endPoint: .bottomTrailing))
            }
        }
    }

    private func step(_ seconds: Double, _ change: @escaping () -> Void, animation: Animation) async {
        if !reduceMotion { try? await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000)) }
        withAnimation(reduceMotion ? nil : animation) { change() }
    }

    private func play() async {
        await step(0.3, { landed = true }, animation: .spring(response: 0.8, dampingFraction: 0.72))
        await step(1.2, { turned = true }, animation: .easeInOut(duration: 0.45))
        await step(0.7, { flapOpen = true }, animation: .easeInOut(duration: 0.6))
        for index in 0..<4 {
            await step(index == 0 ? 0.7 : 0.3, { cardsOut = index + 1 }, animation: .spring(response: 0.7, dampingFraction: 0.8))
        }
        for index in 0..<4 {
            await step(index == 0 ? 0.8 : 0.4, { cardsFlipped = index + 1 }, animation: .spring(response: 0.5, dampingFraction: 0.75))
        }
        await step(0.9, { stamped = true }, animation: .spring(response: 0.42, dampingFraction: 0.55))
        await step(0.9, { done = true }, animation: .easeOut(duration: 0.5))
        try? await Task.sleep(nanoseconds: 150_000_000)
        onDone()
    }
}


/// Item 167: the TV's half of the winning accusation, timed like the phone's reveal (seals at 4.6 s + 0.38 s each).
@MainActor struct SolvedAccusationReveal: View {
    let winner: PublicTable.Player
    let solution: [String: String]
    let turn: Int?
    @State private var lit = 0
    @State private var cardsIn = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    private let order: [(key: String, label: String)] = [("suspectId", "WHO"), ("itemId", "WHAT"), ("locationId", "WHERE"), ("timeId", "WHEN")]

    var body: some View {
        VStack(spacing: 30) {
            Text(turn.map { "❖  TURN \($0) · THE ACCUSATION" } ?? "❖  THE ACCUSATION")
                .font(Manor.display(24)).tracking(3.4).foregroundStyle(Manor.lightGold)
            HStack(spacing: 18) {
                DetectiveMedallion(suspectId: winner.suspectId, diameter: 96, active: true)
                Text("\(winner.name) accuses").font(Manor.display(54)).foregroundStyle(Manor.cream)
            }
            HStack(spacing: 40) {
                ForEach(Array(order.enumerated()), id: \.offset) { index, entry in
                    VStack(spacing: 12) {
                        // Owner: on a correct accusation the TV keeps the cards face down; the envelope reveals them.
                        CardBackArt()
                            .clipShape(RoundedRectangle(cornerRadius: 12))
                            .overlay { RoundedRectangle(cornerRadius: 12).strokeBorder(Manor.borderBrassStrong, lineWidth: 1.4) }
                            .frame(width: 220, height: 324)
                        .shadow(color: .black.opacity(0.6), radius: 16, y: 10)
                        Text(entry.label).font(Manor.display(22)).tracking(2.4).foregroundStyle(Manor.lightGold)
                    }
                    .offset(y: cardsIn ? 0 : 60)
                    .opacity(cardsIn ? 1 : 0)
                    .animation(.spring(response: 0.6, dampingFraction: 0.8).delay(Double(index) * 0.12), value: cardsIn)
                }
            }
            Text(lit < 4 ? "Inspector Brown opens the case file…" : "\(lit) of 4 correct")
                .font(Manor.quote(38)).foregroundStyle(Manor.cream)
            HStack(spacing: 26) {
                ForEach(0..<4, id: \.self) { index in
                    Circle()
                        .fill(lit > index ? Manor.lightGold : Color.clear)
                        .overlay { Circle().strokeBorder(Manor.lightGold.opacity(0.7), lineWidth: 2) }
                        .frame(width: 34, height: 34)
                        .shadow(color: lit > index ? Manor.gold.opacity(0.8) : .clear, radius: 14)
                        .scaleEffect(lit > index ? 1.12 : 1)
                }
            }
        }
        .padding(.horizontal, 64)
        .task {
            withAnimation { cardsIn = true }
            try? await Task.sleep(nanoseconds: 4_600_000_000)
            for index in 0..<4 {
                guard !Task.isCancelled else { return }
                withAnimation(reduceMotion ? nil : .spring(response: 0.35, dampingFraction: 0.6)) { lit = index + 1 }
                try? await Task.sleep(nanoseconds: 380_000_000)
            }
        }
    }
}


/// Item 172: count in, then the room slides past from left to right, then "answering on their phone".
@MainActor struct TVSearchShowcase: View {
    let search: PublicTable.Search
    let name: String
    @State private var start = Date()
    @State private var panned = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.periodic(from: .now, by: 0.2)) { context in
            let showAt = start.addingTimeInterval(search.startsInMs / 1000)
            let doneAt = showAt.addingTimeInterval(search.lookMs / 1000)
            let now = context.date
            VStack(spacing: 30) {
                Text("❖  \(name.uppercased()) SEARCHES THE ROOM")
                    .font(Manor.display(26)).tracking(3.6).foregroundStyle(Manor.lightGold)
                if now < showAt {
                    Text("\(max(1, Int(ceil(showAt.timeIntervalSince(now)))))")
                        .font(Manor.display(220)).foregroundStyle(Manor.lightGold)
                        .shadow(color: Manor.gold.opacity(0.5), radius: 30)
                    Text("Everyone watch closely.").font(Manor.quote(40)).foregroundStyle(Manor.cream)
                } else if now < doneAt {
                    scene
                        .onAppear {
                            withAnimation(reduceMotion ? nil : .linear(duration: search.lookMs / 1000)) { panned = true }
                        }
                } else {
                    Text("\(name) is answering on their phone…").font(Manor.quote(48)).foregroundStyle(Manor.cream)
                }
            }
        }
    }

    private var scene: some View {
        // Item 173 (owner): a straight left-to-right slide, the full height of the room, no zoom.
        let frameH: CGFloat = 780, frameW: CGFloat = 900
        let imageH: CGFloat = frameH, imageW: CGFloat = imageH * 16 / 9
        return ZStack(alignment: .leading) {
            if let image = Art.load(named: "search-\(search.sceneId)") {
                Image(uiImage: image).resizable().frame(width: imageW, height: imageH)
                    .offset(x: panned ? -(imageW - frameW) : 0)
            }
        }
        .frame(width: frameW, height: frameH, alignment: .leading)
        .clipped()
        .clipShape(RoundedRectangle(cornerRadius: 22))
        .overlay { RoundedRectangle(cornerRadius: 22).strokeBorder(Manor.metal, lineWidth: 2.4) }
        .shadow(color: .black.opacity(0.7), radius: 30, y: 12)
    }
}


/// Item 173: the whole room for a moment, then a zoom onto the part that proves the answer.
@MainActor struct TVSearchProof: View {
    let sceneId: String
    let box: [Double]
    let correct: Bool
    let question: String
    let answer: String
    @State private var zoomed = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        let frameW: CGFloat = 1040, frameH: CGFloat = 585
        let x = box.count == 4 ? box[0] : 0, y = box.count == 4 ? box[1] : 0
        let w = box.count == 4 ? box[2] : 1, h = box.count == 4 ? box[3] : 1
        let scale = min(3.2, max(1, min(1 / w, 1 / h) * 0.85))
        let clamp = { (centre: Double) in min(1 - 0.5 / scale, max(0.5 / scale, centre)) }
        let cx = clamp(x + w / 2), cy = clamp(y + h / 2)
        VStack(spacing: 18) {
            ZStack {
                if let image = Art.load(named: "search-\(sceneId)") {
                    Image(uiImage: image).resizable().frame(width: frameW, height: frameH)
                        .scaleEffect(zoomed ? scale : 1)
                        .offset(x: zoomed ? (0.5 - cx) * frameW * scale : 0, y: zoomed ? (0.5 - cy) * frameH * scale : 0)
                }
            }
            .frame(width: frameW, height: frameH)
            .clipped()
            .clipShape(RoundedRectangle(cornerRadius: 20))
            .overlay { RoundedRectangle(cornerRadius: 20).strokeBorder(correct ? AnyShapeStyle(Manor.metal) : AnyShapeStyle(Manor.red), lineWidth: 2.4) }
            .shadow(color: .black.opacity(0.7), radius: 26, y: 10)
            // Owner: the table learns only right or wrong; the question and answer stay private.
            Text(correct ? "✓  RIGHT" : "✗  WRONG")
                .font(Manor.display(40)).tracking(4)
                .foregroundStyle(correct ? Manor.lightGold : Manor.red)
        }
        .task {
            try? await Task.sleep(nanoseconds: 900_000_000)
            withAnimation(reduceMotion ? nil : .easeInOut(duration: 1.6)) { zoomed = true }
        }
    }
}


/// Item 176: push in toward the tunnel, bear right, darken, then get out of the way for the outcome.
@MainActor struct TVPassageWalk: View {
    let name: String?
    let onDone: () -> Void
    @State private var phase = 0
    @State private var gone = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        if !gone {
            ZStack(alignment: .bottom) {
                Color.black
                if let image = Art.load(named: "passage-walk") {
                    Image(uiImage: image).resizable().scaledToFill()
                        .scaleEffect(phase == 0 ? 1 : phase == 1 ? 3.1 : 3.6, anchor: UnitPoint(x: 0.7, y: 0.42))
                        .offset(x: phase >= 2 ? -160 : 0)
                        .rotationEffect(.degrees(phase >= 2 ? 5 : 0))
                        .brightness(phase >= 2 ? -0.6 : 0)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .clipped()
                }
                Text(name.map { "\($0) takes the secret passage…" } ?? "Into the secret passage…")
                    .font(Manor.quote(44)).foregroundStyle(Manor.cream)
                    .shadow(color: .black.opacity(0.9), radius: 14)
                    .padding(.bottom, 80)
                    .opacity(phase == 1 ? 1 : 0)
            }
            .transition(.opacity)
            .task {
                if reduceMotion { try? await Task.sleep(nanoseconds: 1_200_000_000); gone = true; onDone(); return }
                withAnimation(.easeInOut(duration: 4.0)) { phase = 1 }
                try? await Task.sleep(nanoseconds: 4_000_000_000)
                withAnimation(.easeInOut(duration: 2.0)) { phase = 2 }
                try? await Task.sleep(nanoseconds: 2_100_000_000)
                withAnimation(.easeOut(duration: 0.4)) { gone = true }
                onDone()
            }
        }
    }
}
