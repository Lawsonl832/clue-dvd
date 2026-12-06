/** Names the iOS shell plays (apple/ios/Clue/Haptics.swift); other browsers ignore them. */
type CardHaptic = "cardSent" | "cardReceived" | "turn" | "selection" | "light";

export function cardHaptic(type: CardHaptic) {
  const bridge = window as Window & {
    ClueNative?: { haptic?: (type: CardHaptic) => void };
    webkit?: { messageHandlers?: { haptics?: { postMessage: (message: { type: CardHaptic }) => void } } };
  };
  try {
    if (bridge.ClueNative?.haptic) bridge.ClueNative.haptic(type);
    else bridge.webkit?.messageHandlers?.haptics?.postMessage({ type });
  } catch {
    // A WebView can dispose its native bridge while the player leaves a table.
  }
}
