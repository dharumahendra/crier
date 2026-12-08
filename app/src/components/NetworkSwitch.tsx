"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CrierMark, Icon, Star } from "./ui";
import { useTelegram } from "./useTelegram";

/**
 * Network = dropdown, not a toggle (design C3). Devnet is the only live network;
 * Mainnet is listed as "Soon" and opens a popup that says why. Nothing switches.
 */
export function NetworkSwitch({ className = "", variant = "pill" }: { className?: string; variant?: "pill" | "row" }) {
  const [open, setOpen] = useState(false);
  const [popup, setPopup] = useState(false);
  const [pressed, setPressed] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    window.addEventListener("pointerdown", out);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", out);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);

  const chooseMainnet = () => {
    setPressed(true);
    // Dropdown closes (120ms), then the popup opens; the trigger keeps saying DEVNET.
    setTimeout(() => {
      setOpen(false);
      setPressed(false);
      setPopup(true);
    }, 120);
  };

  const row = variant === "row";
  return (
    <div ref={box} className={`relative ${className}`} data-testid="network-switch">
      <button
        ref={trigger}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Network: Devnet"
        onClick={() => setOpen((o) => !o)}
        className={
          row
            ? "flex h-12 w-full items-center gap-3 rounded-xl border border-white/25 px-4 font-mono text-[12px] font-bold tracking-[0.14em] text-paper uppercase"
            : `flex h-11 items-center gap-2.5 rounded-full border px-4 font-mono text-[13px] font-bold tracking-[0.14em] uppercase transition-colors ${
                open ? "border-ink bg-ink text-paper" : "border-current/25 hover:border-current/60"
              }`
        }
      >
        <Star spikes={10} className="h-3 w-3 text-accent" />
        {row ? (
          <span>
            Network <span className="opacity-60">·</span> Devnet
          </span>
        ) : (
          "Devnet"
        )}
        <Icon name="chevronDown" className={`chev h-4 w-4 ${row ? "ml-auto" : ""}`} strokeWidth={2} />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Network"
          className={`menu-in absolute z-[60] mt-3 w-[340px] max-w-[calc(100vw-40px)] rounded-2xl border-2 border-ink bg-paper p-2 text-ink shadow-[6px_6px_0_0_var(--color-ink)] ${
            row ? "bottom-full left-0 mb-3" : "right-0 top-full"
          }`}
        >
          <p className="px-2 pt-1 pb-2 font-mono text-[11px] tracking-[0.14em] text-muted uppercase">Network</p>
          <button
            type="button"
            role="option"
            aria-selected="true"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-3 rounded-xl bg-accent/12 px-3 py-2.5 text-left"
          >
            <Star spikes={10} className="h-3.5 w-3.5 text-accent" />
            <span className="flex-1">
              <span className="block text-[16px] font-semibold">Devnet</span>
              <span className="block text-[13px] text-ink-soft">Test mUSDC · free faucet</span>
            </span>
            <svg viewBox="0 0 24 24" className="h-5 w-5 text-accent" aria-hidden fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </button>
          <button
            type="button"
            role="option"
            aria-selected="false"
            aria-describedby="mainnet-soon-label"
            data-testid="network-mainnet"
            onClick={chooseMainnet}
            className={`mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-paper-deep ${pressed ? "bg-paper-deep" : ""}`}
          >
            <span className="grid h-3.5 w-3.5 place-items-center rounded-full border-2 border-ink" aria-hidden />
            <span className="flex-1 text-ink-soft">
              <span className="block text-[16px] font-semibold">Mainnet</span>
              <span className="block text-[13px]">Real money · not live yet</span>
            </span>
            <span id="mainnet-soon-label" className="rounded-md border border-ink px-2 py-0.5 font-mono text-[10px] font-bold tracking-[0.14em]">
              SOON
            </span>
          </button>
          <p className="mt-2 flex items-center gap-2 border-t border-rule px-2 pt-2.5 pb-1 text-[13px] text-ink-soft">
            <Icon name="warning" className="h-4 w-4 shrink-0" /> Phoenix links open mainnet — real money.
          </p>
        </div>
      )}

      {popup && (
        <MainnetPopup
          onClose={() => {
            setPopup(false);
            trigger.current?.focus();
          }}
        />
      )}
    </div>
  );
}

const STAGES = [
  { k: "Devnet", v: "Live" },
  { k: "Audit", v: "In progress" },
  { k: "Mainnet", v: "Not yet" },
];

