"use client";
import { Check } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PriorityBadge } from "@/components/common/badges";
import { Alert, Badge, Button, EmptyState } from "@/components/ui/primitives";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { formatDateTime } from "@/lib/time";
import { titleCase } from "@/lib/utils";
import type { TaskRow } from "@/types/db";

export function TaskList({ tasks, timezone, showLead, showAssignee, emptyTitle = "No tasks" }: { tasks: TaskRow[]; timezone: string; showLead?: boolean; showAssignee?: boolean; emptyTitle?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function complete(id: string) {
    setBusy(id); setError(null);
    try { await apiFetch(`/api/tasks/${id}/complete`, { method: "POST" }); router.refresh(); }
    catch (e) { setError(e instanceof ClientApiError ? e.message : "Could not complete the task."); }
    setBusy(null);
  }
  if (!tasks.length) return <EmptyState title={emptyTitle} />;
  return (
    <div>
      {error && <div className="p-3"><Alert tone="error">{error}</Alert></div>}
      <ul className="divide-y divide-slate-100">
        {tasks.map((t) => {
          const overdue = t.status === "open" && Date.parse(t.due_at) < Date.now();
          return (
            <li key={t.id} className="flex items-start gap-3 px-4 py-3">
              {t.status === "open" ? (
                <Button size="sm" variant="secondary" aria-label={`Mark "${t.title}" complete`} loading={busy === t.id} onClick={() => complete(t.id)}><Check className="h-4 w-4" aria-hidden /></Button>
              ) : <span className="mt-1 flex h-8 w-8 items-center justify-center rounded-md bg-green-100 text-green-700" aria-label="Completed"><Check className="h-4 w-4" /></span>}
              <div className="min-w-0 flex-1">
                <p className={`text-sm font-medium ${t.status !== "open" ? "text-slate-400 line-through" : ""}`}>{t.title}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <span className={overdue ? "font-medium text-red-700" : ""}>{overdue ? "Overdue · " : "Due "}{formatDateTime(t.due_at, timezone)}</span>
                  <span>{titleCase(t.task_type)}</span>
                  {showLead && t.leads && <Link className="text-brand-700 hover:underline" href={`/leads/${t.lead_id}`}>{t.leads.customer_name}</Link>}
                  {showAssignee && <span>{t.assignee?.full_name || t.assignee?.email || "Unassigned"}</span>}
                  {t.automation_key && <Badge tone="purple">Automated</Badge>}
                </p>
                {t.description && <p className="mt-1 text-xs text-slate-600">{t.description}</p>}
              </div>
              <PriorityBadge priority={t.priority} />
            </li>);
        })}
      </ul>
    </div>
  );
}
