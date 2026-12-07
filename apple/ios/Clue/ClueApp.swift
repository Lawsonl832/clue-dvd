import SwiftUI

@main
struct ClueApp: App {
    @StateObject private var model = AppModel()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(model)
                .preferredColorScheme(.dark)
                .tint(Theme.gold)
                .onOpenURL { url in
                    if let link = GameLink.parse(url.absoluteString) { model.handle(link) }
                }
        }
    }
}

struct RootView: View {
    @EnvironmentObject private var model: AppModel
    @Environment(\.scenePhase) private var phase

    var body: some View {
        ZStack {
            Theme.background.ignoresSafeArea()
            if let web = model.web {
                GameView(web: web).id(ObjectIdentifier(web))
                    .opacity(model.showingSetup ? 0 : 1)
                    .allowsHitTesting(!model.showingSetup)
                    .accessibilityHidden(model.showingSetup)
            }
            if model.showingSetup {
                SetupView()
            }
        }
        // 104: edge to edge. No status bar and no persistent overlays, so on the Duo the right-hand system rail is freed
        // for the game. Real hardware cutouts stay clear through the page's env(safe-area-inset-*) padding.
        .statusBarHidden(true)
        .persistentSystemOverlays(.hidden)
        .onAppear {
            updateAwake()
            #if DEBUG
            runDebugHooks()
            #endif
        }
        .onChange(of: phase) { updateAwake() }
        .onChange(of: model.showingSetup) { updateAwake() }
    }

    #if DEBUG
    /// Simulator testing only (see README): open a link or force an orientation at launch.
    private func runDebugHooks() {
        let env = ProcessInfo.processInfo.environment
        if let text = env["CLUE_DEBUG_LINK"], let link = GameLink.parse(text) { model.handle(link) }
        if env["CLUE_DEBUG_ORIENTATION"] == "landscape" {
            Task { @MainActor in
                try? await Task.sleep(for: .seconds(1))
                let scene = UIApplication.shared.connectedScenes.first as? UIWindowScene
                scene?.requestGeometryUpdate(.iOS(interfaceOrientations: .landscapeRight))
            }
        }
    }
    #endif

    /// The screen stays on while a game is showing.
    private func updateAwake() {
        UIApplication.shared.isIdleTimerDisabled = phase == .active && !model.showingSetup
        if phase == .active, let web = model.web, web.failure != nil, !web.requiresManualRetry { web.retry() }
    }
}
