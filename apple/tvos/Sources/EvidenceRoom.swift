import SwiftUI

/// Rich, category-themed full-art playing card tile used in the Evidence Room gallery
/// and the live public reveal showcase (Items 30, 31, 32, 38: 1400 px Card Asset Bank face, true ~0.68 ratio).
@MainActor struct PublicEvidenceCard: View {
    let cardId: String
    var owner: String? = nil
    var width: CGFloat = 186
    var height: CGFloat = 274
    var titleSize: CGFloat = 24

    var body: some View {
        let ratio: CGFloat = 640.0 / 942.0
        let trueHeight = height
        let trueWidth = min(width, floor(trueHeight * ratio))

        VStack(spacing: 6) {
            FullArtPlayingCard(id: cardId, width: trueWidth, height: trueHeight, highRes: trueWidth >= 240, compact: trueWidth < 80)

            if let owner, !owner.isEmpty {
                Text(owner)
                    .font(Manor.prose(24))
                    .foregroundStyle(Manor.lightGold)
                    .lineLimit(1)
                    .truncationMode(.tail)
                    .frame(maxWidth: trueWidth + 16)
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel(owner.map { "\(Cards.name(cardId)), from \($0)" } ?? Cards.name(cardId))
    }
}

/// Inspector Brown's live `turn_in_card` announcement shown verbatim on the main screen
/// while invited detectives choose a card privately on their phones.
struct TurnInBanner: View {
    let announcement: PublicTable.TurnInAnnouncement
    var compact: Bool = false

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var appeared = false

    private var scopeLabel: String {
        switch announcement.scope {
        case .mostCards: "Most Cards"
        case .everyone: "All Detectives"
        case .location: announcement.roomId.map(Cards.name) ?? "Room Detectives"
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: compact ? 4 : 6) {
            HStack(spacing: 10) {
                Art(name: "Inspector Brown")
                    .scaledToFill()
                    .frame(width: compact ? 34 : 40, height: compact ? 34 : 40, alignment: .top)
                    .clipShape(Circle())
                    .overlay { Circle().strokeBorder(Manor.gold, lineWidth: 1.5) }
                    .shadow(color: Manor.gold.opacity(0.35), radius: 8)

                Text("INSPECTOR BROWN")
                    .font(Manor.display(22))
                    .tracking(1.6)
                    .foregroundStyle(Manor.lightGold)
                    .lineLimit(1)

                Spacer(minLength: 8)

                Text(scopeLabel.uppercased())
                    .font(Manor.display(20))
                    .tracking(1.1)
                    .foregroundStyle(Manor.lightGold)
                    .lineLimit(1)
                    .minimumScaleFactor(0.84)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 2)
                    .background(Manor.gold.opacity(0.16), in: Capsule())
                    .overlay { Capsule().strokeBorder(Manor.gold.opacity(0.45), lineWidth: 1) }
            }

            Text(announcement.message)
                .font(Manor.quote(compact ? 21 : 25))
                .foregroundStyle(Manor.cream)
                .lineSpacing(1)
                .lineLimit(compact ? 4 : 6)
                .minimumScaleFactor(compact ? 0.76 : 0.86)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityIdentifier("inspector-turn-in-message")

            HStack(spacing: 8) {
                Circle()
                    .fill(Manor.lightGold)
                    .frame(width: 8, height: 8)
                    .shadow(color: Manor.gold, radius: 5)
                Text("Detectives are choosing a card on their phones.")
                    .font(Manor.prose(compact ? 22 : 24))
                    .foregroundStyle(Manor.lightGold)
                    .lineLimit(1)
                    .truncationMode(.tail)
            }
        }
        .padding(compact ? 10 : 13)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background {
            RoundedRectangle(cornerRadius: 16)
                .fill(Manor.velvetCard)
                .overlay {
                    RoundedRectangle(cornerRadius: 16)
                        .fill(RadialGradient(colors: [Manor.gold.opacity(0.14), .clear],
                                             center: .topLeading, startRadius: 10, endRadius: 280))
                }
                .shadow(color: .black.opacity(0.42), radius: 10, y: 4)
        }
        .overlay {
            RoundedRectangle(cornerRadius: 16)
                .strokeBorder(
                    LinearGradient(colors: [Manor.lightGold.opacity(0.75), Manor.gold.opacity(0.32)],
                                   startPoint: .topLeading, endPoint: .bottomTrailing),
                    lineWidth: 1.5
                )
        }
        .opacity((appeared || reduceMotion) ? 1 : 0)
        .offset(y: (appeared || reduceMotion) ? 0 : 12)
        .onAppear {
            if reduceMotion { appeared = true }
            else { withAnimation(ManorMotion.spring) { appeared = true } }
        }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("inspector-turn-in-banner")
    }
}

/// Streamlined "Now Playing" strip for the Apple TV sidebar (Item 55):
/// compact three-line layout that gives the Evidence Room face-up cards maximum breathing room.
@MainActor struct NowPlayingCard: View {
    let table: PublicTable
    let turn: PublicTable.Turn
    let player: PublicTable.Player
    let lastMove: BoardMove?
    let statusText: String
    var compact: Bool = false
    var hideNarration: Bool = false

    private var roomName: String {
        Cards.name(table.positions[player.suspectId] ?? "SPECIAL01")
    }

    private var suspectName: String {
        Cards.name(player.suspectId)
    }

    private var recentMove: BoardMove? {
        guard let lastMove,
              (lastMove.turn == nil || lastMove.turn == turn.number),
              lastMove.suspectId == player.suspectId else { return nil }
        return lastMove
    }

    private var actionMeta: (icon: String, label: String) {
        if table.turnIn != nil {
            return ("magnifyingglass", "Inspector")
        }
        switch turn.phase {
        case .move:
            return ("figure.walk", "Moving")
        case .action:
            if recentMove?.secret == true {
                return ("door.left.hand.open", "Secret Passage")
            }
            return ("sparkles", "Investigating")
        case .disprove:
            let matched = table.visibleDisproofStep?.canDisprove == true || table.activeSuggestion?.responderId != nil
            return ("text.bubble.fill", matched ? "Can Prove Wrong" : "Checking")
        case .observation:
            return ("eye.fill", "Observation")
        case .surrender:
            return ("hammer.fill", "Surrender")
        case .complete:
            return ("checkmark.circle.fill", "Wrapping Up")
        }
    }

