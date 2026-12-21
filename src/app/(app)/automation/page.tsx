import { WorkflowControls } from "@/components/automation/workflow-controls";
import { Badge, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/primitives";
import { requirePageContext } from "@/lib/auth/context";
import { can } from "@/lib/domain/permissions";
import { SCHEDULED_WORKFLOWS } from "@/lib/services/automation";
import { unwrap } from "@/lib/services/common";
import { formatDateTime } from "@/lib/time";

export const metadata = { title: "Automation Centre" };
interface Wf { id: string; key: string; name: string; description: string; enabled: boolean; last_run_at: string | null }
interface Run { id: string; workflow_key: string; trigger: string; provider: string; status: string; result: Record<string, unknown>; error: string | null; started_at: string }
const TONE: Record<string, "green" | "red" | "slate" | "blue"> = { success: "green", failed: "red", skipped: "slate", running: "blue", pending: "blue" };
const WHEN: Record<string, string> = { new_lead_received: "Runs automatically whenever a lead is created", lead_not_contacted: "Runs on a schedule (n8n) or with Run now", follow_up_due: "Runs on a schedule (n8n) or with Run now" };

export default async function AutomationPage() {
  const ctx = await requirePageContext();
  const [wfs, runs] = await Promise.all([
    ctx.supabase.from("automation_workflows").select("*").eq("workspace_id", ctx.workspaceId).order("name").then((r) => unwrap<Wf[]>(r)),
    ctx.supabase.from("automation_runs").select("*").eq("workspace_id", ctx.workspaceId).order("started_at", { ascending: false }).limit(25).then((r) => unwrap<Run[]>(r)),
  ]);
  const names = Object.fromEntries(wfs.map((w) => [w.key, w.name]));
  const count = (s: string) => runs.filter((r) => r.status === s).length;
  const tz = ctx.workspace.timezone;
  const canManage = can(ctx.role, "automation.manage");
  return (
    <>
      <PageHeader title="Automation Centre" description="What runs on its own, and what it did." />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[["Active", wfs.filter((w) => w.enabled).length], ["Disabled", wfs.filter((w) => !w.enabled).length], ["Successful", count("success")], ["Failed", count("failed")], ["Pending", count("running") + count("pending")]].map(([l, v]) => <Card key={l} className="p-3"><p className="text-xs text-slate-500">{l}{l === "Successful" || l === "Failed" || l === "Pending" ? " (last 25 runs)" : ""}</p><p className="text-xl font-semibold tabular-nums">{v}</p></Card>)}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {wfs.map((w) => (
          <Card key={w.id} className="space-y-3 p-4">
            <div className="flex items-start justify-between gap-2"><h2 className="text-sm font-semibold">{w.name}</h2><Badge tone={w.enabled ? "green" : "slate"}>{w.enabled ? "Active" : "Disabled"}</Badge></div>
            <p className="text-sm text-slate-600">{w.description}</p>
            <p className="text-xs text-slate-500">{WHEN[w.key]}. Last run: {formatDateTime(w.last_run_at, tz)}</p>
            {w.key === "lead_not_contacted" && <p className="text-xs text-slate-500">Threshold: {ctx.workspace.uncontacted_after_hours}h (change in Settings)</p>}
            <WorkflowControls id={w.id} enabled={w.enabled} runnable={(SCHEDULED_WORKFLOWS as readonly string[]).includes(w.key)} canManage={canManage} />
          </Card>))}
      </div>
      <Card className="mt-4">
        <CardHeader title="Recent runs" description="Every run is recorded. Re-running is safe: duplicate tasks and notifications are prevented." />
        {runs.length === 0 ? <EmptyState title="No runs yet" description="Use Run now on a workflow, or create a lead." /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm"><thead className="bg-slate-50 text-left text-xs text-slate-500"><tr><th className="px-4 py-2 font-medium">When</th><th className="font-medium">Workflow</th><th className="font-medium">Trigger</th><th className="font-medium">Status</th><th className="px-4 font-medium">Outcome</th></tr></thead>
            <tbody>{runs.map((r) => <tr key={r.id} className="border-t border-slate-100"><td className="whitespace-nowrap px-4 py-2">{formatDateTime(r.started_at, tz)}</td><td>{names[r.workflow_key] ?? r.workflow_key}</td><td>{r.trigger} · {r.provider}</td><td><Badge tone={TONE[r.status] ?? "slate"}>{r.status}</Badge></td><td className="max-w-xs truncate px-4 text-xs text-slate-600" title={r.error ?? JSON.stringify(r.result)}>{r.error ?? JSON.stringify(r.result)}</td></tr>)}</tbody></table></div>)}
      </Card>
    </>
  );
}
