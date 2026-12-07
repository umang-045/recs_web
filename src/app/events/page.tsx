import Link from "next/link";
import Events from "@/components/Events";

export const metadata = { title: "Events | RECSTASY" };

export default function EventsPage() {
  return (
    <>
      <Link
        href="/"
        className="fixed left-4 top-4 z-50 rounded-full border border-amber-300/40 bg-[#0d0614]/80 px-4 py-2 text-sm font-semibold text-[#f1e8d8] backdrop-blur transition hover:bg-amber-300 hover:text-[#1a0a24] sm:left-8 sm:top-6"
      >
        &larr; Home
      </Link>
      <Events />
    </>
  );
}