    var body: some View {
        let accent = Manor.ringAccent(player.suspectId)
        let meta = actionMeta
        let medallionSize: CGFloat = compact ? 84 : 104  // item 141: whose turn it is, big enough for the room

        HStack(alignment: .center, spacing: 20) {
            ZStack(alignment: .bottomTrailing) {
                DetectiveMedallion(suspectId: player.suspectId, diameter: medallionSize, active: true, pulse: true)
                Image(systemName: meta.icon)
                    .font(.system(size: compact ? 15 : 18, weight: .bold))
                    .foregroundStyle(Manor.black)
                    .frame(width: compact ? 30 : 36, height: compact ? 30 : 36)
                    .background(Manor.metal, in: Circle())
                    .overlay { Circle().strokeBorder(Manor.black, lineWidth: 1.8) }
                    .offset(x: 3, y: 3)
                    .accessibilityHidden(true)
            }

            VStack(alignment: .leading, spacing: compact ? 2 : 3) {
                HStack(spacing: 8) {
                    Text("TURN · \(turn.number)")
                        .font(Manor.display(compact ? 19 : 21))
                        .tracking(1.6)
                        .foregroundStyle(Manor.lightGold)
                        .accessibilityAddTraits(.isHeader)
                        .accessibilityIdentifier("turn-heading")
                    Spacer(minLength: 6)
                    Text(meta.label.uppercased())
                        .font(Manor.display(16))
                        .tracking(1.2)
                        .foregroundStyle(Manor.cream)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 2)
                        .background(Manor.gold.opacity(0.18), in: Capsule())
                        .overlay { Capsule().strokeBorder(Manor.gold.opacity(0.42), lineWidth: 1) }
                }

                Text(player.name)
                    .font(Manor.display(compact ? 40 : 50))
                    .foregroundStyle(Manor.cream)
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                    .shadow(color: accent.opacity(0.45), radius: 14)
                HStack(spacing: 8) {
                    Text(suspectName)
                        .font(Manor.prose(compact ? 22 : 25))
                        .foregroundStyle(Manor.secondary)
                        .lineLimit(1)
                        .minimumScaleFactor(0.75)
                    Spacer(minLength: 6)
                    HStack(spacing: 5) {
                        Image(systemName: "mappin.and.ellipse")
                            .font(.system(size: 15, weight: .semibold))
                            .foregroundStyle(Manor.lightGold)
                            .accessibilityHidden(true)
                        Text(roomName)
                            .font(Manor.prose(compact ? 21 : 23))
                            .foregroundStyle(Manor.lightGold)
                            .lineLimit(1)
                            .accessibilityIdentifier("turn-room")
                    }
                    .layoutPriority(1)
                }

                if !hideNarration {
                    Text(statusText)
                        .font(Manor.prose(compact ? 20 : 22))
                        .foregroundStyle(Manor.muted)
                        .lineLimit(1)
                        .minimumScaleFactor(0.84)
                        .truncationMode(.tail)
                        .accessibilityIdentifier("turn-status")
                }
            }
        }
        .padding(.horizontal, 18)
        .padding(.vertical, compact ? 12 : 16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background {
            RoundedRectangle(cornerRadius: 16)
                .fill(Manor.velvetCard)
                .overlay {
                    RoundedRectangle(cornerRadius: 16)
                        .fill(RadialGradient(colors: [accent.opacity(0.10), .clear],
                                             center: .topLeading, startRadius: 10, endRadius: 280))
                }
        }
        .overlay {
            RoundedRectangle(cornerRadius: 16)
                .strokeBorder(Manor.borderBrass, lineWidth: 1.4)
        }
        .overlay(alignment: .leading) {
            Capsule()
                .fill(accent)
                .frame(width: 4)
                .padding(.vertical, 10)
                .allowsHitTesting(false)
        }
    }
}

/// Cinematic Suggestion Stage for Apple TV:
/// displays 3 sliding card thumbnails (WHO/WHERE/WHEN/WHAT order), clockwise disproof trail,
/// and animates a face-down card flip on disproof (NEVER revealing which card was shown).
@MainActor struct SuggestionStageCard: View {
    let table: PublicTable
    let suggestion: PublicTable.Suggestion
    var compact: Bool = false

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var cardsIn = false
    @State private var disproofFlipped = false

    private var orderedCards: [(label: String, id: String)] {
        Cards.pickerCategories.compactMap { label, key in
            suggestion.cards[key].map { (label, $0) }
        }
    }

    private var suggester: PublicTable.Player? {
        table.players.first { $0.id == suggestion.playerId }
    }

    private var statusBadgeText: String {
        if let step = table.visibleDisproofStep, step.suggestionId == suggestion.id {
            return step.canDisprove ? "CAN PROVE WRONG" : "CHECKING"
        }
        switch suggestion.status {
        case .awaitingDisproof: return suggestion.responderId != nil ? "CAN PROVE WRONG" : "CHECKING"
        case .disproved: return "DISPROVED"
        case .undisproved: return "UNCHALLENGED"
        }
    }

    var body: some View {
        let accent = suggester.map { Manor.accent($0.suspectId) } ?? Manor.gold
        let cardW: CGFloat = compact ? 54 : 88
        let cardH: CGFloat = compact ? 79 : 130
        let steps = table.activeDisproofSteps
        let activeStep = table.visibleDisproofStep

        VStack(alignment: .leading, spacing: compact ? 5 : 8) {
            HStack(spacing: 10) {
                RedReaderLensBadge(diameter: 28)
                Text("\(table.playerName(suggestion.playerId).uppercased())’S SUGGESTION")
                    .font(Manor.display(21))
                    .tracking(1.4)
                    .foregroundStyle(Manor.lightGold)
                    .lineLimit(1)
                    .truncationMode(.tail)
                Spacer(minLength: 6)
                Text(statusBadgeText)
                    .font(Manor.display(16))
                    .tracking(1.2)
                    .foregroundStyle(suggestion.status == .undisproved || activeStep?.canDisprove == true ? Manor.green : Manor.lightGold)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 2)
                    .background(
                        (suggestion.status == .undisproved || activeStep?.canDisprove == true ? Manor.green : Manor.gold).opacity(0.16),
                        in: Capsule()
                    )
                    .overlay {
                        Capsule().strokeBorder(
                            (suggestion.status == .undisproved || activeStep?.canDisprove == true ? Manor.green : Manor.gold).opacity(0.45),
                            lineWidth: 1
                        )
                    }
            }

            HStack(spacing: 14) {
                Spacer(minLength: 0)
                ForEach(Array(orderedCards.enumerated()), id: \.element.id) { index, entry in
                    MiniCardThumb(cardId: entry.id, width: cardW, height: cardH)
                        .offset(y: (cardsIn || reduceMotion) ? 0 : 16)
                        .scaleEffect((cardsIn || reduceMotion) ? 1 : 0.88)
                        .opacity((cardsIn || reduceMotion) ? 1 : 0)
                        .animation(
                            ManorMotion.resolve(reduceMotion, ManorMotion.cardSpring.delay(Double(index) * ManorMotion.stagger)),
                            value: cardsIn
                        )
                }
                Spacer(minLength: 0)
            }

            if !compact, !steps.isEmpty {
                HStack(spacing: 8) {
                    ForEach(steps.suffix(4)) { step in
                        let seat = table.players.first { $0.id == step.playerId }
                        let isLit = activeStep?.id == step.id
                        HStack(spacing: 5) {
                            if let seat {
                                DetectiveMedallion(suspectId: seat.suspectId, diameter: 20, active: isLit)
                            }
                            Text(table.playerName(step.playerId))
                                .font(Manor.prose(19))
                                .foregroundStyle(step.canDisprove ? Manor.lightGold : Manor.secondary)
                                .lineLimit(1)
                            Image(systemName: step.canDisprove ? "checkmark.circle.fill" : "xmark.circle.fill")
                                .font(.system(size: 14, weight: .semibold))
                                .foregroundStyle(step.canDisprove ? Manor.green : Manor.muted)
                        }
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3)
                        .background(
                            (step.canDisprove ? Manor.successDeep.opacity(0.26) : Manor.velvetDeep.opacity(0.85)),
                            in: Capsule()
                        )
                        .overlay {
                            Capsule().strokeBorder(
                                isLit ? Manor.lightGold : (step.canDisprove ? Manor.green.opacity(0.55) : Manor.borderSubtle),
                                lineWidth: isLit ? 1.4 : 0.9
                            )
                        }
                    }
                }
            } else if !compact, !suggestion.passedPlayerIds.isEmpty {
                Text(suggestion.passedPlayerIds.count > 4
                     ? "Passed · \(suggestion.passedPlayerIds.count) detectives"
                     : "Passed · \(suggestion.passedPlayerIds.map(table.playerName).joined(separator: ", "))")
                    .font(Manor.prose(22))
                    .foregroundStyle(Manor.muted)
                    .lineLimit(1)
                    .truncationMode(.tail)
            }

