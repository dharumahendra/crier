"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Icon, type IconName } from "./ui";

type Tone = "ok" | "error" | "info";
export interface ToastInput {
  tone: Tone;
  title: string;
  body?: string;
  icon?: IconName;
  action?: { label: string; href?: string; external?: boolean; onClick?: () => void };
}
interface ToastMsg extends ToastInput {
  id: number;
}

const EVENT = "crier:toast";

/** Show a toast (design C5, z:80) from anywhere: `toast("ok", "Saved.")` or `toast.rich({...})`. */
export function toast(tone: "ok" | "error", text: string) {
  rich({ tone, title: text });
}
function rich(t: ToastInput) {
  window.dispatchEvent(new CustomEvent<ToastInput>(EVENT, { detail: t }));
}
toast.rich = rich;

const ICON: Record<Tone, IconName> = { ok: "checkCircle", error: "xCircle", info: "chat" };

function Item({ t, onClose }: { t: ToastMsg; onClose: () => void }) {
  const [paused, setPaused] = useState(false);
  const left = useRef(6000);
  const started = useRef(Date.now());
  // Success and info auto-hide after 6s (hover pauses); failures stay until dismissed.
  useEffect(() => {
    if (t.tone === "error" || paused) return;
    started.current = Date.now();
    const id = setTimeout(onClose, left.current);
    return () => {
      clearTimeout(id);
      left.current -= Date.now() - started.current;
    };
  }, [paused, t.tone, onClose]);

  const error = t.tone === "error";
  const icon = t.icon ?? ICON[t.tone];
  const linkCls = `mt-1 inline-flex items-center gap-1 text-[16px] font-semibold ${error ? "text-rust" : "text-accent"} hover:underline`;
  return (
    <div
      role={error ? "alert" : "status"}
      data-testid="toast"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={`toast-in pointer-events-auto flex w-full gap-3 rounded-2xl px-5 py-4 shadow-[0_20px_50px_-20px_rgb(0_0_0/0.6)] sm:w-[400px] ${
        error ? "border-2 border-rust bg-paper text-ink" : "bg-ink text-paper"
      }`}
    >
      <span className={`mt-0.5 shrink-0 ${error ? "text-rust" : t.tone === "ok" ? "text-ok" : "text-accent"}`}>
        <Icon name={icon} className="h-6 w-6" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[17px] leading-snug font-semibold">{t.title}</p>
        {t.body && <p className={`mt-0.5 text-[15px] leading-snug ${error ? "text-ink-soft" : "text-paper/75"}`}>{t.body}</p>}
        {t.action &&
          (t.action.href ? (
            t.action.external ? (
              <a href={t.action.href} target="_blank" rel="noreferrer" className={linkCls}>
                {t.action.label} ↗
              </a>
            ) : (
              <Link href={t.action.href} onClick={onClose} className={linkCls}>
                {t.action.label} →
              </Link>
            )
          ) : (
            <button
              type="button"
              onClick={() => {
                t.action?.onClick?.();
                onClose();
              }}
              className={linkCls}
            >
              {t.action.label}
            </button>
          ))}
      </div>
      <button type="button" aria-label="Dismiss" onClick={onClose} className={`-mt-1 -mr-2 grid h-9 w-9 shrink-0 place-items-center rounded-full ${error ? "hover:bg-ink/5" : "hover:bg-white/10"}`}>
        <Icon name="plus" className="h-5 w-5 rotate-45 opacity-60" />
      </button>
    </div>
  );
}

export function Toaster() {
  const [items, setItems] = useState<ToastMsg[]>([]);
  useEffect(() => {
    const on = (e: Event) => {
      const id = Date.now() + Math.random();
      setItems((xs) => [...xs.slice(-2), { ...(e as CustomEvent<ToastInput>).detail, id }]);
    };
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-24 z-[80] flex flex-col items-stretch gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:items-end">
      {items.map((t) => (
        <Item key={t.id} t={t} onClose={() => setItems((xs) => xs.filter((x) => x.id !== t.id))} />
      ))}
    </div>
  );
}
