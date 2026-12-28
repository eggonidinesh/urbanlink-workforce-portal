"use client";

import { useState } from "react";
import { ActionForm, Input, Notice, SelectField } from "@/components/ui/form";
import { createLoginLink } from "./actions";

export function LoginLink({ employeeId, hasLogin, roles }: { employeeId: string; hasLogin: boolean; roles: { value: string; label: string }[] }) {
  const [result, setResult] = useState<{ link: string; emailed: boolean } | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <ActionForm
        action={async (form) => {
          const r = await createLoginLink(form);
          setResult(r.ok ? (r.data ?? null) : null);
          return r;
        }}
        submit={hasLogin ? "Create password reset link" : "Create login"} variant="outline" hidden={{ employee_id: employeeId }}
      >
        {!hasLogin && <SelectField label="Role" name="role" defaultValue="employee" options={roles} fieldClassName="max-w-xs" />}
      </ActionForm>
      {result && (
        <Notice tone="success">
          <p>{result.emailed ? "The link was emailed. You can also copy it:" : "Send this link to the employee privately. It works once and expires soon."}</p>
          <Input readOnly aria-label="One-time link" value={result.link} className="mt-2 font-mono text-xs text-foreground" onFocus={(e) => e.currentTarget.select()} />
        </Notice>
      )}
    </div>
  );
}
