import SwiftUI
import WebKit

struct GameView: View {
    @ObservedObject var web: WebController
    @State private var slow = false

    var body: some View {
        ZStack {
            pageColor.ignoresSafeArea()
            // Full screen, including under the status bar and home indicator, like a full-screen web app.
            WebViewHost(webView: web.webView)
                .ignoresSafeArea()
            statusBarShade
            if let failure = web.failure {
                errorScreen(failure)
            } else if web.loading {
                loadingScreen
            }
        }
    }

    private var pageColor: Color { web.isJoinPage ? Theme.joinBackground : Theme.playerBackground }

    /// Keeps scrolled page text from colliding with the clock and battery.
    private var statusBarShade: some View {
        GeometryReader { proxy in
            LinearGradient(stops: [.init(color: pageColor, location: 0),
                                   .init(color: pageColor.opacity(0.85), location: 0.65),
                                   .init(color: pageColor.opacity(0), location: 1)],
                           startPoint: .top, endPoint: .bottom)
                .frame(height: proxy.safeAreaInsets.top)
                .opacity(web.scrolledDown ? 1 : 0)
                .offset(y: -proxy.safeAreaInsets.top)
        }
        .allowsHitTesting(false)
        .animation(.easeOut(duration: 0.15), value: web.scrolledDown)
    }

    private var loadingScreen: some View {
        ZStack {
            Theme.background.ignoresSafeArea()
            // Same mark at the same place as the launch screen, so startup doesn't jump.
            Image("ManorLaunchMark").ignoresSafeArea().accessibilityHidden(true)
            VStack(spacing: 14) {
                Spacer()
                ProgressView().tint(Theme.goldLight).accessibilityLabel("Loading investigation")
                if slow {
                    Text("Still reaching \(web.server.absoluteString)")
                        .font(Theme.body(15, .footnote)).foregroundStyle(Theme.muted)
                        .multilineTextAlignment(.center)
                }
            }
            .padding(24)
        }
        .task {
            slow = false
            try? await Task.sleep(for: .seconds(4))
            if !Task.isCancelled { slow = true }
        }
    }

    private func errorScreen(_ failure: String) -> some View {
        DecoPage {
            DecoRule()
            Image(systemName: web.requiresManualRetry ? "exclamationmark.triangle" : "wifi.exclamationmark")
                .font(.system(size: 40)).foregroundStyle(Theme.gold)
            Text("The Trail Has Gone Cold")
                .font(Theme.display(22, .title2).weight(.semibold)).textCase(.uppercase).tracking(1.5)
                .foregroundStyle(Theme.cream).multilineTextAlignment(.center)
            if !web.requiresManualRetry {
                Text("Can't reach the game server at\n\(web.server.absoluteString)")
                    .font(Theme.body(18)).foregroundStyle(Theme.cream).multilineTextAlignment(.center)
            }
            Text(failure)
                .font(Theme.body(15, .footnote)).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
            if !web.requiresManualRetry {
                Text("Check that the game is running, that this device is on the same Wi-Fi, and that Local Network is allowed for Clue in Settings.")
                    .font(Theme.body(16, .callout)).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
            }
            Button("Try Again") { web.retry() }
                .buttonStyle(GoldButtonStyle())
        }
    }
}

/// Hosts the controller's web view; it resizes with the window (rotation, Duo fold and unfold).
private struct WebViewHost: UIViewRepresentable {
    let webView: WKWebView
    func makeUIView(context: Context) -> WKWebView { webView }
    func updateUIView(_ view: WKWebView, context: Context) {}
}
