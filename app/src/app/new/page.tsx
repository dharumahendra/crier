import type { Metadata } from "next";
import { NewCallForm } from "./NewCallForm";

export const metadata: Metadata = { title: "Make a call" };

export default function NewCallPage() {
  return (
    <div className="wrap pt-8 pb-20 md:pt-12">
      <NewCallForm />
    </div>
  );
}
