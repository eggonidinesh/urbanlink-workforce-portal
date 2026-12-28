"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { getNavGroups } from "@/config/navigation";
import { cn } from "@/lib/utils";

type SidebarNavProps = {
  permissions: readonly string[];
  collapsed?: boolean;
  onNavigate?: () => void;
};

export function SidebarNav({
  permissions,
  collapsed = false,
  onNavigate,
}: SidebarNavProps) {
  const pathname = usePathname();

  return (
    <nav aria-label="Main" className="flex flex-col gap-5 p-3">
      {getNavGroups(permissions).map((group) => (
        <div key={group.label}>
          <p
            className={cn(
              "px-3 pb-1.5 text-xs font-medium text-muted-foreground",
              collapsed && "sr-only",
            )}
          >
            {group.label}
          </p>
          <ul className="flex flex-col gap-0.5">
            {group.items.map(({ href, label, icon: Icon }) => {
              const active =
                pathname === href || pathname.startsWith(`${href}/`);

              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    title={collapsed ? label : undefined}
                    className={cn(
                      "flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
                      active
                        ? "bg-navy text-white"
                        : "text-foreground/80 hover:bg-muted hover:text-foreground",
                      collapsed && "justify-center px-0",
                    )}
                  >
                    <Icon aria-hidden="true" className="size-4.5 shrink-0" />
                    <span className={cn(collapsed && "sr-only")}>{label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
