"use client";
import { useState } from "react";
import type { CallerScore } from "@crier/core";
import { recordShareText } from "@/lib/recordShare";
import { SITE_URL } from "@/lib/env";

/** B2: share a caller's record card (Open Graph image of /u/<caller>). */
export function RecordShare({ caller, score, mine }: { caller: string; score: CallerScore; mine: boolean }) {
  const [copied, setCopied] = useState(false);
  const url = `${SITE_URL}/u/${caller}`;
  const text = mine ? recordShareText(score) : `This caller's record on Crier, settled by Pyth on Solana`;
  const pill = "press rounded-full border border-ink/25 px-4 py-2 text-[14px] font-medium hover:bg-ink hover:text-paper";
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="record-share">
      <span className="kicker mr-1">{mine ? "Share my record" : "Share record"}</span>
      <a href={`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer" className={pill}>
        Post on X
      </a>
      <button
        type="button"
        className={pill}
        onClick={async () => {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? "Link copied" : "Copy link"}
      </button>
      <a href={`/u/${caller}/opengraph-image`} download={`crier-record-${caller.slice(0, 4)}.png`} className={pill} data-testid="record-image">
        Download card
      </a>
    </div>
  );
}
