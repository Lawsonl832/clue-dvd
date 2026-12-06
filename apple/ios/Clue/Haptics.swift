import UIKit
import os

/// Backs `window.webkit.messageHandlers.haptics.postMessage(...)`.
@MainActor
enum Haptics {
    static let log = Logger(subsystem: "com.lawsonlee.clue", category: "haptics")

    static func play(_ type: String) {
        switch type {
        case "cardSent":
            impact(.medium, 1)
            later(0.14) { impact(.light, 0.8) }
        case "cardReceived":
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            later(0.3) { impact(.heavy, 1) }
        case "success": UINotificationFeedbackGenerator().notificationOccurred(.success)
        case "warning": UINotificationFeedbackGenerator().notificationOccurred(.warning)
        case "error": UINotificationFeedbackGenerator().notificationOccurred(.error)
        case "selection": UISelectionFeedbackGenerator().selectionChanged()
        case "turn": impact(.heavy, 1)
        case "light": impact(.light, 1)
        default:
            log.warning("unknown haptic \(type, privacy: .public)")
            return
        }
        log.notice("played \(type, privacy: .public)")
    }

    private static func impact(_ style: UIImpactFeedbackGenerator.FeedbackStyle, _ intensity: CGFloat) {
        UIImpactFeedbackGenerator(style: style).impactOccurred(intensity: intensity)
    }

    private static func later(_ seconds: Double, _ work: @escaping @MainActor () -> Void) {
        Task { @MainActor in
            try? await Task.sleep(for: .seconds(seconds))
            work()
        }
    }
}
