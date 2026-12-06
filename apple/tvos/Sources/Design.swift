import SwiftUI
import CoreImage.CIFilterBuiltins
import ImageIO

/// Royal Aubergine & Gilded Brass Design System (2006 Clue DVD Game Heritage — docs/digital/theme/THEME.md).
/// 65% Deep Aubergine canvas, 20% Plum Velvet surfaces, 12% Brushed Antique Brass, 3% Ruby Red Reader lens.
enum Manor {
    // === Background Layers (65%) ===
    static let abyss = Color(hex: 0x0e0715)
    static let aubergine = Color(hex: 0x1a0b26)
    static let plumMid = Color(hex: 0x240f34)
    static let black = abyss

    // === Surfaces (20%) ===
    static let velvet = Color(hex: 0x271138)
    static let velvetDeep = Color(hex: 0x180a24)
    static let plum = Color(hex: 0x3b1650)
    static let royal = Color(hex: 0x4e1a68)
    static let boxImperial = Color(hex: 0x5f133f)
    static let glass = Color(hex: 0x220f31).opacity(0.84)
    static let baize = Color(hex: 0x0d0614).opacity(0.76)
    /// Legacy alias mapped cleanly to Plum Velvet so zero brown surfaces remain.
    static let walnut = velvet

    // === Borders ===
    static let borderSubtle = Color(hex: 0xb8a9c6).opacity(0.16)
    static let borderBrass = Color(hex: 0xf2c230).opacity(0.32)
    static let borderBrassStrong = Color(hex: 0xffdc6b).opacity(0.56)
    static let borderFocus = Color(hex: 0xffdc6b)
    static let borderRuby = Color(hex: 0xeb6078).opacity(0.52)

    // === Brushed Antique Brass & Champagne Gold (12%) ===
    static let gold = Color(hex: 0xf2c230)
    static let lightGold = Color(hex: 0xffdc6b)
    static let darkGold = Color(hex: 0xc8941a)
    static let onGold = Color(hex: 0x160a21)

    // === Text Hierarchy (WCAG AAA on #1A0B26 / #271138) ===
    static let cream = Color(hex: 0xf4eef6)      // Warm parchment mist (15.8:1)
    static let secondary = Color(hex: 0xd1c2e0)  // Soft lilac-ivory (10.7:1)
    static let muted = Color(hex: 0xa695b8)      // Amethyst ash (6.4:1)

    // === Semantic & State Accents (3% Ruby Lens + Jewel Tones) ===
    static let royalAccent = Color(hex: 0x742395)
    static let orchid = Color(hex: 0x9e41a0)
    static let ruby = Color(hex: 0xc91e3a)
    static let rubySoft = Color(hex: 0xc91e3a).opacity(0.22)
    static let green = Color(hex: 0x6ec297)
    static let successDeep = Color(hex: 0x4e9a74)
    static let red = Color(hex: 0xf06a7d)
    static let danger = Color(hex: 0xd9465b)

    /// Ordered suspect IDs for the 10-Suspect Spectrum Ribbon.
    static let suspectOrder = ["S01", "S02", "S03", "S04", "S05", "S06", "S07", "S08", "S09", "S10"]

    /// Card-extracted suspect colors (THEME.md §3.2).
    static let palette: [String: UInt32] = [
        "S01": 0xd9465b, "S02": 0xdbb24b, "S03": 0xccd0e0, "S04": 0x4e9a74, "S05": 0x5660a8,
        "S06": 0xa2659a, "S07": 0x4bafa2, "S08": 0x6995db, "S09": 0xbd8cd1, "S10": 0xdc7049,
    ]

    /// Luminous ring & text tints against deep aubergine (`#1A0B26` / `#271138`) for crisp 10-foot legibility.
    /// Keeps Professor Plum (`#C484BC`), Mrs. Peacock (`#7A85CF`), and Lady Lavender (`#D9B0EB`) vivid against plum surfaces.
    static let textPalette: [String: UInt32] = [
        "S01": 0xf06a7d, "S02": 0xf0ce73, "S03": 0xe8ecf7, "S04": 0x6ec297, "S05": 0x7a85cf,
        "S06": 0xc484bc, "S07": 0x6fd4c7, "S08": 0x8eb5f2, "S09": 0xd9b0eb, "S10": 0xf2916d,
    ]

    // === Signature Gradients ===
    static let metal = LinearGradient(
        colors: [Color(hex: 0xffe08a), gold, Color(hex: 0xcf9a1c)],
        startPoint: .top, endPoint: .bottom
    )
    static let goldText = LinearGradient(
        colors: [Color(hex: 0xfff5d4), lightGold, Color(hex: 0xe0a820)],
        startPoint: .top, endPoint: .bottom
    )
    static let velvetCard = LinearGradient(
        colors: [Color(hex: 0x2b123f).opacity(0.90), Color(hex: 0x150920).opacity(0.96)],
        startPoint: .topLeading, endPoint: .bottomTrailing
    )
    static let velvetGlass = LinearGradient(
        colors: [Color(hex: 0x2c1340).opacity(0.82), Color(hex: 0x160922).opacity(0.90)],
        startPoint: .topLeading, endPoint: .bottomTrailing
    )
    static let ctaPlum = LinearGradient(
        colors: [royal.opacity(0.92), Color(hex: 0x260f38).opacity(0.95)],
        startPoint: .topLeading, endPoint: .bottomTrailing
    )
    static let decoderGlow = LinearGradient(
        colors: [Color(hex: 0x3a0b2d), royalAccent, ruby],
        startPoint: .topLeading, endPoint: .bottomTrailing
    )

    static func display(_ size: CGFloat) -> Font { .custom("Cinzel-Regular", size: size) }
    static func prose(_ size: CGFloat) -> Font { .custom("CrimsonText-Regular", size: size) }
    static func quote(_ size: CGFloat) -> Font { .custom("CrimsonText-Italic", size: size) }
    static func accent(_ suspect: String) -> Color { palette[suspect].map { Color(hex: $0) } ?? gold }
    static func textAccent(_ suspect: String) -> Color { textPalette[suspect].map { Color(hex: $0) } ?? lightGold }
    /// Ring stroke accent that preserves separation for purple-family suspects (Plum, Peacock, Lavender) on aubergine.
    static func ringAccent(_ suspect: String) -> Color { textAccent(suspect) }
}

