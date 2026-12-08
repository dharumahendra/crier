import type { SVGProps } from "react";

/** Megaphone mark. */
export function Megaphone(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...props}>
      <path d="M3.5 10.2v3.6c0 .6.4 1 1 1h2.2L16 19.5V4.5L6.7 9.2H4.5c-.6 0-1 .4-1 1Z" />
      <path d="M7 14.8l1.4 4.3a1.6 1.6 0 0 0 3-.9L10.6 16" />
      <path d="M19.5 9.5a3.4 3.4 0 0 1 0 5" />
    </svg>
  );
}

export const CRIER_MARK_PATH =
  "M177.408 45.12l-27.514-6.509-8.236-27.053-27.149 7.93-20.525-19.469-19.68 20.314-27.456-6.797-7.085 27.379-27.225 7.661 7.353 27.322-19.891 20.102 19.891 20.102-7.353 27.322 27.225 7.661 7.085 27.379 27.456-6.797 19.68 20.314 20.525-19.469 27.149 7.93 8.236-27.053 27.514-6.509-45.581-28.493-5.606 7.123-7.008 5.78-8.083 4.147-8.756 2.323-9.081 .384-8.928-1.536-8.41-3.437-7.488-5.126-6.201-6.624-4.647-7.795-2.88-8.602-.979-9.024 .979-9.024 2.88-8.602 4.647-7.795 6.201-6.624 7.488-5.126 8.41-3.437 8.928-1.536 9.081 .384 8.756 2.323 8.083 4.147 7.008 5.78 5.606 7.123z";

/** Crier mark: a starburst shaped into a C. */
export function CrierMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 192 192" fill="currentColor" aria-hidden {...props}>
      <path d={CRIER_MARK_PATH} />
    </svg>
  );
}

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <CrierMark className="mark-spin h-7 w-7 text-accent" />
      <span className="display text-[28px] font-extrabold tracking-[-0.06em]">crier</span>
    </span>
  );
}

/** Spiky starburst used as the accent mark. */
export function Star({ spikes = 14, className = "", ...rest }: { spikes?: number; className?: string } & Omit<SVGProps<SVGSVGElement>, "points">) {
  const d: string[] = [];
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? 50 : 36;
    const a = (Math.PI * i) / spikes - Math.PI / 2;
    d.push(`${(50 + r * Math.cos(a)).toFixed(2)},${(50 + r * Math.sin(a)).toFixed(2)}`);
  }
  return (
    <svg viewBox="0 0 100 100" aria-hidden className={className} {...rest}>
      <polygon points={d.join(" ")} fill="currentColor" />
    </svg>
  );
}

/** Six-armed asterisk used between marquee words. */
export function Asterisk({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round">
      <path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7" />
      <circle cx="12" cy="12" r="3.2" />
    </svg>
  );
}

export function ArrowUpRight({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="square">
      <path d="M7 17 17 7M8 7h9v9" />
    </svg>
  );
}

export function ArrowRight({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 12h15M13 6l6 6-6 6" />
    </svg>
  );
}

export function Check({ className = "", draw = false }: { className?: string; draw?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12.5l4.5 4.5L19 7.5" className={draw ? "draw" : undefined} />
    </svg>
  );
}

export function CheckCircle({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.3l2.7 2.7L16 9.7" />
    </svg>
  );
}

export function Close({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

export function Bolt({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round">
      <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />
    </svg>
  );
}

/** Line icons from the design (1.8 stroke, round caps). */
const ICONS = {
  chevronDown: "M6 9l6 6 6-6",
  chevronRight: "M9 6l6 6-6 6",
  wallet: "M3 7.5A2.5 2.5 0 0 1 5.5 5H18v3M3 7.5V17a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1v-3M3 7.5A1.5 1.5 0 0 0 4.5 9H20v3M20 12h-4a1.5 1.5 0 0 0 0 3h4v-3Z",
  copy: "M9 9h10v10H9zM5 15V5h10",
  external: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  drop: "M12 3s6 6.2 6 10.5a6 6 0 0 1-12 0C6 9.2 12 3 12 3Zm-2.5 11a2.5 2.5 0 0 0 2.5 2.5",
  briefcase: "M4 8h16v11H4zM9 8V5h6v3M4 13h16",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20a7.5 7.5 0 0 1 15 0",
  send: "M21 3 10 14M21 3l-7 18-4-7-7-4 18-7Z",
  logout: "M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 8l-4 4 4 4M6 12h10",
  warning: "M12 4 2.5 20h19L12 4Zm0 6v4m0 3v.01",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  hourglass: "M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9",
  xCircle: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9 9l6 6M15 9l-6 6",
  refund: "M4 12a8 8 0 1 0 2.4-5.7M4 4v5h5",
  pause: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM10 9v6M14 9v6",
  play: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM10 8.5v7l5.5-3.5L10 8.5Z",
  chat: "M4 5h16v11H9l-5 4V5Z",
  coins: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM15.5 9.5a4 4 0 1 1-4.9 6",
  wifiOff: "M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5-2.7M19 13a10 10 0 0 0-2.3-1.8M2 9.5a15 15 0 0 1 4.2-2.6M22 9.5A15 15 0 0 0 11 5.1M12 20h.01",
  trophy: "M7 4h10v5a5 5 0 0 1-10 0V4ZM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v4M8 21h8M9 18h6",
  ban: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM5.6 5.6l12.8 12.8",
  spinner: "M12 3a9 9 0 1 0 9 9",
  arrowUp: "M12 19V5M6 11l6-6 6 6",
  arrowDown: "M12 5v14M6 13l6 6 6-6",
  filter: "M4 6h16M7 12h10M10 18h4",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4",
  flag: "M5 21V4M5 4h11l-2 4 2 4H5",
  thumbUp: "M7 11v9H4v-9h3Zm0 0 4-7a2 2 0 0 1 2 2v3h5a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 16.8 20H7",
  thumbDown: "M17 13V4h3v9h-3Zm0 0-4 7a2 2 0 0 1-2-2v-3H6a2 2 0 0 1-2-2.3l1.2-6A2 2 0 0 1 7.2 4H17",
  share: "M12 3v12M7 8l5-5 5 5M5 13v7h14v-7",
  ladder: "M7 3v18M17 3v18M7 7h10M7 12h10M7 17h10",
  checkCircle: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8 12.3l2.7 2.7L16 9.7",
  check: "M5 12.5l4.5 4.5L19 7.5",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  download: "M12 4v11M7 10l5 5 5-5M5 20h14",
  pin: "M12 21s-6-5.3-6-11a6 6 0 0 1 12 0c0 5.7-6 11-6 11Zm0-9a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
} as const;
export type IconName = keyof typeof ICONS;

export function Icon({ name, className = "h-5 w-5", strokeWidth = 1.8 }: { name: IconName; className?: string; strokeWidth?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={`${name === "spinner" ? "spin " : ""}${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

/** "(03) On the board right now" */
export function Kicker({ n, children, className = "" }: { n?: string; children: React.ReactNode; className?: string }) {
  return (
    <p className={`kicker ${className}`}>
      {n !== undefined && <>({n}) </>}
      {children}
    </p>
  );
}
