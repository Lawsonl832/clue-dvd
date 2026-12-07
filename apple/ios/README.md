# Clue — iPhone & iPad app (universal)

A SwiftUI shell around the existing web phone client (`#/phone`) in a `WKWebView`, so the design is the web design.
Bundle id `com.lawsonlee.clue`, team `77LUKASH4N`, universal (iPhone & iPad, all orientations + Split View/Stage Manager), iOS 18+. Internal TestFlight: 0.1 (1) uploaded Dec 5, 2026 (app record "Clue Digital Table", `../release.sh ios <build>`).

## What the shell adds
- First-run screen: game server address + 4-character join code. Default address: the online test server, set in `Clue/AppConfig.swift` (the one place).
- Reopens the last server, and the player's seat if they were in a session.
- Open `clue://setup` to change servers. Cancel returns to the current game when a server is saved.
- Links: `clue://join?code=AB12`, `clue://join/AB12`, `clue://join?code=AB12&server=192.168.0.80:5173`, `clue://setup`.
  A link or QR naming a *different* server only fills in the form; the player taps Join.
- QR scan (VisionKit, shown only on devices that support it). Accepts the links above, a web join URL, or a bare code.
  The camera is asked for only when the scanner is opened. No microphone.
- Screen stays awake while a game is showing.
- Loading screen (same mark as the launch screen), offline/error screen with Try Again;
  retries by itself when the app returns to the foreground.
- Safe areas: the page runs full screen and uses `env(safe-area-inset-*)`. The shell adds one CSS rule so
  `.phone-shell` also respects left/right insets (landscape, iPhone Duo outer screen).

## Haptics bridge (for the web client)
```js
window.webkit?.messageHandlers?.haptics?.postMessage({ type: "cardSent" });     // or just the string
window.webkit?.messageHandlers?.haptics?.postMessage({ type: "cardReceived" });
window.ClueNative?.haptic("turn");   // same thing; window.ClueNative.platform === "ios"
```
Types: `cardSent`, `cardReceived`, `turn`, `success`, `warning`, `error`, `selection`, `light`.
Only the configured server's top page is accepted. **The web client does not call this yet.**

## Network
`NSAllowsLocalNetworking` allows plain `http` for home-network addresses (IP, `.local`, single-word names).
Anything else must be `https`; an address typed without a scheme gets the right one automatically.
iOS asks for Local Network permission the first time on a real phone.
Dev server for a phone on the same Wi-Fi: `npm run dev -- --host`.

## Build and test
```sh
export DEVELOPER_DIR="/Volumes/MAC MINI/Applications/Xcode.app/Contents/Developer"
xcodebuild -project apple/ios/Clue.xcodeproj -scheme Clue -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath "/Volumes/MAC MINI/Claude Workspace/clue-app/build/DerivedData" build
apple/ios/test/run.sh                      # address / code / link parsing
cd apple/ios && swift tools/make_art.swift # regenerate icon and launch mark
```
Simulators: "Clue iPhone 17 Pro", "Clue iPhone 16e", "Clue iPhone Duo" (the Duo needs the
`iOS-27-2-iPhone19-4` runtime). `simctl io … screenshot` stalls when writing straight to the external drive;
save to the internal disk and copy.

Debug-build hooks (not in Release): launch args `-serverAddress URL`, `-lastRoute /phone`; environment
`SIMCTL_CHILD_CLUE_DEBUG_LINK` (a link to open), `SIMCTL_CHILD_CLUE_DEBUG_JS` (script run in the page),
`SIMCTL_CHILD_CLUE_DEBUG_ORIENTATION=landscape`.

Duo window sizes: launch the app, then `xcrun devicectl device appResize start --device <udid> --preferred-size 951x669`
and `… appResize set …`. Relaunching the app ends the session. Do **not** use `simctl io screenConfig power`
to fake folding: it crashed the simulator's home screen.

## Art and fonts
Icon: 2006 Clue DVD Game royal purple palette with bold CLUE DVD wordmark, ruby red decoder magnifying glass, and suspect jewel bar (`docs/digital/icons/option1-royal-card-lens.png`).
Cinzel and Crimson Text (SIL OFL, licences in `tools/`) are bundled for the native screens.

## Edge to edge (owner item 104)
`RootView` hides the status bar (`.statusBarHidden(true)`) and the persistent system overlays (`.persistentSystemOverlays(.hidden)`),
so the iPhone Duo's right-hand system rail is freed and the web page runs to the screen edge. The page keeps hardware cutouts
clear with `env(safe-area-inset-*)` (see `layoutScript` in `WebController.swift` and `phone-ui.css`); there is no hard-coded 84 pt rail in the web CSS.
Check in the simulator: Duo outer and inner, portrait and landscape, iPhone 17 Pro, iPad.
