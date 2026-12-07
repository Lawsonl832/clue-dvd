import SwiftUI

struct BoardLayoutConfig {
    struct RectSpec: Decodable {
        let x: CGFloat
        let y: CGFloat
        let w: CGFloat
        let h: CGFloat
    }

    struct RoomSpec: Decodable {
        let x: CGFloat
        let y: CGFloat
        let w: CGFloat
        let h: CGFloat
        let grounds: Bool?

        var isGrounds: Bool { grounds ?? false }
    }

    struct LayoutSpec: Decodable {
        let image: String?
        let aspect: CGFloat
        let house: RectSpec
        let rooms: [String: RoomSpec]
        let pawnSpots: [String: [[CGFloat]]]
        let paths: [String: [[CGFloat]]]
        let stairs: [String: [CGFloat]]

        var hasScanImage: Bool {
            guard let image else { return false }
            return Bundle.main.url(forResource: image, withExtension: "jpg", subdirectory: "Artwork") != nil
        }

        func roomCenter(_ roomId: String) -> CGPoint? {
            guard let room = rooms[roomId] else { return nil }
            return CGPoint(x: room.x, y: room.y)
        }

        func stairPoint(_ roomId: String) -> CGPoint? {
            guard let pair = stairs[roomId], pair.count >= 2 else { return nil }
            return CGPoint(x: pair[0], y: pair[1])
        }

        func waypoints(from: String, to: String) -> [CGPoint] {
            if let forward = paths["\(from)-\(to)"] {
                return forward.compactMap { $0.count >= 2 ? CGPoint(x: $0[0], y: $0[1]) : nil }
            }
            if let reverse = paths["\(to)-\(from)"] {
                return reverse.reversed().compactMap { $0.count >= 2 ? CGPoint(x: $0[0], y: $0[1]) : nil }
            }
            return []
        }

        func pawnSpot(roomId: String, index: Int, count: Int) -> CGPoint? {
            if let custom = pawnSpots[roomId], !custom.isEmpty {
                let pair = custom[index % custom.count]
                if pair.count >= 2 { return CGPoint(x: pair[0], y: pair[1]) }
            }
            guard let room = rooms[roomId] else { return nil }
            if count <= 1 {
                return CGPoint(x: room.x, y: room.y + room.h * 0.08)
            }
            if count <= 3 {
                let spacing = min(5.2, max(4.0, room.w * 0.29))
                let offset = (CGFloat(index) - CGFloat(count - 1) / 2) * spacing
                return CGPoint(x: room.x + offset, y: room.y + room.h * 0.12)
            }
            if count <= 6 {
                let topCount = (count + 1) / 2
                let isTop = index < topCount
                let rowCount = isTop ? topCount : (count - topCount)
                let col = isTop ? index : (index - topCount)
                let spacing = min(4.8, max(3.8, room.w * 0.28))
                let rowGap = min(6.4, max(5.2, room.h * 0.34))
                let offsetX = (CGFloat(col) - CGFloat(rowCount - 1) / 2) * spacing
                let offsetY = isTop ? -rowGap * 0.45 : rowGap * 0.55
                return CGPoint(x: room.x + offsetX, y: room.y + offsetY)
            }
            // 7–10 detectives (e.g. start of a full game in the Evidence Room): three balanced rows (e.g. 3-4-3).
            let rowSizes: [Int] = {
                switch count {
                case 7: [2, 3, 2]
                case 8: [3, 3, 2]
                case 9: [3, 3, 3]
                default: [3, 4, 3]
                }
            }()
            var row = 0
            var col = index
            while row < rowSizes.count - 1, col >= rowSizes[row] {
                col -= rowSizes[row]
                row += 1
            }
            let inRow = rowSizes[row]
            let spacing = min(4.2, max(3.5, room.w * 0.25))
            let rowGap = min(5.4, max(4.6, room.h * 0.27))
            let offsetX = (CGFloat(col) - CGFloat(inRow - 1) / 2) * spacing
            let offsetY = CGFloat(row - 1) * rowGap
            return CGPoint(x: room.x + offsetX, y: room.y + offsetY)
        }
    }

    private struct BundleFile: Decodable {
        let scan: LayoutSpec
        let placeholder: LayoutSpec
    }

    static let roomOrder = [
        "L09", "L01", "L02", "L08", "SPECIAL01", "L03",
        "L07", "L06", "L05", "L04", "L11", "L10",
    ]

    static let walkways: [(String, String)] = [
        ("SPECIAL01", "L01"), ("SPECIAL01", "L03"), ("SPECIAL01", "L05"),
        ("SPECIAL01", "L07"), ("SPECIAL01", "L08"), ("L09", "L01"), ("L09", "L08"),
        ("L01", "L02"), ("L01", "L11"), ("L02", "L03"), ("L08", "L07"), ("L07", "L06"),
        ("L03", "L04"), ("L03", "L11"), ("L06", "L05"), ("L06", "L10"), ("L05", "L04"), ("L10", "L11"),
    ]

    static let passages: [(String, String)] = [("L02", "L06"), ("L09", "L04")]

    static let active: LayoutSpec = {
        guard let url = Bundle.main.url(forResource: "BoardLayout", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let config = try? JSONDecoder().decode(BundleFile.self, from: data) else {
            return fallbackPlaceholder
        }
        // Owner (Dec 7): the board photo is off until a better one replaces it; the drawn board shows instead.
        let boardPhotoEnabled = true
        return boardPhotoEnabled && config.scan.hasScanImage ? config.scan : config.placeholder
    }()

    private static let fallbackPlaceholder = LayoutSpec(
        image: nil,
        aspect: 1.3,
        house: RectSpec(x: 8, y: 6, w: 75, h: 83),
        rooms: [
            "L09": RoomSpec(x: 21, y: 19, w: 21, h: 15, grounds: false),
            "L01": RoomSpec(x: 47, y: 19, w: 21, h: 15, grounds: false),
            "L02": RoomSpec(x: 72, y: 19, w: 21, h: 15, grounds: false),
            "L08": RoomSpec(x: 21, y: 40, w: 21, h: 15, grounds: false),
            "L07": RoomSpec(x: 21, y: 60, w: 21, h: 15, grounds: false),
            "SPECIAL01": RoomSpec(x: 47, y: 49, w: 21, h: 15, grounds: false),
            "L03": RoomSpec(x: 72, y: 49, w: 21, h: 15, grounds: false),
            "L06": RoomSpec(x: 21, y: 80, w: 21, h: 15, grounds: false),
            "L05": RoomSpec(x: 47, y: 78, w: 21, h: 15, grounds: false),
            "L04": RoomSpec(x: 72, y: 78, w: 21, h: 15, grounds: false),
            "L11": RoomSpec(x: 91, y: 44, w: 16, h: 12.5, grounds: true),
            "L10": RoomSpec(x: 59, y: 93, w: 16, h: 12.5, grounds: true),
        ],
        pawnSpots: [:],
        paths: [
            "L01-L11": [[47, 3], [91, 3]],
            "L10-L11": [[91, 93]],
            "L06-L10": [[21, 93]],
        ],
        stairs: [
            "L09": [10.5, 11.5], "L02": [82.5, 11.5],
            "L06": [10.5, 87.5], "L04": [82.5, 85.5],
        ]
    )
}

private enum RouteSegment {
    case line(CGPoint, CGPoint)
    case quad(CGPoint, CGPoint, CGPoint)
    case cubic(CGPoint, CGPoint, CGPoint, CGPoint)

