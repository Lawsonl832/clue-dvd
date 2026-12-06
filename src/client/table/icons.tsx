import type { SVGProps } from "react";

/** Line icons for the detective's phone: one stroke weight, drawn on a 24 px grid, coloured by currentColor. */
const paths = {
  move: <><path d="M8.5 4.5c1.6 0 2.4 1.6 2.2 3.6-.2 1.8-1 3.4-2.4 3.4S6 10 6 8.2C6 6 7 4.5 8.5 4.5Z" /><path d="M6.6 13.6h3.6l-.4 2.4c-.2 1-1 1.6-1.6 1.6s-1.4-.7-1.5-1.7Z" /><path d="M15.5 8.5c1.5 0 2.5 1.5 2.5 3.7 0 1.8-.8 3.3-2.2 3.3s-2.3-1.6-2.4-3.4c-.2-2 .6-3.6 2.1-3.6Z" /><path d="M14 17.6h3.6l-.3 1.9c-.2 1-.9 1.6-1.6 1.6s-1.4-.6-1.5-1.6Z" /></>,
  passage: <><path d="M4 20h4v-4h4v-4h4V8h4" /><path d="M4 20V9l8-5 8 5" opacity=".5" /></>,
  suggest: <><circle cx="10.5" cy="10.5" r="5.5" /><path d="m15 15 5 5" /><path d="M10.5 8.2v.1M10.5 10.5v2" /></>,
  disprove: <><rect x="5" y="3.5" width="10" height="14" rx="1.6" /><path d="M9 20.5h8.4a1.6 1.6 0 0 0 1.6-1.6V7" /><path d="m7.8 10.5 1.6 1.6 3-3.2" /></>,
  passed: <><circle cx="12" cy="12" r="8" /><path d="M8.5 8.5l7 7" /></>,
  butler: <><path d="M4 17h16" /><path d="M5.5 17a6.5 6.5 0 0 1 13 0" /><path d="M12 8.5V7" /><circle cx="12" cy="6" r="1" /><path d="M3 20h18" /></>,
  inspector: <><path d="M3.5 13.5c2.5-1.2 5.3-1.8 8.5-1.8s6 .6 8.5 1.8" /><path d="M6.5 12.3 7.5 6c.2-1 1-1.6 2-1.4l2.5.6 2.5-.6c1-.2 1.8.4 2 1.4l1 6.3" /><path d="M7.4 9.4c3 .7 6.2.7 9.2 0" opacity=".55" /><circle cx="8.5" cy="17.5" r="2" /><circle cx="15.5" cy="17.5" r="2" /><path d="M10.5 17.5h3" /></>,
  note: <><path d="M6 3.5h9l3 3v14H6z" /><path d="M15 3.5v3h3" /><path d="M9 11h6M9 14h6M9 17h3.5" /></>,
  observe: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="3" /></>,
  accuse: <><path d="m13 5 6 6" /><path d="m10.5 7.5 6 6" /><path d="m12 6.2 4.8 4.8-2.2 2.2-4.8-4.8z" /><path d="M13.4 12.6 6 20" /><path d="M3.5 20.5h8" /></>,
  turnIn: <><rect x="6.5" y="3.5" width="11" height="15" rx="1.6" /><path d="M12 8v6M9.5 11.5 12 14l2.5-2.5" /><path d="M4 21h16" /></>,
  unlock: <><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 6.8-1.2" /><path d="M12 14.5v2.5" /></>,
  lock: <><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3" /><path d="M12 14.5v2.5" /></>,
  drama: <><path d="M12 3 4 7v5c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V7z" /><path d="M12 8v5M12 16v.1" /></>,
  item: <><path d="M12 3.5 19 8v8l-7 4.5L5 16V8z" /><path d="m5 8 7 4.5L19 8M12 12.5v8" opacity=".6" /></>,
  end: <><circle cx="12" cy="12" r="8.5" /><path d="m9 12.2 2 2 4-4.4" /></>,
  door: <><path d="M6 20.5V4.5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v16" /><path d="M3.5 20.5h17" /><circle cx="14.5" cy="12.5" r=".9" /></>,
  pen: <><path d="m15.5 4.5 4 4L9 19l-5 1 1-5z" /><path d="m13.5 6.5 4 4" /></>,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  file: <><path d="M3.5 7.5v11a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2h-7l-2-2.5h-4a2 2 0 0 0-2 2.5Z" /><path d="M3.5 10.5h17" opacity=".55" /></>,
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, size = 20, ...rest }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.7}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...rest}>
      {paths[name]}
    </svg>
  );
}
