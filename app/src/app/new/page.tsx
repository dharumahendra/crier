import type { Metadata } from "next";
import { NewCallForm } from "./NewCallForm";

export const metadata: Metadata = { title: "Make a call" };

export default function NewCallPage() {
  return (
    <div className="pt-4">
      <h1 className="font-display text-6xl font-black leading-[0.9] tracking-tight">Make a call</h1>
      <p className="mt-3 max-w-xl text-ink-soft">
        Say where SOL or BTC will be, and when. Your call becomes its own market: followers back it or fade it, you earn 1%
        of what they trade, and the result goes on your public record.
      </p>
      <div className="mt-8">
        <NewCallForm />
      </div>
    </div>
  );
}