    func point(at t: CGFloat) -> CGPoint {
        let u = 1 - t
        switch self {
        case let .line(a, b):
            return CGPoint(x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t)
        case let .quad(a, c, b):
            return CGPoint(
                x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
                y: u * u * a.y + 2 * u * t * c.y + t * t * b.y
            )
        case let .cubic(a, c1, c2, b):
            let u2 = u * u, u3 = u2 * u, t2 = t * t, t3 = t2 * t
            return CGPoint(
                x: u3 * a.x + 3 * u2 * t * c1.x + 3 * u * t2 * c2.x + t3 * b.x,
                y: u3 * a.y + 3 * u2 * t * c1.y + 3 * u * t2 * c2.y + t3 * b.y
            )
        }
    }
}

private struct SampledRoute {
    struct Sample {
        let point: CGPoint
        let angleDegrees: CGFloat
    }

    struct Footstep: Identifiable {
        let id: Int
        let point: CGPoint
        let angleDegrees: CGFloat
        let atFraction: Double
    }

    let segments: [RouteSegment]
    let samples: [Sample]
    let footsteps: [Footstep]
    let totalLength: CGFloat
    let enterStairFraction: Double
    let exitStairFraction: Double

    static func build(from fromRoomId: String, to toRoomId: String, secret: Bool, layout: BoardLayoutConfig.LayoutSpec) -> SampledRoute? {
        guard let from = layout.roomCenter(fromRoomId), let to = layout.roomCenter(toRoomId) else { return nil }
        let segments: [RouteSegment]
        var enterDist: CGFloat = 0
        var exitDist: CGFloat = 0

        if secret {
            let down = layout.stairPoint(fromRoomId) ?? from
            let up = layout.stairPoint(toRoomId) ?? to
            func bow(_ p: CGPoint) -> CGPoint {
                CGPoint(x: p.x + (p.x - 50) * 0.25, y: p.y + (p.y - 50) * 0.25)
            }
            segments = [
                .line(from, down),
                .cubic(down, bow(down), bow(up), up),
                .line(up, to),
            ]
            enterDist = hypot(down.x - from.x, down.y - from.y)
            exitDist = hypot(to.x - up.x, to.y - up.y)
        } else {
            let waypoints = layout.waypoints(from: fromRoomId, to: toRoomId)
            segments = roundedPolyline([from] + waypoints + [to], radius: 3.5)
        }

        // Dense polyline approximation for uniform arc-length parameterization.
        var dense: [(point: CGPoint, distance: CGFloat)] = []
        var total: CGFloat = 0
        let stepsPerSegment = 48
        for segment in segments {
            for step in 0...stepsPerSegment {
                if !dense.isEmpty && step == 0 { continue }
                let p = segment.point(at: CGFloat(step) / CGFloat(stepsPerSegment))
                if let last = dense.last {
                    total += hypot(p.x - last.point.x, p.y - last.point.y)
                }
                dense.append((p, total))
            }
        }
        guard dense.count >= 2 else { return nil }
        let safeTotal = max(total, 0.001)

        func point(atDistance target: CGFloat) -> CGPoint {
            let clamped = min(max(target, 0), safeTotal)
            var low = 0, high = dense.count - 1
            while low < high - 1 {
                let mid = (low + high) / 2
                if dense[mid].distance <= clamped { low = mid } else { high = mid }
            }
            let a = dense[low], b = dense[high]
            let span = max(b.distance - a.distance, 0.0001)
            let frac = (clamped - a.distance) / span
            return CGPoint(x: a.point.x + (b.point.x - a.point.x) * frac,
                           y: a.point.y + (b.point.y - a.point.y) * frac)
        }

        let sampleCount = 36
        let samples: [Sample] = (0..<sampleCount).map { index in
            let d = safeTotal * CGFloat(index) / CGFloat(sampleCount - 1)
            let here = point(atDistance: d)
            let behind = point(atDistance: d - 0.6)
            let ahead = point(atDistance: d + 0.6)
            let angle = atan2(ahead.y - behind.y, (ahead.x - behind.x) * layout.aspect) * 180 / .pi
            return Sample(point: here, angleDegrees: angle)
        }

        var footsteps: [Footstep] = []
        if !secret {
            let count = max(6, min(18, Int((safeTotal / 3.4).rounded())))
            for index in 0..<count {
                let frac = (Double(index) + 0.5) / Double(count)
                let idx = min(sampleCount - 1, Int((frac * Double(sampleCount - 1)).rounded()))
                let s = samples[idx]
                let side: CGFloat = index.isMultiple(of: 2) ? -1 : 1
                let rad = (s.angleDegrees + 90) * .pi / 180
                let offset = CGPoint(
                    x: s.point.x + cos(rad) * 0.9 * side / layout.aspect,
                    y: s.point.y + sin(rad) * 0.9 * side
                )
                footsteps.append(Footstep(id: index, point: offset, angleDegrees: s.angleDegrees + 90, atFraction: frac))
            }
        }

        return SampledRoute(
            segments: segments,
            samples: samples,
            footsteps: footsteps,
            totalLength: safeTotal,
            enterStairFraction: min(0.45, Double(enterDist / safeTotal)),
            exitStairFraction: max(0.55, 1 - Double(exitDist / safeTotal))
        )
    }

    func sample(at fraction: Double) -> Sample {
        let clamped = min(max(fraction, 0), 1)
        let scaled = clamped * Double(samples.count - 1)
        let lo = Int(floor(scaled))
        let hi = min(samples.count - 1, lo + 1)
        let frac = CGFloat(scaled - Double(lo))
        let a = samples[lo], b = samples[hi]
        return Sample(
            point: CGPoint(x: a.point.x + (b.point.x - a.point.x) * frac,
                           y: a.point.y + (b.point.y - a.point.y) * frac),
            angleDegrees: a.angleDegrees
        )
    }

