"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action";
import { cn } from "@/lib/utils";

const control =
  "w-full min-w-0 rounded-lg border border-input bg-card px-3 text-sm placeholder:text-muted-foreground disabled:bg-muted disabled:text-muted-foreground aria-invalid:border-destructive";

export const Input = ({ className, ...props }: ComponentProps<"input">) => (
  <input className={cn(control, "h-10", className)} {...props} />
);
export const Select = ({ className, ...props }: ComponentProps<"select">) => (
  <select className={cn(control, "h-10 pr-8", className)} {...props} />
);
export const Textarea = ({ className, ...props }: ComponentProps<"textarea">) => (
  <textarea className={cn(control, "min-h-20 py-2", className)} {...props} />
);

/** Internal: Server Components cannot pass a function, so pages use the *Field components below. */
function Field({ label, hint, className, children }: {
  label: string;
  hint?: string;
  className?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      {children(id)}
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

type FieldProps = { label: string; hint?: string; fieldClassName?: string };
export const TextField = ({ label, hint, fieldClassName, ...props }: FieldProps & ComponentProps<"input">) => (
  <Field label={label} hint={hint} className={fieldClassName}>{(id) => <Input id={id} {...props} />}</Field>
);
export const TextareaField = ({ label, hint, fieldClassName, ...props }: FieldProps & ComponentProps<"textarea">) => (
  <Field label={label} hint={hint} className={fieldClassName}>{(id) => <Textarea id={id} {...props} />}</Field>
);
export const SelectField = ({ label, hint, fieldClassName, options, empty, ...props }: FieldProps & ComponentProps<"select"> & {
  options: { value: string; label: string }[];
  empty?: string;
}) => (
  <Field label={label} hint={hint} className={fieldClassName}>
    {(id) => (
      <Select id={id} {...props}>
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </Select>
    )}
  </Field>
);
export const Checkbox = ({ label, className, ...props }: { label: string } & ComponentProps<"input">) => (
  <label className={cn("flex min-h-10 items-center gap-2.5 text-sm", className)}>
    <input type="checkbox" className="size-4 shrink-0 accent-link" {...props} />
    {label}
  </label>
);

export function Notice({ tone = "info", children }: { tone?: "info" | "error" | "success"; children: ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-lg border px-4 py-3 text-sm break-words",
        tone === "info" && "border-link/20 bg-accent",
        tone === "error" && "border-destructive/30 bg-destructive/5 text-destructive",
        tone === "success" && "border-success/30 bg-success/5 text-success",
      )}
    >
      {children}
    </div>
  );
}

/** Runs a server action and keeps what was typed if it fails. */
export function ActionForm({ action, submit, variant, children, className, onDone, resetOnDone, hidden }: {
  action: (data: FormData) => Promise<ActionResult<unknown>>;
  submit: string;
  variant?: ComponentProps<typeof Button>["variant"];
  children?: ReactNode;
  className?: string;
  onDone?: () => void;
  resetOnDone?: boolean;
  hidden?: Record<string, string>;
}) {
  const [result, setResult] = useState<ActionResult<unknown> | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className={cn("flex flex-col gap-4", className)}
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        start(async () => {
          const next = await action(data).catch((): ActionResult => ({ ok: false, error: "Could not reach the server. Check your connection and try again." }));
          setResult(next ?? null);
          if (next?.ok) { if (resetOnDone) form.reset(); onDone?.(); }
        });
      }}
    >
      {Object.entries(hidden ?? {}).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      {children}
      {result && !result.ok && <Notice tone="error">{result.error}</Notice>}
      {result?.ok && result.message && <Notice tone="success">{result.message}</Notice>}
      <div><Button type="submit" variant={variant} disabled={pending}>{pending ? "Working..." : submit}</Button></div>
    </form>
  );
}

/** A single button that runs an action, for example "Remove". */
export function ActionButton({ action, children, confirm, variant = "outline", size, label }: {
  action: () => Promise<ActionResult<unknown>>;
  children: ReactNode;
  confirm?: string;
  variant?: ComponentProps<typeof Button>["variant"];
  size?: ComponentProps<typeof Button>["size"];
  label?: string;
}) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <>
      <Button
        variant={variant} size={size} disabled={pending} aria-label={label}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          start(async () => {
            const result = await action().catch(() => ({ ok: false as const, error: "Could not reach the server." }));
            setError(result && !result.ok ? result.error : "");
          });
        }}
      >
        {children}
      </Button>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </>
  );
}

/** Filters kept in the address, so a filtered page can be bookmarked or shared. */
export function FilterBar({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <form
      className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6"
      aria-busy={pending}
      onSubmit={(event) => {
        event.preventDefault();
        const query = new URLSearchParams();
        new FormData(event.currentTarget).forEach((v, k) => { if (v) query.set(k, String(v)); });
        start(() => router.push(`?${query}`));
      }}
    >
      {children}
      <Button type="submit" variant="outline" disabled={pending}>{pending ? "Loading..." : "Apply filters"}</Button>
    </form>
  );
}
