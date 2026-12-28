import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { SIDEBAR_COOKIE } from "@/components/layout/sidebar-cookie";
import { requireMe } from "@/lib/auth";
import { logoUrl } from "@/lib/logo";

export default async function PortalLayout({ children }: { children: ReactNode }) {
  const me = await requireMe();
  const store = await cookies();
  return (
    <AppShell
      permissions={me.permissions}
      name={me.name}
      roleName={me.role ?? "No role yet"}
      unread={me.unread}
      companyName={me.company_name}
      logoUrl={logoUrl(me.logo_path)}
      defaultCollapsed={store.get(SIDEBAR_COOKIE)?.value === "collapsed"}
    >
      {children}
    </AppShell>
  );
}