            HStack(spacing: 10) {
                if suggestion.status == .disproved {
                    FlippableCard(
                        angle: (disproofFlipped || reduceMotion) ? 180 : 0,
                        back: RoundedRectangle(cornerRadius: 5)
                            .fill(Manor.velvetDeep)
                            .overlay {
                                Text("?").font(Manor.display(18)).foregroundStyle(Manor.lightGold)
                            }
                            .overlay { RoundedRectangle(cornerRadius: 5).strokeBorder(Manor.gold, lineWidth: 1) }
                            .frame(width: 26, height: 38),
                        front: CardBackArt()
                            .frame(width: 26, height: 38)
                            .clipShape(RoundedRectangle(cornerRadius: 5))
                            .overlay { RoundedRectangle(cornerRadius: 5).strokeBorder(Manor.gold, lineWidth: 1.1) }
                    )
                    .animation(ManorMotion.resolve(reduceMotion, ManorMotion.flip), value: disproofFlipped)
                } else if suggestion.status == .awaitingDisproof {
                    if let step = activeStep {
                        Image(systemName: step.canDisprove ? "checkmark.seal.fill" : "xmark.circle")
                            .font(.system(size: 20, weight: .semibold))
                            .foregroundStyle(step.canDisprove ? Manor.green : Manor.muted)
                    } else {
                        CardBackArt()
                            .frame(width: 24, height: 35)
                            .clipShape(RoundedRectangle(cornerRadius: 4))
                            .overlay { RoundedRectangle(cornerRadius: 4).strokeBorder(Manor.gold.opacity(0.65), lineWidth: 1) }
                            .opacity(0.85)
                    }
                } else {
                    Image(systemName: "checkmark.seal.fill")
                        .font(.system(size: 20))
                        .foregroundStyle(Manor.green)
                }

                Text(suggestionStatus(suggestion, table: table))
                    .font(Manor.prose(compact ? 21 : 23))
                    .foregroundStyle(suggestion.status == .undisproved || activeStep?.canDisprove == true ? Manor.green : Manor.lightGold)
                    .lineLimit(1)
                    .minimumScaleFactor(0.86)
                    .truncationMode(.tail)
                    .accessibilityIdentifier("suggestion-status")
            }
            .padding(.horizontal, 11)
            .padding(.vertical, compact ? 5 : 6)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Manor.black.opacity(0.68), in: RoundedRectangle(cornerRadius: 10))
            .overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(Manor.gold.opacity(0.26), lineWidth: 1) }
        }
        .padding(.horizontal, compact ? 9 : 13)
        .padding(.vertical, compact ? 8 : 10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background {
            RoundedRectangle(cornerRadius: 16)
                .fill(Manor.velvetCard)
                .overlay {
                    RoundedRectangle(cornerRadius: 16)
                        .fill(RadialGradient(colors: [accent.opacity(0.14), .clear],
                                             center: .topLeading, startRadius: 10, endRadius: 240))
                }
        }
        .overlay {
            RoundedRectangle(cornerRadius: 16).strokeBorder(Manor.gold.opacity(0.36), lineWidth: 1.2)
        }
        .task(id: suggestion.id) {
            cardsIn = false
            if reduceMotion { cardsIn = true }
            else {
                try? await Task.sleep(for: .milliseconds(30))
                cardsIn = true
            }
        }
        .task(id: "\(suggestion.id)-\(suggestion.status.rawValue)") {
            if suggestion.status == .disproved {
                disproofFlipped = false
                if reduceMotion { disproofFlipped = true }
                else {
                    try? await Task.sleep(for: .milliseconds(120))
                    disproofFlipped = true
                }
            }
        }
    }
}

/// Cinematic around-the-table disproof sequence shown over the mansion board while the server paces
/// clockwise through each detective (`disproofSteps` / `currentDisproofStep`, Item 54).
@MainActor struct DisproofSequenceOverlay: View {
    let table: PublicTable
    let suggestion: PublicTable.Suggestion
    let currentStep: PublicTable.DisproofStep

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var orderedCards: [(label: String, id: String)] {
        Cards.pickerCategories.compactMap { label, key in
            suggestion.cards[key].map { (label, $0) }
        }
    }

    /// Clockwise responder seats starting immediately after the suggester.
    private var responders: [PublicTable.Player] {
        let seats = table.orderedPlayers
        guard let idx = seats.firstIndex(where: { $0.id == suggestion.playerId }) else {
            return seats.filter { $0.id != suggestion.playerId }
        }
        return (1..<seats.count).map { offset in
            seats[(idx + offset) % seats.count]
        }
    }

    private var stepByPlayerId: [String: PublicTable.DisproofStep] {
        var map: [String: PublicTable.DisproofStep] = [:]
        for step in table.activeDisproofSteps {
            map[step.playerId] = step
        }
        return map
    }

