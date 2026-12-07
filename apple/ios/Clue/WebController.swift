import OSLog
import SwiftUI
import WebKit

/// Owns the web view that runs the existing phone client.
@MainActor
final class WebController: NSObject, ObservableObject {
    let server: URL
    let webView: WKWebView
    var onRoute: (String) -> Void = { _ in }

    @Published private(set) var loading = true
    @Published private(set) var failure: String?
    private(set) var requiresManualRetry = false
    /// The hash route, e.g. "/phone" or "/phone/session/AB12".
    @Published private(set) var route: String
    @Published private(set) var scrolledDown = false

    private var joinCode: String?
    private var observations: [NSKeyValueObservation] = []
    private var lastContentTermination: TimeInterval?
    private static let recoveryWindow: TimeInterval = 60
    private static let log = Logger(subsystem: "com.lawsonlee.clue", category: "web")

    init(server: URL, route: String, joinCode: String?) {
        self.server = server
        self.route = route
        self.joinCode = joinCode

        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default() // keeps localStorage (player token, notes) between launches
        config.allowsInlineMediaPlayback = true
        config.defaultWebpagePreferences.preferredContentMode = .mobile
        config.userContentController.addUserScript(
            WKUserScript(source: Self.bridgeScript, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        config.userContentController.addUserScript(
            WKUserScript(source: Self.layoutScript, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        webView = WKWebView(frame: .zero, configuration: config)
        super.init()

        webView.configuration.userContentController.add(WeakHandler(self), name: "haptics")
        webView.configuration.userContentController.add(WeakHandler(self), name: "clearSeat")

        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.allowsLinkPreview = false
        // The page handles the notch, Dynamic Island and home indicator itself via env(safe-area-inset-*).
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        // Never rubber-band past the top or bottom so content cannot peek behind the hand dock (FEEDBACK #16).
        webView.scrollView.bounces = false
        webView.scrollView.alwaysBounceVertical = false
        webView.scrollView.alwaysBounceHorizontal = false
        webView.scrollView.bouncesZoom = false
        // 83: no pinch zoom; the page fits the screen.
        webView.scrollView.minimumZoomScale = 1
        webView.scrollView.maximumZoomScale = 1
        webView.scrollView.pinchGestureRecognizer?.isEnabled = false
        #if DEBUG
        webView.isInspectable = true
        #endif

        observations = [
            webView.observe(\.url) { [weak self] view, _ in
                MainActor.assumeIsolated { self?.urlChanged(view.url) }
            },
            webView.scrollView.observe(\.contentOffset) { [weak self] scroll, _ in
                MainActor.assumeIsolated {
                    let down = scroll.contentOffset.y > 24
                    if self?.scrolledDown != down { self?.scrolledDown = down }
                }
            }
        ]
        load()
    }

    var isJoinPage: Bool { route == "/phone" || route.hasPrefix("/phone?") || route.hasPrefix("/table/join/") }

    func retry() {
        requiresManualRetry = false
        lastContentTermination = nil
        load()
    }

    private func load() {
        loading = true
        failure = nil
        var parts = URLComponents(url: server, resolvingAgainstBaseURL: false)!
        parts.path = "/"
        parts.fragment = route
        webView.load(URLRequest(url: parts.url!, cachePolicy: .useProtocolCachePolicy, timeoutInterval: 15))
    }

    private func urlChanged(_ url: URL?) {
        guard let url, isGameServer(url) else { return }
        let hash = url.fragment ?? ""
        // This app is the player side only; never fall through to the big-screen home page.
        if hash.isEmpty || hash == "/" {
            if !loading { webView.evaluateJavaScript("location.hash = '/phone'") }
            return
        }
        if hash != route {
            route = hash
            onRoute(hash)
        }
    }

    private func isGameServer(_ url: URL) -> Bool {
        url.scheme == server.scheme && url.host()?.lowercased() == server.host() && url.port == server.port
    }

    private func fail(_ message: String) {
        loading = false
        failure = message
    }

    private func fail(_ error: Error) {
        let error = error as NSError
        // Cancelled or replaced navigations are not failures.
        if error.domain == NSURLErrorDomain && error.code == NSURLErrorCancelled { return }
        if error.domain == "WebKitErrorDomain" && error.code == 102 { return }
        fail(error.localizedDescription)
    }

    /// Digital joins open their own route. Only legacy four-character joins need the code box script.
    private func applyJoinCode() {
        guard route == "/phone", let code = joinCode, code.count == 4 else { return }
        joinCode = nil
        webView.callAsyncJavaScript(Self.joinScript, arguments: ["code": code], in: nil, in: .page) { _ in }
    }

    private static let bridgeScript = """
    window.ClueNative = Object.freeze({
      platform: "ios",
      haptic: function (type) { window.webkit.messageHandlers.haptics.postMessage({ type: type }); },
      clearSeat: function (code) { window.webkit.messageHandlers.clearSeat.postMessage(code); }
    });
    """

    /// Only difference from Safari: keep content clear of side cutouts in landscape / unfolded postures.
    private static let layoutScript = """
    const style = document.createElement("style");
    style.textContent = ".phone-shell{padding-left:max(16px,env(safe-area-inset-left))!important;" +
      "padding-right:max(16px,env(safe-area-inset-right))!important}";
    document.head.appendChild(style);
    """

    private static let joinScript = """
    if (localStorage.getItem("clue-phone-session:" + code)) {
      location.hash = "/phone/session/" + code;
      return;
    }
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    for (let i = 0; i < 100; i++) {
      const input = document.querySelector("input#code");
      if (input) {
        await wait(100);
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, code);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        await wait(100);
        const verify = input.closest(".phone-card")?.querySelector("button");
        verify?.click();
        return;
      }
      await wait(100);
    }
    """

    #if DEBUG
    /// Simulator testing only: `SIMCTL_CHILD_CLUE_DEBUG_JS=...` runs after the page loads.
    private func runDebugScript() {
        guard let script = ProcessInfo.processInfo.environment["CLUE_DEBUG_JS"] else { return }
        webView.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { result in
            Haptics.log.notice("debug script: \(String(describing: result), privacy: .public)")
        }
    }
    #endif
}

extension WebController: WKNavigationDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url else { return .cancel }
        if url.scheme == "clue" {
            await UIApplication.shared.open(url)
            return .cancel
        }
        // Links to other sites open in Safari; the game stays put.
        if action.navigationType == .linkActivated, !isGameServer(url) {
            await UIApplication.shared.open(url)
            return .cancel
        }
        return .allow
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        if response.isForMainFrame, let http = response.response as? HTTPURLResponse, http.statusCode >= 400 {
            fail("The server answered with error \(http.statusCode).")
            return .cancel
        }
        return .allow
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        loading = false
        failure = nil
        urlChanged(webView.url)
        applyJoinCode()
        #if DEBUG
        runDebugScript()
        #endif
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        fail(error)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        fail(error)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        guard !requiresManualRetry else { return }
        let now = ProcessInfo.processInfo.systemUptime
        if let previous = lastContentTermination, now - previous < Self.recoveryWindow {
            Self.log.error("Web content process terminated again after automatic recovery.")
            requiresManualRetry = true
            fail("The game view stopped twice. Tap Try Again to reopen this game.")
            return
        }
        lastContentTermination = now
        Self.log.notice("Web content process terminated. Reloading the current game route.")
        load()
    }
}

extension WebController: WKUIDelegate {
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo) async {
        await withCheckedContinuation { done in
            present(message, actions: [("OK", .default, { done.resume() })]) { done.resume() }
        }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo) async -> Bool {
        await withCheckedContinuation { done in
            present(message, actions: [("Cancel", .cancel, { done.resume(returning: false) }),
                                       ("OK", .default, { done.resume(returning: true) })]) {
                done.resume(returning: false)
            }
        }
    }

    private func present(_ message: String, actions: [(String, UIAlertAction.Style, () -> Void)],
                         unavailable: () -> Void) {
        var top = webView.window?.rootViewController
        while let next = top?.presentedViewController { top = next }
        guard let top else { return unavailable() }
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        for (title, style, run) in actions {
            alert.addAction(UIAlertAction(title: title, style: style) { _ in run() })
        }
        top.present(alert, animated: true)
    }
}

extension WebController: WKScriptMessageHandler {
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        // Only the game server's own top page may drive the device.
        guard message.frameInfo.isMainFrame,
              message.frameInfo.securityOrigin.host.lowercased() == server.host() else { return }
        if message.name == "clearSeat" {
            guard let source = message.frameInfo.request.url, isGameServer(source),
                  let code = message.body as? String, GameLink.digitalSeatCode(for: route) == code else { return }
            onRoute("/phone")
            return
        }
        guard message.name == "haptics" else { return }
        let type = (message.body as? String) ?? ((message.body as? [String: Any])?["type"] as? String)
        if let type { Haptics.play(type) }
    }
}

/// WKUserContentController retains its handlers; this avoids a retain cycle.
private final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: WebController?
    init(_ target: WebController) { self.target = target }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(controller, didReceive: message)
    }
}
