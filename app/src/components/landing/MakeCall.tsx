import Link from "next/link";
import { ArrowUpRight } from "@/components/ui";

/** Orange pill with a black circle arrow, the page's main call to action. */
export function MakeCall({ label = "Make a call", className = "", big = false }: { label?: string; className?: string; big?: boolean }) {
  return (
    <Link
      href="/new"
      className={`press group inline-flex items-center rounded-full font-semibold ${big ? "gap-8 bg-ink py-3 pr-3 pl-10 text-[clamp(24px,3vw,40px)] tracking-[-0.04em] text-paper" : "gap-4 bg-accent py-1.5 pr-1.5 pl-6 text-[16px] text-ink hover:bg-accent-deep"} ${className}`}
    >
      <span className={big ? "display" : ""}>{label}</span>
      <span
        className={`grid place-items-center rounded-full transition-transform duration-500 group-hover:rotate-45 ${big ? "h-[clamp(64px,7vw,96px)] w-[clamp(64px,7vw,96px)] bg-accent text-ink" : "h-10 w-10 bg-ink text-paper"}`}
      >
        <ArrowUpRight className={big ? "h-8 w-8" : "h-4 w-4"} />
      </span>
    </Link>
  );
}
