"use client";

import { Bell, LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { Brand } from "@/components/layout/brand";
import { saveSidebarState } from "@/components/layout/sidebar-cookie";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { Button, buttonVariants } from "@/components/ui/button";
import { signOut } from "@/features/auth/actions";
import { cn } from "@/lib/utils";

type AppShellProps = {
  permissions: readonly string[];
  name: string;
  roleName: string;
  unread: number;
  companyName: string;
  logoUrl: string | null;
  defaultCollapsed: boolean;
  children: ReactNode;
};

export function AppShell({
  permissions,
  name,
  roleName,
  unread,
  companyName,
  logoUrl,
  defaultCollapsed,
  children,
}: AppShellProps) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  // A native modal dialog traps focus, closes on Escape and returns focus.
  const mobileMenu = useRef<HTMLDialogElement>(null);
  const closeMobileMenu = () => mobileMenu.current?.close();

  function toggleSidebar() {
    const next = !collapsed;
    setCollapsed(next);
    saveSidebarState(next);
  }

  return (
    <div className="flex min-h-svh">
      <a
        href="#content"
        className="sr-only z-50 rounded-br-lg bg-navy px-4 py-3 text-sm font-semibold text-white focus:not-sr-only focus:absolute"
      >
        Skip to main content
      </a>

      <aside
        className={cn(
          "sticky top-0 hidden h-svh shrink-0 flex-col border-r bg-card transition-[width] duration-200 lg:flex",
          collapsed ? "w-18" : "w-64",
        )}
      >
        <div
          className={cn(
            "flex h-16 shrink-0 items-center border-b px-5",
            collapsed && "justify-center px-0",
          )}
        >
          {collapsed ? (
            <span
              role="img"
              aria-label={companyName}
              className="font-heading text-lg font-bold text-navy"
            >
              {companyName.slice(0, 2).toUpperCase()}
            </span>
          ) : (
            <Brand name={companyName} logoUrl={logoUrl} />
          )}
        </div>
        <div className="flex-1 overflow-y-auto">
          <SidebarNav permissions={permissions} collapsed={collapsed} />
        </div>
        <div className="border-t p-3">
          <Button
            variant="ghost"
            className={cn(
              "w-full text-muted-foreground",
              collapsed ? "px-0" : "justify-start gap-3 px-3",
            )}
            aria-expanded={!collapsed}
            title={collapsed ? "Expand menu" : undefined}
            onClick={toggleSidebar}
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden="true" />
            ) : (
              <PanelLeftClose aria-hidden="true" />
            )}
            <span className={cn(collapsed && "sr-only")}>
              {collapsed ? "Expand menu" : "Collapse menu"}
            </span>
          </Button>
        </div>
      </aside>

      <dialog
        ref={mobileMenu}
        aria-label="Menu"
        onClick={(event) => {
          // A click on the dialog element itself is a click on the backdrop.
          if (event.target === event.currentTarget) closeMobileMenu();
        }}
        className="m-0 h-dvh max-h-none w-72 max-w-[85vw] border-r bg-card backdrop:bg-navy/50 lg:hidden"
      >
        <div className="flex h-full flex-col">
          <div className="flex h-16 shrink-0 items-center justify-between border-b pr-3 pl-5">
            <Brand name={companyName} logoUrl={logoUrl} />
            <Button
              variant="ghost"
              size="icon"
              aria-label="Close menu"
              onClick={closeMobileMenu}
            >
              <X aria-hidden="true" />
            </Button>
          </div>
          <div className="flex-1 overflow-y-auto">
            <SidebarNav permissions={permissions} onNavigate={closeMobileMenu} />
          </div>
        </div>
      </dialog>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-16 shrink-0 items-center gap-3 border-b bg-card px-4 sm:px-6 lg:px-8">
          <Button
            variant="ghost"
            size="icon"
            className="-ml-2 lg:hidden"
            aria-label="Open menu"
            onClick={() => mobileMenu.current?.showModal()}
          >
            <Menu aria-hidden="true" />
          </Button>
          <p className="truncate font-heading text-sm font-semibold">
            Workforce Portal
          </p>
          <div className="ml-auto flex items-center gap-2">
            <div className="text-right text-sm leading-tight whitespace-nowrap max-sm:sr-only">
              <p className="font-medium">{name}</p>
              <p className="text-xs text-muted-foreground">{roleName}</p>
            </div>
            <Link
              href="/notifications"
              aria-label={
                unread ? `Notifications, ${unread} unread` : "Notifications"
              }
              className={buttonVariants({
                variant: "ghost",
                size: "icon",
                className: "relative",
              })}
            >
              <Bell aria-hidden="true" />
              {unread > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-1 right-1 min-w-4 rounded-full bg-link px-1 text-center text-[0.625rem] leading-4 font-semibold text-white"
                >
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </Link>
            <form action={signOut}>
              <Button
                type="submit"
                variant="ghost"
                size="icon"
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut aria-hidden="true" />
              </Button>
            </form>
          </div>
        </header>
        <main id="content" tabIndex={-1} className="flex-1 p-4 outline-none sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
