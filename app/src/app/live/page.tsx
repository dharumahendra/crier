import type { Metadata } from "next";
import { LiveClient } from "./LiveClient";

export const metadata: Metadata = {
  title: "Live calls",
  description: "Every open SOL and BTC call on Crier. Back it or fade it; Pyth settles it.",
};

export default function LivePage() {
  return <LiveClient />;
}