    var body: some View {
        let seats = responders
        let stepsMap = stepByPlayerId
        let crowded = seats.count > 5
        let medallionBase: CGFloat = crowded ? 60 : 74
        let activePlayer = table.players.first { $0.id == currentStep.playerId }
        let activeName = table.playerName(currentStep.playerId)
        let activeAccent = activePlayer.map { Manor.ringAccent($0.suspectId) } ?? Manor.lightGold
        let headline = currentStep.canDisprove
            ? "\(activeName) can prove \(table.playerName(suggestion.playerId)) wrong"
            : "\(activeName) cannot disprove"
        let subline: String? = currentStep.canDisprove
            ? nil
            : "Passing clockwise around the table…"

        ZStack {
            RadialGradient(
                colors: [Manor.velvet.opacity(0.95), Manor.abyss.opacity(0.97)],
                center: .center, startRadius: 40, endRadius: 700
            )

            VStack(spacing: crowded ? 16 : 22) {
                HStack(spacing: 12) {
                    RedReaderLensBadge(diameter: 36)
                    Text("\(table.playerName(suggestion.playerId).uppercased())’S SUGGESTION")
                        .font(Manor.display(28))
                        .tracking(2.4)
                        .foregroundStyle(Manor.goldText)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                }

                // Suggested cards in Cluepad order (Who, Where, When, What)
                HStack(spacing: 18) {
                    ForEach(orderedCards, id: \.id) { entry in
                        FullArtPlayingCard(
                            id: entry.id,
                            width: crowded ? 104 : 118,
                            height: crowded ? 153 : 174,
                            highRes: false,
                            compact: false
                        )
                    }
                }

                Ornament().frame(width: 340)

                // Clockwise detective medallions around the table
                let rows = stride(from: 0, to: seats.count, by: 5).map { start in
                    Array(seats[start..<min(start + 5, seats.count)])
                }
                VStack(spacing: 14) {
                    ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                        HStack(spacing: crowded ? 18 : 26) {
                            ForEach(row) { seat in
                                let step = stepsMap[seat.id]
                                let isCurrent = seat.id == currentStep.playerId
                                let seatAccent = Manor.ringAccent(seat.suspectId)
                                let verdict: String = {
                                    guard let step else { return "—" }
                                    return step.canDisprove ? "Can prove wrong" : "Cannot disprove"
                                }()

                                VStack(spacing: 8) {
                                    ZStack(alignment: .bottomTrailing) {
                                        DetectiveMedallion(
                                            suspectId: seat.suspectId,
                                            diameter: isCurrent ? medallionBase + 14 : medallionBase,
                                            active: isCurrent,
                                            pulse: isCurrent
                                        )
                                        if let step {
                                            Image(systemName: step.canDisprove ? "checkmark.circle.fill" : "xmark.circle.fill")
                                                .font(.system(size: isCurrent ? 24 : 20, weight: .bold))
                                                .foregroundStyle(step.canDisprove ? Manor.green : Manor.red)
                                                .background(Manor.abyss, in: Circle())
                                                .offset(x: 4, y: 4)
                                        }
                                    }
                                    .frame(height: medallionBase + 16)

                                    Text(seat.name)
                                        .font(Manor.display(isCurrent ? 20 : 17))
                                        .tracking(1.1)
                                        .foregroundStyle(isCurrent ? Manor.cream : Manor.secondary)
                                        .lineLimit(1)
                                        .frame(maxWidth: 164)

                                    Text(verdict.uppercased())
                                        .font(Manor.display(13))
                                        .tracking(1.1)
                                        .foregroundStyle(
                                            step == nil
                                                ? Manor.muted
                                                : (step!.canDisprove ? Manor.green : (isCurrent ? Manor.red : Manor.muted))
                                        )
                                        .padding(.horizontal, 10)
                                        .padding(.vertical, 3)
                                        .background(
                                            (step?.canDisprove == true
                                                ? Manor.successDeep.opacity(0.28)
                                                : (isCurrent ? Manor.rubySoft : Manor.velvetDeep.opacity(0.75))),
                                            in: Capsule()
                                        )
                                        .overlay {
                                            Capsule().strokeBorder(
                                                isCurrent
                                                    ? (currentStep.canDisprove ? Manor.green : seatAccent)
                                                    : Manor.borderSubtle,
                                                lineWidth: isCurrent ? 1.5 : 0.9
                                            )
                                        }
                                }
                                .padding(.horizontal, 12)
                                .padding(.vertical, 10)
                                .background {
                                    RoundedRectangle(cornerRadius: 16)
                                        .fill(isCurrent ? Manor.plum.opacity(0.65) : Manor.velvetDeep.opacity(0.45))
                                }
                                .overlay {
                                    RoundedRectangle(cornerRadius: 16)
                                        .strokeBorder(
                                            isCurrent ? (currentStep.canDisprove ? Manor.green : seatAccent) : Manor.borderSubtle,
                                            lineWidth: isCurrent ? 2.2 : 1
                                        )
                                }
                                .scaleEffect(isCurrent ? 1.06 : 0.96)
                                .opacity(isCurrent ? 1.0 : (step != nil ? 0.64 : 0.44))
                                .animation(ManorMotion.resolve(reduceMotion, ManorMotion.spring), value: currentStep.id)
                            }
                        }
                    }
                }

                // Hero announcement banner for the active step
                HStack(spacing: 16) {
                    if let activePlayer {
                        DetectiveMedallion(suspectId: activePlayer.suspectId, diameter: 48, active: true)
                    }
                    VStack(alignment: .leading, spacing: 3) {
                        Text(headline)
                            .font(Manor.display(28))
                            .tracking(1.6)
                            .foregroundStyle(currentStep.canDisprove ? Manor.green : Manor.cream)
                            .accessibilityIdentifier("disproof-step-banner")
                        if let subline {
                            Text(subline)
                                .font(Manor.quote(23))
                                .foregroundStyle(Manor.secondary)
                        }
                    }
                    Spacer(minLength: 10)
                    if currentStep.canDisprove {
                        CardBackArt()
                            .frame(width: 34, height: 50)
                            .clipShape(RoundedRectangle(cornerRadius: 5))
                            .overlay { RoundedRectangle(cornerRadius: 5).strokeBorder(Manor.lightGold, lineWidth: 1.4) }
                    }
                }
                .padding(.horizontal, 24)
                .padding(.vertical, 14)
                .frame(maxWidth: 820)
                .background {
                    RoundedRectangle(cornerRadius: 16)
                        .fill(currentStep.canDisprove ? AnyShapeStyle(Manor.successDeep.opacity(0.22)) : AnyShapeStyle(Manor.velvetCard))
                }
                .overlay {
                    RoundedRectangle(cornerRadius: 16)
                        .strokeBorder(currentStep.canDisprove ? Manor.green.opacity(0.75) : activeAccent.opacity(0.75), lineWidth: 1.8)
                }
            }
            .padding(28)
        }
        .animation(ManorMotion.resolve(reduceMotion, ManorMotion.spring), value: currentStep.id)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("disproof-sequence")
    }
}

