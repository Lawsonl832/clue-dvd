/**
 * The hand dock's touch state as a pure reducer (FEEDBACK 84). One rule: `active` (the finger-lifted card) only exists
 * while `press` (a gesture in flight) does, and every way a gesture can end clears both.
 */
export type Press = { x: number; y: number; time: number; id: number; card: string | undefined };
export type HandGesture = { press: Press | null; active: number | null; pinned: number | null };
export const rest: HandGesture = { press: null, active: null, pinned: null };

export type GestureEvent =
  | { type: "down"; press: Press; index: number | null; primary: boolean }
  | { type: "move"; id: number; index: number | null }
  | { type: "up"; id: number; x: number; time: number; y: number; cardIndex: number }
  | { type: "cancel"; id: number }       // pointercancel, lostpointercapture, touchcancel
  | { type: "interrupt" }                 // blur, pagehide, tab hidden, overlay or sheet opened, hand changed
  | { type: "modal" }                     // a sheet or overlay opened: drop everything
  | { type: "outside" }                   // a touch elsewhere on the page
  | { type: "focus"; index: number }       // keyboard focus lifts a card; blur is an interrupt
  | { type: "tapCard"; index: number }    // keyboard or switch activation
  | { type: "unpin" };

export const TAP_DISTANCE = 12;
export const TAP_MS = 650;

export function reduce(state: HandGesture, event: GestureEvent): HandGesture {
  switch (event.type) {
    case "down":
      // A second finger while one is down cancels the lift instead of fighting over it.
      if (state.press && state.press.id !== event.press.id && !event.primary) return { ...state, press: null, active: null };
      // A stale press (its up/cancel never arrived) is replaced by the new finger.
      return { ...state, press: event.press, active: event.index };
    case "move":
      return state.press?.id === event.id ? { ...state, active: event.index } : state;
    case "up": {
      const start = state.press;
      if (!start || start.id !== event.id) return state;
      const tap = Math.hypot(event.x - start.x, event.y - start.y) < TAP_DISTANCE && event.time - start.time < TAP_MS;
      const index = event.cardIndex;
      if (index < 0) return { press: null, active: null, pinned: null };
      return { press: null, active: null, pinned: tap ? (state.pinned === index ? null : index) : state.pinned };
    }
    case "cancel":
      return state.press?.id === event.id ? { ...state, press: null, active: null } : state;
    case "interrupt":
      return { ...state, press: null, active: null };
    case "focus":
      return state.press ? state : { ...state, active: event.index };
    case "tapCard":
      return { ...state, pinned: state.pinned === event.index ? null : event.index };
    case "modal":
      return rest;
    case "outside":
    case "unpin":
      return state.pinned === null ? state : { ...state, pinned: null };
  }
}
