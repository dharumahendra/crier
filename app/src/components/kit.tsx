"use client";
/**
 * Design §6.2 components (C4). Every one has default, hover, focus (3px accent
 * outline, global), disabled (opacity 40), loading (paper-deep skeleton) and error.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Icon, type IconName } from "./ui";
import { useNow } from "./hooks";

/* ---------------- ChipAmount ---------------- */

/** A row of amount chips plus Custom, which turns into an input. Error shows "Max N" under the row. */
export function ChipAmount({
  options,
  value,
  onChange,
  max,
  custom = true,
  disabled = false,
  loading = false,
  prefix = "",
  dark = false,
  className = "",
  customLabel = "Custom amount",
}: {
  options: number[];
  value: number | null;
  onChange: (v: number | null) => void;
  max?: number;
  custom?: boolean;
  disabled?: boolean;
  loading?: boolean;
  prefix?: string;
  dark?: boolean;
  className?: string;
  /** Accessible name of the Custom input. */
  customLabel?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const isCustom = value !== null && !options.includes(value);
  const over = max !== undefined && value !== null && value > max;
  useEffect(() => {
    if (editing) input.current?.focus();
  }, [editing]);

  const base = `press h-14 min-w-0 flex-1 rounded-2xl border-2 text-[18px] font-semibold transition-[transform,background-color,color] duration-[120ms] disabled:opacity-40`;
  const idle = dark ? "border-white/30 text-paper hover:bg-white/10" : "border-ink text-ink hover:bg-paper-deep";
  const on = dark ? "border-paper bg-paper text-ink" : "border-ink bg-ink text-paper";
  if (loading)
    return (
      <div className={`flex gap-3 ${className}`} aria-busy="true">
        {[...options, ...(custom ? [0] : [])].map((o, i) => (
          <span key={i} className="skeleton h-14 flex-1 rounded-2xl" />
        ))}
      </div>
    );
  return (
    <div className={className}>
      <div className="flex gap-3" role="radiogroup">
        {options.map((o) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={value === o}
            disabled={disabled}
            onClick={() => {
              setEditing(false);
              onChange(o);
            }}
            className={`${base} ${value === o ? `${on} chip-pop` : idle}`}
          >
            {prefix}
            {o.toLocaleString("en-US")}
          </button>
        ))}
        {custom &&
          (editing ? (
            <input
              ref={input}
              inputMode="decimal"
              aria-label={customLabel}
              value={text}
              disabled={disabled}
              onChange={(e) => {
                const t = e.target.value.replace(/[^\d.]/g, "");
                setText(t);
                const n = Number(t);
                onChange(t && n > 0 ? n : null);
              }}
              onBlur={() => !text && setEditing(false)}
              className={`num h-14 min-w-0 flex-1 rounded-2xl border-2 px-3 text-center text-[18px] font-semibold outline-none ${
                over ? "border-rust text-rust" : dark ? "border-paper bg-transparent text-paper" : "border-ink bg-paper"
              }`}
            />
          ) : (
            <button
              type="button"
              role="radio"
              aria-checked={isCustom}
              disabled={disabled}
              onClick={() => {
                setText(isCustom && value ? String(value) : "");
                setEditing(true);
              }}
              className={`${base} ${isCustom ? (over ? "border-rust text-rust" : on) : idle}`}
            >
              {isCustom && value ? `${prefix}${value.toLocaleString("en-US")}` : "Custom"}
            </button>
          ))}
      </div>
      {over && (
        <p className="mt-2 font-mono text-[12px] text-rust" role="alert">
          Max {max!.toLocaleString("en-US")}
        </p>
      )}
    </div>
  );
}

/* ---------------- UpdatedAgo ---------------- */