/// Adaptive Evidence Room face-up card band that fills its assigned container space and ALWAYS displays
/// EVERY face-up card (1–38) at maximum authentic 640×942 (~0.68) playing-card size using Card Asset Bank art,
/// distinct category/suspect themes, and an arrival shimmer when new cards join (Items 19, 30, 31, 32, 38).
@MainActor struct EvidenceRoomStrip: View {
    let table: PublicTable
    var hiddenEventIDs: Set<String> = []
    var compact: Bool = false

    @State private var knownIDs: Set<String>? = nil
    @State private var shimmeringIDs: Set<String> = []

    private struct StripItem: Identifiable {
        let id: String
        let cardId: String
        let owner: String?
    }

    private var allItems: [StripItem] {
        table.resolvedPublicCardEvents
            .filter { !hiddenEventIDs.contains($0.id) }
            .flatMap { event in
                event.cards.enumerated().map { idx, card in
                    let owner: String? = (event.type == .longGameTurnIn || event.type == .surrender || event.type == .passageDrop)
                        ? table.optionalPlayerName(card.playerId)
                        : nil
                    return StripItem(id: "\(event.id)-\(card.cardId)-\(idx)", cardId: card.cardId, owner: owner)
                }
            }
    }

    /// Picks the row count (1...4) that maximizes card area inside the available box while keeping every card visible
    /// and strictly bounded inside `availW × availH` so cards never collide with the header or bottom buttons.
    private func bestLayout(count: Int, availW: CGFloat, availH: CGFloat) -> (rows: Int, perRow: Int, cardW: CGFloat, cardH: CGFloat, hGap: CGFloat, vGap: CGFloat) {
        let ratio: CGFloat = 640.0 / 942.0
        let safeH = max(20, availH)
        let fallbackH = min(safeH, 88)
        let fallbackW = max(14, min(floor(fallbackH * ratio), floor(availW / CGFloat(max(1, count)))))
        var best = (rows: 1, perRow: max(1, count), cardW: fallbackW, cardH: min(safeH, floor(fallbackW / ratio)), hGap: CGFloat(6), vGap: CGFloat(6))
        var bestArea: CGFloat = 0
        let maxRows = count <= 3 ? 1 : (count <= 10 ? 2 : (count <= 24 ? 3 : 4))
        for rows in 1...maxRows {
            let perRow = (count + rows - 1) / rows
            let hGap: CGFloat = perRow > 10 ? 5 : (perRow > 6 ? 8 : 14)
            let vGap: CGFloat = rows >= 3 ? 6 : 10
            let maxW = floor((availW - hGap * CGFloat(max(0, perRow - 1))) / CGFloat(max(1, perRow)))
            let maxH = floor((safeH - vGap * CGFloat(max(0, rows - 1))) / CGFloat(rows))
            guard maxW >= 14, maxH >= 20 else { continue }
            let cardW = min(maxW, floor(maxH * ratio))
            let cardH = min(maxH, floor(cardW / ratio))
            let area = cardW * cardH
            if area > bestArea {
                bestArea = area
                best = (rows, perRow, cardW, cardH, hGap, vGap)
            }
        }
        return best
    }

    var body: some View {
        let items = allItems
        let count = items.count
        let signature = items.map(\.id).joined(separator: "|")

        VStack(alignment: .leading, spacing: compact ? 5 : 7) {
            HStack(alignment: .center, spacing: 10) {
                Image(systemName: "rectangle.stack.fill")
                    .font(.system(size: compact ? 17 : 19))
                    .foregroundStyle(Manor.gold)
                    .accessibilityHidden(true)
                Text("❖  EVIDENCE ROOM · FACE UP")
                    .accessibilityLabel("EVIDENCE ROOM · FACE UP")
                    .font(Manor.display(compact ? 20 : 22))
                    .tracking(1.5)
                    .foregroundStyle(Manor.lightGold)
                    .lineLimit(1)
                Spacer(minLength: 8)
                Text("\(count) \(count == 1 ? "CARD" : "CARDS")")
                    .font(Manor.display(compact ? 17 : 19))
                    .tracking(1.2)
                    .foregroundStyle(Manor.lightGold)
                    .padding(.horizontal, 11)
                    .padding(.vertical, 2)
                    .background(Manor.gold.opacity(0.16), in: Capsule())
                    .overlay { Capsule().strokeBorder(Manor.gold.opacity(0.42), lineWidth: 1) }
            }

            if items.isEmpty {
                Spacer(minLength: 0)
                Text("Face-up cards revealed to the table will appear here.")
                    .font(Manor.prose(compact ? 22 : 24))
                    .foregroundStyle(Manor.muted)
                    .frame(maxWidth: .infinity, alignment: .center)
                Spacer(minLength: 0)
            } else {
                GeometryReader { proxy in
                    let availW = max(proxy.size.width - 4, 120)
                    let availH = max(proxy.size.height - 4, 24)
                    let fit = bestLayout(count: count, availW: availW, availH: availH)

                    VStack(spacing: fit.vGap) {
                        ForEach(0..<fit.rows, id: \.self) { rowIndex in
                            let start = rowIndex * fit.perRow
                            let end = min(count, start + fit.perRow)
                            if start < end {
                                HStack(spacing: fit.hGap) {
                                    ForEach(items[start..<end]) { item in
                                        FullArtPlayingCard(
                                            id: item.cardId,
                                            width: fit.cardW,
                                            height: fit.cardH,
                                            highRes: fit.cardW >= 240,
                                            shimmer: shimmeringIDs.contains(item.id),
                                            compact: fit.cardW < 84
                                        )
                                        .accessibilityLabel(item.owner.map { "\(Cards.name(item.cardId)), from \($0)" } ?? Cards.name(item.cardId))
                                    }
                                }
                                .frame(maxWidth: .infinity, alignment: .center)
                            }
                        }
                    }
                    .frame(width: proxy.size.width, height: proxy.size.height, alignment: .center)
                    .clipped()
                }
                .frame(maxWidth: .infinity, minHeight: compact ? 64 : 112, maxHeight: .infinity)
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, compact ? 8 : 10)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(
            Manor.velvetCard,
            in: RoundedRectangle(cornerRadius: 16)
        )
        .overlay {
            RoundedRectangle(cornerRadius: 16)
                .strokeBorder(Manor.gold.opacity(0.42), lineWidth: 1.2)
        }
        .onChange(of: signature, initial: true) {
            let current = Set(items.map(\.id))
            guard let known = knownIDs else {
                knownIDs = current
                return
            }
            let added = current.subtracting(known)
            knownIDs = known.union(current)
            guard !added.isEmpty else { return }
            shimmeringIDs.formUnion(added)
            Task {
                try? await Task.sleep(for: .milliseconds(1600))
                shimmeringIDs.subtract(added)
            }
        }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("evidence-room-panel")
    }
}

/// Dedicated face-up Evidence Room showcase right on the active TV screen so every detective
/// can see publicly revealed cards (deal leftovers, surrenders, and long-game turn-ins) at a glance.
struct EvidenceRoomPanel: View {
    enum Density { case full, compact, summary }