    func path(in size: CGSize) -> Path {
        var path = Path()
        for (index, segment) in segments.enumerated() {
            switch segment {
            case let .line(a, b):
                if index == 0 { path.move(to: scaled(a, in: size)) }
                path.addLine(to: scaled(b, in: size))
            case let .quad(a, c, b):
                if index == 0 { path.move(to: scaled(a, in: size)) }
                path.addQuadCurve(to: scaled(b, in: size), control: scaled(c, in: size))
            case let .cubic(a, c1, c2, b):
                if index == 0 { path.move(to: scaled(a, in: size)) }
                path.addCurve(to: scaled(b, in: size), control1: scaled(c1, in: size), control2: scaled(c2, in: size))
            }
        }
        return path
    }

    private func scaled(_ p: CGPoint, in size: CGSize) -> CGPoint {
        CGPoint(x: p.x / 100 * size.width, y: p.y / 100 * size.height)
    }

    static func roundedPolyline(_ points: [CGPoint], radius: CGFloat) -> [RouteSegment] {
        guard points.count >= 2 else { return [] }
        if points.count == 2 { return [.line(points[0], points[1])] }
        var result: [RouteSegment] = []
        var cursor = points[0]
        for index in 1..<(points.count - 1) {
            let prev = points[index - 1]
            let curr = points[index]
            let next = points[index + 1]
            let into = hypot(curr.x - prev.x, curr.y - prev.y)
            let out = hypot(next.x - curr.x, next.y - curr.y)
            guard into > 0.001, out > 0.001 else { continue }
            let r = min(radius, into / 2, out / 2)
            let before = CGPoint(x: curr.x - (curr.x - prev.x) / into * r,
                                 y: curr.y - (curr.y - prev.y) / into * r)
            let after = CGPoint(x: curr.x + (next.x - curr.x) / out * r,
                                y: curr.y + (next.y - curr.y) / out * r)
            result.append(.line(cursor, before))
            result.append(.quad(before, curr, after))
            cursor = after
        }
        result.append(.line(cursor, points[points.count - 1]))
        return result
    }
}

struct MansionBoard: View {
    let table: PublicTable
    let move: BoardMove?
    let publicReveal: PublicTable.PublicCardEvent?
    let onDismissPublicReveal: () -> Void
    var onFinishMove: () -> Void = {}

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var flight: Flight?
    @State private var settledSuspectId: String?

    private let layout = BoardLayoutConfig.active

    private struct Flight {
        let move: BoardMove
        let route: SampledRoute
        let start: Date
    }

    // Cutscene timing matching src/client/table/MoveCutscene.tsx.
    private static let pushDuration = 0.65
    private static let travelDuration = 1.90
    private static let pullDuration = 0.60
    private static let totalDuration = 3.65
    private static let reducedDuration = 1.80
    private static let cameraZoom: CGFloat = 1.75

