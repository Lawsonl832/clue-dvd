import SwiftUI
import WebKit

struct GameView: View {
    @EnvironmentObject private var model: AppModel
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
        .overlay(alignment: .topTrailing) {
            if web.isJoinPage, !web.loading, web.failure == nil, !web.scrolledDown {
                serverButton
            }
        }
        // Escape hatch from any page: hold two fingers still for 1.5 seconds.
        .background(TwoFingerHold(view: web.webView) { model.showSetup() })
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

    private var serverButton: some View {
        Button { model.showSetup() } label: {
            Image(systemName: "gearshape.fill")
                .font(.system(size: 15))
                .foregroundStyle(Theme.gold)
                .frame(width: 34, height: 34)
                .background(Theme.card.opacity(0.9), in: Circle())
                .overlay(Circle().stroke(Theme.gold.opacity(0.35)))
                .frame(width: 44, height: 44)
        }
        // In the band the join pages keep free at the top (html.clue-native), just left of the gold corner fan,
        // which now sits on the safe-area edge (owner item 72).
        .padding(.trailing, 54)
        .padding(.top, 6)
        .accessibilityLabel("Server settings")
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
                    Button("Change Server") { model.showSetup() }
                        .buttonStyle(GoldButtonStyle(secondary: true))
                        .frame(maxWidth: 280)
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
            Button("Change Server") { model.showSetup() }
                .buttonStyle(GoldButtonStyle(secondary: true))
        }
    }
}

/// Hosts the controller's web view; it resizes with the window (rotation, Duo fold and unfold).
private struct WebViewHost: UIViewRepresentable {
    let webView: WKWebView
    func makeUIView(context: Context) -> WKWebView { webView }
    func updateUIView(_ view: WKWebView, context: Context) {}
}

private struct TwoFingerHold: UIViewRepresentable {
    let view: UIView
    let action: () -> Void

    func makeCoordinator() -> Coordinator { Coordinator(action: action) }

    func makeUIView(context: Context) -> UIView {
        let press = UILongPressGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.fired(_:)))
        press.numberOfTouchesRequired = 2
        press.minimumPressDuration = 1.5
        press.delegate = context.coordinator
        view.addGestureRecognizer(press)
        return UIView()
    }

    func updateUIView(_ uiView: UIView, context: Context) {}

    final class Coordinator: NSObject, UIGestureRecognizerDelegate {
        let action: () -> Void
        init(action: @escaping () -> Void) { self.action = action }
        @objc func fired(_ recognizer: UILongPressGestureRecognizer) {
            if recognizer.state == .began { action() }
        }
        func gestureRecognizer(_ a: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith b: UIGestureRecognizer) -> Bool { true }
    }
}