    let table: PublicTable
    var density: Density = .full
    var hiddenEventIDs: Set<String> = []

    private struct DisplayItem: Identifiable {
        let id: String
        let cardId: String
        let owner: String?
        let eventId: String
        let eventCaption: String
    }

    private var events: [PublicTable.PublicCardEvent] {
        table.resolvedPublicCardEvents.filter { !hiddenEventIDs.contains($0.id) }
    }

    private var allItems: [DisplayItem] {
        events.flatMap { event in
            let cap = table.caption(for: event)
            return event.cards.enumerated().map { idx, card in
                let owner: String? = (event.type == .longGameTurnIn || event.type == .surrender || event.type == .passageDrop)
                    ? table.optionalPlayerName(card.playerId)
                    : nil
                return DisplayItem(
                    id: "\(event.id)-\(card.cardId)-\(idx)",
                    cardId: card.cardId,
                    owner: owner,
                    eventId: event.id,
                    eventCaption: cap
                )
            }
        }
    }

    var body: some View {
        let shownItems = Array(allItems.suffix(3))
        let hiddenCount = max(0, allItems.count - shownItems.count)
        let cardWidth: CGFloat = density == .compact ? 150 : 178
        let cardHeight: CGFloat = density == .compact ? 176 : 234
        let sameSource = Set(shownItems.map(\.eventId)).count == 1
        let sectionCaption = sameSource
            ? (shownItems.last?.eventCaption ?? "In the Evidence Room")
            : "Latest Face-Up Cards"

        VStack(alignment: .leading, spacing: density == .full ? 12 : 8) {
            HStack(alignment: .center, spacing: 10) {
                Image(systemName: "rectangle.stack.fill")
                    .font(.system(size: 20))
                    .foregroundStyle(Manor.gold)
                    .accessibilityHidden(true)
                Text("❖  EVIDENCE ROOM · FACE UP")
                    .accessibilityLabel("EVIDENCE ROOM · FACE UP")
                    .font(Manor.display(23))
                    .tracking(1.6)
                    .foregroundStyle(Manor.lightGold)
                    .lineLimit(1)
                    .minimumScaleFactor(0.88)
                Spacer(minLength: 8)
                Text("\(allItems.count) \(allItems.count == 1 ? "CARD" : "CARDS")")
                    .font(Manor.display(22))
                    .tracking(1.2)
                    .foregroundStyle(Manor.lightGold)
                    .lineLimit(1)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 3)
                    .background(Manor.gold.opacity(0.14), in: Capsule())
                    .overlay { Capsule().strokeBorder(Manor.gold.opacity(0.38), lineWidth: 1) }
            }

            if density == .summary {
                if allItems.isEmpty {
                    Text("Face-up cards revealed to the table will appear here.")
                        .font(Manor.prose(22))
                        .foregroundStyle(Manor.muted)
                        .lineLimit(1)
                } else {
                    let latestNames = shownItems.map { Cards.name($0.cardId) }.joined(separator: " · ")
                    Text(hiddenCount > 0
                         ? "Latest: \(latestNames) (+\(hiddenCount) more)"
                         : "Face up: \(latestNames)")
                        .font(Manor.prose(22))
                        .foregroundStyle(Manor.cream)
                        .lineLimit(1)
                        .truncationMode(.tail)
                }
            } else {
                Ornament()

                if allItems.isEmpty {
                    Text("Face-up cards revealed to the table will appear here.")
                        .font(Manor.prose(24))
                        .foregroundStyle(Manor.muted)
                        .frame(maxWidth: .infinity, alignment: .center)
                        .padding(.vertical, density == .full ? 20 : 8)
                } else {
                    Text(sectionCaption.uppercased())
                        .font(Manor.display(22))
                        .tracking(1.4)
                        .foregroundStyle(Manor.muted)
                        .lineLimit(1)
                        .truncationMode(.tail)

                    HStack(alignment: .top, spacing: 14) {
                        Spacer(minLength: 0)
                        ForEach(shownItems) { item in
                            PublicEvidenceCard(
                                cardId: item.cardId,
                                owner: item.owner,
                                width: cardWidth,
                                height: cardHeight,
                                titleSize: 22
                            )
                        }
                        Spacer(minLength: 0)
                    }

                    if hiddenCount > 0 {
                        Text("+\(hiddenCount) earlier \(hiddenCount == 1 ? "card" : "cards") · Select Evidence Room to view all")
                            .font(Manor.prose(22))
                            .foregroundStyle(Manor.lightGold)
                            .lineLimit(1)
                            .minimumScaleFactor(0.9)
                            .frame(maxWidth: .infinity, alignment: .center)
                    }
                }
            }
        }
        .padding(density == .full ? 18 : 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(
            Manor.velvetCard,
            in: RoundedRectangle(cornerRadius: 14)
        )
        .overlay {
            RoundedRectangle(cornerRadius: 14)
                .strokeBorder(Manor.gold.opacity(0.42), lineWidth: 1.2)
        }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("evidence-room-panel")
    }
}

/// Dramatic one-time reveal over the board when a new `PublicCardEvent` arrives live:
/// cards deal in face down and flip over together with gold trim and attribution.
/// Automatically wraps into balanced rows when 6–14 cards are revealed together.
struct PublicCardRevealOverlay: View {
    let event: PublicTable.PublicCardEvent
    let table: PublicTable
    let onDone: () -> Void

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var dealt = false
    @State private var flipped = false

    private var cardRows: [[(index: Int, entry: PublicTable.PublicCard)]] {
        let indexed = event.cards.enumerated().map { (index: $0.offset, entry: $0.element) }
        let perRow: Int
        switch indexed.count {
        case ...5: perRow = max(1, indexed.count)
        case 6...10: perRow = 5
        default: perRow = 5
        }
        var rows: [[(index: Int, entry: PublicTable.PublicCard)]] = []
        var cursor = 0
        while cursor < indexed.count {
            let end = min(indexed.count, cursor + perRow)
            rows.append(Array(indexed[cursor..<end]))
            cursor = end
        }
        return rows
    }

