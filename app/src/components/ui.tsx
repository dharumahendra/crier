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
      <CrierMark className="h-7 w-7 text-accent" />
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

/** "(03) On the board right now" */
export function Kicker({ n, children, className = "" }: { n?: string; children: React.ReactNode; className?: string }) {
  return (
    <p className={`kicker ${className}`}>
      {n !== undefined && <>({n}) </>}
      {children}
    </p>
  );
}
