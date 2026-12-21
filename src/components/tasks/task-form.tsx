"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Field, Input, Select } from "@/components/ui/primitives";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { PRIORITIES, TASK_TYPES } from "@/lib/domain/constants";
import { titleCase } from "@/lib/utils";

/** datetime-local gives wall-clock time in the browser's zone; convert to an absolute instant with offset. */
const toIso = (local: string) => new Date(local).toISOString();
const defaultLocal = () => { const d = new Date(Date.now() + 2 * 3_600_000); d.setMinutes(0, 0, 0); const off = d.getTimezoneOffset() * 60_000; return new Date(d.getTime() - off).toISOString().slice(0, 16); };

export function TaskForm({ leadId }: { leadId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget; const f = new FormData(form);
    setBusy(true); setError(null);
    try {
      await apiFetch("/api/tasks", { method: "POST", json: { lead_id: leadId, title: f.get("title"), task_type: f.get("task_type"), priority: f.get("priority"), due_at: toIso(String(f.get("due"))), description: f.get("description") } });
      form.reset(); router.refresh();
    } catch (err) { setError(err instanceof ClientApiError ? (Array.isArray(err.details) ? (err.details as { message: string }[]).map((d) => d.message).join("; ") : err.message) : "Could not create the follow-up."); }
    setBusy(false);
  }
  return (
    <form onSubmit={submit} className="space-y-3 border-t border-slate-100 p-4">
      {error && <Alert tone="error">{error}</Alert>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Title" htmlFor="t-title"><Input id="t-title" name="title" required maxLength={200} placeholder="Call to confirm budget" /></Field>
        <Field label="Due" htmlFor="t-due"><Input id="t-due" name="due" type="datetime-local" defaultValue={defaultLocal()} required /></Field>
        <Field label="Type" htmlFor="t-type"><Select id="t-type" name="task_type" defaultValue="follow_up_call">{TASK_TYPES.map((t) => <option key={t} value={t}>{titleCase(t)}</option>)}</Select></Field>
        <Field label="Priority" htmlFor="t-prio"><Select id="t-prio" name="priority" defaultValue="medium">{PRIORITIES.map((t) => <option key={t} value={t}>{titleCase(t)}</option>)}</Select></Field>
      </div>
      <Button type="submit" size="sm" loading={busy}>Add follow-up</Button>
    </form>
  );
}