    var body: some View {
        ZStack {
            GeometryReader { proxy in
                let size = proxy.size
                ZStack {
                    if let flight {
                        TimelineView(.animation) { timeline in
                            let elapsed = max(0, timeline.date.timeIntervalSince(flight.start))
                            let limit = reduceMotion ? Self.reducedDuration : Self.totalDuration
                            if elapsed >= limit {
                                boardStage(size: size, flight: nil, elapsed: 0)
                            } else {
                                boardStage(size: size, flight: flight, elapsed: elapsed)
                            }
                        }
                    } else {
                        boardStage(size: size, flight: nil, elapsed: 0)
                    }
                }
                .frame(width: size.width, height: size.height)
                .clipShape(RoundedRectangle(cornerRadius: 16))
                .overlay {
                    RoundedRectangle(cornerRadius: 16)
                        .strokeBorder(Manor.gold.opacity(0.55), lineWidth: 1.5)
                }
                .overlay {
                    RoundedRectangle(cornerRadius: 13)
                        .strokeBorder(Manor.gold.opacity(0.22), lineWidth: 1)
                        .padding(5)
                }
                .overlay {
                    // Never play a public card reveal or disproof sequence on top of an active move cutscene.
                    if let publicReveal, flight == nil {
                        PublicCardRevealOverlay(
                            event: publicReveal,
                            table: table,
                            onDone: onDismissPublicReveal
                        )
                        .id(publicReveal.id)
                        .clipShape(RoundedRectangle(cornerRadius: 16))
                        .transition(.opacity)
                    } else if flight == nil,
                              let suggestion = table.activeSuggestion,
                              let step = table.visibleDisproofStep {
                        DisproofSequenceOverlay(
                            table: table,
                            suggestion: suggestion,
                            currentStep: step
                        )
                        .clipShape(RoundedRectangle(cornerRadius: 16))
                        .transition(.opacity)
                    }
                }
            }
            .aspectRatio(layout.aspect, contentMode: .fit)
            .padding(7)
            .background {
                RoundedRectangle(cornerRadius: 20)
                    .fill(Manor.velvetCard)
                    .shadow(color: .black.opacity(0.5), radius: 14, y: 6)
            }
            .overlay { RoundedRectangle(cornerRadius: 20).strokeBorder(Manor.borderBrassStrong, lineWidth: 1.5) }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .task(id: move?.version) {
            guard let move, !Task.isCancelled,
                  let route = SampledRoute.build(from: move.fromRoomId, to: move.toRoomId, secret: move.secret, layout: layout) else {
                flight = nil
                return
            }
            settledSuspectId = nil
            flight = Flight(move: move, route: route, start: .now)
            do {
                let duration = reduceMotion ? Self.reducedDuration : Self.totalDuration
                try await Task.sleep(for: .milliseconds(Int(duration * 1000)))
                guard !Task.isCancelled else { return }
                flight = nil
                settledSuspectId = move.suspectId
                onFinishMove()
            } catch {
                // Only clear flight if it still belongs to this cancelled move (never clobber a newer move).
                if flight?.move.version == move.version {
                    flight = nil
                }
            }
        }
        .task(id: settledSuspectId) {
            guard let id = settledSuspectId else { return }
            try? await Task.sleep(for: .milliseconds(700))
            if settledSuspectId == id { settledSuspectId = nil }
        }
    }

    @ViewBuilder
    private func boardStage(size: CGSize, flight: Flight?, elapsed: TimeInterval) -> some View {
        let camera = cameraTransform(size: size, flight: flight, elapsed: elapsed)
        let travelProgress = flight.map { _ in
            min(max((elapsed - Self.pushDuration) / Self.travelDuration, 0), 1)
        } ?? 0

        ZStack(alignment: .topLeading) {
            ZStack(alignment: .topLeading) {
                if layout.hasScanImage, let imageName = layout.image {
                    Art(name: imageName)
                        .scaledToFill()
                        .frame(width: size.width, height: size.height)
                        .clipped()
                } else {
                    placeholderBackdrop(size: size)
                }

                // Room hotspots (invisible over the real board scan; tiles in placeholder mode).
                ForEach(BoardLayoutConfig.roomOrder, id: \.self) { roomId in
                    if let spec = layout.rooms[roomId] {
                        roomLayer(roomId: roomId, spec: spec, size: size)
                        if table.turnIn?.roomId == roomId {
                            RoundedRectangle(cornerRadius: spec.isGrounds ? 24 : 10)
                                .fill(Manor.lightGold.opacity(0.22))
                                .overlay { RoundedRectangle(cornerRadius: spec.isGrounds ? 24 : 10)
                                    .strokeBorder(Manor.lightGold, lineWidth: 4) }
                                .shadow(color: Manor.gold, radius: 18)
                                .frame(width: spec.w / 100 * size.width, height: spec.h / 100 * size.height)
                                .position(stagePoint(CGPoint(x: spec.x, y: spec.y), in: size))
                                .allowsHitTesting(false)
                                .accessibilityHidden(true)
                        }
                    }
                }

                // Secret passage stair medallions.
                if table.rules.secretPassages {
                    ForEach(BoardLayoutConfig.passages.flatMap { [$0.0, $0.1] }, id: \.self) { roomId in
                        if let stair = layout.stairPoint(roomId) {
                            stairBadge(size: size)
                                .position(stagePoint(stair, in: size))
                        }
                    }
                }

                // Static pawns on the board (pre-grouped by room once per render).
                let roommatesByRoom = Dictionary(grouping: table.players) { table.positions[$0.suspectId] ?? "" }
                ForEach(table.players) { player in
                    if let roomId = table.positions[player.suspectId],
                       let roommates = roommatesByRoom[roomId],
                       let index = roommates.firstIndex(where: { $0.id == player.id }),
                       let normalized = layout.pawnSpot(roomId: roomId, index: index, count: max(1, roommates.count)) {
                        let point = stagePoint(normalized, in: size)
                        let isMoving = flight?.move.suspectId == player.suspectId && !reduceMotion
                        let active = player.id == table.turn?.playerId
                        let called = table.turnIn?.playerIds?.contains(player.id) == true
                        pawnFace(player, active: active, roomId: roomId, crowd: roommates.count, size: size)
                            .shadow(color: called ? Manor.lightGold : .clear, radius: 10)
                            .shadow(color: called ? Manor.gold : .clear, radius: 18)
                            .scaleEffect(settledSuspectId == player.suspectId ? 1.12 : 1)
                            .animation(.spring(response: 0.42, dampingFraction: 0.62), value: settledSuspectId)
                            .opacity(isMoving ? 0 : 1)
                            .position(point)
                            .zIndex(called ? 5 : active ? 4 : 3)
                    }
                }

                // Cutscene in-stage layer (spotlight, footsteps/tunnel, moving pawn).
                if let flight, !reduceMotion {
                    cutsceneStageLayer(flight: flight, elapsed: elapsed, travelProgress: travelProgress, size: size)
                        .zIndex(6)
                }
            }
            .frame(width: size.width, height: size.height)
            .scaleEffect(camera.zoom, anchor: .topLeading)
            .offset(x: camera.offsetX, y: camera.offsetY)

            // Un-zoomed HUD elements over the board frame.
            if flight == nil {
                pantryBadge
                    .position(x: max(74, size.width * 0.075), y: size.height - 72)
                    .zIndex(7)
            }

            if let flight {
                cutsceneOverlay(flight: flight, elapsed: elapsed, size: size)
                    .zIndex(8)
            }
        }
    }

    private func cameraTransform(size: CGSize, flight: Flight?, elapsed: TimeInterval) -> (zoom: CGFloat, offsetX: CGFloat, offsetY: CGFloat) {
        guard let flight, !reduceMotion else { return (1, 0, 0) }
        let from = flight.route.samples.first?.point ?? CGPoint(x: 50, y: 50)
        let to = flight.route.samples.last?.point ?? CGPoint(x: 50, y: 50)
        let pullStart = Self.pushDuration + Self.travelDuration
        let pullEnd = pullStart + Self.pullDuration

        let zoom: CGFloat
        let focus: CGPoint
        if elapsed <= Self.pushDuration {
            let u = smoothstep(elapsed / Self.pushDuration)
            zoom = 1 + (Self.cameraZoom - 1) * CGFloat(u)
            focus = lerp(CGPoint(x: 50, y: 50), from, CGFloat(u))
        } else if elapsed <= pullStart {
            let v = (elapsed - Self.pushDuration) / Self.travelDuration
            zoom = Self.cameraZoom
            focus = flight.route.sample(at: v).point
        } else if elapsed <= pullEnd {
            let w = easeOut((elapsed - pullStart) / Self.pullDuration)
            zoom = Self.cameraZoom - (Self.cameraZoom - 1) * CGFloat(w)
            focus = lerp(to, CGPoint(x: 50, y: 50), CGFloat(w))
        } else {
            zoom = 1
            focus = CGPoint(x: 50, y: 50)
        }

        // Exact CSS camera(point, zoom) clamping from MoveCutscene.tsx:
        // keeps the board image tightly filling the viewport at every zoom level.
        let minOffsetPct = 100 - 100 * zoom
        let txPct = min(0, max(minOffsetPct, 50 - zoom * focus.x))
        let tyPct = min(0, max(minOffsetPct, 50 - zoom * focus.y))
        return (zoom, txPct / 100 * size.width, tyPct / 100 * size.height)
    }

    @ViewBuilder
    private func cutsceneStageLayer(flight: Flight, elapsed: TimeInterval, travelProgress: Double, size: CGSize) -> some View {
        let pullStart = Self.pushDuration + Self.travelDuration
        let pullEnd = pullStart + Self.pullDuration
        let sample = flight.route.sample(at: travelProgress)
        let travelerPos = stagePoint(sample.point, in: size)
        let accent = Manor.accent(flight.move.suspectId)

        let spotOpacity: Double = {
            if elapsed < Self.pushDuration { return elapsed / Self.pushDuration }
            if elapsed < pullStart { return 1 }
            if elapsed < pullEnd { return 1 - (elapsed - pullStart) / Self.pullDuration }
            return 0
        }()

        ZStack(alignment: .topLeading) {
            // Moving warm lantern spotlight vignette (right-sized to board bounds).
            RadialGradient(
                stops: [
                    .init(color: Color(hex: 0xffd68c).opacity(0.12), location: 0),
                    .init(color: .clear, location: 0.18),
                    .init(color: Manor.abyss.opacity(0.55), location: 0.42),
                    .init(color: Manor.abyss.opacity(0.84), location: 0.80),
                ],
                center: UnitPoint(x: sample.point.x / 100, y: sample.point.y / 100),
                startRadius: 0,
                endRadius: max(size.width, size.height) * 0.68
            )
            .frame(width: size.width, height: size.height)
            .opacity(spotOpacity)

            if flight.move.secret {
                let tunnelOpacity: Double = elapsed > pullEnd ? 0 : (elapsed > pullStart ? max(0, 1 - (elapsed - pullStart) / Self.pullDuration) : 0.92)
                flight.route.path(in: size)
                    .trimmedPath(from: 0, to: CGFloat(travelProgress))
                    .stroke(Color(hex: 0xc9a2e0), style: StrokeStyle(lineWidth: 3.5, lineCap: .round))
                    .opacity(tunnelOpacity)

                // Underground ember while between stairs.
                let enter = flight.route.enterStairFraction
                let exit = flight.route.exitStairFraction
                let underground = travelProgress >= enter && travelProgress <= exit
                if underground {
                    Circle()
                        .fill(RadialGradient(
                            colors: [Color(hex: 0xfff3ff), Color(hex: 0xc9a2e0), Color(hex: 0x7a29a3).opacity(0)],
                            center: .center, startRadius: 1, endRadius: size.width * 0.025
                        ))
                        .frame(width: size.width * 0.05, height: size.width * 0.05)
                        .position(travelerPos)
                }

                let pawnScaleAndOpacity: (CGFloat, Double) = {
                    if elapsed < 0.28 { return (0.7 + 0.3 * CGFloat(elapsed / 0.28), elapsed / 0.28) }
                    if travelProgress < enter { return (1, 1) }
                    if travelProgress < enter + 0.05 {
                        let f = (travelProgress - enter) / 0.05
                        return (1 - 0.55 * CGFloat(f), 1 - f)
                    }
                    if travelProgress < exit - 0.05 { return (0.45, 0) }
                    if travelProgress < exit {
                        let f = (travelProgress - (exit - 0.05)) / 0.05
                        return (0.45 + 0.67 * CGFloat(f), f)
                    }
                    if elapsed > Self.totalDuration - 0.3 {
                        return (1, max(0, (Self.totalDuration - elapsed) / 0.3))
                    }
                    return (1.06, 1)
                }()

                travelerPawn(suspectId: flight.move.suspectId, accent: accent, size: size)
                    .scaleEffect(pawnScaleAndOpacity.0)
                    .opacity(pawnScaleAndOpacity.1)
                    .position(travelerPos)
            } else {
                // Footprints along the walking route.
                ForEach(flight.route.footsteps) { step in
                    let delta = travelProgress - step.atFraction
                    let stepOpacity: Double = delta < 0 ? 0 : (delta < 0.04 ? (delta / 0.04) * 0.9 : max(0.22, 0.9 - delta * 1.4)) * (elapsed > pullStart ? max(0, 1 - (elapsed - pullStart) / Self.pullDuration) : 1)
                    Ellipse()
                        .fill(Color(hex: 0xf0d696))
                        .frame(width: max(5, size.width * 0.0085), height: max(9, size.width * 0.015))
                        .rotationEffect(.degrees(Double(step.angleDegrees)))
                        .opacity(stepOpacity)
                        .position(stagePoint(step.point, in: size))
                }

                // Candlelit walking pawn with gentle step bob.
                let stepPhase = travelProgress * 18 * .pi
                let bobY: CGFloat = (elapsed >= Self.pushDuration && elapsed <= pullStart) ? CGFloat(-abs(sin(stepPhase)) * 5) : 0
                let tilt: Double = (elapsed >= Self.pushDuration && elapsed <= pullStart) ? sin(stepPhase) * 2.5 : 0
                let fadeIn = min(1, elapsed / 0.25)
                let fadeOut = elapsed > Self.totalDuration - 0.28 ? max(0, (Self.totalDuration - elapsed) / 0.28) : 1

                travelerPawn(suspectId: flight.move.suspectId, accent: accent, size: size)
                    .rotationEffect(.degrees(tilt))
                    .offset(y: bobY)
                    .opacity(min(fadeIn, fadeOut))
                    .position(travelerPos)
            }
        }
        .allowsHitTesting(false)
    }

    private func travelerPawn(suspectId: String, accent: Color, size: CGSize) -> some View {
        let diameter = max(50, min(70, size.width * 0.062))
        return ZStack {
            Circle()
                .fill(RadialGradient(
                    colors: [Color(hex: 0xffc466).opacity(0.45), Color(hex: 0xffa840).opacity(0.14), .clear],
                    center: .center, startRadius: 2, endRadius: diameter * 1.35
                ))
                .frame(width: diameter * 2.6, height: diameter * 2.6)
            pawnMedallion(suspectId: suspectId, accent: accent, diameter: diameter, active: true)
        }
    }

    @ViewBuilder
    private func cutsceneOverlay(flight: Flight, elapsed: TimeInterval, size: CGSize) -> some View {
        let move = flight.move
        let fromName = Cards.name(move.fromRoomId)
        let toName = Cards.name(move.toRoomId)
        let suspectName = Cards.name(move.suspectId)
        let playerName = move.playerId.flatMap(table.optionalPlayerName)
            ?? table.players.first { $0.suspectId == move.suspectId }?.name
        let accent = Manor.textAccent(move.suspectId)

        let captionOpacity: Double = {
            if reduceMotion { return 0 }
            if elapsed < 0.35 { return elapsed / 0.35 }
            if elapsed < 2.35 { return 1 }
            if elapsed < 2.75 { return 1 - (elapsed - 2.35) / 0.40 }
            return 0
        }()

        let arrivalReveal = reduceMotion ? 0.15 : (Self.pushDuration + Self.travelDuration - 0.15)
        let total = reduceMotion ? Self.reducedDuration : Self.totalDuration
        let arrivalOpacity: Double = {
            if elapsed < arrivalReveal { return 0 }
            if elapsed < arrivalReveal + 0.32 { return (elapsed - arrivalReveal) / 0.32 }
            if elapsed < total - 0.35 { return 1 }
            return max(0, (total - elapsed) / 0.35)
        }()

        ZStack(alignment: .topLeading) {
            if captionOpacity > 0.01 {
                VStack(alignment: .leading, spacing: 4) {
                    Text(move.secret ? "Secret Passage · \(fromName) to \(toName)" : "TURN \(move.turn ?? table.turn?.number ?? 1)")
                        .font(Manor.display(22))
                        .tracking(2)
                        .foregroundStyle(move.secret ? Color(hex: 0xdcb4f6) : Manor.muted)
                    Text(suspectName.uppercased())
                        .font(Manor.display(36))
                        .foregroundStyle(Manor.cream)
                    if !move.secret {
                        Text("\(fromName) → \(toName)")
                            .font(Manor.display(23))
                            .tracking(1.5)
                            .foregroundStyle(Manor.lightGold)
                    }
                }
                .padding(.horizontal, 22)
                .padding(.vertical, 14)
                .background(
                    LinearGradient(
                        colors: [Manor.walnut.opacity(0.96), Manor.black.opacity(0.94)],
                        startPoint: .topLeading, endPoint: .bottomTrailing
                    ),
                    in: RoundedRectangle(cornerRadius: 12)
                )
                .overlay {
                    RoundedRectangle(cornerRadius: 12)
                        .strokeBorder(
                            (move.secret ? Color(hex: 0xb685ca) : Manor.gold).opacity(0.55),
                            lineWidth: 1.5
                        )
                }
                .overlay(alignment: .leading) {
                    UnevenRoundedRectangle(
                        topLeadingRadius: 12, bottomLeadingRadius: 12,
                        bottomTrailingRadius: 0, topTrailingRadius: 0
                    )
                    .fill(accent)
                    .frame(width: 4)
                }
                .shadow(color: .black.opacity(0.65), radius: 14, y: 4)
                .padding(.leading, 26)
                .padding(.top, 24)
                .opacity(captionOpacity)
            }

            if arrivalOpacity > 0.01 {
                let isPassage = move.secret
                let accentTone = isPassage ? Color(hex: 0xc598e6) : Manor.gold
                VStack(spacing: 12) {
                    ZStack {
                        if let artName = Cards.imageName(move.toRoomId) {
                            Art(name: artName)
                                .scaledToFill()
                                .frame(width: 390, height: 158)
                                .clipped()
                        } else {
                            RadialGradient(colors: [Manor.plum, Manor.velvetDeep],
                                           center: .center, startRadius: 8, endRadius: 180)
                                .frame(width: 390, height: 158)
                            Image(systemName: "envelope.fill")
                                .font(.system(size: 46))
                                .foregroundStyle(Manor.gold)
                        }
                        LinearGradient(colors: [.clear, Manor.abyss.opacity(0.65)],
                                       startPoint: .center, endPoint: .bottom)
                    }
                    .clipShape(RoundedRectangle(cornerRadius: 12))
                    .overlay {
                        RoundedRectangle(cornerRadius: 12)
                            .strokeBorder(accentTone.opacity(0.5), lineWidth: 1)
                    }

                    Text((playerName.map { "\($0) · \(suspectName)" } ?? suspectName).uppercased())
                        .font(Manor.display(22))
                        .tracking(2.2)
                        .foregroundStyle(isPassage ? Color(hex: 0xe0c6ef) : Manor.lightGold)
                        .lineLimit(1)
                        .truncationMode(.tail)
                        .minimumScaleFactor(0.86)
                    Ornament().frame(width: 210)
                    Text("\(isPassage ? "Emerges in the" : "Enters the") \(toName)".uppercased())
                        .font(Manor.display(28))
                        .tracking(2)
                        .foregroundStyle(Manor.metal)
                        .multilineTextAlignment(.center)
                }
                .padding(22)
                .frame(width: 472)
                .background {
                    RadialGradient(
                        colors: [(isPassage ? Manor.plum : Manor.velvet).opacity(0.95), Manor.abyss.opacity(0.96)],
                        center: .top, startRadius: 20, endRadius: 340
                    )
                    .clipShape(RoundedRectangle(cornerRadius: 20))
                }
                .overlay {
                    RoundedRectangle(cornerRadius: 20)
                        .strokeBorder(accentTone.opacity(0.45), lineWidth: 1.4)
                }
                .shadow(color: accentTone.opacity(isPassage ? 0.36 : 0.2), radius: 32, y: 8)
                .shadow(color: .black.opacity(0.72), radius: 26, y: 12)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: reduceMotion ? .center : .bottom)
                .padding(.bottom, reduceMotion ? 0 : 28)
                .opacity(arrivalOpacity)
                .scaleEffect(0.94 + 0.06 * arrivalOpacity)
            }
        }
        .frame(width: size.width, height: size.height, alignment: .topLeading)
        .allowsHitTesting(false)
    }

