"use client";

import { Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { MenuLink } from "@/components/back-button";
import type { NavGroup } from "@/lib/permissions";

/** Which menu item a page belongs to when its address doesn't say so: the first of these the person has. */
const HOME_OF: [string, string[]][] = [
  ["/tasks/", ["/my-tasks", "/projects"]],
  ["/organizations", ["/organizations", "/projects"]],
];

/** The side menu; on a phone, a bar with the logo and a Menu button that opens it. */
export function Nav({ groups, brand, pickers, footer }: { groups: NavGroup[]; brand: ReactNode; /** On a phone they stay in the bar, outside the folded menu. */ pickers?: ReactNode; footer: ReactNode }) {
  const pathname = usePathname();
  // Open for the page it was opened on: going anywhere closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const menu = groups.flatMap((group) => group.items.map((item) => item.href));
  const home = HOME_OF.find(([prefix]) => pathname.startsWith(prefix))?.[1].find((href) => menu.includes(href)) ?? pathname;
  return (
    <aside className="sticky top-0 z-30 border-b border-line bg-surface lg:h-screen lg:border-r lg:border-b-0">
      <div className={`flex flex-col lg:h-full ${open ? "max-h-dvh" : ""}`}>
        <div className="flex items-center justify-between gap-3 px-4 py-3 lg:px-5 lg:pt-5">
          {brand}
          <button type="button" className="btn btn-sm lg:hidden" aria-expanded={open} aria-controls="main-menu" onClick={() => setOpenOn(open ? null : pathname)}>
            {open ? <X aria-hidden size={18} /> : <Menu aria-hidden size={18} />}
            {open ? "Close" : "Menu"}
          </button>
        </div>
        {pickers}
        <div id="main-menu" className={`min-h-0 grow flex-col overflow-y-auto ${pickers ? "border-t border-line" : ""} lg:flex ${open ? "flex" : "hidden"}`}>
          <nav aria-label="Main" className="grow px-3 pb-4">
            {groups.map((group, i) => (
              <div key={group.label ?? i} className={`mt-3 ${pickers ? "" : "first:mt-1"}`}>
                {group.label ? <div className="px-3 pb-1 text-xs text-muted">{group.label}</div> : null}
                {group.items.map((item) => {
                  const active = home === item.href || home.startsWith(`${item.href}/`);
                  return (
                    <MenuLink
                      key={item.href}
                      href={item.href}
                      data-tour={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center rounded-md px-3 py-1.5 font-semibold pointer-coarse:min-h-11 ${active ? "bg-brand text-white" : "text-ink hover:bg-brand-soft"}`}
                    >
                      {item.label}
                    </MenuLink>
                  );
                })}
              </div>
            ))}
          </nav>
          {footer}
        </div>
      </div>
    </aside>
  );
}