    var body: some View {
        let total = event.cards.count
        let cardWidth: CGFloat = total <= 4 ? 184 : (total == 5 ? 162 : (total <= 10 ? 150 : 144))
        let cardHeight: CGFloat = total <= 4 ? 242 : (total == 5 ? 218 : (total <= 10 ? 192 : 154))
        let hSpacing: CGFloat = total <= 4 ? 20 : 12
        let distinctOwners = Set(event.cards.compactMap(\.playerId))
        let showPerCardOwner = total <= 10 && !((event.type == .surrender || event.type == .passageDrop) && distinctOwners.count <= 1)

        ZStack {
            RadialGradient(
                colors: [Manor.velvet.opacity(0.94), Manor.abyss.opacity(0.97)],
                center: .center, startRadius: 40, endRadius: 720
            )
            VStack(spacing: total > 10 ? 10 : 14) {
                Text("NOW FACE UP FOR EVERYONE")
                    .font(Manor.display(24))
                    .tracking(3.5)
                    .foregroundStyle(Manor.muted)
                Text(table.caption(for: event).uppercased())
                    .font(Manor.display(total > 10 ? 32 : 38))
                    .tracking(2)
                    .foregroundStyle(Manor.metal)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
                    .minimumScaleFactor(0.82)
                Ornament().frame(width: 280)

                VStack(spacing: total > 10 ? 10 : 14) {
                    ForEach(Array(cardRows.enumerated()), id: \.offset) { _, row in
                        HStack(alignment: .top, spacing: hSpacing) {
                            ForEach(row, id: \.index) { item in
                                let owner = showPerCardOwner ? table.optionalPlayerName(item.entry.playerId) : nil
                                FlippingRevealCard(
                                    cardId: item.entry.cardId,
                                    owner: owner,
                                    cardWidth: cardWidth,
                                    cardHeight: cardHeight,
                                    dealt: dealt,
                                    flipped: flipped,
                                    delay: reduceMotion ? 0 : Double(min(item.index, 6)) * 0.11,
                                    reduceMotion: reduceMotion
                                )
                            }
                        }
                    }
                }
                .padding(.top, 6)

                Text("Press Back or Play/Pause to continue")
                    .font(Manor.prose(22))
                    .foregroundStyle(Manor.muted)
                    .padding(.top, 4)
            }
            .padding(28)
        }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("public-card-reveal")
        .task(id: event.id) {
            if reduceMotion {
                dealt = true
                flipped = true
                try? await Task.sleep(for: .milliseconds(3000))
                if !Task.isCancelled { onDone() }
                return
            }
            withAnimation(ManorMotion.cardSpring) {
                dealt = true
            }
            try? await Task.sleep(for: .milliseconds(850))
            guard !Task.isCancelled else { return }
            withAnimation(ManorMotion.flip) {
                flipped = true
            }
            try? await Task.sleep(for: .milliseconds(3800))
            if !Task.isCancelled { onDone() }
        }
    }
}

/// Drives a true 3D Y-axis card flip from 0° (back face upright) to 180° (front face upright),
/// switching faces cleanly at 90° so the back never renders mirrored and faces never bleed together.
private struct FlippableCard<Back: View, Front: View>: View, Animatable {
    var angle: Double
    let back: Back
    let front: Front

    var animatableData: Double {
        get { angle }
        set { angle = newValue }
    }

    var body: some View {
        let showingFront = angle >= 90
        ZStack {
            back
                .opacity(showingFront ? 0 : 1)
                .animation(nil, value: showingFront)
                .rotation3DEffect(.degrees(angle), axis: (x: 0, y: 1, z: 0), perspective: 0.6)
            front
                .opacity(showingFront ? 1 : 0)
                .animation(nil, value: showingFront)
                .rotation3DEffect(.degrees(angle - 180), axis: (x: 0, y: 1, z: 0), perspective: 0.6)
        }
    }
}

private struct FlippingRevealCard: View {
    let cardId: String
    let owner: String?
    let cardWidth: CGFloat
    let cardHeight: CGFloat
    let dealt: Bool
    let flipped: Bool
    let delay: Double
    let reduceMotion: Bool

    var body: some View {
        let back = CardBackArt()
            .frame(width: cardWidth, height: cardHeight)
            .clipShape(RoundedRectangle(cornerRadius: 11))
            .overlay {
                RoundedRectangle(cornerRadius: 11)
                    .strokeBorder(Color(hex: 0x8f733f), lineWidth: 1.5)
            }

        VStack(spacing: 8) {
            FlippableCard(
                angle: (flipped || reduceMotion) ? 180 : 0,
                back: back,
                front: PublicEvidenceCard(cardId: cardId, owner: nil, width: cardWidth, height: cardHeight, titleSize: 22)
            )
            .shadow(color: flipped ? Manor.gold.opacity(0.45) : .black.opacity(0.6), radius: flipped ? 20 : 12)
            .animation(.easeInOut(duration: 0.55).delay(delay), value: flipped)

            if let owner {
                Text(owner.uppercased())
                    .font(Manor.display(22))
                    .tracking(1.4)
                    .foregroundStyle(Manor.lightGold)
                    .lineLimit(1)
                    .truncationMode(.tail)
                    .frame(maxWidth: cardWidth + 10)
                    .opacity(flipped ? 1 : 0)
                    .animation(.easeOut(duration: 0.35).delay(delay + 0.35), value: flipped)
            }
        }
        .offset(y: dealt || reduceMotion ? 0 : 70)
        .scaleEffect(dealt || reduceMotion ? 1 : 0.82)
        .opacity(dealt || reduceMotion ? 1 : 0)
        .animation(.spring(response: 0.58, dampingFraction: 0.78).delay(delay), value: dealt)
    }
}

/// Dedicated full Evidence Room showcase modal showing every face-up card grouped by source
/// plus the latest Inspector Brown turn-in announcement verbatim.
/// Shows up to 7 cards per page so 14-card rows paginate into 2 clean symmetric pages at >= 22 pt text.
struct EvidenceRoomGallery: View {
    let table: PublicTable
    @Binding var page: Int
    let controls: (Int, Int) -> AnyView

    private struct GroupPage: Identifiable {
        let id: String
        let eventType: PublicTable.PublicCardEvent.Kind
        let eventCaption: String
        let totalInEvent: Int
        let rangeLabel: String?
        let showOwners: Bool
        let cards: [PublicTable.PublicCard]
    }