/** "Updated 12s ago" with a fresh (ok) / stale (accent, refreshing…) / error (rust, Retry) dot. */
export function UpdatedAgo({
  at,
  staleAfter = 90,
  error = false,
  onRetry,
  className = "",
}: {
  at: number | null;
  staleAfter?: number;
  error?: boolean;
  onRetry?: () => void;
  className?: string;
}) {
  const now = useNow();
  const age = at ? Math.max(0, now - at) : null;
  const ago = age === null ? "…" : age < 60 ? `${age}s ago` : `${Math.floor(age / 60)}m ago`;
  if (error)
    return (
      <span className={`inline-flex items-center gap-2 font-mono text-[12px] text-rust ${className}`} role="status">
        <span className="h-2 w-2 rounded-full bg-rust" aria-hidden />
        Couldn’t refresh{onRetry && " · "}
        {onRetry && (
          <button type="button" onClick={onRetry} className="underline-offset-2 hover:underline">
            Retry
          </button>
        )}
      </span>
    );
  const stale = age !== null && age > staleAfter;
  return (
    <span className={`inline-flex items-center gap-2 font-mono text-[12px] ${stale ? "text-accent-deep" : "text-muted"} ${className}`} suppressHydrationWarning>
      <span className={`h-2 w-2 rounded-full ${stale ? "bg-accent" : "bg-ok"}`} aria-hidden />
      Updated {ago}
      {stale && " · refreshing…"}
    </span>
  );
}

/* ---------------- Accordion ---------------- */

