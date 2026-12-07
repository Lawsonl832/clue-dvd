import SwiftUI

/// Royal Aubergine and Gilded Brass colors shared with the web client.
enum Theme {
    static let background = Color("ManorLaunchBackground")
    static let joinBackground = Color(hex: 0x1a0b26)
    static let playerBackground = Color(hex: 0x0e0715)
    static let card = Color(hex: 0x271138)
    static let gold = Color(hex: 0xf2c230)
    static let goldLight = Color(hex: 0xffdc6b)
    static let goldDark = Color(hex: 0xc8941a)
    static let cream = Color(hex: 0xf4eef6)
    static let muted = Color(hex: 0xa695b8)

    static func display(_ size: CGFloat, _ style: Font.TextStyle = .body) -> Font {
        .custom("Cinzel", size: size, relativeTo: style)
    }
    static func body(_ size: CGFloat, _ style: Font.TextStyle = .body) -> Font {
        .custom("CrimsonText-Regular", size: size, relativeTo: style)
    }
}

extension Color {
    init(hex: UInt32) {
        self.init(.sRGB, red: Double((hex >> 16) & 255) / 255, green: Double((hex >> 8) & 255) / 255,
                  blue: Double(hex & 255) / 255, opacity: 1)
    }
}

struct GoldButtonStyle: ButtonStyle {
    var secondary = false
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(Theme.display(14, .headline).weight(.semibold))
            .textCase(.uppercase)
            .tracking(2)
            .foregroundStyle(secondary ? Theme.cream : Theme.background)
            .frame(maxWidth: .infinity, minHeight: 48)
            .background {
                RoundedRectangle(cornerRadius: 12)
                    .fill(secondary ? AnyShapeStyle(Theme.card)
                          : AnyShapeStyle(LinearGradient(colors: [Theme.goldLight, Theme.gold, Theme.goldDark],
                                                         startPoint: .top, endPoint: .bottom)))
            }
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(Theme.gold.opacity(secondary ? 0.45 : 0), lineWidth: 1))
            .opacity(configuration.isPressed ? 0.75 : 1)
    }
}

/// Dark ground with the gold flare and diamond rule used at the top of the phone pages.
struct DecoBackground: View {
    var body: some View {
        ZStack(alignment: .top) {
            Theme.joinBackground
            RadialGradient(colors: [Theme.gold.opacity(0.28), Theme.gold.opacity(0.08), .clear],
                           center: .top, startRadius: 0, endRadius: 380)
        }
        .ignoresSafeArea()
    }
}

struct DecoRule: View {
    var body: some View {
        HStack(spacing: 10) {
            line
            Rectangle().fill(Theme.gold).frame(width: 7, height: 7).rotationEffect(.degrees(45))
            line
        }
        .accessibilityHidden(true)
    }
    private var line: some View {
        LinearGradient(colors: [.clear, Theme.gold.opacity(0.65), .clear], startPoint: .leading, endPoint: .trailing)
            .frame(height: 1)
    }
}

/// Centers a column, keeps it readable on wide screens (iPad, Split View, Stage Manager, Duo, landscape),
/// and scrolls when the window is short.
struct DecoPage<Content: View>: View {
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass
    @ViewBuilder var content: Content
    var body: some View {
        GeometryReader { proxy in
            ScrollView {
                VStack(spacing: 18) { content }
                    .frame(maxWidth: horizontalSizeClass == .regular ? 480 : 440)
                    .padding(.horizontal, 20)
                    .padding(.vertical, 16)
                    .frame(maxWidth: .infinity, minHeight: proxy.size.height)
            }
            .scrollBounceBehavior(.basedOnSize)
            .scrollDismissesKeyboard(.interactively)
        }
        .background(DecoBackground())
    }
}
