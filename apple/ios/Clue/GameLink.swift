import Foundation

/// Server addresses, join codes, `clue://` links and QR payloads.
struct GameLink: Equatable {
    var server: URL?
    var code: String?

    static func digitalJoinRoute(for code: String?) -> String? {
        guard let code, code.range(of: "^[A-Z2-9]{6}$", options: .regularExpression) != nil else { return nil }
        return "/table/join/\(code)"
    }

    static func digitalSeatCode(for route: String) -> String? {
        for prefix in ["/table/play/", "/phone/session/"] where route.hasPrefix(prefix) {
            let code = String(route.dropFirst(prefix.count)).uppercased()
            if digitalJoinRoute(for: code) != nil { return code }
        }
        return nil
    }

    static func restoredRoute(_ route: String) -> String {
        if let code = digitalSeatCode(for: route) { return "/table/play/\(code)" }
        if route.range(of: "^/phone/session/[A-Za-z0-9]{4}$", options: .regularExpression) != nil { return route }
        return "/phone"
    }

    /// Accepts "192.168.0.80:5173", "mac.local:5173", "https://example.com/#/phone", etc.
    /// Returns just scheme://host[:port], or nil if it is not a usable address.
    static func serverURL(from input: String) -> URL? {
        var text = input.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty, !text.contains(" ") else { return nil }
        if !text.contains("://") {
            let authority = text.prefix { $0 != "/" && $0 != "#" && $0 != "?" }
            let host = String(authority.prefix { $0 != ":" })
            text = (isLocalHost(host) ? "http://" : "https://") + text
        }
        guard let parts = URLComponents(string: text),
              let scheme = parts.scheme?.lowercased(), scheme == "http" || scheme == "https",
              let host = parts.host, !host.isEmpty else { return nil }
        var clean = URLComponents()
        clean.scheme = scheme
        clean.host = host.lowercased()
        clean.port = parts.port
        return clean.url
    }

    static func isLocalHost(_ host: String) -> Bool {
        let h = host.lowercased()
        if h == "localhost" || h.hasSuffix(".local") || !h.contains(".") { return true }
        let octets = h.split(separator: ".")
        return octets.count == 4 && octets.allSatisfy { UInt8($0) != nil }
    }

    /// Join codes are 4 letters/numbers (phone lobby) or 6 (digital table).
    static let codeLengths: Set<Int> = [4, 6]

    static func code(from input: String) -> String? {
        let clean = input.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        guard codeLengths.contains(clean.count), clean.allSatisfy({ $0.isASCII && ($0.isLetter || $0.isNumber) }) else { return nil }
        return clean
    }

    /// `clue://join?code=AB12&server=192.168.0.80:5173`, `clue://join/AB12`, `clue://setup`,
    /// a web join URL (`http://host:5173/#/phone/session/AB12`, `#/table/join/AB12CD`), or a bare code.
    static func parse(_ input: String) -> GameLink? {
        let text = input.trimmingCharacters(in: .whitespacesAndNewlines)
        if let code = code(from: text) { return GameLink(server: nil, code: code) }
        guard let parts = URLComponents(string: text), let scheme = parts.scheme?.lowercased() else { return nil }
        func query(_ items: [URLQueryItem]?, _ name: String) -> String? { items?.first { $0.name == name }?.value }

        switch scheme {
        case "clue":
            let action = parts.host?.lowercased()
            guard action == "join" || action == "setup" else { return nil }
            let pathCode = parts.path.split(separator: "/").first.map(String.init)
            return GameLink(server: query(parts.queryItems, "server").flatMap { serverURL(from: $0) },
                            code: (query(parts.queryItems, "code") ?? pathCode).flatMap { code(from: $0) })
        case "http", "https":
            guard let server = serverURL(from: text) else { return nil }
            let fragment = parts.fragment ?? ""
            var found: String?
            if let prefix = ["/phone/session/", "/table/join/", "/table/play/"].first(where: { fragment.hasPrefix($0) }) {
                found = String(fragment.dropFirst(prefix.count).prefix { $0 != "?" && $0 != "/" })
            } else if let inner = URLComponents(string: fragment) {
                found = query(inner.queryItems, "code")
            }
            return GameLink(server: server, code: (found ?? query(parts.queryItems, "code")).flatMap { code(from: $0) })
        default:
            return nil
        }
    }
}
