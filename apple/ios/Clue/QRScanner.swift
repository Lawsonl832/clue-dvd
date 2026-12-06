import AVFoundation
import SwiftUI
import VisionKit

/// Join-code QR scanner. The camera is only requested when the player opens this sheet.
struct QRScannerSheet: View {
    /// Return true if the code was understood.
    let onCode: (String) -> Bool
    @Environment(\.dismiss) private var dismiss
    @State private var allowed: Bool?
    @State private var rejected = false

    @MainActor static var isSupported: Bool { DataScannerViewController.isSupported }

    var body: some View {
        NavigationStack {
            Group {
                switch allowed {
                case true:
                    Scanner { text in rejected = !onCode(text) }
                        .ignoresSafeArea()
                        .overlay(alignment: .bottom) {
                            Text(rejected ? "That isn't a Clue join code." : "Point at the join QR code")
                                .font(Theme.body(17)).foregroundStyle(Theme.cream)
                                .padding(12).background(.black.opacity(0.65), in: Capsule())
                                .padding(.bottom, 24)
                        }
                case false:
                    VStack(spacing: 16) {
                        Text("Camera access is off. Turn it on in Settings, or type the code instead.")
                            .font(Theme.body(18)).multilineTextAlignment(.center)
                        Button("Open Settings") {
                            if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
                        }
                        .buttonStyle(GoldButtonStyle())
                    }
                    .padding(24)
                default:
                    ProgressView()
                }
            }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            }
        }
        .task { allowed = await AVCaptureDevice.requestAccess(for: .video) }
    }

    private struct Scanner: UIViewControllerRepresentable {
        let found: (String) -> Void

        func makeCoordinator() -> Coordinator { Coordinator(found: found) }

        func makeUIViewController(context: Context) -> DataScannerViewController {
            let scanner = DataScannerViewController(recognizedDataTypes: [.barcode(symbologies: [.qr])],
                                                    isHighlightingEnabled: true)
            scanner.delegate = context.coordinator
            try? scanner.startScanning()
            return scanner
        }

        func updateUIViewController(_ controller: DataScannerViewController, context: Context) {}

        static func dismantleUIViewController(_ controller: DataScannerViewController, coordinator: Coordinator) {
            controller.stopScanning()
        }

        final class Coordinator: NSObject, DataScannerViewControllerDelegate {
            let found: (String) -> Void
            init(found: @escaping (String) -> Void) { self.found = found }

            func dataScanner(_ scanner: DataScannerViewController, didAdd added: [RecognizedItem], allItems: [RecognizedItem]) {
                for case .barcode(let code) in added {
                    if let text = code.payloadStringValue { found(text) }
                }
            }
        }
    }
}
