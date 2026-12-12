import { ShoppingBag } from "lucide-react";
import Link from "next/link";

import { SITE_NAME } from "@/lib/site";

/** The app icon's mark and the working name; links home. */
export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5 rounded-md font-display text-[20px] font-extrabold tracking-[-0.02em]">
      <span aria-hidden className="grid size-9 place-items-center rounded-[11px] bg-linear-to-b from-[#27805A] to-[#1B5E3D] text-white shadow-[0_6px_14px_-8px_#1B5E3D]">
        <ShoppingBag className="size-[19px]" strokeWidth={2.4} />
      </span>
      {SITE_NAME}
    </Link>
  );
}