/// Unified motion curves and timings shared across Apple TV and web host (matching the phone's spring feel).
enum ManorMotion {
    static let spring = Animation.spring(response: 0.42, dampingFraction: 0.80)
    static let cardSpring = Animation.spring(response: 0.48, dampingFraction: 0.76)
    static let focusSpring = Animation.spring(response: 0.24, dampingFraction: 0.76)
    static let flip = Animation.timingCurve(0.3, 0.1, 0.2, 1.0, duration: 0.55)
    static let stagger: Double = 0.065

    static func resolve(_ reduceMotion: Bool, _ animation: Animation) -> Animation? {
        reduceMotion ? nil : animation
    }
}

extension Color {
    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 255) / 255,
                  green: Double((hex >> 8) & 255) / 255,
                  blue: Double(hex & 255) / 255)
    }
}

enum Cards {
    private struct Entry: Decodable { let name: String; let image: String }

    private static let entries: [String: Entry] = {
        guard let url = Bundle.main.url(forResource: "Cards", withExtension: "json"),
              let bytes = try? Data(contentsOf: url),
              let catalog = try? JSONDecoder().decode([String: Entry].self, from: bytes) else { return [:] }
        return catalog
    }()

    static let categories = [
        ("Who", "suspectId"), ("What", "itemId"), ("Where", "locationId"), ("When", "timeId"),
    ]

    /// Suggestion / Cluepad order: Who, Where, When, What (Item 56).
    static let pickerCategories = [
        ("Who", "suspectId"), ("Where", "locationId"), ("When", "timeId"), ("What", "itemId"),
    ]

    static func name(_ id: String) -> String {
        if id == "SPECIAL01" { return "Evidence Room" }
        return entries[id]?.name ?? id
    }

    static func imageName(_ id: String) -> String? {
        guard let path = entries[id]?.image else { return nil }
        return URL(fileURLWithPath: path).deletingPathExtension().lastPathComponent
    }

    static func orderedNames(_ cards: [String: String]) -> String {
        categories.compactMap { cards[$0.1] }.map(name).joined(separator: " · ")
    }
}

@MainActor struct Art: View {
    let name: String?
    var maxPixelSize: Int? = nil

    private static let images: NSCache<NSString, UIImage> = {
        let cache = NSCache<NSString, UIImage>()
        cache.countLimit = 220
        return cache
    }()
    private static var missing: Set<String> = []

    private var artwork: UIImage? {
        guard let name else { return nil }
        return Self.load(named: name, maxPixelSize: maxPixelSize)
    }

    static func load(named name: String, maxPixelSize: Int? = nil) -> UIImage? {
        let cacheKey = maxPixelSize.map { "\(name)@\($0)" } ?? name
        if let cached = images.object(forKey: cacheKey as NSString) { return cached }
        if missing.contains(name) { return nil }
        let url = Bundle.main.url(forResource: name, withExtension: "webp", subdirectory: "Artwork")
            ?? Bundle.main.url(forResource: name, withExtension: "jpg", subdirectory: "Artwork")
            ?? Bundle.main.url(forResource: name, withExtension: "png", subdirectory: "Artwork")
        guard let url else {
            missing.insert(name)
            return nil
        }
        let image: UIImage?
        if let maxPixelSize, maxPixelSize > 0, let source = CGImageSourceCreateWithURL(url as CFURL, nil) {
            let options: [CFString: Any] = [
                kCGImageSourceCreateThumbnailFromImageAlways: true,
                kCGImageSourceCreateThumbnailWithTransform: true,
                kCGImageSourceShouldCacheImmediately: true,
                kCGImageSourceThumbnailMaxPixelSize: maxPixelSize,
            ]
            if let cg = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) {
                image = UIImage(cgImage: cg)
            } else {
                image = UIImage(contentsOfFile: url.path)?.preparingForDisplay() ?? UIImage(contentsOfFile: url.path)
            }
        } else {
            let raw = UIImage(contentsOfFile: url.path)
            image = raw?.preparingForDisplay() ?? raw
        }
        guard let image else {
            missing.insert(name)
            return nil
        }
        images.setObject(image, forKey: cacheKey as NSString)
        return image
    }

    var body: some View {
        if let artwork {
            Image(uiImage: artwork).resizable().accessibilityHidden(true)
        } else {
            Rectangle().fill(Manor.velvet).accessibilityHidden(true)
        }
    }
}

/// Keep full-bleed stills within the viewport so they never size the host layout.
struct HeroStill: View {
    let name: String

