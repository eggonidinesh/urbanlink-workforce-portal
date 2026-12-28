import Link from "next/link";
import type { ReactNode } from "react";
import { label } from "@/lib/format";
import { cn } from "@/lib/utils";

export function PageHeader({ title, description, children }: { title: ReactNode; description?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold break-words sm:text-3xl">{title}</h1>
        {description && <p className="mt-1.5 text-muted-foreground">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function Panel({ title, description, children, className }: { title?: string; description?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("min-w-0 rounded-xl border bg-card p-4 sm:p-6", className)}>
      {title && <h2 className="text-base font-semibold">{title}</h2>}
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      <div className={cn(title && "mt-4")}>{children}</div>
    </section>
  );
}

const TONES: Record<string, string> = {
  submitted: "bg-accent text-link", under_review: "bg-accent text-link", planned: "bg-accent text-link",
  approved: "bg-success/10 text-success", active: "bg-success/10 text-success",
  exported: "bg-navy text-white", completed: "bg-navy text-white",
  rejected: "bg-destructive/10 text-destructive", correction_requested: "bg-warning/10 text-warning",
  on_leave: "bg-warning/10 text-warning", on_hold: "bg-warning/10 text-warning",
};
export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={cn("inline-block rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap", TONES[status] ?? "bg-muted text-muted-foreground")}>
      {label(status)}
    </span>
  );
}

export function Details({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(([name, value]) => (
        <div key={name} className="min-w-0">
          <dt className="text-sm text-muted-foreground">{name}</dt>
          <dd className="mt-0.5 text-sm font-medium break-words">{value || "Not set"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Tabs({ items, current }: { items: { href: string; label: string }[]; current: string }) {
  return (
    <nav aria-label="Sections" className="mb-6 flex gap-1 overflow-x-auto border-b">
      {items.map((t) => (
        <Link
          key={t.href} href={t.href} aria-current={t.href === current ? "page" : undefined}
          className={cn("border-b-2 border-transparent px-3 py-2.5 text-sm font-medium whitespace-nowrap text-muted-foreground hover:text-foreground", t.href === current && "border-link text-foreground")}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
