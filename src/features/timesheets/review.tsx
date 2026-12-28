"use client";

import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Notice, TextareaField } from "@/components/ui/form";
import type { TableRow } from "@/lib/table";
import { decide, startReview } from "./actions";

/** Approve, reject or ask for a correction, for one or several timesheets. */
export function DecisionBar({ ids, onDone }: { ids: string[]; onDone?: (message: string) => void }) {
  const [comment, setComment] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const send = (decision: string) => {
    if (decision !== "approved" && !comment.trim()) {
      setMessage({ ok: false, text: "Write a comment so the employee knows what to change." });
      return;
    }
    start(async () => {
      const result = await decide(ids, decision, comment).catch(() => ({ ok: false as const, error: "Could not reach the server. Try again." }));
      setMessage({ ok: result.ok, text: result.ok ? (result.message ?? "") : result.error });
      if (result.ok) { setComment(""); onDone?.(result.message ?? ""); }
    });
  };

  return (
    <section aria-label="Decision" className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <p className="text-sm font-semibold">{ids.length === 1 ? "1 timesheet" : `${ids.length} timesheets`}</p>
      <TextareaField label="Comment" hint="Required to reject or request a correction. The employee sees it." value={comment} maxLength={1000} onChange={(e) => setComment(e.target.value)} />
      {message && <Notice tone={message.ok ? "success" : "error"}>{message.text}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending} onClick={() => send("approved")}>Approve</Button>
        <Button disabled={pending} variant="outline" onClick={() => send("correction_requested")}>Request correction</Button>
        <Button disabled={pending} variant="destructive" onClick={() => send("rejected")}>Reject</Button>
      </div>
    </section>
  );
}

export function ApprovalQueue({ rows, columns }: { rows: TableRow[]; columns: Column[] }) {
  const [done, setDone] = useState("");
  return (
    <div className="flex flex-col gap-4">
      {done && <Notice tone="success">{done}</Notice>}
      <DataTable columns={columns} rows={rows} selectable empty="Nothing is waiting for your approval."
        selectionBar={(ids, clear) => <DecisionBar ids={ids} onDone={(text) => { clear(); setDone(text); }} />} />
    </div>
  );
}

/** Marks a submitted timesheet as under review when its reviewer opens it. */
export function MarkUnderReview({ id }: { id: string }) {
  useEffect(() => { void startReview(id); }, [id]);
  return null;
}
