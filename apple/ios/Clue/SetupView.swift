import SwiftUI

/// Game server address and join code for first run and setup links.
struct SetupView: View {
    @EnvironmentObject private var model: AppModel
    @State private var scanning = false
    @FocusState private var focus: Field?
    private enum Field { case server, code }

    var body: some View {
        DecoPage {
            if model.web != nil {
                Button("Cancel") { model.cancelSetup() }
                    .buttonStyle(GoldButtonStyle(secondary: true))
            }
            DecoRule()
            VStack(spacing: 6) {
                Text("A Mystery at Tudor Mansion")
                    .font(Theme.display(11, .caption)).textCase(.uppercase).tracking(2.5)
                    .foregroundStyle(Theme.muted)
                    .multilineTextAlignment(.center)
                Text("CLUE")
                    .font(Theme.display(52, .largeTitle).weight(.bold)).tracking(9)
                    .foregroundStyle(LinearGradient(colors: [Theme.goldLight, Theme.gold, Theme.goldDark],
                                                    startPoint: .top, endPoint: .bottom))
                Text("Join the Investigation")
                    .font(Theme.display(15, .headline)).textCase(.uppercase).tracking(2)
                    .foregroundStyle(Theme.cream)
                    .multilineTextAlignment(.center)
            }

            VStack(alignment: .leading, spacing: 14) {
                field("Game Server", hint: "The online test server, or the computer running the game.") {
                    TextField("192.168.0.80:5173", text: $model.serverText)
                        .keyboardType(.URL)
                        .textInputAutocapitalization(.never)
                        .submitLabel(.next)
                        .focused($focus, equals: .server)
                        .onSubmit { focus = .code }
                        .accessibilityIdentifier("server")
                }
                field("Join Code", hint: "4 or 6 characters, shown on the host screen. Optional.") {
                    TextField("AB12CD", text: $model.codeText)
                        .font(Theme.display(24, .title2)).tracking(8)
                        .multilineTextAlignment(.center)
                        .textInputAutocapitalization(.characters)
                        .submitLabel(.join)
                        .focused($focus, equals: .code)
                        .onSubmit { model.join() }
                        .onChange(of: model.codeText) {
                            let clean = String(model.codeText.uppercased().filter { $0.isLetter || $0.isNumber }.prefix(6))
                            if clean != model.codeText { model.codeText = clean }
                        }
                        .accessibilityIdentifier("code")
                }
                if let notice = model.notice {
                    Text(notice).font(Theme.body(16, .callout)).foregroundStyle(Theme.goldLight)
                }
                Button("Join the Table") { focus = nil; model.join() }
                    .buttonStyle(GoldButtonStyle())
                if QRScannerSheet.isSupported {
                    Button { focus = nil; scanning = true } label: {
                        Label("Scan QR Code", systemImage: "qrcode.viewfinder")
                    }
                    .buttonStyle(GoldButtonStyle(secondary: true))
                }
            }
            .autocorrectionDisabled()
            .padding(18)
            .background(Theme.card.opacity(0.94), in: RoundedRectangle(cornerRadius: 18))
            .overlay(RoundedRectangle(cornerRadius: 18).stroke(Theme.gold.opacity(0.26)))
        }
        .sheet(isPresented: $scanning) {
            QRScannerSheet { text in
                guard let link = GameLink.parse(text) else { return false }
                scanning = false
                model.handle(link, scanned: true)
                return true
            }
        }
    }

    private func field(_ title: String, hint: String, @ViewBuilder input: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(Theme.display(12, .caption)).textCase(.uppercase).tracking(2)
                .foregroundStyle(Theme.gold)
            input()
                .font(Theme.body(19))
                .foregroundStyle(Theme.cream)
                .padding(.horizontal, 14)
                .frame(minHeight: 48)
                .background(Theme.background, in: RoundedRectangle(cornerRadius: 12))
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(Theme.gold.opacity(0.3)))
            Text(hint).font(Theme.body(14, .footnote)).foregroundStyle(Theme.muted)
        }
    }
}