    @ViewBuilder
    private func roomLayer(roomId: String, spec: BoardLayoutConfig.RoomSpec, size: CGSize) -> some View {
        let hasItem = table.itemRooms?.contains(roomId) == true || table.searchRooms?.contains(roomId) == true
        let isLocked = table.lockedRooms?.contains(roomId) == true
        let width = spec.w / 100 * size.width
        let height = spec.h / 100 * size.height
        let center = stagePoint(CGPoint(x: spec.x, y: spec.y), in: size)

        if layout.hasScanImage {
            let isActiveRoom = table.activePlayer.flatMap { table.positions[$0.suspectId] } == roomId
            ZStack {
                if isActiveRoom {
                    RoundedRectangle(cornerRadius: spec.isGrounds ? 24 : 10)
                        .strokeBorder(Manor.lightGold.opacity(0.86), lineWidth: 2.2)
                }
                if isLocked {
                    RoundedRectangle(cornerRadius: spec.isGrounds ? 24 : 10)
                        .fill(Color.black.opacity(0.42))
                        .overlay {
                            RoundedRectangle(cornerRadius: spec.isGrounds ? 24 : 10)
                                .strokeBorder(Manor.gold.opacity(0.65), style: StrokeStyle(lineWidth: 2, dash: [6, 4]))
                        }
                    VStack(spacing: 3) {
                        Image(systemName: "lock.fill")
                            .font(.system(size: 20, weight: .semibold))
                            .foregroundStyle(Manor.lightGold)
                        Text("LOCKED")
                            .font(Manor.display(14))
                            .tracking(1.6)
                            .foregroundStyle(Manor.cream)
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 6)
                    .background(Manor.black.opacity(0.84), in: RoundedRectangle(cornerRadius: 10))
                    .overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(Manor.gold.opacity(0.7), lineWidth: 1.2) }
                }
                if hasItem {
                    VStack {
                        HStack {
                            Spacer()
                            Image(systemName: "magnifyingglass")
                                .font(.system(size: 22))
                                .foregroundStyle(Manor.lightGold)
                                .padding(7)
                                .background(Manor.black.opacity(0.78), in: Circle())
                                .overlay { Circle().strokeBorder(Manor.gold.opacity(0.75), lineWidth: 1) }
                                .padding(4)
                        }
                        Spacer()
                    }
                }
            }
            .frame(width: width, height: height)
            .position(center)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Cards.name(roomId) + (isLocked ? ", locked" : "") + (hasItem ? ", facedown item" : ""))
        } else {
            placeholderRoomTile(roomId: roomId, spec: spec, hasItem: hasItem, isLocked: isLocked, width: width, height: height)
                .position(center)
        }
    }

    private func placeholderBackdrop(size: CGSize) -> some View {
        ZStack(alignment: .topLeading) {
            RadialGradient(
                colors: [Color(hex: 0x42331f), Color(hex: 0x1c2017)],
                center: .center, startRadius: 30, endRadius: size.width * 0.58
            )
            Canvas { context, _ in
                let h = layout.house
                let frame = CGRect(
                    x: h.x / 100 * size.width, y: h.y / 100 * size.height,
                    width: h.w / 100 * size.width, height: h.h / 100 * size.height
                )
                let silhouette = Path(roundedRect: frame, cornerRadius: 16)
                context.fill(silhouette, with: .color(Color(hex: 0x382b1f).opacity(0.88)))
                context.stroke(silhouette, with: .color(Color(hex: 0x806039)), lineWidth: 1.6)

                for (a, b) in BoardLayoutConfig.walkways {
                    guard let from = layout.roomCenter(a), let to = layout.roomCenter(b) else { continue }
                    let waypoints = layout.waypoints(from: a, to: b)
                    let segs = SampledRoute.roundedPolyline([from] + waypoints + [to], radius: 3.5)
                    var path = Path()
                    for (idx, seg) in segs.enumerated() {
                        switch seg {
                        case let .line(p1, p2):
                            if idx == 0 { path.move(to: stagePoint(p1, in: size)) }
                            path.addLine(to: stagePoint(p2, in: size))
                        case let .quad(p1, c, p2):
                            if idx == 0 { path.move(to: stagePoint(p1, in: size)) }
                            path.addQuadCurve(to: stagePoint(p2, in: size), control: stagePoint(c, in: size))
                        case let .cubic(p1, c1, c2, p2):
                            if idx == 0 { path.move(to: stagePoint(p1, in: size)) }
                            path.addCurve(to: stagePoint(p2, in: size), control1: stagePoint(c1, in: size), control2: stagePoint(c2, in: size))
                        }
                    }
                    let outdoor = (layout.rooms[a]?.isGrounds ?? false) || (layout.rooms[b]?.isGrounds ?? false)
                    context.stroke(
                        path,
                        with: .color(outdoor ? Color(hex: 0x8e8865).opacity(0.65) : Color(hex: 0xaa8b55).opacity(0.7)),
                        style: StrokeStyle(lineWidth: outdoor ? 7 : 5, lineCap: .round, lineJoin: .round)
                    )
                }
            }
            .accessibilityHidden(true)
        }
    }

    private func placeholderRoomTile(roomId: String, spec: BoardLayoutConfig.RoomSpec, hasItem: Bool, isLocked: Bool, width: CGFloat, height: CGFloat) -> some View {
        let isEvidence = roomId == "SPECIAL01"
        let shape = RoundedRectangle(cornerRadius: spec.isGrounds ? 24 : 10)
        return ZStack(alignment: .topTrailing) {
            ZStack {
                if isEvidence {
                    RadialGradient(colors: [Color(hex: 0x6d4c2e), Color(hex: 0x302317)],
                                   center: .center, startRadius: 8, endRadius: 125)
                    Image(systemName: "envelope.fill")
                        .font(.system(size: 38))
                        .foregroundStyle(Manor.gold.opacity(0.28))
                        .offset(y: -20)
                } else {
                    Art(name: Cards.imageName(roomId))
                        .scaledToFill()
                        .frame(width: width, height: height)
                        .clipped()
                        .opacity(isLocked ? 0.4 : 0.75)
                }
                if isLocked {
                    Image(systemName: "lock.fill")
                        .font(.system(size: 22, weight: .semibold))
                        .foregroundStyle(Manor.lightGold)
                        .padding(8)
                        .background(Manor.black.opacity(0.84), in: Circle())
                        .overlay { Circle().strokeBorder(Manor.gold.opacity(0.7), lineWidth: 1) }
                        .offset(y: -12)
                }
                VStack {
                    Spacer()
                    Text(Cards.name(roomId))
                        .font(Manor.display(spec.isGrounds ? 22 : 24))
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 4)
                        .background(Manor.black.opacity(0.88))
                        .padding(.bottom, 8)
                }
            }
            if hasItem {
                Image(systemName: "magnifyingglass")
                    .foregroundStyle(Manor.lightGold)
                    .font(.system(size: 20))
                    .padding(8)
                    .shadow(color: .black, radius: 4)
            }
        }
        .foregroundStyle(Manor.cream)
        .frame(width: width, height: height)
        .background(Manor.walnut)
        .clipShape(shape)
        .overlay {
            shape.strokeBorder(spec.isGrounds ? Color(hex: 0x8a9b72) : Manor.lightGold.opacity(0.55),
                               lineWidth: isEvidence ? 3 : 1)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Cards.name(roomId) + (isLocked ? ", locked" : "") + (hasItem ? ", facedown item" : ""))
    }

    private func stairBadge(size: CGSize) -> some View {
        let side = max(24, min(32, size.width * 0.028))
        return ZStack {
            Circle()
                .fill(RadialGradient(colors: [Manor.royal, Manor.velvetDeep],
                                     center: .center, startRadius: 1, endRadius: side * 0.6))
                .overlay { Circle().strokeBorder(Manor.lightGold, lineWidth: 1.5) }
            Path { path in
                let s = side * 0.56
                let ox = (side - s) / 2
                let oy = (side - s) / 2
                path.move(to: CGPoint(x: ox, y: oy + s))
                path.addLine(to: CGPoint(x: ox + s * 0.25, y: oy + s))
                path.addLine(to: CGPoint(x: ox + s * 0.25, y: oy + s * 0.72))
                path.addLine(to: CGPoint(x: ox + s * 0.50, y: oy + s * 0.72))
                path.addLine(to: CGPoint(x: ox + s * 0.50, y: oy + s * 0.44))
                path.addLine(to: CGPoint(x: ox + s * 0.75, y: oy + s * 0.44))
                path.addLine(to: CGPoint(x: ox + s * 0.75, y: oy + s * 0.16))
                path.addLine(to: CGPoint(x: ox + s, y: oy + s * 0.16))
            }
            .stroke(Manor.lightGold, style: StrokeStyle(lineWidth: 2, lineCap: .round, lineJoin: .round))
        }
        .frame(width: side, height: side)
        .accessibilityHidden(true)
    }

    /// Owner (Dec 7): the Butler's Pantry as a small fanned stack of face-down cards with the count on top.
    private var pantryBadge: some View {
        VStack(spacing: 6) {
            ZStack(alignment: .topTrailing) {
                ZStack {
                    ForEach(0..<min(3, max(1, table.pantryCount)), id: \.self) { index in
                        CardBackArt()
                            .frame(width: 46, height: 68)
                            .clipShape(RoundedRectangle(cornerRadius: 5))
                            .overlay { RoundedRectangle(cornerRadius: 5).strokeBorder(Manor.gold.opacity(0.6), lineWidth: 1) }
                            .rotationEffect(.degrees(Double(index - 1) * 9))
                            .offset(x: CGFloat(index - 1) * 9)
                            .shadow(color: .black.opacity(0.55), radius: 4, y: 3)
                    }
                }
                .opacity(table.pantryCount == 0 ? 0.35 : 1)
                Text("\(table.pantryCount)")
                    .font(Manor.display(22)).fontWeight(.bold)
                    .foregroundStyle(Manor.abyss)
                    .frame(minWidth: 34, minHeight: 34)
                    .background(LinearGradient(colors: [Color(red: 1, green: 0.87, blue: 0.52), Manor.gold], startPoint: .top, endPoint: .bottom), in: Circle())
                    .overlay { Circle().strokeBorder(Color.white.opacity(0.5), lineWidth: 1) }
                    .shadow(color: Manor.gold.opacity(0.6), radius: 8)
                    .offset(x: 16, y: -12)
            }
            Text("BUTLER’S PANTRY")
                .font(Manor.display(13)).tracking(2.2)
                .foregroundStyle(Manor.lightGold)
                .shadow(color: .black.opacity(0.8), radius: 3)
        }
        .padding(.horizontal, 12).padding(.top, 14).padding(.bottom, 8)
        .background(Manor.boxImperial.opacity(0.82), in: RoundedRectangle(cornerRadius: 14))
        .overlay { RoundedRectangle(cornerRadius: 14).strokeBorder(Manor.gold.opacity(0.45), lineWidth: 1) }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Butler’s Pantry, \(table.pantryCount) cards")
    }

    private func pawnStagePoint(for player: PublicTable.Player, in roomId: String, size: CGSize) -> CGPoint? {
        let roommates = table.players.filter { table.positions[$0.suspectId] == roomId }
        let index = roommates.firstIndex { $0.id == player.id } ?? 0
        guard let normalized = layout.pawnSpot(roomId: roomId, index: index, count: max(1, roommates.count)) else {
            return nil
        }
        return stagePoint(normalized, in: size)
    }

    private func pawnMedallion(suspectId: String, accent: Color, diameter: CGFloat, active: Bool) -> some View {
        let bankKey = "\(suspectId)-pawn"
        return ZStack {
            // Grounded cast shadow beneath the token (zero-blur RadialGradient).
            Ellipse()
                .fill(RadialGradient(
                    colors: [Color.black.opacity(0.82), Color.black.opacity(0.32), .clear],
                    center: .center, startRadius: 2, endRadius: diameter * 0.56
                ))
                .frame(width: diameter * 1.02, height: diameter * 0.34)
                .offset(y: diameter * 0.44)

            if let img = Art.load(named: bankKey, maxPixelSize: 160) {
                // Baked Card Asset Bank board pawn (Item 38): glossy dome & thick suspect-colored bezel.
                Image(uiImage: img)
                    .resizable()
                    .scaledToFit()
                    .frame(width: diameter, height: diameter)
                    // Owner (Dec 7): a bright ring in the suspect's colour with a thin white edge, so it pops off the board.
                    .overlay { Circle().strokeBorder(Color.white, lineWidth: 2) }
                    .padding(4)
                    .background(accent, in: Circle())
                    .shadow(color: .black.opacity(0.5), radius: 6, y: 3)
                    .accessibilityHidden(true)
            } else {
                let bezelWidth = max(3.5, diameter * 0.115)
                let inner = diameter - bezelWidth * 2
                Circle()
                    .fill(accent)
                    .overlay { Circle().strokeBorder(Manor.abyss, lineWidth: 2) }
                    .frame(width: diameter, height: diameter)
                SuspectFaceArt(id: suspectId, zoom: 1.0)
                    .frame(width: inner, height: inner, alignment: .center)
                    .background(Manor.walnut)
                    .clipShape(Circle())
            }
        }
        .overlay {
            if active {
                Circle()
                    .strokeBorder(Manor.lightGold.opacity(0.95), lineWidth: 2.5)
                    .frame(width: diameter + 6, height: diameter + 6)
            }
        }
    }

    private func pawnFace(_ player: PublicTable.Player, active: Bool, roomId: String, crowd: Int, size: CGSize) -> some View {
        let accent = Manor.accent(player.suspectId)
        // Owner (Dec 7): ~15% larger so faces read from the couch.
        let diameter: CGFloat = {
            if crowd >= 7 { return max(39, min(48, size.width * 0.041)) }
            if crowd >= 4 { return max(44, min(55, size.width * 0.048)) }
            if crowd <= 1 { return max(53, min(69, size.width * 0.062)) }
            return max(48, min(62, size.width * 0.054))
        }()
        let shortName = player.name.split(separator: " ").first.map(String.init) ?? player.name
        return pawnMedallion(suspectId: player.suspectId, accent: accent, diameter: diameter, active: active)
            .overlay(alignment: .top) {
                if active {
                    Text(shortName.uppercased())
                        .font(Manor.display(13))
                        .tracking(1)
                        .foregroundStyle(Color(hex: 0xf8e8b8))
                        .lineLimit(1)
                        .padding(.horizontal, 9)
                        .padding(.vertical, 3)
                        .background(
                            Manor.velvetCard,
                            in: Capsule()
                        )
                        .overlay { Capsule().strokeBorder(Manor.lightGold.opacity(0.88), lineWidth: 1) }
                        .fixedSize()
                        .offset(y: -(diameter * 0.44 + 14))
                }
            }
            .scaleEffect(active ? 1.12 : 1)
            .saturation(player.retired ? 0.35 : 1)
            .opacity(player.retired ? 0.48 : 1)
            .accessibilityLabel("\(player.name), \(Cards.name(player.suspectId)), in \(Cards.name(roomId))")
    }

    private func stagePoint(_ normalized: CGPoint, in size: CGSize) -> CGPoint {
        CGPoint(x: normalized.x / 100 * size.width, y: normalized.y / 100 * size.height)
    }

    private func smoothstep(_ value: Double) -> Double {
        let t = min(max(value, 0), 1)
        return t * t * (3 - 2 * t)
    }

    private func easeOut(_ value: Double) -> Double {
        let t = min(max(value, 0), 1)
        return 1 - pow(1 - t, 2.2)
    }

    private func lerp(_ a: CGPoint, _ b: CGPoint, _ t: CGFloat) -> CGPoint {
        CGPoint(x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t)
    }
}