    var body: some View {
        GeometryReader { proxy in
            if let image = Art.load(named: name) {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFill()
                    .frame(width: proxy.size.width, height: proxy.size.height, alignment: .trailing)
                    .clipped()
            }
        }
        .ignoresSafeArea()
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// Core 65%-Aubergine stage backdrop (`--grad-stage`) with subtle 2006 DVD diagonal prism light planes.
struct ManorStageCanvas: View {
    var showPrismPlanes: Bool = true

    var body: some View {
        ZStack {
            LinearGradient(
                colors: [Color(hex: 0x11071a), Color(hex: 0x1b0c29), Manor.abyss],
                startPoint: .topLeading, endPoint: .bottomTrailing
            )
            RadialGradient(
                colors: [Manor.royalAccent.opacity(0.30), .clear],
                center: UnitPoint(x: 0.32, y: 0.02),
                startRadius: 20, endRadius: 920
            )
            RadialGradient(
                colors: [Manor.boxImperial.opacity(0.28), .clear],
                center: UnitPoint(x: 0.88, y: 0.92),
                startRadius: 20, endRadius: 820
            )
            if showPrismPlanes {
                DiagonalPrismOverlay()
            }
        }
        .drawingGroup()
        .ignoresSafeArea()
        .accessibilityHidden(true)
    }
}

/// Translucent diagonal Art Deco prism light facets inspired by the 2006 DVD Main Menu.
struct DiagonalPrismOverlay: View {
    var opacity: Double = 1.0

    var body: some View {
        GeometryReader { proxy in
            let w = proxy.size.width
            let h = proxy.size.height
            ZStack {
                Path { path in
                    path.move(to: CGPoint(x: w * 0.28, y: 0))
                    path.addLine(to: CGPoint(x: w * 0.56, y: 0))
                    path.addLine(to: CGPoint(x: w * 0.22, y: h))
                    path.addLine(to: CGPoint(x: -w * 0.04, y: h))
                    path.closeSubpath()
                }
                .fill(LinearGradient(
                    colors: [Color(hex: 0xcfc7da).opacity(0.055 * opacity), Manor.royalAccent.opacity(0.02 * opacity), .clear],
                    startPoint: .top, endPoint: .bottom
                ))

                Path { path in
                    path.move(to: CGPoint(x: w * 0.52, y: 0))
                    path.addLine(to: CGPoint(x: w * 0.68, y: 0))
                    path.addLine(to: CGPoint(x: w * 0.36, y: h))
                    path.addLine(to: CGPoint(x: w * 0.20, y: h))
                    path.closeSubpath()
                }
                .fill(LinearGradient(
                    colors: [Manor.lightGold.opacity(0.04 * opacity), .clear],
                    startPoint: .top, endPoint: .bottom
                ))
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// Fine 1.2pt brushed-gold stepped Art Deco corner sunburst fan echoing the 2006 physical card back.
struct ArtDecoCornerFan: View {
    var size: CGFloat = 58
    var opacity: Double = 0.58

    var body: some View {
        Canvas { context, canvasSize in
            let s = min(canvasSize.width, canvasSize.height)
            let gold = GraphicsContext.Shading.color(Manor.gold.opacity(opacity))
            let light = GraphicsContext.Shading.color(Manor.lightGold.opacity(opacity * 0.88))

            // Outer L-brackets
            var border = Path()
            border.move(to: CGPoint(x: 0, y: s))
            border.addLine(to: CGPoint(x: 0, y: 0))
            border.addLine(to: CGPoint(x: s, y: 0))
            context.stroke(border, with: light, lineWidth: 1.4)

            // Stepped sunburst rays radiating from top-left corner
            let rayCount = 6
            for i in 0...rayCount {
                let angle = (Double(i) / Double(rayCount)) * (.pi / 2)
                let stepScale: CGFloat = i.isMultiple(of: 2) ? 0.92 : 0.74
                let r = s * stepScale
                var ray = Path()
                ray.move(to: CGPoint(x: 0, y: 0))
                ray.addLine(to: CGPoint(x: cos(angle) * r, y: sin(angle) * r))
                context.stroke(ray, with: gold, lineWidth: 1.0)
            }

            // Inner quarter-circle stepped arcs
            for radiusFrac in [0.26, 0.56, 0.84] as [CGFloat] {
                var arc = Path()
                arc.addArc(center: .zero, radius: s * radiusFrac,
                           startAngle: .degrees(0), endAngle: .degrees(90), clockwise: false)
                context.stroke(arc, with: gold, lineWidth: 1.0)
            }
        }
        .frame(width: size, height: size)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// Brushed-gold Art Deco viewport frame with four stepped corner sunburst fans and subtle outer hairlines.
struct ArtDecoViewportFrame: View {
    var inset: CGFloat = 18
    var cornerSize: CGFloat = 54
    var opacity: Double = 0.52

    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 4)
                .strokeBorder(Manor.gold.opacity(opacity * 0.42), lineWidth: 1)
            VStack {
                HStack {
                    ArtDecoCornerFan(size: cornerSize, opacity: opacity)
                    Spacer()
                    ArtDecoCornerFan(size: cornerSize, opacity: opacity)
                        .scaleEffect(x: -1, y: 1)
                }
                Spacer()
                HStack {
                    ArtDecoCornerFan(size: cornerSize, opacity: opacity)
                        .scaleEffect(x: 1, y: -1)
                    Spacer()
                    ArtDecoCornerFan(size: cornerSize, opacity: opacity)
                        .scaleEffect(x: -1, y: -1)
                }
            }
        }
        .padding(inset)
        .drawingGroup()
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// Circular Ruby-Crimson Red Reader Magnifier Lens badge (3% surgical accent for secrets & live suggestions).
struct RedReaderLensBadge: View {
    var diameter: CGFloat = 38

    var body: some View {
        ZStack {
            Circle()
                .fill(
                    RadialGradient(
                        colors: [Color(hex: 0xf24962), Manor.ruby, Color(hex: 0x7c0b1d)],
                        center: UnitPoint(x: 0.35, y: 0.3),
                        startRadius: 2, endRadius: diameter * 0.62
                    )
                )
            Circle()
                .strokeBorder(Manor.metal, lineWidth: max(1.6, diameter * 0.055))
            Image(systemName: "magnifyingglass")
                .font(.system(size: diameter * 0.46, weight: .bold))
                .foregroundStyle(Manor.cream)
                .shadow(color: .black.opacity(0.55), radius: 2, y: 1)
        }
        .frame(width: diameter, height: diameter)
        .shadow(color: Manor.ruby.opacity(0.65), radius: 10)
        .accessibilityHidden(true)
    }
}

/// Chosen royal purple Clue DVD app icon badge for Home & Case Header.
@MainActor struct BrandIconBadge: View {
    var size: CGFloat = 46

    var body: some View {
        Group {
            if let image = Art.load(named: "brand-icon", maxPixelSize: Int(ceil(size * 2))) {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFill()
                    .frame(width: size, height: size)
                    .clipShape(RoundedRectangle(cornerRadius: size * 0.22))
            } else {
                ZStack {
                    RoundedRectangle(cornerRadius: size * 0.22)
                        .fill(Manor.decoderGlow)
                    Image(systemName: "magnifyingglass")
                        .font(.system(size: size * 0.45, weight: .bold))
                        .foregroundStyle(Manor.cream)
                }
                .frame(width: size, height: size)
            }
        }
        .overlay {
            RoundedRectangle(cornerRadius: size * 0.22)
                .strokeBorder(Manor.borderBrassStrong, lineWidth: 1.2)
        }
        .accessibilityHidden(true)
    }
}

/// 2006 Box Homage Wordmark Lockup: bold crisp white CLUE + gilded italic DVD + tracked Cinzel subtitle.
struct ClueWordmarkLockup: View {
    var subtitle: String = "GAME MASTER"

    var body: some View {
        HStack(alignment: .bottom, spacing: 14) {
            Text("CLUE")
                .font(.custom("AvenirNext-Heavy", size: 102))
                .tracking(-2.5)
                .foregroundStyle(.white)
                .shadow(color: Manor.royalAccent.opacity(0.52), radius: 26)
                .shadow(color: .black.opacity(0.7), radius: 10, y: 4)
            VStack(alignment: .leading, spacing: 2) {
                Text("DVD")
                    .font(.custom("AvenirNext-HeavyItalic", size: 42))
                    .foregroundStyle(Manor.goldText)
                    .shadow(color: Manor.gold.opacity(0.38), radius: 12)
                Text(subtitle.uppercased())
                    .font(Manor.display(17))
                    .tracking(4.2)
                    .foregroundStyle(Manor.secondary)
            }
            .padding(.bottom, 16)
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Clue DVD \(subtitle)")
        .accessibilityAddTraits(.isHeader)
    }
}

/// Slim horizontal 10-Suspect Spectrum Ribbon uniting the chosen app icon with the Home footer.
struct SuspectSpectrumRibbon: View {
    var body: some View {
        HStack(spacing: 8) {
            ForEach(Manor.suspectOrder, id: \.self) { suspectId in
                Capsule()
                    .fill(Manor.ringAccent(suspectId))
                    .frame(width: 28, height: 6)
                    .shadow(color: Manor.accent(suspectId).opacity(0.45), radius: 4)
            }
        }
        .accessibilityHidden(true)
    }
}

struct Ornament: View {
    var body: some View {
        HStack(spacing: 12) {
            Rectangle().fill(LinearGradient(colors: [.clear, Manor.gold.opacity(0.65)], startPoint: .leading, endPoint: .trailing))
                .frame(height: 1)
            Rectangle().fill(Manor.lightGold).frame(width: 8, height: 8).rotationEffect(.degrees(45))
                .shadow(color: Manor.gold.opacity(0.55), radius: 4)
            Rectangle().fill(LinearGradient(colors: [Manor.gold.opacity(0.65), .clear], startPoint: .leading, endPoint: .trailing))
                .frame(height: 1)
        }
        .accessibilityHidden(true)
    }
}

struct Heading: View {
    let title: String
    var size: CGFloat = 34

    var body: some View {
        Text(title.uppercased())
            .font(Manor.display(size))
            .tracking(size >= 50 ? 4.5 : 2)
            .foregroundStyle(Manor.goldText)
            .shadow(color: Manor.abyss.opacity(0.65), radius: 8, y: 2)
            .accessibilityAddTraits(.isHeader)
    }
}

struct SectionLabel: View {
    let text: String
    var fleuron: Bool = true
    var size: CGFloat = 23

    var body: some View {
        HStack(spacing: 8) {
            if fleuron {
                Text("❖")
                    .font(.system(size: max(13, size * 0.62)))
                    .foregroundStyle(Manor.gold)
                    .accessibilityHidden(true)
            }
            Text(text.uppercased())
                .font(Manor.display(size))
                .tracking(2)
                .foregroundStyle(Manor.lightGold)
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }
}

struct ManorButtonStyle: ButtonStyle {
    var primary = false
    var compact = false
    var readyGlow = false

    func makeBody(configuration: Configuration) -> some View {
        Label(configuration: configuration, primary: primary, compact: compact, readyGlow: readyGlow)
    }

    private struct Label: View {
        let configuration: ButtonStyle.Configuration
        let primary: Bool
        let compact: Bool
        let readyGlow: Bool
        @Environment(\.isFocused) private var focused
        @Environment(\.isEnabled) private var enabled
        @Environment(\.accessibilityReduceMotion) private var reduceMotion
        @State private var pulse = false

        var body: some View {
            let highlighted = enabled && focused
            let glowingReady = enabled && readyGlow && !highlighted
            configuration.label
                .font(Manor.display(compact ? 18 : 24))
                .tracking(compact ? 1.2 : 1.6)
                .multilineTextAlignment(.center)
                .foregroundStyle(
                    !enabled
                        ? Manor.muted.opacity(0.7)
                        : highlighted
                            ? Manor.onGold
                            : primary ? Manor.lightGold : Manor.cream
                )
                .padding(.horizontal, compact ? 14 : 26)
                .padding(.vertical, compact ? 6 : 12)
                .frame(minHeight: compact ? 38 : 60)
                .background {
                    RoundedRectangle(cornerRadius: 11)
                        .fill(
                            !enabled
                                ? AnyShapeStyle(Manor.velvetDeep.opacity(0.75))
                                : highlighted
                                    ? AnyShapeStyle(Manor.metal)
                                    : primary
                                        ? AnyShapeStyle(Manor.ctaPlum)
                                        : AnyShapeStyle(Manor.velvetGlass)
                        )
                        .shadow(
                            color: highlighted ? Manor.royalAccent.opacity(0.55) : .black.opacity(0.42),
                            radius: highlighted ? 16 : 8,
                            y: highlighted ? 5 : 3
                        )
                }
                .overlay {
                    if highlighted {
                        RoundedRectangle(cornerRadius: 11)
                            .fill(LinearGradient(colors: [.white.opacity(0.32), .clear], startPoint: .top, endPoint: .center))
                            .allowsHitTesting(false)
                    } else if enabled {
                        // Top champagne inner highlight sheen
                        RoundedRectangle(cornerRadius: 11)
                            .strokeBorder(
                                LinearGradient(
                                    colors: [Manor.lightGold.opacity(primary ? 0.28 : 0.16), .clear],
                                    startPoint: .top, endPoint: .bottom
                                ),
                                lineWidth: 1
                            )
                            .padding(1)
                            .allowsHitTesting(false)
                    }
                }
                .overlay {
                    RoundedRectangle(cornerRadius: 11).strokeBorder(
                        !enabled
                            ? Manor.borderSubtle
                            : highlighted
                                ? Manor.borderFocus
                                : primary
                                    ? Manor.gold.opacity(glowingReady ? (pulse ? 1.0 : 0.62) : 0.78)
                                    : Manor.gold.opacity(0.42),
                        lineWidth: highlighted ? 3 : (glowingReady ? 2.2 : (primary && enabled ? 1.6 : 1.1))
                    )
                }
                .scaleEffect(configuration.isPressed ? 0.97 : highlighted ? 1.06 : 1)
                .offset(y: highlighted && !reduceMotion ? -3 : 0)
                .animation(ManorMotion.resolve(reduceMotion, ManorMotion.focusSpring), value: focused)
                .onAppear {
                    guard readyGlow, !reduceMotion else { return }
                    withAnimation(.easeInOut(duration: 2.2).repeatForever(autoreverses: true)) {
                        pulse = true
                    }
                }
        }
    }
}

/// Filter pill style for Siri Remote selection (e.g. Case Log timeline filters).
struct ManorPillButtonStyle: ButtonStyle {
    var selected = false

    func makeBody(configuration: Configuration) -> some View {
        PillBody(configuration: configuration, selected: selected)
    }

    private struct PillBody: View {
        let configuration: ButtonStyle.Configuration
        let selected: Bool
        @Environment(\.isFocused) private var focused
        @Environment(\.accessibilityReduceMotion) private var reduceMotion

        var body: some View {
            configuration.label
                .font(Manor.display(20))
                .tracking(1.6)
                .foregroundStyle(focused || selected ? Manor.onGold : Manor.secondary)
                .padding(.horizontal, 22)
                .padding(.vertical, 9)
                .background {
                    Capsule()
                        .fill(
                            focused
                                ? AnyShapeStyle(Manor.metal)
                                : selected
                                    ? AnyShapeStyle(LinearGradient(colors: [Manor.lightGold, Manor.gold], startPoint: .top, endPoint: .bottom))
                                    : AnyShapeStyle(Manor.velvet.opacity(0.92))
                        )
                        .shadow(color: focused ? Manor.royalAccent.opacity(0.50) : .clear, radius: focused ? 14 : 0, y: 2)
                }
                .overlay {
                    Capsule().strokeBorder(
                        focused ? Manor.cream : (selected ? Manor.lightGold : Manor.borderBrass),
                        lineWidth: focused ? 3 : 1.2
                    )
                }
                .scaleEffect(configuration.isPressed ? 0.97 : focused ? 1.07 : 1)
                .offset(y: focused && !reduceMotion ? -2 : 0)
                .animation(ManorMotion.resolve(reduceMotion, ManorMotion.focusSpring), value: focused)
        }
    }
}

/// High-contrast card focus style for the 4 Case Closed solution cards: keeps rich plum velvet interior
/// so category headings, card artwork, and reveal prompts stay crisp when focused from 10 feet.
struct SolutionCardButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        CardBody(configuration: configuration)
    }

    private struct CardBody: View {
        let configuration: ButtonStyle.Configuration
        @Environment(\.isFocused) private var focused
        @Environment(\.accessibilityReduceMotion) private var reduceMotion

        var body: some View {
            configuration.label
                .padding(16)
                .background {
                    RoundedRectangle(cornerRadius: 16)
                        .fill(
                            LinearGradient(
                                colors: focused ? [Manor.royal, Manor.velvetDeep] : [Manor.velvet, Manor.abyss],
                                startPoint: .topLeading,
                                endPoint: .bottomTrailing
                            )
                        )
                        .shadow(color: focused ? Manor.royalAccent.opacity(0.60) : .black.opacity(0.45), radius: focused ? 20 : 10, y: focused ? 6 : 4)
                }
                .overlay {
                    RoundedRectangle(cornerRadius: 16).strokeBorder(
                        focused ? AnyShapeStyle(Manor.metal) : AnyShapeStyle(Manor.borderBrass),
                        lineWidth: focused ? 4 : 1.5
                    )
                }
                .overlay {
                    if focused {
                        RoundedRectangle(cornerRadius: 16).strokeBorder(Manor.borderFocus.opacity(0.92), lineWidth: 1.5)
                    }
                }
                .scaleEffect(configuration.isPressed ? 0.98 : focused ? 1.07 : 1)
                .offset(y: focused && !reduceMotion ? -4 : 0)
                .animation(ManorMotion.resolve(reduceMotion, ManorMotion.focusSpring), value: focused)
        }
    }
}

extension View {
    func manorPanel(cornerRadius: CGFloat = 16, padding: CGFloat = 24, frosted: Bool = false) -> some View {
        self.padding(padding)
            .background {
                RoundedRectangle(cornerRadius: cornerRadius)
                    .fill(frosted ? Manor.velvetGlass : Manor.velvetCard)
                    .shadow(color: .black.opacity(0.45), radius: 14, y: 6)
            }
            .overlay {
                RoundedRectangle(cornerRadius: cornerRadius)
                    .strokeBorder(
                        LinearGradient(
                            colors: [Manor.lightGold.opacity(0.22), .clear, .clear],
                            startPoint: .top, endPoint: .bottom
                        ),
                        lineWidth: 1
                    )
                    .padding(1)
                    .allowsHitTesting(false)
            }
            .overlay {
                RoundedRectangle(cornerRadius: cornerRadius)
                    .strokeBorder(Manor.borderBrass, lineWidth: 1.2)
            }
    }
}

struct CodeQR: View {
    let url: URL

    private static let context = CIContext()
    private static let cache = NSCache<NSString, UIImage>()

    private var result: UIImage? {
        let key = url.absoluteString as NSString
        if let cached = Self.cache.object(forKey: key) { return cached }
        let generator = CIFilter.qrCodeGenerator()
        generator.message = Data(url.absoluteString.utf8)
        generator.correctionLevel = "M"
        guard let output = generator.outputImage?.transformed(by: CGAffineTransform(scaleX: 10, y: 10)),
              let cg = Self.context.createCGImage(output, from: output.extent) else { return nil }
        let image = UIImage(cgImage: cg)
        Self.cache.setObject(image, forKey: key)
        return image
    }

    var body: some View {
        if let result {
            Image(uiImage: result)
                .resizable().interpolation(.none).scaledToFit()
                .frame(width: 214, height: 214)
                .padding(20)
                .background {
                    RoundedRectangle(cornerRadius: 10)
                        .fill(.white)
                        .shadow(color: .black.opacity(0.45), radius: 10, y: 4)
                }
                .overlay {
                    RoundedRectangle(cornerRadius: 10)
                        .strokeBorder(Manor.borderBrassStrong, lineWidth: 1.8)
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("Scan to join the investigation")
                .accessibilityValue(url.absoluteString)
                .accessibilityIdentifier("lobby-qr")
        }
    }
}

/// Full-bleed card artwork cropped cleanly to remove the printed top and inverted bottom title banners.
struct CroppedCardArt: View {
    let id: String

    var body: some View {
        GeometryReader { proxy in
            let w = max(proxy.size.width, 1)
            let h = max(proxy.size.height, 1)
            let scale = max(1, (h / w) * 0.675 / 0.73)
            Art(name: Cards.imageName(id))
                .scaledToFill()
                .scaleEffect(scale)
                .frame(width: w, height: h, alignment: .center)
                .clipped()
        }
        .clipped()
    }
}

/// Royal plum-framed card back matching the 2006 Clue DVD orchid deck (`back-480`/`back-1400`).
@MainActor struct CardBackArt: View {
    var highRes: Bool = false

    var body: some View {
        let key = highRes ? "back-1400" : "back-480"
        if let image = Art.load(named: key) {
            Image(uiImage: image)
                .resizable()
                .scaledToFill()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Manor.abyss)
                .clipped()
                .accessibilityHidden(true)
        } else {
            ZStack {
                Art(name: "Back of card design")
                    .scaledToFill()
                Manor.velvet.opacity(0.30)
            }
            .clipped()
        }
    }
}

/// Face-cropped suspect portrait (uses pre-cropped `Sxx-face.jpg` when bundled, cleanly falling back to `CroppedCardArt`).
@MainActor struct SuspectFaceArt: View {
    let id: String
    var zoom: CGFloat = 1.0

    var body: some View {
        let faceKey = "\(id)-face"
        if let image = Art.load(named: faceKey, maxPixelSize: 320) {
            GeometryReader { proxy in
                Image(uiImage: image)
                    .resizable()
                    .scaledToFill()
                    .scaleEffect(zoom)
                    .frame(width: max(proxy.size.width, 1), height: max(proxy.size.height, 1), alignment: .center)
                    .clipped()
                    .accessibilityHidden(true)
            }
            .clipped()
        } else {
            CroppedCardArt(id: id)
        }
    }
}

/// Category theme metadata for every Clue card:
/// Suspects use their luminous jewel ring color; Items use gilded brass;
/// Locations use emerald jewel; Times use luminous cobalt.
enum CardCategoryTheme {
    case suspect(Color), item, location, time

    static func forCard(_ id: String) -> CardCategoryTheme {
        if id.hasPrefix("S") { return .suspect(Manor.ringAccent(id)) }
        if id.hasPrefix("I") { return .item }
        if id.hasPrefix("L") || id == "SPECIAL01" { return .location }
        return .time
    }

    var accent: Color {
        switch self {
        case .suspect(let color): color
        case .item: Manor.lightGold
        case .location: Color(hex: 0x6ec297)
        case .time: Color(hex: 0x8eb5f2)
        }
    }

    var icon: String {
        switch self {
        case .suspect: "person.fill"
        case .item: "sparkles"
        case .location: "building.columns.fill"
        case .time: "clock.fill"
        }
    }
}

/// Full-art physical Clue card from the Card Asset Bank (`{id}-480` / `{id}-1400`, 640×942 ≈ 0.68 aspect):
/// renders the complete card artwork whole with zero cropping and zero duplicate captions,
/// framed in its suspect/category jewel color with depth, ambient glow, outer-corner emblem, and optional shimmer.
@MainActor struct FullArtPlayingCard: View {
    let id: String
    var width: CGFloat? = nil
    var height: CGFloat? = nil
    var highRes: Bool = false
    var shimmer: Bool = false
    var compact: Bool = false

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var sweepProgress: CGFloat = -1.2

    private var loadedArtwork: UIImage? {
        let targetPx = highRes ? nil : 480
        let primary = highRes ? "\(id)-1400" : "\(id)-480"
        if let img = Art.load(named: primary, maxPixelSize: targetPx) { return img }
        let fallback = highRes ? "\(id)-480" : "\(id)-1400"
        if let img = Art.load(named: fallback, maxPixelSize: targetPx) { return img }
        if let legacy = Cards.imageName(id) { return Art.load(named: legacy, maxPixelSize: targetPx) }
        return nil
    }

    var body: some View {
        let theme = CardCategoryTheme.forCard(id)
        let accent = theme.accent
        let corner: CGFloat = compact ? 8 : 11
        let framePad: CGFloat = compact ? 2 : 3
        let badgeSize: CGFloat = compact ? 18 : 24

        ZStack {
            RoundedRectangle(cornerRadius: corner)
                .fill(
                    LinearGradient(
                        colors: [accent, accent.opacity(0.56), accent.opacity(0.92)],
                        startPoint: .topLeading,
                        endPoint: .bottomTrailing
                    )
                )
                .shadow(color: .black.opacity(0.58), radius: compact ? 4 : 8, y: compact ? 2 : 4)

            ZStack {
                Manor.abyss
                if let img = loadedArtwork {
                    Image(uiImage: img)
                        .resizable()
                        .scaledToFill()
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .clipped()
                        .accessibilityHidden(true)
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: max(5, corner - 2)))
            .padding(framePad)

            if shimmer, !reduceMotion {
                GeometryReader { proxy in
                    LinearGradient(
                        colors: [.clear, Color(hex: 0xfff7dc).opacity(0.72), .clear],
                        startPoint: .leading,
                        endPoint: .trailing
                    )
                    .frame(width: proxy.size.width * 0.55)
                    .rotationEffect(.degrees(20))
                    .offset(x: sweepProgress * proxy.size.width * 1.4)
                }
                .clipShape(RoundedRectangle(cornerRadius: max(5, corner - 2)))
                .padding(framePad)
                .allowsHitTesting(false)
                .onAppear {
                    sweepProgress = -1.2
                    withAnimation(.easeOut(duration: 1.15)) {
                        sweepProgress = 1.6
                    }
                }
            }

            Image(systemName: theme.icon)
                .font(.system(size: compact ? 9 : 12, weight: .bold))
                .foregroundStyle(Manor.cream)
                .frame(width: badgeSize, height: badgeSize)
                .background(
                    LinearGradient(colors: [Manor.plum, Manor.abyss],
                                   startPoint: .topLeading, endPoint: .bottomTrailing),
                    in: Circle()
                )
                .overlay { Circle().strokeBorder(accent, lineWidth: 1.4) }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topTrailing)
                .offset(x: compact ? 5 : 7, y: compact ? -5 : -7)
                .accessibilityHidden(true)
        }
        .modifier(CardSizeModifier(width: width, height: height))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Cards.name(id))
    }
}

private struct CardSizeModifier: ViewModifier {
    let width: CGFloat?
    let height: CGFloat?

    func body(content: Content) -> some View {
        let ratio: CGFloat = 640.0 / 942.0
        if let width, let height {
            content.frame(width: width, height: height)
        } else if let width {
            content.frame(width: width, height: floor(width / ratio))
        } else if let height {
            content.frame(width: floor(height * ratio), height: height)
        } else {
            content.aspectRatio(ratio, contentMode: .fit)
        }
    }
}

/// Velvet Plinth detective tile for the Apple TV Phone Lobby (THEME.md §7.2):
/// displays the complete uncropped Card Asset Bank suspect card (`{id}-480` at true 640×942 ratio)
/// inside a luminous jewel-tone frame on a plum-velvet plinth, with crisp player nameplate, Lead/Bot badge,
/// spring entrance, and gold lift + ruby × affordance on bot focus.
@MainActor struct LobbyDetectivePortrait: View {
    let suspectId: String
    let playerName: String
    var isLead: Bool = false
    var isBot: Bool = false
    var cardHeight: CGFloat = 286
    var arrivalIndex: Int = 0
    var showRemoveAffordance: Bool = false

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var cardIn = false
    @State private var plateIn = false

    var body: some View {
        let accent = Manor.ringAccent(suspectId)
        let compact = cardHeight < 250
        let ratio: CGFloat = 640.0 / 942.0
        let cardWidth = floor(cardHeight * ratio)
        let cardCorner: CGFloat = compact ? 10 : 12

        ZStack(alignment: .top) {
            VStack(spacing: compact ? 7 : 10) {
                ZStack {
                    RoundedRectangle(cornerRadius: cardCorner)
                        .fill(
                            LinearGradient(
                                colors: [accent, accent.opacity(0.58), accent.opacity(0.95)],
                                startPoint: .topLeading,
                                endPoint: .bottomTrailing
                            )
                        )
                    ZStack {
                        Manor.abyss
                        Art(name: "\(suspectId)-480")
                            .scaledToFill()
                            .frame(maxWidth: .infinity, maxHeight: .infinity)
                            .clipped()
                    }
                    .clipShape(RoundedRectangle(cornerRadius: max(6, cardCorner - 2.5)))
                    .padding(2.5)
                }
                .frame(width: cardWidth, height: cardHeight)
                .padding(.top, compact ? 10 : 13)

                VStack(spacing: 2) {
                    Text(playerName)
                        .font(Manor.prose(compact ? 25 : 29))
                        .foregroundStyle(Manor.cream)
                        .lineLimit(1)
                        .minimumScaleFactor(0.76)
                        .truncationMode(.tail)
                    if showRemoveAffordance {
                        Text("SELECT TO REMOVE")
                            .font(Manor.display(15))
                            .tracking(1.4)
                            .foregroundStyle(Manor.red)
                            .transition(.opacity)
                    }
                }
                .padding(.horizontal, 10)
                .padding(.bottom, compact ? 8 : 11)
                .frame(maxWidth: .infinity)
                .offset(y: (plateIn || reduceMotion) ? 0 : 10)
                .opacity((plateIn || reduceMotion) ? 1 : 0)
            }
            .padding(.horizontal, compact ? 10 : 13)
            .frame(maxWidth: .infinity)
            .background {
                RoundedRectangle(cornerRadius: 18)
                    .fill(Manor.velvetCard)
                    .overlay {
                        RoundedRectangle(cornerRadius: 18)
                            .fill(RadialGradient(colors: [accent.opacity(showRemoveAffordance ? 0.36 : 0.24), .clear],
                                                 center: .center, startRadius: 12, endRadius: cardHeight * 0.9))
                    }
                    .shadow(color: .black.opacity(0.58), radius: 12, y: 5)
            }
            .overlay {
                RoundedRectangle(cornerRadius: 18)
                    .strokeBorder(
                        LinearGradient(
                            colors: showRemoveAffordance
                                ? [Manor.cream, Manor.lightGold, accent]
                                : [accent.opacity(0.92), accent.opacity(0.45), accent.opacity(0.84)],
                            startPoint: .topLeading, endPoint: .bottomTrailing
                        ),
                        lineWidth: showRemoveAffordance ? 3.2 : 2.0
                    )
            }

            if isLead {
                Text("LEAD")
                    .font(Manor.display(15))
                    .tracking(2)
                    .foregroundStyle(Manor.onGold)
                    .padding(.horizontal, 13).padding(.vertical, 3)
                    .background(Manor.metal, in: Capsule())
                    .shadow(color: .black.opacity(0.6), radius: 5, y: 2)
                    .offset(y: -11)
            } else if isBot {
                HStack(spacing: 5) {
                    Image(systemName: "cpu")
                        .font(.system(size: 13, weight: .semibold))
                    Text("BOT")
                        .font(Manor.display(15))
                        .tracking(1.8)
                }
                .foregroundStyle(Manor.lightGold)
                .padding(.horizontal, 12).padding(.vertical, 3)
                .background(Manor.plum, in: Capsule())
                .overlay { Capsule().strokeBorder(Manor.gold.opacity(0.78), lineWidth: 1.2) }
                .shadow(color: .black.opacity(0.6), radius: 5, y: 2)
                .offset(y: -11)
            }

            if showRemoveAffordance {
                HStack {
                    Spacer()
                    Image(systemName: "xmark")
                        .font(.system(size: 15, weight: .bold))
                        .foregroundStyle(Manor.cream)
                        .frame(width: 32, height: 32)
                        .background(Manor.ruby, in: Circle())
                        .overlay { Circle().strokeBorder(Manor.cream.opacity(0.90), lineWidth: 1.6) }
                        .shadow(color: Manor.ruby.opacity(0.82), radius: 10)
                        .padding(8)
                }
                .transition(.scale.combined(with: .opacity))
            }
        }
        .padding(.top, 12)
        .scaleEffect((cardIn || reduceMotion) ? 1 : 0.86)
        .offset(y: (cardIn || reduceMotion) ? 0 : -22)
        .opacity((cardIn || reduceMotion) ? 1 : 0)
        .onAppear {
            if reduceMotion {
                cardIn = true
                plateIn = true
                return
            }
            let delay = Double(min(arrivalIndex, 6)) * 0.055
            withAnimation(ManorMotion.cardSpring.delay(delay)) {
                cardIn = true
            }
            withAnimation(ManorMotion.spring.delay(delay + 0.09)) {
                plateIn = true
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(playerName), \(Cards.name(suspectId))\(isLead ? ", Lead" : isBot ? ", Bot" : "")")
    }
}

/// Focusable wrapper style for bot tiles in the Apple TV lobby:
/// renders identically to human tiles at rest, then lifts with gold edge + ruby × badge on Siri Remote focus.
@MainActor struct LobbyBotTileButtonStyle: ButtonStyle {
    let suspectId: String
    let playerName: String
    let cardHeight: CGFloat
    let arrivalIndex: Int

    func makeBody(configuration: Configuration) -> some View {
        BodyView(
            configuration: configuration,
            suspectId: suspectId,
            playerName: playerName,
            cardHeight: cardHeight,
            arrivalIndex: arrivalIndex
        )
    }

    private struct BodyView: View {
        let configuration: ButtonStyle.Configuration
        let suspectId: String
        let playerName: String
        let cardHeight: CGFloat
        let arrivalIndex: Int
        @Environment(\.isFocused) private var focused
        @Environment(\.accessibilityReduceMotion) private var reduceMotion

        var body: some View {
            LobbyDetectivePortrait(
                suspectId: suspectId,
                playerName: playerName,
                isBot: true,
                cardHeight: cardHeight,
                arrivalIndex: arrivalIndex,
                showRemoveAffordance: focused
            )
            .scaleEffect(configuration.isPressed ? 0.97 : focused ? 1.06 : 1)
            .offset(y: focused && !reduceMotion ? -6 : 0)
            .animation(ManorMotion.resolve(reduceMotion, ManorMotion.focusSpring), value: focused)
        }
    }
}

/// Circular suspect portrait medallion backed by Card Asset Bank (`Sxx-medallion.webp`),
/// with luminous jewel ring (critical for Plum/Lavender contrast on aubergine) and optional live pulse.
@MainActor struct DetectiveMedallion: View {
    let suspectId: String
    var diameter: CGFloat = 68
    var active: Bool = false
    var pulse: Bool = false

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var ringPulse = false

    var body: some View {
        let ring = Manor.ringAccent(suspectId)
        let bankKey = "\(suspectId)-medallion"
        let isPurpleFamily = suspectId == "S06" || suspectId == "S09" || suspectId == "S05"
        let maxPx = max(128, Int(ceil(diameter * 2.5)))

        ZStack {
            if active {
                Circle()
                    .fill(RadialGradient(
                        colors: [ring.opacity(0.42), ring.opacity(0.12), .clear],
                        center: .center, startRadius: diameter * 0.32, endRadius: diameter * 0.72
                    ))
                    .frame(width: diameter * 1.42, height: diameter * 1.42)
                    .allowsHitTesting(false)
            }
            if active, pulse, !reduceMotion {
                Circle()
                    .strokeBorder(ring.opacity(ringPulse ? 0 : 0.85), lineWidth: 2.5)
                    .frame(width: diameter, height: diameter)
                    .scaleEffect(ringPulse ? 1.24 : 1.0)
                    .allowsHitTesting(false)
                    .onAppear {
                        withAnimation(.easeOut(duration: 2.1).repeatForever(autoreverses: false)) {
                            ringPulse = true
                        }
                    }
            }
            if let img = Art.load(named: bankKey, maxPixelSize: maxPx) {
                Image(uiImage: img)
                    .resizable()
                    .scaledToFit()
                    .frame(width: diameter, height: diameter)
                    .overlay {
                        if isPurpleFamily || active {
                            Circle()
                                .strokeBorder(ring.opacity(active ? 0.95 : 0.78), lineWidth: active ? 2.2 : 1.5)
                        }
                    }
                    .overlay {
                        if suspectId == "S06" {
                            // Thin inner gold rim per THEME.md §3.2 so Professor Plum stands out cleanly on plum velvet
                            Circle()
                                .strokeBorder(Manor.lightGold.opacity(0.55), lineWidth: 0.9)
                                .padding(2)
                        }
                    }
                    .accessibilityHidden(true)
            } else {
                let bezel = max(3, diameter * 0.065)
                let inner = diameter - bezel * 2
                Circle()
                    .fill(LinearGradient(colors: [ring, Manor.accent(suspectId)], startPoint: .topLeading, endPoint: .bottomTrailing))
                    .frame(width: diameter, height: diameter)
                SuspectFaceArt(id: suspectId, zoom: 1.0)
                    .frame(width: inner, height: inner)
                    .clipShape(Circle())
            }
        }
        .frame(width: diameter, height: diameter)
    }
}

/// Compact full-art playing card thumbnail used in the Suggestion stage and Case Log timeline.
@MainActor struct MiniCardThumb: View {
    let cardId: String
    var width: CGFloat = 104
    var height: CGFloat = 154

    var body: some View {
        FullArtPlayingCard(id: cardId, width: width, height: height, compact: width < 78)
    }
}

@MainActor struct CardFace: View {
    let id: String

    var body: some View {
        FullArtPlayingCard(id: id, highRes: true)
    }
}
