import type { Metadata } from "next";
import { ActionButton } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";
import { markAllRead, openNotification } from "@/features/notifications/actions";
import { requireMe } from "@/lib/auth";
import { run } from "@/lib/db";
import { formatTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Notifications" };

type Item = { id: string; title: string; body: string; read_at: string | null; created_at: string };

export default async function NotificationsPage() {
  const me = await requireMe();
  const db = await createClient();
  const items = await run<Item[]>(db.from("notifications").select("*").order("created_at", { ascending: false }).limit(100));
  return (
    <div className="max-w-3xl">
      <PageHeader title="Notifications" description="The latest 100.">{me.unread > 0 && <ActionButton action={markAllRead}>Mark all as read</ActionButton>}</PageHeader>
      <ul className="divide-y rounded-xl border bg-card">
        {items.map((n) => (
          <li key={n.id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
            <span className={cn("size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-link")}>{!n.read_at && <span className="sr-only">Unread</span>}</span>
            <div className="min-w-0 flex-1">
              <p className={cn("break-words", !n.read_at && "font-semibold")}>{n.title}</p>
              <p className="break-words text-muted-foreground">{n.body}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{formatTime(n.created_at, me.time_zone)}</p>
            </div>
            <ActionButton size="sm" label={`Open: ${n.title}`} action={openNotification.bind(null, n.id)}>Open</ActionButton>
          </li>
        ))}
        {!items.length && <li className="p-8 text-sm text-muted-foreground">You have no notifications.</li>}
      </ul>
    </div>
  );
}
