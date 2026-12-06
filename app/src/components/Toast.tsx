"use client";
import { useEffect, useState } from "react";

type Tone = "ok" | "error";
interface ToastMsg {
  id: number;
  tone: Tone;
  text: string;
}

const EVENT = "crier:toast";

/** Show a short message at the bottom of the screen, from anywhere in the app. */
export function toast(tone: Tone, text: string) {
  window.dispatchEvent(new CustomEvent<Omit<ToastMsg, "id">>(EVENT, { detail: { tone, text } }));
}

export function Toaster() {
  const [items, setItems] = useState<ToastMsg[]>([]);
  useEffect(() => {
    const on = (e: Event) => {
      const { tone, text } = (e as CustomEvent<Omit<ToastMsg, "id">>).detail;
      const id = Date.now() + Math.random();
      setItems((xs) => [...xs.slice(-2), { id, tone, text }]);
      setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 5000);
    };
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-[70] flex flex-col items-center gap-2 px-4">
      {items.map((t) => (
        <p
          key={t.id}
          role="status"
          data-testid="toast"
          className={`rise-in pointer-events-auto max-w-md rounded-2xl px-5 py-3 text-[15px] shadow-[0_20px_50px_-20px_rgb(0_0_0/0.6)] ${
            t.tone === "ok" ? "bg-ink text-paper" : "border border-fade bg-ink text-fade"
          }`}
        >
          {t.text}
        </p>
      ))}
    </div>
  );
}