/** Title + plus that rotates 45° into a close mark; body grows (240–280ms). */
export function Accordion({
  title,
  children,
  defaultOpen = false,
  openOnDesktop = false,
  className = "",
}: {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
  /** Open by default from 768px up (phones start closed). */
  openOnDesktop?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  useEffect(() => {
    if (openOnDesktop && window.matchMedia("(min-width: 768px)").matches) setOpen(true);
  }, [openOnDesktop]);
  return (
    <div className={`border-b border-rule ${className}`}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-16 w-full items-center justify-between gap-6 py-5 text-left"
      >
        <span className="display text-[28px] tracking-[-0.05em] md:text-[30px]">{title}</span>
        <Icon name="plus" strokeWidth={2} className={`h-6 w-6 shrink-0 transition-transform duration-[280ms] ${open ? "rotate-45" : ""}`} />
      </button>
      <div id={id} className={`grid transition-[grid-template-rows] duration-[280ms] ease-[var(--ease-power2-in-out)] ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
        <div className="overflow-hidden">
          <div className="pb-6">{children}</div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- ExpandRow ---------------- */

/** A table row with a chevron; its panel (3 facts + an action) grows below. `you` highlights the row. */
export function ExpandRow({
  head,
  panel,
  you = false,
  open,
  onToggle,
  className = "",
}: {
  head: ReactNode;
  panel: ReactNode;
  you?: boolean;
  open: boolean;
  onToggle: () => void;
  className?: string;
}) {
  const id = useId();
  return (
    <li className={`border-b border-rule ${you ? "bg-accent/18" : open ? "bg-paper-deep" : ""} ${className}`} data-you={you || undefined}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle} className="flex min-h-14 w-full items-center gap-4 px-3 py-3 text-left md:px-4">
        <span className="min-w-0 flex-1">{head}</span>
        <Icon name="chevronDown" strokeWidth={2} className={`h-5 w-5 shrink-0 transition-transform duration-[240ms] ${open ? "rotate-180" : ""}`} />
      </button>
      <div id={id} className={`grid transition-[grid-template-rows] duration-[240ms] ease-[var(--ease-power2-in-out)] ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
        <div className="overflow-hidden">{panel}</div>
      </div>
    </li>
  );
}

/* ---------------- YourCard ---------------- */

export type YourCardProps =
  | { variant: "disconnected"; onConnect: () => void }
  | { variant: "progress"; have: number | null; need: number; what: string; hint: string }
  | { variant: "ranked"; rank: number; of: number; score: string; change: number | null; href?: string };

/** Your season: not connected / not qualified yet / ranked (design C4). */
export function YourCard(p: YourCardProps & { className?: string }) {
  if (p.variant === "disconnected")
    return (
      <div className={`flex items-center gap-4 rounded-2xl border-2 border-rule px-5 py-4 ${p.className ?? ""}`}>
        <Icon name="wallet" className="h-6 w-6" />
        <span className="flex-1">
          <span className="block text-[17px] font-semibold">See your season</span>
          <span className="block text-[15px] text-ink-soft">Connect to see your rank.</span>
        </span>
        <button type="button" onClick={p.onConnect} className="press h-11 rounded-full bg-ink px-5 text-[16px] font-semibold text-paper">
          Connect
        </button>
      </div>
    );
  if (p.variant === "progress")
    return (
      <div className={`rounded-2xl border-2 border-rule bg-paper-deep px-5 py-4 ${p.className ?? ""}`}>
        <p className="text-[17px] font-semibold">{p.have === null ? `${p.need} ${p.what}` : `${p.have} of ${p.need} ${p.what}`}</p>
        {p.have !== null && (
          <div className="mt-3 h-1.5 rounded-full bg-rule" aria-hidden>
            <span className="bar block h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (p.have / p.need) * 100)}%` }} />
          </div>
        )}
        <p className="mt-3 text-[15px] text-ink-soft">{p.hint}</p>
      </div>
    );
  const body = (
    <>
      <span className="display text-[44px] text-accent">#{p.rank}</span>
      <span className="flex-1">
        <span className="block text-[18px] font-semibold">of {p.of} callers</span>
        <span className="block font-mono text-[12px] tracking-[0.14em] text-ok uppercase">
          Score {p.score}
          {p.change ? ` · ${p.change > 0 ? "↑" : "↓"}${Math.abs(p.change)} today` : ""}
        </span>
      </span>
      {p.href && <Icon name="chevronRight" className="h-5 w-5" />}
    </>
  );
  const cls = `flex items-center gap-5 rounded-2xl bg-ink px-6 py-4 text-paper ${p.className ?? ""}`;
  return p.href ? (
    <Link href={p.href} className={`${cls} hover:bg-char`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/* ---------------- VaultCard ---------------- */

export type VaultState = "none" | "active" | "paused" | "low" | "open" | "closed";
const VAULT: Record<VaultState, { label: string; icon: IconName; dark: boolean; tone: string }> = {
  none: { label: "None", icon: "plus", dark: false, tone: "text-muted" },
  active: { label: "Active", icon: "play", dark: true, tone: "text-ok" },
  paused: { label: "Paused", icon: "pause", dark: true, tone: "text-fade" },
  low: { label: "Low funds", icon: "warning", dark: true, tone: "text-fade" },
  open: { label: "Open positions", icon: "hourglass", dark: true, tone: "text-fade" },
  closed: { label: "Closed", icon: "refund", dark: false, tone: "text-muted" },
};

/** Small vault card: state label, title, one line, one action (design C4, 6 states). */
export function VaultCard({
  state,
  title,
  line,
  action,
  onAction,
  href,
  busy = false,
  primary = false,
}: {
  state: VaultState;
  title: string;
  line: string;
  action: string;
  onAction?: () => void;
  href?: string;
  busy?: boolean;
  primary?: boolean;
}) {
  const v = VAULT[state];
  const btn = `press flex h-12 w-full items-center justify-center rounded-full text-[16px] font-semibold disabled:opacity-40 ${
    primary ? "bg-accent text-ink hover:bg-accent-deep" : v.dark ? "border-2 border-white/30 text-paper hover:bg-white/10" : "border-2 border-ink hover:bg-ink hover:text-paper"
  }`;
  return (
    <div className={`flex flex-col rounded-2xl p-5 ${v.dark ? "bg-ink text-paper" : "border-2 border-rule bg-paper-deep text-ink"}`} data-vault-state={state}>
      <p className={`flex items-center gap-1.5 font-mono text-[11px] font-bold tracking-[0.14em] uppercase ${v.tone}`}>
        <Icon name={v.icon} className="h-3.5 w-3.5" /> {v.label}
      </p>
      <p className="mt-2 text-[18px] font-semibold">{title}</p>
      <p className={`mt-1 text-[14px] ${v.dark ? "text-paper/65" : "text-ink-soft"}`}>{line}</p>
      <div className="mt-4">
        {href ? (
          <Link href={href} className={btn}>
            {action}
          </Link>
        ) : (
          <button type="button" onClick={onAction} disabled={busy} className={btn}>
            {busy ? "Sending…" : action}
          </button>
        )}
      </div>
    </div>
  );
}

/* ---------------- Drawer ---------------- */

/** Panel from the right (desktop, 480px) or the bottom (phones), scrim 60%, z:85. */
export function Drawer({ title, onClose, children }: { title: ReactNode; onClose: () => void; children: ReactNode }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[85]" role="presentation">
      <div className="scrim-in absolute inset-0 bg-ink/60" onClick={onClose} aria-hidden />
      <aside
        role="dialog"
        aria-modal="true"
        className="drawer-in absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto rounded-t-[24px] border-l-4 border-ink bg-paper p-6 sm:inset-y-0 sm:right-0 sm:left-auto sm:max-h-none sm:w-[480px] sm:rounded-none sm:p-8"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 className="display text-[30px]">{title}</h2>
          <button ref={close} type="button" onClick={onClose} aria-label="Close" className="press -mt-1 -mr-2 grid h-11 w-11 place-items-center rounded-full hover:bg-ink/5">
            <Icon name="plus" strokeWidth={2} className="h-6 w-6 rotate-45" />
          </button>
        </div>
        <div className="mt-5">{children}</div>
      </aside>
    </div>,
    document.body,
  );
}

/** Label / value rows used inside drawers and sheets. */
export function Facts({ rows, dark = false }: { rows: [string, ReactNode][]; dark?: boolean }) {
  return (
    <dl className={`divide-y ${dark ? "divide-white/12" : "divide-rule"}`}>
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-center justify-between gap-4 py-3 text-[16px]">
          <dt className={dark ? "text-paper/65" : "text-ink-soft"}>{k}</dt>
          <dd className="num text-right font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ---------------- FilterBar ---------------- */

/** Pill filters (one group), an optional period select and Clear. */
export function FilterBar<T extends string>({
  options,
  value,
  onChange,
  period,
  onClear,
  dark = false,
  children,
}: {
  options: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  period?: { value: string; options: { id: string; label: string }[]; onChange: (v: string) => void };
  onClear?: () => void;
  dark?: boolean;
  children?: ReactNode;
}) {
  const pill = (on: boolean) =>
    `press h-10 shrink-0 rounded-full border px-4 text-[15px] font-medium ${
      on ? (dark ? "border-paper bg-paper text-ink" : "border-ink bg-ink text-paper") : dark ? "border-white/25 hover:border-white/60" : "border-ink/25 hover:border-ink"
    }`;
  return (
    <div className="no-scrollbar -mx-5 flex items-center gap-2 overflow-x-auto px-5 md:mx-0 md:px-0" role="group" aria-label="Filters">
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)} className={pill(value === o.id)}>
          {o.label}
        </button>
      ))}
      {period && (
        <label className={`relative ml-1 flex h-10 shrink-0 items-center rounded-full border pr-3 pl-4 text-[15px] font-medium ${dark ? "border-white/25" : "border-ink/25"}`}>
          <span className="sr-only">Period</span>
          <select value={period.value} onChange={(e) => period.onChange(e.target.value)} className="appearance-none bg-transparent pr-6 outline-none">
            {period.options.map((o) => (
              <option key={o.id} value={o.id} className="text-ink">
                {o.label}
              </option>
            ))}
          </select>
          <Icon name="chevronDown" strokeWidth={2} className="pointer-events-none absolute right-3 h-4 w-4" />
        </label>
      )}
      {children}
      {onClear && (
        <button type="button" onClick={onClear} className={`ml-1 flex h-10 shrink-0 items-center gap-1 px-2 text-[15px] ${dark ? "text-paper/60 hover:text-paper" : "text-ink-soft hover:text-ink"}`}>
          <Icon name="plus" className="h-4 w-4 rotate-45" /> Clear
        </button>
      )}
    </div>
  );
}

/* ---------------- Badges ---------------- */

/** ↑ BACK (accent) / ↓ FADE (fade): side is never colour alone. */
export function SidePill({ side, className = "" }: { side: "back" | "fade"; className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[12px] font-bold tracking-[0.06em] text-ink ${side === "back" ? "bg-accent" : "bg-fade"} ${className}`}
    >
      {side === "back" ? "↑ BACK" : "↓ FADE"}
    </span>
  );
}

/** Newest first: ok = hit, rust = missed, hollow = stale or not settled yet. */
export function Dots({ results, size = 10, pad = 0, dark = false }: { results: ("won" | "lost" | "stale" | "open")[]; size?: number; pad?: number; dark?: boolean }) {
  const all = [...results, ...Array<"open">(Math.max(0, pad - results.length)).fill("open")];
  if (all.length === 0) return <span className="text-muted">–</span>;
  return (
    <span className="inline-flex items-center gap-[5px]" role="img" aria-label={`${results.filter((r) => r === "won").length} hit, ${results.filter((r) => r === "lost").length} missed`}>
      {all.map((r, i) => (
        <span
          key={i}
          style={{ width: size, height: size }}
          className={`inline-block rounded-full ${r === "won" ? "bg-ok" : r === "lost" ? "bg-rust" : `border ${dark ? "border-paper/50" : "border-ink/50"}`}`}
        />
      ))}
    </span>
  );
}
