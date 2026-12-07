import SwiftUI

@MainActor
final class AppModel: ObservableObject {
    private enum Key {
        static let server = "serverAddress"
        static let route = "lastRoute"
    }

    /// nil until a server has been saved.
    @Published var web: WebController?
    @Published private(set) var showingSetup = true
    @Published var serverText: String
    @Published var codeText = ""
    @Published var notice: String?

    private let defaults = UserDefaults.standard

    init() {
        let saved = UserDefaults.standard.string(forKey: Key.server)
        serverText = saved ?? AppConfig.defaultServer
        if let saved, let url = GameLink.serverURL(from: saved) {
            // The digital player page verifies the stored credential before showing the table.
            let route = UserDefaults.standard.string(forKey: Key.route) ?? ""
            open(url, route: GameLink.restoredRoute(route), code: nil)
        }
    }

    private var savedServer: URL? {
        defaults.string(forKey: Key.server).flatMap { GameLink.serverURL(from: $0) }
    }

    func join() {
        guard let server = GameLink.serverURL(from: serverText) else {
            notice = "That server address doesn't look right. Example: 192.168.0.80:5173"
            return
        }
        let typed = codeText.trimmingCharacters(in: .whitespaces)
        let code = GameLink.code(from: typed)
        if !typed.isEmpty && code == nil {
            notice = "Join codes are 4 or 6 letters or numbers."
            return
        }
        openJoin(server, code: code)
    }

    private func openJoin(_ server: URL, code: String?) {
        if let route = GameLink.digitalJoinRoute(for: code) {
            open(server, route: route, code: nil)
        } else {
            open(server, route: "/phone", code: code)
        }
    }

    private func open(_ server: URL, route: String, code: String?) {
        defaults.set(server.absoluteString, forKey: Key.server)
        defaults.set(GameLink.restoredRoute(route), forKey: Key.route)
        serverText = server.absoluteString
        notice = nil
        codeText = ""
        let controller = WebController(server: server, route: route, joinCode: code)
        controller.onRoute = { [defaults] in defaults.set(GameLink.restoredRoute($0), forKey: Key.route) }
        web = controller
        showingSetup = false
    }

    private func showSetup(message: String? = nil) {
        if let current = web?.server { serverText = current.absoluteString }
        notice = message
        showingSetup = true
    }

    func cancelSetup() {
        guard let web else { return }
        serverText = web.server.absoluteString
        codeText = ""
        notice = nil
        showingSetup = false
    }

    /// A `clue://` link or a scanned QR code.
    func handle(_ link: GameLink, scanned: Bool = false) {
        let current = web?.server ?? savedServer
        // A link may not silently point the app somewhere new: show it and let the player confirm.
        if let server = link.server, server != current {
            showSetup(message: "Check the server address, then tap Join.")
            serverText = server.absoluteString
            codeText = link.code ?? ""
        } else if let code = link.code, let server = current {
            openJoin(server, code: code)
        } else {
            showSetup(message: scanned ? "Code scanned. Tap Join." : nil)
            codeText = link.code ?? ""
        }
    }
}