/** D–F: honest "not live yet" popup; centered on desktop, bottom sheet on phones. */
function MainnetPopup({ onClose }: { onClose: () => void }) {
  const stay = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const tg = useTelegram().state;

  useEffect(() => {
    stay.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      if (e.key !== "Tab" || !dialog.current) return;
      const f = dialog.current.querySelectorAll<HTMLElement>("button:not([disabled]), a[href]");
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  // Swipe down closes the phone sheet.
  const startY = useRef<number | null>(null);

  return createPortal(
    <div className="fixed inset-0 z-[74] flex items-end justify-center sm:items-center sm:p-6" role="presentation">
      <div className="scrim-in absolute inset-0 bg-ink/60" onClick={onClose} aria-hidden />
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="mainnet-title"
        data-testid="mainnet-soon"
        onTouchStart={(e) => (startY.current = e.touches[0].clientY)}
        onTouchEnd={(e) => {
          if (startY.current !== null && e.changedTouches[0].clientY - startY.current > 80) onClose();
          startY.current = null;
        }}
        className="sheet-in sm-popup relative z-[75] w-full rounded-t-[24px] bg-paper text-ink sm:max-w-[520px] sm:rounded-[20px] sm:border-2 sm:border-ink sm:shadow-[10px_10px_0_0_var(--color-accent)]"
      >
        <span aria-hidden className="mx-auto mt-2.5 block h-1 w-10 rounded-full bg-rule sm:hidden" />
        <div className="flex items-center justify-between gap-4 border-b-2 border-ink px-5 py-3.5 sm:px-7">
          <p className="flex items-center gap-2.5 font-mono text-[12px] font-bold tracking-[0.14em] uppercase">
            <CrierMark className="mark-spin h-5 w-5 text-accent" /> Mainnet · not live yet
          </p>
          <button type="button" onClick={onClose} aria-label="Close" className="press -mr-2 grid h-11 w-11 place-items-center rounded-full hover:bg-ink/5">
            <Icon name="plus" className="h-6 w-6 rotate-45" strokeWidth={2} />
          </button>
        </div>
        <div className="px-5 pt-6 pb-7 sm:px-7 sm:pt-7">
          <h2 id="mainnet-title" className="display text-[34px] sm:text-[44px]">
            Mainnet isn’t open yet.
          </h2>
          <p className="mt-4 text-[16px] leading-relaxed text-ink-soft">
            Crier runs on Devnet while the contracts finish their audit. Nothing here touches real money — on purpose.
          </p>

          <div className="relative mt-7 px-1">
            <div className="absolute top-[7px] right-2 left-2 h-[2px] bg-rule" aria-hidden />
            <div className="track-fill absolute top-[7px] left-2 h-[2px] bg-ink" aria-hidden />
            <ol className="relative flex justify-between">
              {STAGES.map((s, i) => (
                <li key={s.k} className={`flex flex-col ${i === 0 ? "items-start" : i === 1 ? "items-center" : "items-end"}`}>
                  {i === 0 ? (
                    <Star spikes={10} className="h-4 w-4 text-ink" />
                  ) : i === 1 ? (
                    <span className="ring-pulse grid h-4 w-4 place-items-center rounded-full">
                      <Star spikes={10} className="h-4 w-4 text-accent" />
                    </span>
                  ) : (
                    <span className="h-4 w-4 rounded-full border-2 border-ink bg-paper" />
                  )}
                  <span className={`mt-2.5 font-mono text-[11px] font-bold tracking-[0.14em] uppercase ${i === 1 ? "text-accent" : i === 2 ? "text-muted" : ""}`}>{s.k}</span>
                  <span className="text-[13px] text-ink-soft">{s.v}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:gap-6">
            <button ref={stay} type="button" onClick={onClose} className="press h-12 rounded-full bg-ink px-6 text-[16px] font-semibold text-paper hover:bg-char">
              Stay on Devnet
            </button>
            {tg?.bot &&
              (tg.linked ? (
                <button type="button" disabled className="flex h-12 items-center justify-center gap-2 text-[15px] font-semibold opacity-60">
                  You&apos;ll get a ping ✓
                </button>
              ) : (
                <a
                  href={`https://t.me/${tg.bot}?start=mainnet`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex h-12 items-center justify-center gap-2 text-[15px] font-semibold hover:text-accent-deep"
                >
                  <Icon name="send" className="h-4 w-4" /> Notify me on Telegram
                </a>
              ))}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
