"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavItem } from "@/lib/permissions";

export function Nav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:overflow-visible md:pb-0">
      {items.map((item) => {
        const active = pathname === item.href || (item.href !== "/home" && pathname.startsWith(`${item.href}/`));
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-md px-3 py-1.5 text-sm font-semibold whitespace-nowrap ${active ? "bg-brand text-white" : "text-ink hover:bg-page"}`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
