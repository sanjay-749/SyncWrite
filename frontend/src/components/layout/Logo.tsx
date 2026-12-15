import Link from "next/link";
import { Layers } from "lucide-react";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 font-semibold tracking-tight text-slate-900 hover:opacity-90 transition"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
        <Layers className="h-4 w-4" />
      </span>
      <span className="text-lg">
        Sync<span className="text-blue-600">Write</span>
      </span>
    </Link>
  );
}