    private var pages: [GroupPage] {
        var result: [GroupPage] = []
        let chunkSize = 7
        for event in table.resolvedPublicCardEvents {
            let cap = table.caption(for: event)
            let distinctOwners = Set(event.cards.compactMap(\.playerId))
            let showOwners = event.type == .longGameTurnIn || ((event.type == .surrender || event.type == .passageDrop) && distinctOwners.count > 1)
            let totalInEvent = event.cards.count
            var start = 0
            while start < totalInEvent {
                let end = min(totalInEvent, start + chunkSize)
                let slice = Array(event.cards[start..<end])
                let rangeLabel = totalInEvent > chunkSize ? "Cards \(start + 1)–\(end) of \(totalInEvent)" : nil
                result.append(GroupPage(
                    id: "\(event.id)-\(start)",
                    eventType: event.type,
                    eventCaption: cap,
                    totalInEvent: totalInEvent,
                    rangeLabel: rangeLabel,
                    showOwners: showOwners,
                    cards: slice
                ))
                start = end
            }
        }
        return result
    }

    var body: some View {
        let allPages = pages
        let totalPages = max(1, allPages.count)
        let safePage = min(max(page, 0), totalPages - 1)
        let currentPage = allPages.isEmpty ? nil : allPages[safePage]
        let showInspectorBanner = table.turnIn != nil || (currentPage?.eventType == .longGameTurnIn && table.lastTurnIn != nil)
        let inspectorNotice = showInspectorBanner ? (table.turnIn ?? table.lastTurnIn) : nil

        VStack(spacing: 18) {
            Image(systemName: "rectangle.stack.fill")
                .font(.system(size: 28, weight: .light))
                .foregroundStyle(Manor.lightGold)
                .padding(12)
                .background(Manor.gold.opacity(0.12), in: Circle())
                .accessibilityHidden(true)

            Heading(title: "Evidence Room", size: 44)
            Ornament().frame(width: 340)

            if let notice = inspectorNotice {
                HStack(alignment: .center, spacing: 16) {
                    Art(name: "Inspector Brown")
                        .scaledToFill()
                        .frame(width: 54, height: 54, alignment: .top)
                        .clipShape(Circle())
                        .overlay { Circle().strokeBorder(Manor.gold, lineWidth: 1.5) }
                    VStack(alignment: .leading, spacing: 4) {
                        if table.turnIn != nil, currentPage?.eventType != .longGameTurnIn {
                            Text("INSPECTOR BROWN · TURN-IN IN PROGRESS")
                                .font(Manor.display(20))
                                .tracking(1.6)
                                .foregroundStyle(Manor.lightGold)
                        }
                        Text(notice.message)
                            .font(Manor.quote(26))
                            .foregroundStyle(Manor.cream)
                            .multilineTextAlignment(.leading)
                            .lineSpacing(2)
                            .fixedSize(horizontal: false, vertical: true)
                            .accessibilityIdentifier("gallery-inspector-message")
                    }
                }
                .padding(.horizontal, 20)
                .padding(.vertical, 12)
                .frame(maxWidth: 1420, alignment: .leading)
                .background(Manor.gold.opacity(0.08), in: RoundedRectangle(cornerRadius: 12))
                .overlay {
                    RoundedRectangle(cornerRadius: 12)
                        .strokeBorder(Manor.gold.opacity(0.38), lineWidth: 1)
                }
            }

            if let current = currentPage {
                let cardWidth: CGFloat = current.cards.count <= 5 ? 208 : (current.cards.count == 6 ? 196 : 188)
                let cardHeight: CGFloat = current.cards.count <= 5 ? 270 : (current.cards.count == 6 ? 254 : 246)
                let cardSpacing: CGFloat = current.cards.count <= 5 ? 22 : (current.cards.count == 6 ? 18 : 14)

                VStack(spacing: 14) {
                    let groupLabel = table.totalPublicCardCount == current.totalInEvent
                        ? "\(current.eventCaption) · \(current.totalInEvent) Face Up"
                        : "\(current.eventCaption) (\(current.totalInEvent)) · \(table.totalPublicCardCount) Total Face Up"
                    let headingParts = [
                        current.rangeLabel != nil ? "\(current.eventCaption) (\(current.totalInEvent))" : groupLabel,
                        current.rangeLabel,
                        current.rangeLabel != nil ? "\(table.totalPublicCardCount) Total Face Up" : nil,
                    ].compactMap { $0 }
                    SectionLabel(text: headingParts.joined(separator: " · "))
                        .lineLimit(1)
                        .minimumScaleFactor(0.85)
                        .accessibilityIdentifier("gallery-group-heading")

                    HStack(alignment: .top, spacing: cardSpacing) {
                        ForEach(Array(current.cards.enumerated()), id: \.offset) { _, card in
                            PublicEvidenceCard(
                                cardId: card.cardId,
                                owner: current.showOwners ? table.optionalPlayerName(card.playerId) : nil,
                                width: cardWidth,
                                height: cardHeight,
                                titleSize: 22
                            )
                        }
                    }
                    .frame(minHeight: cardHeight + 34)
                }
            } else {
                Text("No cards have been placed face up in the Evidence Room yet.")
                    .font(Manor.prose(30))
                    .foregroundStyle(Manor.muted)
                    .padding(.vertical, 48)
            }

            controls(safePage, totalPages)
        }
        .padding(22)
        .frame(width: 1540)
        .manorPanel()
        .focusSection()
    }
}


/// Item 141 (owner): turn order is just the players' medallions in order, no box. Whoever's turn it is lights up.
/// Disproof results still show as a small badge on each face.
@MainActor struct TurnOrderMedallions: View {
    let table: PublicTable
    let ordered: [PublicTable.Player]

    var body: some View {
        let activeStep = table.visibleDisproofStep
        HStack(spacing: ordered.count > 6 ? 10 : 16) {
            ForEach(ordered) { player in
                let isTurn = player.id == table.turn?.playerId
                let spotlight = activeStep?.playerId == player.id
                let step = table.activeDisproofSteps.first { $0.playerId == player.id }
                ZStack(alignment: .bottomTrailing) {
                    DetectiveMedallion(suspectId: player.suspectId, diameter: 44, active: isTurn || spotlight)
                        .scaleEffect(isTurn ? 1.22 : 1)
                        .shadow(color: isTurn ? Manor.lightGold.opacity(0.75) : .clear, radius: isTurn ? 14 : 0)
                        .opacity(player.retired ? 0.32 : (isTurn || spotlight ? 1 : 0.62))
                    if let step, activeStep != nil {
                        Image(systemName: step.canDisprove ? "checkmark.circle.fill" : "xmark.circle.fill")
                            .font(.system(size: 17, weight: .bold))
                            .foregroundStyle(step.canDisprove ? Manor.green : Manor.red)
                            .background(Manor.black, in: Circle())
                            .offset(x: 4, y: 4)
                    }
                }
                .frame(width: 54, height: 56)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(player.name)\(isTurn ? ", current turn" : "")\(player.retired ? ", out" : "")")
                .accessibilityIdentifier("order-\(player.suspectId)")
                .animation(.spring(response: 0.5, dampingFraction: 0.8), value: isTurn)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 2)
    }
}
